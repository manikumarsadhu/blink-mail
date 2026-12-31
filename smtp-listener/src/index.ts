import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { SMTPServer, type SMTPServerDataStream, type SMTPServerSession } from 'smtp-server';

const PORT = Number(process.env.SMTP_PORT || 25);
const HOST = process.env.SMTP_HOST || '0.0.0.0';
const BACKEND_BASE_URL = (process.env.BACKEND_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const INTERNAL_HMAC_SECRET = process.env.INTERNAL_HMAC_SECRET || '';
const MAX_EMAIL_SIZE_BYTES = Number(process.env.MAX_EMAIL_SIZE_BYTES || 15 * 1024 * 1024);
const TLS_KEY_PATH = process.env.SMTP_TLS_KEY_PATH || '';
const TLS_CERT_PATH = process.env.SMTP_TLS_CERT_PATH || '';

if (!INTERNAL_HMAC_SECRET || INTERNAL_HMAC_SECRET.length < 16) {
  console.error('INTERNAL_HMAC_SECRET must be set (min 16 chars)');
  process.exit(1);
}

async function isDomainAllowed(domain: string): Promise<boolean> {
  const res = await fetch(
    `${BACKEND_BASE_URL}/api/internal/email/domains/check?domain=${encodeURIComponent(domain)}`,
    { headers: { 'x-internal-secret': INTERNAL_HMAC_SECRET } }
  );
  if (!res.ok) return false;
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: { allowed?: boolean };
  } | null;
  return Boolean(json?.success && json.data?.allowed);
}

function readStreamBounded(stream: SMTPServerDataStream, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    stream.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        if (!settled) {
          settled = true;
          reject(new Error(`Message exceeds maximum size limit (${maxBytes} bytes)`));
        }
        stream.destroy();
        return;
      }
      chunks.push(chunk);
    });

    stream.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks, total));
      }
    });

    stream.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

async function forwardToBackend(sender: string, recipient: string, rawBuffer: Buffer): Promise<void> {
  const bodySha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const requestId = crypto.randomUUID();
  const signingPayload = `${timestamp}.${requestId}.${sender}.${recipient}.${bodySha256}`;
  const signature = crypto
    .createHmac('sha256', INTERNAL_HMAC_SECRET)
    .update(signingPayload)
    .digest('hex');

  const res = await fetch(`${BACKEND_BASE_URL}/api/internal/email/receive`, {
    method: 'POST',
    headers: {
      'content-type': 'message/rfc822',
      'x-blinkmail-from': sender,
      'x-blinkmail-to': recipient,
      'x-blinkmail-timestamp': timestamp,
      'x-blinkmail-request-id': requestId,
      'x-blinkmail-body-sha256': bodySha256,
      'x-blinkmail-signature': signature,
    },
    body: new Uint8Array(rawBuffer),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Backend rejected (${res.status}): ${errText}`);
  }
}

const tlsOptions =
  TLS_KEY_PATH && TLS_CERT_PATH && fs.existsSync(TLS_KEY_PATH) && fs.existsSync(TLS_CERT_PATH)
    ? {
        key: fs.readFileSync(TLS_KEY_PATH),
        cert: fs.readFileSync(TLS_CERT_PATH),
      }
    : {};

const server = new SMTPServer({
  authOptional: true,
  disabledCommands: ['AUTH'],
  size: MAX_EMAIL_SIZE_BYTES,
  maxClients: 50,
  ...tlsOptions,

  onRcptTo(address, _session: SMTPServerSession, callback) {
    const recipient = address.address.trim().toLowerCase();
    const atIdx = recipient.lastIndexOf('@');
    if (atIdx <= 0) {
      return callback(new Error('Invalid recipient address'));
    }
    const domain = recipient.slice(atIdx + 1);
    isDomainAllowed(domain)
      .then((allowed) => {
        if (!allowed) {
          const err = new Error('Recipient domain not accepted') as Error & { responseCode?: number };
          err.responseCode = 550;
          return callback(err);
        }
        callback();
      })
      .catch(() => {
        const err = new Error('Temporary lookup failure') as Error & { responseCode?: number };
        err.responseCode = 451;
        callback(err);
      });
  },

  onData(stream, session, callback) {
    const sender =
      session.envelope.mailFrom && typeof session.envelope.mailFrom !== 'boolean'
        ? session.envelope.mailFrom.address.trim().toLowerCase()
        : 'bounce@unknown.invalid';
    const recipients = session.envelope.rcptTo.map((r) => r.address.trim().toLowerCase());

    readStreamBounded(stream, MAX_EMAIL_SIZE_BYTES)
      .then(async (rawBuffer) => {
        for (const recipient of recipients) {
          await forwardToBackend(sender, recipient, rawBuffer);
        }
        callback();
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Delivery failed';
        const smtpErr = new Error(msg) as Error & { responseCode?: number };
        smtpErr.responseCode = msg.includes('maximum size') ? 552 : 451;
        callback(smtpErr);
      });
  },
});

server.on('error', (err) => {
  console.error('SMTP server error:', err.message);
});

server.listen(PORT, HOST, () => {
  console.log(`BlinkMail inbound SMTP listener running on ${HOST}:${PORT}`);
});

export interface Env {
  ALLOWED_DOMAIN: string;
  BACKEND_RECEIVE_URL: string;
  MAX_EMAIL_SIZE_BYTES: string;
  INTERNAL_HMAC_SECRET: string;
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

async function signPayload(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return toHex(sig);
}

function isDomainAllowed(recipient: string, allowedCsv: string): boolean {
  const atIdx = recipient.lastIndexOf('@');
  if (atIdx <= 0) return false;
  const domain = recipient.slice(atIdx + 1).toLowerCase();
  const allowed = allowedCsv
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(domain);
}

async function postWithRetry(
  url: string,
  headers: Record<string, string>,
  body: ArrayBuffer,
  maxAttempts = 3
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body,
      });
      if (res.status < 500 || attempt === maxAttempts) {
        return res;
      }
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts) {
        throw err;
      }
    }
    await new Promise((r) => setTimeout(r, attempt * 250));
  }
  throw lastError instanceof Error ? lastError : new Error('Delivery failed');
}

export default {
  async email(message: ForwardableEmailMessage, env: Env, _ctx: ExecutionContext): Promise<void> {
    const recipient = message.to.trim().toLowerCase();
    const sender = message.from.trim().toLowerCase();

    if (!isDomainAllowed(recipient, env.ALLOWED_DOMAIN)) {
      message.setReject('Recipient domain not accepted');
      return;
    }

    const maxBytes = Number(env.MAX_EMAIL_SIZE_BYTES) || 15 * 1024 * 1024;
    if (message.rawSize > maxBytes) {
      message.setReject(`Message exceeds maximum size limit (${maxBytes} bytes)`);
      return;
    }

    if (!env.INTERNAL_HMAC_SECRET) {
      console.error('Missing INTERNAL_HMAC_SECRET in Worker environment');
      message.setReject('Temporary server configuration error');
      return;
    }

    try {
      // Consume ReadableStream once into ArrayBuffer (bounded by maxBytes <= 15 MiB)
      const rawBuffer = await new Response(message.raw).arrayBuffer();
      const bodyHashBuf = await crypto.subtle.digest('SHA-256', rawBuffer);
      const bodySha256 = toHex(bodyHashBuf);

      const timestamp = String(Math.floor(Date.now() / 1000));
      const requestId = crypto.randomUUID();
      const signingPayload = `${timestamp}.${requestId}.${sender}.${recipient}.${bodySha256}`;
      const signature = await signPayload(env.INTERNAL_HMAC_SECRET, signingPayload);

      const res = await postWithRetry(
        env.BACKEND_RECEIVE_URL,
        {
          'Content-Type': 'message/rfc822',
          'X-BlinkMail-From': sender,
          'X-BlinkMail-To': recipient,
          'X-BlinkMail-Timestamp': timestamp,
          'X-BlinkMail-Request-Id': requestId,
          'X-BlinkMail-Body-Sha256': bodySha256,
          'X-BlinkMail-Signature': signature,
        },
        rawBuffer
      );

      if (!res.ok) {
        console.error(`Backend rejected email delivery with status ${res.status}`);
        if (res.status === 404 || res.status === 410) {
          message.setReject('Mailbox does not exist or has expired');
        } else if (res.status === 403) {
          message.setReject('Message rejected by policy');
        } else if (res.status === 413) {
          message.setReject('Message exceeds maximum size limit');
        } else {
          message.setReject('Temporary delivery error, please retry');
        }
      }
    } catch (err) {
      console.error('Email worker delivery error:', err instanceof Error ? err.message : 'Unknown');
      message.setReject('Temporary delivery error, please retry');
    }
  },
};

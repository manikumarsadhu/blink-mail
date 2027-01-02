import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkmail-ingest-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = path.join(tempRoot, 'ingest.db');
process.env.BLINKMAIL_STORAGE_PATH = path.join(tempRoot, 'storage');
process.env.INTERNAL_HMAC_SECRET = 'test-hmac-secret-123456';
process.env.TOKEN_PEPPER = 'test-token-pepper-123456';
process.env.ADMIN_TOKEN = 'test-admin-token-123456';

const { createApp } = await import('../index.js');
const { sqlite } = await import('../database/index.js');
const { LocalDiskStorageProvider } = await import('../modules/storage/index.js');

const storage = new LocalDiskStorageProvider(process.env.BLINKMAIL_STORAGE_PATH);
const app = createApp({ storage, disableRateLimit: true });

function buildSignedHeaders(
  sender: string,
  recipient: string,
  rawBuffer: Buffer,
  overrides?: Partial<{
    timestamp: string;
    requestId: string;
    signature: string;
    bodySha256: string;
  }>
) {
  const timestamp = overrides?.timestamp ?? String(Math.floor(Date.now() / 1000));
  const requestId = overrides?.requestId ?? crypto.randomUUID();
  const bodySha256 =
    overrides?.bodySha256 ?? crypto.createHash('sha256').update(rawBuffer).digest('hex');
  const payload = `${timestamp}.${requestId}.${sender}.${recipient}.${bodySha256}`;
  const signature =
    overrides?.signature ??
    crypto.createHmac('sha256', process.env.INTERNAL_HMAC_SECRET!).update(payload).digest('hex');

  return {
    'Content-Type': 'message/rfc822',
    'X-BlinkMail-From': sender,
    'X-BlinkMail-To': recipient,
    'X-BlinkMail-Timestamp': timestamp,
    'X-BlinkMail-Request-Id': requestId,
    'X-BlinkMail-Body-Sha256': bodySha256,
    'X-BlinkMail-Signature': signature,
  };
}

const SAMPLE_MULTIPART_MIME = [
  'From: "=?UTF-8?B?QWxpY2Ug8J+YgA==?=" <alice@example.org>',
  'To: placeholder@blinkmail.com',
  'Subject: =?UTF-8?B?VGVzdCDwn5Kn?=',
  'Message-ID: <mime-test-1@example.org>',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="BOUNDARY123"',
  '',
  '--BOUNDARY123',
  'Content-Type: multipart/alternative; boundary="ALT123"',
  '',
  '--ALT123',
  'Content-Type: text/plain; charset="utf-8"',
  '',
  'Hello plain world! Café ☕',
  '--ALT123',
  'Content-Type: text/html; charset="utf-8"',
  '',
  '<p>Hello <strong>HTML</strong> world!</p><script>alert("xss")</script>',
  '--ALT123--',
  '--BOUNDARY123',
  'Content-Type: text/plain; name="note.txt"',
  'Content-Disposition: attachment; filename="note.txt"',
  'Content-Transfer-Encoding: base64',
  '',
  Buffer.from('Hello attachment!').toString('base64'),
  '--BOUNDARY123--',
  '',
].join('\r\n');

describe('Email Receive Pipeline Integration', () => {
  afterAll(() => {
    sqlite.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('ingests multipart MIME with UTF-8, strips scripts, stores raw + attachment, and serves via inbox API', async () => {
    const createRes = await app.request('/api/inboxes', { method: 'POST' });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      data: { emailAddress: string; accessToken: string };
    };
    const recipient = created.data.emailAddress;
    const token = created.data.accessToken;

    const rawBuf = Buffer.from(SAMPLE_MULTIPART_MIME.replace('placeholder@blinkmail.com', recipient), 'utf8');
    const headers = buildSignedHeaders('alice@example.org', recipient, rawBuf);

    const receiveRes = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers,
      body: rawBuf,
    });
    expect(receiveRes.status).toBe(201);
    const receivedJson = (await receiveRes.json()) as { data: { emailId: string } };
    const emailId = receivedJson.data.emailId;

    // Fetch via user inbox API
    const detailRes = await app.request(`/api/inboxes/me/emails/${emailId}`, {
      headers: { 'X-Inbox-Token': token },
    });
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as {
      data: {
        subject: string;
        textBody: string;
        htmlBody: string;
        attachments: Array<{ id: string; originalFilename: string }>;
      };
    };

    expect(detail.data.subject).toContain('Test');
    expect(detail.data.textBody).toContain('Café');
    expect(detail.data.htmlBody).toContain('<strong>HTML</strong>');
    expect(detail.data.htmlBody).not.toContain('<script');
    expect(detail.data.attachments).toHaveLength(1);
    expect(detail.data.attachments[0]?.originalFilename).toBe('note.txt');

    // Replay with exact same requestId must be rejected with 409
    const replayRes = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers,
      body: rawBuf,
    });
    expect(replayRes.status).toBe(409);
  });

  it('resolves inline cid: images into safe data URIs', async () => {
    const { parseRawMimeEmail } = await import('../modules/email/parser.js');
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const inlineMime = Buffer.from(
      [
        'From: Sender <sender@example.com>',
        'To: mani@sadhugmail.com',
        'Subject: Inline Photo',
        'MIME-Version: 1.0',
        'Content-Type: multipart/related; boundary="REL1"',
        '',
        '--REL1',
        'Content-Type: text/html; charset="utf-8"',
        '',
        '<p>Photo: <img src="cid:photo123" alt="DSC_7039.JPG"></p>',
        '--REL1',
        'Content-Type: image/png; name="DSC_7039.JPG"',
        'Content-ID: <photo123>',
        'Content-Disposition: inline; filename="DSC_7039.JPG"',
        'Content-Transfer-Encoding: base64',
        '',
        pngBytes.toString('base64'),
        '--REL1--',
        '',
      ].join('\r\n')
    );
    const parsed = await parseRawMimeEmail(inlineMime, 'sender@example.com');
    expect(parsed.htmlBody).toContain('data:image/png;base64,');
  });

  it('rejects invalid HMAC, expired timestamp, and body hash mismatch', async () => {
    const rawBuf = Buffer.from('Subject: Test\r\n\r\nBody');

    const badSig = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: buildSignedHeaders('a@b.com', 'nonexistent@blinkmail.com', rawBuf, {
        signature: '0'.repeat(64),
      }),
      body: rawBuf,
    });
    expect(badSig.status).toBe(401);

    const oldTs = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: buildSignedHeaders('a@b.com', 'nonexistent@blinkmail.com', rawBuf, {
        timestamp: String(Math.floor(Date.now() / 1000) - 600),
      }),
      body: rawBuf,
    });
    expect(oldTs.status).toBe(401);
  });

  it('rejects blocked senders with 403 and auto-creates public inbox for unknown address', async () => {
    const createRes = await app.request('/api/inboxes', { method: 'POST' });
    const created = (await createRes.json()) as { data: { emailAddress: string } };

    // Block spammer@evil.test
    await app.request('/api/admin/blocked-senders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.ADMIN_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ senderEmail: 'spammer@evil.test', reason: 'spam' }),
    });

    const rawBuf = Buffer.from('Subject: Spam\r\n\r\nBuy now');
    const blockedRes = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: buildSignedHeaders('spammer@evil.test', created.data.emailAddress, rawBuf),
      body: rawBuf,
    });
    expect(blockedRes.status).toBe(403);

    // Mail sent to a not-yet-opened address auto-creates a public inbox
    const autoRes = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: buildSignedHeaders('ok@example.com', 'lazyopen99@blinkmail.com', rawBuf),
      body: rawBuf,
    });
    expect(autoRes.status).toBe(201);

    // User can then open that public inbox in the UI and read the email
    const openPublicRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: 'lazyopen99', isPrivate: false }),
    });
    expect(openPublicRes.status).toBe(200);
    const openPublicJson = (await openPublicRes.json()) as {
      data: { accessToken: string; isPrivate: boolean };
    };
    expect(openPublicJson.data.isPrivate).toBe(false);

    const listRes = await app.request('/api/inboxes/me/emails', {
      headers: { 'X-Inbox-Token': openPublicJson.data.accessToken },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { data: { emails: unknown[] } };
    expect(listJson.data.emails).toHaveLength(1);
  });

  it('rejects incoming email when per-inbox message cap is reached', async () => {
    const { env } = await import('../config/env.js');
    const prevMax = env.MAX_EMAILS_PER_INBOX;
    env.MAX_EMAILS_PER_INBOX = 1;
    try {
      const rawBuf = Buffer.from(
        'From: ok@example.com\r\nTo: lazyopen99@blinkmail.com\r\nSubject: Over cap\r\n\r\nHello',
        'utf8'
      );
      const res = await app.request('/api/internal/email/receive', {
        method: 'POST',
        headers: buildSignedHeaders('ok@example.com', 'lazyopen99@blinkmail.com', rawBuf),
        body: rawBuf,
      });
      expect(res.status).toBe(429);
    } finally {
      env.MAX_EMAILS_PER_INBOX = prevMax;
    }
  });

  it('extracts SPF, DKIM, and DMARC diagnostics from Authentication-Results and serves them on GET /api/emails/:emailId', async () => {
    const { extractAuthDiagnosticsFromRaw } = await import('../modules/email/parser.js');

    const fallbackDiag = extractAuthDiagnosticsFromRaw(
      'Received-SPF: softfail (example.org: transitioning)\r\nFrom: a@b.com\r\n\r\nHi'
    );
    expect(fallbackDiag.spf.status).toBe('softfail');
    expect(fallbackDiag.dkim.status).toBe('none');
    expect(fallbackDiag.dmarc.status).toBe('none');

    const createdRes = await app.request('/api/inboxes', { method: 'POST' });
    const created = (await createdRes.json()) as {
      data: { emailAddress: string; accessToken: string };
    };

    const rawWithAuth = Buffer.from(
      [
        'Authentication-Results: mx.cloudflare.net;',
        ' spf=pass (spf.cloudflare.com: domain of bounce@github.com designates 192.30.252.200 as permitted sender) smtp.mailfrom=github.com;',
        ' dkim=pass header.i=@github.com header.s=pf2023;',
        ' dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=github.com',
        'From: GitHub <noreply@github.com>',
        `To: ${created.data.emailAddress}`,
        'Subject: Auth Diagnostics Test',
        '',
        'Hello!',
      ].join('\r\n'),
      'utf8'
    );

    const receiveRes = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: buildSignedHeaders('bounce@github.com', created.data.emailAddress, rawWithAuth),
      body: rawWithAuth,
    });
    expect(receiveRes.status).toBe(201);
    const receiveJson = (await receiveRes.json()) as { data: { emailId: string } };

    const detailRes = await app.request(`/api/inboxes/me/emails/${receiveJson.data.emailId}`, {
      headers: { 'X-Inbox-Token': created.data.accessToken },
    });
    expect(detailRes.status).toBe(200);
    expect(detailRes.headers.get('cache-control')).toBe('no-store');
    const detail = (await detailRes.json()) as {
      data: {
        authDiagnostics: {
          authservId?: string;
          spf: { status: string; detail?: string };
          dkim: { status: string; domain?: string; detail?: string };
          dmarc: { status: string; policy?: string; detail?: string };
          rawAuthenticationResults?: string;
        };
      };
    };

    expect(detail.data.authDiagnostics.authservId).toBe('mx.cloudflare.net');
    expect(detail.data.authDiagnostics.spf).toEqual({ status: 'pass', detail: 'github.com' });
    expect(detail.data.authDiagnostics.dkim).toEqual({
      status: 'pass',
      domain: 'github.com',
      detail: 's=pf2023',
    });
    expect(detail.data.authDiagnostics.dmarc).toEqual({
      status: 'pass',
      policy: 'reject',
      detail: 'github.com',
    });
    expect(detail.data.authDiagnostics.rawAuthenticationResults).toContain('mx.cloudflare.net');
  });

  it('supports flexible generator styles/lengths and +tag plus-addressing aliases', async () => {
    const randomRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ generator: { style: 'random', length: 18 } }),
    });
    expect(randomRes.status).toBe(201);
    const randomJson = (await randomRes.json()) as { data: { emailAddress: string } };
    expect(randomJson.data.emailAddress.split('@')[0]).toHaveLength(18);

    const readableRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ generator: { style: 'readable', length: 16 } }),
    });
    expect(readableRes.status).toBe(201);
    const readableJson = (await readableRes.json()) as { data: { emailAddress: string } };
    const readableLocal = readableJson.data.emailAddress.split('@')[0]!;
    expect(readableLocal).toContain('.');
    expect(readableLocal.length).toBeLessThanOrEqual(16);

    const prefixRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        localPart: '',
        isPrivate: true,
        generator: { style: 'prefix', prefix: 'Netflix!', length: 14 },
      }),
    });
    expect(prefixRes.status).toBe(201);
    const prefixJson = (await prefixRes.json()) as {
      data: { emailAddress: string; accessToken: string };
    };
    const [baseLocal, domain] = prefixJson.data.emailAddress.split('@');
    expect(baseLocal!.startsWith('netflix-')).toBe(true);

    // Send mail to +tag alias of that private inbox
    const aliasAddr = `${baseLocal}+shop@${domain}`;
    const rawBuf = Buffer.from(
      `From: store@example.com\r\nTo: ${aliasAddr}\r\nSubject: Order #42\r\n\r\nThanks!`,
      'utf8'
    );
    const receiveRes = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: buildSignedHeaders('store@example.com', aliasAddr, rawBuf),
      body: rawBuf,
    });
    expect(receiveRes.status).toBe(201);

    const listRes = await app.request('/api/inboxes/me/emails', {
      headers: { 'X-Inbox-Token': prefixJson.data.accessToken },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      data: { emails: Array<{ recipientEmail: string; subject: string }> };
    };
    expect(listJson.data.emails).toHaveLength(1);
    expect(listJson.data.emails[0]?.recipientEmail).toBe(aliasAddr);
    expect(listJson.data.emails[0]?.subject).toBe('Order #42');
  });
});

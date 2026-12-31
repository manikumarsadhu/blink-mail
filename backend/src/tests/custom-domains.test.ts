import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkmail-domains-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = path.join(tempRoot, 'domains.db');
process.env.BLINKMAIL_STORAGE_PATH = path.join(tempRoot, 'storage');
process.env.INTERNAL_HMAC_SECRET = 'test-hmac-secret-123456';
process.env.TOKEN_PEPPER = 'test-token-pepper-123456';
process.env.ADMIN_TOKEN = 'test-admin-token-123456';
process.env.MX_HOSTNAME = 'mx.sadhugmail.com';

const { createApp } = await import('../index.js');
const { sqlite } = await import('../database/index.js');
const { LocalDiskStorageProvider } = await import('../modules/storage/index.js');

const txtRecordsByDomain = new Map<string, string[][]>();
const mxRecordsByDomain = new Map<string, Array<{ exchange: string; priority: number }>>();

const storage = new LocalDiskStorageProvider(process.env.BLINKMAIL_STORAGE_PATH);
const app = createApp({
  storage,
  disableRateLimit: true,
  dnsResolver: {
    async resolveTxt(hostname: string) {
      return txtRecordsByDomain.get(hostname) ?? [];
    },
    async resolveMx(hostname: string) {
      return mxRecordsByDomain.get(hostname) ?? [];
    },
  },
});

function signEmail(sender: string, recipient: string, rawBuffer: Buffer) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const requestId = crypto.randomUUID();
  const bodySha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');
  const payload = `${timestamp}.${requestId}.${sender}.${recipient}.${bodySha256}`;
  const signature = crypto
    .createHmac('sha256', process.env.INTERNAL_HMAC_SECRET!)
    .update(payload)
    .digest('hex');
  return {
    'content-type': 'message/rfc822',
    'x-blinkmail-from': sender,
    'x-blinkmail-to': recipient,
    'x-blinkmail-timestamp': timestamp,
    'x-blinkmail-request-id': requestId,
    'x-blinkmail-body-sha256': bodySha256,
    'x-blinkmail-signature': signature,
  };
}

afterAll(() => {
  sqlite.close();
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

describe('Custom domains & private domain protection', () => {
  it('adds, verifies via DNS TXT+MX, protects private domains, and accepts mail for created inboxes', async () => {
    // 1. Add private custom domain
    const addRes = await app.request('/api/domains', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ domain: 'private.example.com', isPrivate: true }),
    });
    expect(addRes.status).toBe(201);
    const addJson = (await addRes.json()) as {
      data: {
        domain: string;
        status: string;
        domainToken: string;
        dnsRecords: { txt: { value: string }; mx: { value: string } };
      };
    };
    const domainToken = addJson.data.domainToken;
    expect(domainToken).toBeTruthy();
    expect(addJson.data.status).toBe('pending');
    expect(addJson.data.dnsRecords.mx.value).toBe('mx.sadhugmail.com');

    // 2. Verify fails before DNS records exist
    const failVerify = await app.request('/api/domains/private.example.com/verify', {
      method: 'POST',
      headers: { 'x-domain-token': domainToken },
    });
    expect(failVerify.status).toBe(400);

    // 3. Configure mocked TXT + MX records and verify
    txtRecordsByDomain.set('private.example.com', [[addJson.data.dnsRecords.txt.value]]);
    mxRecordsByDomain.set('private.example.com', [{ exchange: 'mx.sadhugmail.com', priority: 10 }]);

    const okVerify = await app.request('/api/domains/private.example.com/verify', {
      method: 'POST',
      headers: { 'x-domain-token': domainToken },
    });
    expect(okVerify.status).toBe(200);

    // 4. Public GET /api/inboxes/domains hides private domain; owner sees it
    const publicDomainsRes = await app.request('/api/inboxes/domains');
    const publicDomainsJson = (await publicDomainsRes.json()) as { data: { domains: string[] } };
    expect(publicDomainsJson.data.domains).not.toContain('private.example.com');

    const ownerDomainsRes = await app.request('/api/inboxes/domains', {
      headers: { 'x-domain-token': domainToken },
    });
    const ownerDomainsJson = (await ownerDomainsRes.json()) as { data: { domains: string[] } };
    expect(ownerDomainsJson.data.domains).toContain('private.example.com');

    // 5. Internal domain check allows verified custom domain
    const checkRes = await app.request(
      '/api/internal/email/domains/check?domain=private.example.com',
      { headers: { 'x-internal-secret': process.env.INTERNAL_HMAC_SECRET! } }
    );
    expect(checkRes.status).toBe(200);
    const checkJson = (await checkRes.json()) as { data: { allowed: boolean } };
    expect(checkJson.data.allowed).toBe(true);

    // 6. Stranger cannot create inbox on private domain
    const strangerInboxRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ localPart: 'alice', domain: 'private.example.com' }),
    });
    expect(strangerInboxRes.status).toBe(400);

    // 7. Uncreated address on private domain is rejected (no public auto-create leak)
    const rawMail = Buffer.from(
      'From: sender@gmail.com\r\nTo: secret@private.example.com\r\nSubject: Hi\r\n\r\nHello\r\n'
    );
    const uncreatedReceive = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: signEmail('sender@gmail.com', 'secret@private.example.com', rawMail),
      body: rawMail,
    });
    expect(uncreatedReceive.status).toBe(404);

    // 8. Owner creates inbox on private domain (forced private) and receives mail
    const ownerInboxRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-domain-token': domainToken },
      body: JSON.stringify({ localPart: 'secret', domain: 'private.example.com', isPrivate: false }),
    });
    expect(ownerInboxRes.status).toBe(201);
    const ownerInboxJson = (await ownerInboxRes.json()) as {
      data: { emailAddress: string; isPrivate: boolean; accessToken: string };
    };
    expect(ownerInboxJson.data.emailAddress).toBe('secret@private.example.com');
    expect(ownerInboxJson.data.isPrivate).toBe(true);

    const okReceive = await app.request('/api/internal/email/receive', {
      method: 'POST',
      headers: signEmail('sender@gmail.com', 'secret@private.example.com', rawMail),
      body: rawMail,
    });
    expect(okReceive.status).toBe(201);

    // 9. Owner can delete custom domain
    const delRes = await app.request('/api/domains/private.example.com', {
      method: 'DELETE',
      headers: { 'x-domain-token': domainToken },
    });
    expect(delRes.status).toBe(200);
  });
});

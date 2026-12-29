import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkmail-test-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = path.join(tempRoot, 'test.db');
process.env.BLINKMAIL_STORAGE_PATH = path.join(tempRoot, 'storage');
process.env.ADMIN_TOKEN = 'test-admin-token-123456';
process.env.INTERNAL_HMAC_SECRET = 'test-hmac-secret-123456';
process.env.TOKEN_PEPPER = 'test-token-pepper-123456';

const { createApp } = await import('../index.js');
const { db, sqlite } = await import('../database/index.js');
const { attachments, emails, inboxes } = await import('../database/schema.js');
const { LocalDiskStorageProvider } = await import('../modules/storage/index.js');
const { hashAccessToken } = await import('../utils/crypto.js');
const { eq } = await import('drizzle-orm');

const storage = new LocalDiskStorageProvider(process.env.BLINKMAIL_STORAGE_PATH);
const app = createApp({ storage, disableRateLimit: true });

describe('BlinkMail Backend API', () => {
  let inboxToken = '';
  let inboxAddress = '';

  afterAll(() => {
    sqlite.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('GET /api/health returns healthy status', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: { status: string } };
    expect(json.success).toBe(true);
    expect(json.data.status).toBe('ok');
  });

  it('POST /api/inboxes creates a random non-reserved inbox with token', async () => {
    const res = await app.request('/api/inboxes', { method: 'POST' });
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      success: boolean;
      data: { emailAddress: string; accessToken: string; status: string };
    };
    expect(json.success).toBe(true);
    expect(json.data.emailAddress).toMatch(/^[a-z0-9]{12}@blinkmail\.com$/);
    expect(json.data.accessToken.length).toBeGreaterThanOrEqual(32);
    expect(json.data.status).toBe('active');

    inboxToken = json.data.accessToken;
    inboxAddress = json.data.emailAddress;
  });

  it('rejects unauthorized access to /api/inboxes/me', async () => {
    const noToken = await app.request('/api/inboxes/me');
    expect(noToken.status).toBe(401);

    const badToken = await app.request('/api/inboxes/me', {
      headers: { 'X-Inbox-Token': 'invalid-token-that-does-not-exist' },
    });
    expect(badToken.status).toBe(401);
  });

  it('returns inbox metadata for valid token', async () => {
    const res = await app.request('/api/inboxes/me', {
      headers: { 'X-Inbox-Token': inboxToken },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: { emailAddress: string } };
    expect(json.data.emailAddress).toBe(inboxAddress);
  });

  it('lists, reads, marks as read, downloads attachment, and deletes email', async () => {
    const [inboxRow] = await db
      .select()
      .from(inboxes)
      .where(eq(inboxes.accessTokenHash, hashAccessToken(inboxToken)))
      .limit(1);
    expect(inboxRow).toBeDefined();

    const emailId = crypto.randomUUID();
    const attId = crypto.randomUUID();
    const rawRel = 'emails/2026/12/sample.eml';
    const attRel = 'attachments/2026/12/sample.txt';

    await storage.put(rawRel, Buffer.from('Subject: Test\r\n\r\nHello'));
    await storage.put(attRel, Buffer.from('attachment-bytes'));

    await db.insert(emails).values({
      id: emailId,
      inboxId: inboxRow!.id,
      messageId: '<msg-1@example.com>',
      senderName: 'Sender',
      senderEmail: 'sender@example.com',
      recipientEmail: inboxAddress,
      subject: 'Verification Code',
      textBody: 'Your code is 123456',
      htmlBody: '<p>Your code is <b>123456</b></p>',
      rawStoragePath: rawRel,
      receivedAt: new Date(),
      isRead: false,
      createdAt: new Date(),
    });

    await db.insert(attachments).values({
      id: attId,
      emailId,
      originalFilename: '../evil"name.txt',
      storedFilename: 'sample.txt',
      mimeType: 'text/plain',
      fileSize: 16,
      storagePath: attRel,
      createdAt: new Date(),
    });

    // List emails
    const listRes = await app.request('/api/inboxes/me/emails', {
      headers: { 'X-Inbox-Token': inboxToken },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      data: { emails: Array<{ id: string; attachmentCount: number }> };
    };
    expect(listJson.data.emails).toHaveLength(1);
    expect(listJson.data.emails[0]?.attachmentCount).toBe(1);

    // Get email detail
    const detailRes = await app.request(`/api/inboxes/me/emails/${emailId}`, {
      headers: { 'X-Inbox-Token': inboxToken },
    });
    expect(detailRes.status).toBe(200);

    // Mark as read
    const readRes = await app.request(`/api/inboxes/me/emails/${emailId}/read`, {
      method: 'PATCH',
      headers: { 'X-Inbox-Token': inboxToken },
    });
    expect(readRes.status).toBe(200);

    // Download attachment safely
    const attRes = await app.request(`/api/inboxes/me/attachments/${attId}`, {
      headers: { 'X-Inbox-Token': inboxToken },
    });
    expect(attRes.status).toBe(200);
    expect(attRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(attRes.headers.get('content-disposition')).toContain('attachment; filename=');
    expect(await attRes.text()).toBe('attachment-bytes');

    // Delete email and verify files removed
    const delRes = await app.request(`/api/inboxes/me/emails/${emailId}`, {
      method: 'DELETE',
      headers: { 'X-Inbox-Token': inboxToken },
    });
    expect(delRes.status).toBe(200);
    expect(await storage.exists(rawRel)).toBe(false);
    expect(await storage.exists(attRel)).toBe(false);
  });

  it('rejects expired inbox access with 410', async () => {
    const expiredToken = 'expired-token-value-1234567890123456';
    await db.insert(inboxes).values({
      id: crypto.randomUUID(),
      emailAddress: 'expired12345@blinkmail.com',
      accessTokenHash: hashAccessToken(expiredToken),
      createdAt: new Date(Date.now() - 100_000),
      expiresAt: new Date(Date.now() - 10_000),
      status: 'active',
    });

    const res = await app.request('/api/inboxes/me', {
      headers: { 'X-Inbox-Token': expiredToken },
    });
    expect(res.status).toBe(410);
  });

  it('blocks path traversal in LocalDiskStorageProvider', async () => {
    await expect(storage.put('../escape.txt', Buffer.from('x'))).rejects.toThrow(/traversal/i);
  });

  it('protects admin endpoints and returns stats for valid admin token', async () => {
    const unauth = await app.request('/api/admin/stats');
    expect(unauth.status).toBe(401);

    const auth = await app.request('/api/admin/stats', {
      headers: { Authorization: `Bearer ${process.env.ADMIN_TOKEN}` },
    });
    expect(auth.status).toBe(200);
    const json = (await auth.json()) as {
      success: boolean;
      data: { totalInboxesCreated: number };
    };
    expect(json.success).toBe(true);
    expect(json.data.totalInboxesCreated).toBeGreaterThanOrEqual(1);
  });

  it('supports custom localPart, rejects reserved, invalid, and duplicate active addresses', async () => {
    const customRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: 'Mani', isPrivate: true }),
    });
    expect(customRes.status).toBe(201);
    const customJson = (await customRes.json()) as {
      data: { emailAddress: string; accessToken: string; isPrivate: boolean };
    };
    expect(customJson.data.emailAddress).toBe('mani@blinkmail.com');
    expect(customJson.data.isPrivate).toBe(true);

    const dupRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: 'mani' }),
    });
    expect(dupRes.status).toBe(409);

    const publicRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: 'publicuser' }),
    });
    expect(publicRes.status).toBe(201);
    const publicJson = (await publicRes.json()) as {
      data: { isPrivate: boolean };
    };
    expect(publicJson.data.isPrivate).toBe(false);

    const reservedRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: 'admin' }),
    });
    expect(reservedRes.status).toBe(400);

    const invalidRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: 'a!' }),
    });
    expect(invalidRes.status).toBe(400);
  });

  it('accepts feedback via POST /api/contact and lists it in admin', async () => {
    const postRes = await app.request('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: 'suggestion',
        message: 'Add dark mode toggle in header',
        replyEmail: 'user@example.com',
      }),
    });
    expect(postRes.status).toBe(201);

    const adminRes = await app.request('/api/admin/contacts', {
      headers: { Authorization: `Bearer ${process.env.ADMIN_TOKEN}` },
    });
    expect(adminRes.status).toBe(200);
    const json = (await adminRes.json()) as {
      data: { messages: Array<{ topic: string; message: string }> };
    };
    expect(json.data.messages[0]?.topic).toBe('suggestion');
    expect(json.data.messages[0]?.message).toContain('dark mode');
  });

  it('enforces rate limiting when enabled', async () => {
    const limitedApp = createApp({ storage, disableRateLimit: false });
    let lastStatus = 200;
    for (let i = 0; i < 31; i++) {
      const res = await limitedApp.request('/api/inboxes', { method: 'POST' });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('streams new_email SSE events for authenticated inbox', async () => {
    const { emitNewEmail } = await import('../modules/email/events.js');
    const [inboxRow] = await db
      .select()
      .from(inboxes)
      .where(eq(inboxes.accessTokenHash, hashAccessToken(inboxToken)))
      .limit(1);
    expect(inboxRow).toBeDefined();

    const controller = new AbortController();
    const res = await app.request(
      '/api/inboxes/me/emails/stream',
      {
        headers: { 'X-Inbox-Token': inboxToken },
        signal: controller.signal,
      }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    const firstChunk = await reader.read();
    expect(decoder.decode(firstChunk.value)).toContain('event: connected');

    emitNewEmail(inboxRow!.id, 'em_sse_123');
    const secondChunk = await reader.read();
    const text = decoder.decode(secondChunk.value);
    expect(text).toContain('event: new_email');
    expect(text).toContain('em_sse_123');

    controller.abort();
    await reader.cancel().catch(() => null);
  });

  it('lists available domains and rejects unsupported domains on inbox creation', async () => {
    const domainsRes = await app.request('/api/inboxes/domains');
    expect(domainsRes.status).toBe(200);
    const domainsJson = (await domainsRes.json()) as {
      data: { domains: string[]; defaultDomain: string };
    };
    expect(domainsJson.data.domains.length).toBeGreaterThanOrEqual(1);
    expect(domainsJson.data.defaultDomain).toBe(domainsJson.data.domains[0]);

    const badRes = await app.request('/api/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: 'testuser99', domain: 'not-allowed.invalid' }),
    });
    expect(badRes.status).toBe(400);
  });

  it('rejects dev default secrets when NODE_ENV is production', async () => {
    const { parseEnv } = await import('../config/env.js');
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow();
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        INTERNAL_HMAC_SECRET: 'prod-hmac-secret-0123456789abcdef',
        TOKEN_PEPPER: 'prod-token-pepper-0123456789abcdef',
        ADMIN_TOKEN: 'prod-admin-token-0123456789',
      })
    ).not.toThrow();
  });
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkmail-assistant-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = path.join(tempRoot, 'assistant.db');
process.env.BLINKMAIL_STORAGE_PATH = path.join(tempRoot, 'storage');
process.env.INTERNAL_HMAC_SECRET = 'test-hmac-secret-123456';
process.env.TOKEN_PEPPER = 'test-token-pepper-123456';
process.env.ADMIN_TOKEN = 'test-admin-token-123456';
delete process.env.GEMINI_API_KEY;

const { createApp } = await import('../index.js');
const { sqlite } = await import('../database/index.js');
const { LocalDiskStorageProvider } = await import('../modules/storage/index.js');

const app = createApp({
  storage: new LocalDiskStorageProvider(process.env.BLINKMAIL_STORAGE_PATH),
  disableRateLimit: true,
});

afterAll(() => {
  sqlite.close();
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

describe('Assistant API', () => {
  it('diagnoses Unauthorized inbox access / Domain Key confusion immediately', async () => {
    const res = await app.request('/api/assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'I pasted 2-fDmyKYTHkWYBFLz1i3nJsVmMFeLF_5FHSXiw5DPYs and it failed',
        context: { lastError: 'Unauthorized inbox access' },
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      data: { reply: string; source: string };
    };
    expect(json.success).toBe(true);
    expect(json.data.source).toBe('builtin');
    expect(json.data.reply).toContain('Domain Key');
    expect(json.data.reply).toContain('Restore Key');
  });

  it('answers custom domain DNS setup questions', async () => {
    const res = await app.request('/api/assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'How do I verify my custom domain DNS?' }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      data: { reply: string; source: string };
    };
    expect(json.success).toBe(true);
    expect(json.data.source).toBe('builtin');
    expect(json.data.reply).toContain('mx.sadhugmail.com');
  });

  it('gracefully falls back when GEMINI_API_KEY is not configured', async () => {
    const res = await app.request('/api/assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'What is the weather on Mars?' }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      data: { reply: string; source: string };
    };
    expect(json.success).toBe(true);
    expect(json.data.source).toBe('builtin');
    expect(json.data.reply.length).toBeGreaterThan(20);
  });

  it('rejects empty messages with 400', async () => {
    const res = await app.request('/api/assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: '   ' }),
    });
    expect(res.status).toBe(400);
  });
});

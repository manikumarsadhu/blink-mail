import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkmail-cleanup-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = path.join(tempRoot, 'cleanup.db');
process.env.BLINKMAIL_STORAGE_PATH = path.join(tempRoot, 'storage');

const { db, sqlite } = await import('../database/index.js');
const { attachments, emails, inboxes } = await import('../database/schema.js');
const { LocalDiskStorageProvider, getFilesystemStats } = await import('../modules/storage/index.js');
const { runCleanup } = await import('../modules/cleanup/service.js');
const { eq } = await import('drizzle-orm');

const storage = new LocalDiskStorageProvider(process.env.BLINKMAIL_STORAGE_PATH);

describe('Cleanup & Disk Monitoring', () => {
  afterAll(() => {
    sqlite.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('deletes expired inboxes and their files while preserving active inboxes', async () => {
    const now = new Date();
    const expiredId = crypto.randomUUID();
    const activeId = crypto.randomUUID();
    const expEmailId = crypto.randomUUID();
    const actEmailId = crypto.randomUUID();

    await storage.put('emails/2026/12/exp.eml', Buffer.from('expired-raw'));
    await storage.put('attachments/2026/12/exp.bin', Buffer.from('expired-att'));
    await storage.put('emails/2026/12/act.eml', Buffer.from('active-raw'));

    await db.insert(inboxes).values([
      {
        id: expiredId,
        emailAddress: 'expired-clean@blinkmail.com',
        accessTokenHash: 'hash-exp',
        createdAt: new Date(now.getTime() - 100_000),
        expiresAt: new Date(now.getTime() - 5_000),
        status: 'active',
      },
      {
        id: activeId,
        emailAddress: 'active-clean@blinkmail.com',
        accessTokenHash: 'hash-act',
        createdAt: now,
        expiresAt: new Date(now.getTime() + 86_400_000),
        status: 'active',
      },
    ]);

    await db.insert(emails).values([
      {
        id: expEmailId,
        inboxId: expiredId,
        senderName: 'Test',
        senderEmail: 'test@example.com',
        recipientEmail: 'expired-clean@blinkmail.com',
        subject: 'Expired',
        rawStoragePath: 'emails/2026/12/exp.eml',
        receivedAt: now,
        isRead: false,
        createdAt: now,
      },
      {
        id: actEmailId,
        inboxId: activeId,
        senderName: 'Test',
        senderEmail: 'test@example.com',
        recipientEmail: 'active-clean@blinkmail.com',
        subject: 'Active',
        rawStoragePath: 'emails/2026/12/act.eml',
        receivedAt: now,
        isRead: false,
        createdAt: now,
      },
    ]);

    await db.insert(attachments).values({
      id: crypto.randomUUID(),
      emailId: expEmailId,
      originalFilename: 'doc.txt',
      storedFilename: 'exp.bin',
      mimeType: 'text/plain',
      fileSize: 11,
      storagePath: 'attachments/2026/12/exp.bin',
      createdAt: now,
    });

    const result = await runCleanup(storage, { now });
    expect(result.inboxesDeleted).toBe(1);
    expect(result.emailsDeleted).toBe(1);
    expect(result.attachmentsDeleted).toBe(1);
    expect(result.filesDeleted).toBe(2);
    expect(result.errors).toBe(0);

    expect(await storage.exists('emails/2026/12/exp.eml')).toBe(false);
    expect(await storage.exists('attachments/2026/12/exp.bin')).toBe(false);
    expect(await storage.exists('emails/2026/12/act.eml')).toBe(true);

    const remainingActive = await db.select().from(inboxes).where(eq(inboxes.id, activeId));
    expect(remainingActive).toHaveLength(1);
  });

  it('reports filesystem capacity stats', async () => {
    const fsStats = await getFilesystemStats(process.env.BLINKMAIL_STORAGE_PATH!);
    expect(fsStats).not.toBeNull();
    expect(fsStats!.totalBytes).toBeGreaterThan(0);
    expect(fsStats!.freeBytes).toBeGreaterThan(0);
  });
});

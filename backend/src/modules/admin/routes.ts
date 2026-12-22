import crypto from 'node:crypto';
import { Hono } from 'hono';
import { count, desc, eq, gte, sum } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../database/index.js';
import { adminSettings, attachments, blockedSenders, contactMessages, emails, inboxes } from '../../database/schema.js';
import { requireAdminAuth } from '../../middleware/auth.js';
import { env } from '../../config/env.js';
import { getFilesystemStats, type StorageProvider } from '../storage/index.js';

const updateSettingSchema = z.object({
  key: z.enum(['inbox_lifetime_hours', 'reserved_local_parts', 'allowed_domains']),
  value: z.string().min(1).max(2000),
});

const blockSenderSchema = z.object({
  senderEmail: z.string().email().max(320),
  reason: z.string().max(500).default(''),
});

export function createAdminRoutes(storage: StorageProvider) {
  const router = new Hono();

  router.use('*', requireAdminAuth);

  router.get('/stats', async (c) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [totalInboxes] = await db.select({ value: count() }).from(inboxes);
    const [activeInboxes] = await db
      .select({ value: count() })
      .from(inboxes)
      .where(eq(inboxes.status, 'active'));
    const [expiredInboxes] = await db
      .select({ value: count() })
      .from(inboxes)
      .where(eq(inboxes.status, 'expired'));
    const [totalEmails] = await db.select({ value: count() }).from(emails);
    const [emailsToday] = await db
      .select({ value: count() })
      .from(emails)
      .where(gte(emails.receivedAt, startOfDay));
    const [attSize] = await db
      .select({ value: sum(attachments.fileSize) })
      .from(attachments);
    const diskStats = await storage.getUsageStats();

    return c.json({
      success: true,
      data: {
        totalInboxesCreated: Number(totalInboxes?.value ?? 0),
        activeInboxes: Number(activeInboxes?.value ?? 0),
        expiredInboxes: Number(expiredInboxes?.value ?? 0),
        totalEmailsReceived: Number(totalEmails?.value ?? 0),
        emailsReceivedToday: Number(emailsToday?.value ?? 0),
        storageBytes: diskStats.totalBytes,
        attachmentStorageBytes: Number(attSize?.value ?? 0),
      },
    });
  });

  router.get('/inboxes', async (c) => {
    const page = Math.max(1, Number(c.req.query('page') || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 50) || 50));
    const offset = (page - 1) * limit;

    const rows = await db
      .select({
        emailAddress: inboxes.emailAddress,
        status: inboxes.status,
        createdAt: inboxes.createdAt,
        expiresAt: inboxes.expiresAt,
      })
      .from(inboxes)
      .orderBy(desc(inboxes.createdAt))
      .limit(limit)
      .offset(offset);

    return c.json({
      success: true,
      data: {
        inboxes: rows.map((r) => ({
          emailAddress: r.emailAddress,
          status: r.status,
          createdAt: r.createdAt.toISOString(),
          expiresAt: r.expiresAt.toISOString(),
        })),
        page,
        limit,
      },
    });
  });

  router.get('/emails/stats', async (c) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [totalEmails] = await db.select({ value: count() }).from(emails);
    const [emailsToday] = await db
      .select({ value: count() })
      .from(emails)
      .where(gte(emails.receivedAt, startOfDay));
    const [totalAttachments] = await db.select({ value: count() }).from(attachments);

    return c.json({
      success: true,
      data: {
        totalEmails: Number(totalEmails?.value ?? 0),
        emailsToday: Number(emailsToday?.value ?? 0),
        totalAttachments: Number(totalAttachments?.value ?? 0),
      },
    });
  });

  router.get('/storage', async (c) => {
    const diskStats = await storage.getUsageStats();
    const filesystem = await getFilesystemStats(env.BLINKMAIL_STORAGE_PATH);
    return c.json({
      success: true,
      data: {
        ...diskStats,
        filesystem,
      },
    });
  });

  router.get('/settings', async (c) => {
    const settingsRows = await db.select().from(adminSettings);
    const blockedRows = await db
      .select()
      .from(blockedSenders)
      .orderBy(desc(blockedSenders.createdAt));

    return c.json({
      success: true,
      data: {
        settings: settingsRows.map((s) => ({
          key: s.settingKey,
          value: s.settingValue,
          updatedAt: s.updatedAt.toISOString(),
        })),
        blockedSenders: blockedRows.map((b) => ({
          id: b.id,
          senderEmail: b.senderEmail,
          reason: b.reason,
          createdAt: b.createdAt.toISOString(),
        })),
      },
    });
  });

  router.patch('/settings', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = updateSettingSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ success: false, error: 'Invalid setting payload' }, 400);
    }

    const { key, value } = parsed.data;
    const now = new Date();
    const existing = await db
      .select()
      .from(adminSettings)
      .where(eq(adminSettings.settingKey, key))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(adminSettings)
        .set({ settingValue: value, updatedAt: now })
        .where(eq(adminSettings.settingKey, key));
    } else {
      await db.insert(adminSettings).values({
        id: crypto.randomUUID(),
        settingKey: key,
        settingValue: value,
        updatedAt: now,
      });
    }

    return c.json({ success: true, data: { key, value } });
  });

  router.post('/blocked-senders', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = blockSenderSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ success: false, error: 'Invalid sender email' }, 400);
    }

    const normalized = parsed.data.senderEmail.toLowerCase();
    await db
      .insert(blockedSenders)
      .values({
        id: crypto.randomUUID(),
        senderEmail: normalized,
        reason: parsed.data.reason,
        createdAt: new Date(),
      })
      .onConflictDoNothing();

    return c.json({ success: true, data: { senderEmail: normalized } }, 201);
  });

  router.delete('/blocked-senders/:senderEmail', async (c) => {
    const senderEmail = decodeURIComponent(c.req.param('senderEmail')).toLowerCase();
    await db.delete(blockedSenders).where(eq(blockedSenders.senderEmail, senderEmail));
    return c.json({ success: true, data: { deleted: true } });
  });

  router.get('/contacts', async (c) => {
    const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 50) || 50));
    const rows = await db
      .select()
      .from(contactMessages)
      .orderBy(desc(contactMessages.createdAt))
      .limit(limit);

    return c.json({
      success: true,
      data: {
        messages: rows.map((r) => ({
          id: r.id,
          topic: r.topic,
          message: r.message,
          replyEmail: r.replyEmail,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    });
  });

  return router;
}

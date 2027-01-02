import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../database/index.js';
import { attachments, emails } from '../../database/schema.js';
import { requireInboxAuth, type AuthenticatedInbox } from '../../middleware/auth.js';
import type { StorageProvider } from '../storage/index.js';
import { onNewEmail } from './events.js';
import { extractAuthDiagnosticsFromRaw, readEmailHeaderBlock } from './parser.js';

export function createEmailRoutes(storage: StorageProvider) {
  const router = new Hono<{ Variables: { inbox: AuthenticatedInbox } }>();

  router.use('*', requireInboxAuth);

  router.get('/', async (c) => {
    const inbox = c.get('inbox');
    const page = Math.max(1, Number(c.req.query('page') || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 50) || 50));
    const offset = (page - 1) * limit;

    const [totalRow] = await db
      .select({ value: count() })
      .from(emails)
      .where(eq(emails.inboxId, inbox.id));

    const rows = await db
      .select({
        id: emails.id,
        senderName: emails.senderName,
        senderEmail: emails.senderEmail,
        recipientEmail: emails.recipientEmail,
        subject: emails.subject,
        receivedAt: emails.receivedAt,
        isRead: emails.isRead,
      })
      .from(emails)
      .where(eq(emails.inboxId, inbox.id))
      .orderBy(desc(emails.receivedAt))
      .limit(limit)
      .offset(offset);

    const emailIds = rows.map((r) => r.id);
    const attCounts = new Map<string, number>();
    if (emailIds.length > 0) {
      const attRows = await db
        .select({ emailId: attachments.emailId, value: count() })
        .from(attachments)
        .where(inArray(attachments.emailId, emailIds))
        .groupBy(attachments.emailId);
      for (const a of attRows) {
        attCounts.set(a.emailId, Number(a.value));
      }
    }

    return c.json({
      success: true,
      data: {
        emails: rows.map((r) => {
          const attCount = attCounts.get(r.id) ?? 0;
          return {
            id: r.id,
            senderName: r.senderName,
            senderEmail: r.senderEmail,
            recipientEmail: r.recipientEmail,
            subject: r.subject,
            receivedAt: r.receivedAt.toISOString(),
            isRead: r.isRead,
            hasAttachments: attCount > 0,
            attachmentCount: attCount,
          };
        }),
        total: Number(totalRow?.value ?? 0),
        page,
        limit,
      },
    });
  });

  router.get('/stream', (c) => {
    const inbox = c.get('inbox');
    c.header('Cache-Control', 'no-cache, no-transform');
    c.header('X-Accel-Buffering', 'no');

    return streamSSE(c, async (stream) => {
      let closed = false;
      const unsubscribe = onNewEmail(inbox.id, (payload) => {
        if (closed) return;
        void stream.writeSSE({
          event: 'new_email',
          data: JSON.stringify(payload),
        });
      });

      const heartbeat = setInterval(() => {
        if (closed) return;
        void stream.writeSSE({ event: 'ping', data: '' });
      }, 25_000);

      await stream.writeSSE({
        event: 'connected',
        data: JSON.stringify({ inboxId: inbox.id }),
      });

      await new Promise<void>((resolve) => {
        stream.onAbort(() => {
          closed = true;
          clearInterval(heartbeat);
          unsubscribe();
          resolve();
        });
      });
    });
  });

  router.get('/:emailId', async (c) => {
    const inbox = c.get('inbox');
    const emailId = c.req.param('emailId');

    const rows = await db
      .select()
      .from(emails)
      .where(and(eq(emails.id, emailId), eq(emails.inboxId, inbox.id)))
      .limit(1);

    const email = rows[0];
    if (!email) {
      return c.json({ success: false, error: 'Email not found' }, 404);
    }

    const attRows = await db
      .select({
        id: attachments.id,
        originalFilename: attachments.originalFilename,
        mimeType: attachments.mimeType,
        fileSize: attachments.fileSize,
      })
      .from(attachments)
      .where(eq(attachments.emailId, email.id));

    let authDiagnostics = null;
    try {
      const rawStream = await storage.getReadStream(email.rawStoragePath);
      const headerBlock = await readEmailHeaderBlock(rawStream);
      authDiagnostics = extractAuthDiagnosticsFromRaw(headerBlock);
    } catch {
      authDiagnostics = null;
    }

    return c.json({
      success: true,
      data: {
        id: email.id,
        messageId: email.messageId,
        senderName: email.senderName,
        senderEmail: email.senderEmail,
        recipientEmail: email.recipientEmail,
        subject: email.subject,
        textBody: email.textBody,
        htmlBody: email.htmlBody,
        receivedAt: email.receivedAt.toISOString(),
        isRead: email.isRead,
        hasAttachments: attRows.length > 0,
        attachmentCount: attRows.length,
        attachments: attRows,
        authDiagnostics,
      },
    });
  });

  router.patch('/:emailId/read', async (c) => {
    const inbox = c.get('inbox');
    const emailId = c.req.param('emailId');

    const result = await db
      .update(emails)
      .set({ isRead: true })
      .where(and(eq(emails.id, emailId), eq(emails.inboxId, inbox.id)))
      .returning({ id: emails.id });

    if (result.length === 0) {
      return c.json({ success: false, error: 'Email not found' }, 404);
    }

    return c.json({ success: true, data: { isRead: true } });
  });

  router.delete('/:emailId', async (c) => {
    const inbox = c.get('inbox');
    const emailId = c.req.param('emailId');

    const rows = await db
      .select({ id: emails.id, rawStoragePath: emails.rawStoragePath })
      .from(emails)
      .where(and(eq(emails.id, emailId), eq(emails.inboxId, inbox.id)))
      .limit(1);

    const email = rows[0];
    if (!email) {
      return c.json({ success: false, error: 'Email not found' }, 404);
    }

    const attRows = await db
      .select({ storagePath: attachments.storagePath })
      .from(attachments)
      .where(eq(attachments.emailId, email.id));

    for (const att of attRows) {
      await storage.delete(att.storagePath).catch(() => null);
    }
    await storage.delete(email.rawStoragePath).catch(() => null);
    await db.delete(emails).where(eq(emails.id, email.id));

    return c.json({ success: true, data: { deleted: true } });
  });

  return router;
}

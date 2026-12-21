import { Readable } from 'node:stream';
import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { db } from '../../database/index.js';
import { attachments, emails } from '../../database/schema.js';
import { requireInboxAuth, type AuthenticatedInbox } from '../../middleware/auth.js';
import type { StorageProvider } from '../storage/index.js';

function sanitizeDownloadFilename(name: string): string {
  const cleaned = name.replace(/["\\\r\n/]+/g, '_').trim();
  return cleaned || 'attachment.bin';
}

export function createAttachmentRoutes(storage: StorageProvider) {
  const router = new Hono<{ Variables: { inbox: AuthenticatedInbox } }>();

  router.use('*', requireInboxAuth);

  router.get('/:attachmentId', async (c) => {
    const inbox = c.get('inbox');
    const attachmentId = c.req.param('attachmentId');

    const rows = await db
      .select({
        id: attachments.id,
        originalFilename: attachments.originalFilename,
        mimeType: attachments.mimeType,
        fileSize: attachments.fileSize,
        storagePath: attachments.storagePath,
      })
      .from(attachments)
      .innerJoin(emails, eq(attachments.emailId, emails.id))
      .where(and(eq(attachments.id, attachmentId), eq(emails.inboxId, inbox.id)))
      .limit(1);

    const att = rows[0];
    if (!att) {
      return c.json({ success: false, error: 'Attachment not found' }, 404);
    }

    try {
      const nodeStream = await storage.getReadStream(att.storagePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      const safeName = sanitizeDownloadFilename(att.originalFilename);

      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${safeName}"`,
          'Content-Length': String(att.fileSize),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
        },
      });
    } catch {
      return c.json({ success: false, error: 'Attachment file unavailable' }, 404);
    }
  });

  return router;
}

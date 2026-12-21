import { and, eq, lte, or } from 'drizzle-orm';
import { db } from '../../database/index.js';
import { attachments, emails, inboxes } from '../../database/schema.js';
import type { StorageProvider } from '../storage/index.js';

export interface CleanupResult {
  startedAt: string;
  finishedAt: string;
  inboxesDeleted: number;
  emailsDeleted: number;
  attachmentsDeleted: number;
  filesDeleted: number;
  errors: number;
}

/**
 * Safely deletes expired or deleted inboxes, their DB records, raw .eml files,
 * and attachment files in small batches. Active non-expired inboxes are never touched.
 */
export async function runCleanup(
  storage: StorageProvider,
  options?: { now?: Date; batchSize?: number }
): Promise<CleanupResult> {
  const startedAt = new Date();
  const now = options?.now ?? startedAt;
  const batchSize = options?.batchSize ?? 100;

  let inboxesDeleted = 0;
  let emailsDeleted = 0;
  let attachmentsDeleted = 0;
  let filesDeleted = 0;
  let errors = 0;

  const expiredInboxes = await db
    .select({ id: inboxes.id })
    .from(inboxes)
    .where(
      or(
        lte(inboxes.expiresAt, now),
        eq(inboxes.status, 'expired'),
        eq(inboxes.status, 'deleted')
      )
    )
    .limit(batchSize);

  for (const inbox of expiredInboxes) {
    try {
      const inboxEmails = await db
        .select({ id: emails.id, rawStoragePath: emails.rawStoragePath })
        .from(emails)
        .where(eq(emails.inboxId, inbox.id));

      for (const em of inboxEmails) {
        const emailAtts = await db
          .select({ id: attachments.id, storagePath: attachments.storagePath })
          .from(attachments)
          .where(eq(attachments.emailId, em.id));

        for (const att of emailAtts) {
          try {
            await storage.delete(att.storagePath);
            filesDeleted += 1;
          } catch {
            errors += 1;
          }
          attachmentsDeleted += 1;
        }

        try {
          await storage.delete(em.rawStoragePath);
          filesDeleted += 1;
        } catch {
          errors += 1;
        }
        emailsDeleted += 1;
      }

      // Cascade deletes emails and attachments rows in SQLite
      await db.delete(inboxes).where(and(eq(inboxes.id, inbox.id)));
      inboxesDeleted += 1;
    } catch {
      errors += 1;
    }
  }

  return {
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    inboxesDeleted,
    emailsDeleted,
    attachmentsDeleted,
    filesDeleted,
    errors,
  };
}

export function startCleanupScheduler(
  storage: StorageProvider,
  intervalMinutes: number
): () => void {
  let running = false;
  const intervalMs = Math.max(1, intervalMinutes) * 60 * 1000;

  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const res = await runCleanup(storage);
      if (res.inboxesDeleted > 0 || res.errors > 0) {
        console.log(
          `[cleanup] inboxes=${res.inboxesDeleted} emails=${res.emailsDeleted} files=${res.filesDeleted} errors=${res.errors}`
        );
      }
    } catch (err) {
      console.error('[cleanup] failed:', err instanceof Error ? err.message : 'Unknown error');
    } finally {
      running = false;
    }
  }, intervalMs);

  timer.unref();
  return () => clearInterval(timer);
}

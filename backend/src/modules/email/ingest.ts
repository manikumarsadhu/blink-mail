import crypto from 'node:crypto';
import { and, count, eq, sql } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { db } from '../../database/index.js';
import { attachments, blockedSenders, customDomains, emails, inboxes } from '../../database/schema.js';
import {
  generatePublicAccessToken,
  hashAccessToken,
  resolveCanonicalRecipient,
} from '../../utils/crypto.js';
import type { StorageProvider } from '../storage/index.js';
import { emitNewEmail } from './events.js';
import { parseRawMimeEmail } from './parser.js';

export interface IngestResult {
  status: 'accepted' | 'rejected';
  httpStatus: 201 | 403 | 404 | 410 | 429;
  reason?: string;
  emailId?: string;
}

function datePartition(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}/${month}`;
}

export async function ingestIncomingEmail(params: {
  envelopeFrom: string;
  envelopeTo: string;
  rawBuffer: Buffer;
  storage: StorageProvider;
}): Promise<IngestResult> {
  const recipient = params.envelopeTo.toLowerCase().trim();
  const canonicalRecipient = resolveCanonicalRecipient(recipient);
  const envelopeSender = params.envelopeFrom.toLowerCase().trim();

  // Check if envelope sender is blocked
  const blockedEnvelope = await db
    .select({ id: blockedSenders.id })
    .from(blockedSenders)
    .where(eq(blockedSenders.senderEmail, envelopeSender))
    .limit(1);
  if (blockedEnvelope.length > 0) {
    return { status: 'rejected', httpStatus: 403, reason: 'Sender is blocked' };
  }

  // Look up active inbox (resolving +tag subaddressing), or auto-create a public inbox
  const inboxRows = await db
    .select()
    .from(inboxes)
    .where(eq(inboxes.emailAddress, canonicalRecipient))
    .limit(1);
  let inbox = inboxRows[0];

  if (!inbox) {
    const atIdx = canonicalRecipient.lastIndexOf('@');
    const recipientDomain = atIdx > 0 ? canonicalRecipient.slice(atIdx + 1).toLowerCase() : '';
    if (recipientDomain) {
      const privateDomain = await db
        .select({ id: customDomains.id })
        .from(customDomains)
        .where(
          and(
            eq(customDomains.domain, recipientDomain),
            eq(customDomains.status, 'verified'),
            eq(customDomains.isPrivate, true)
          )
        )
        .limit(1);
      if (privateDomain.length > 0) {
        return {
          status: 'rejected',
          httpStatus: 404,
          reason: 'Inbox does not exist on private domain',
        };
      }
    }

    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + env.INBOX_LIFETIME_HOURS * 3600 * 1000);
    const publicToken = generatePublicAccessToken(canonicalRecipient);
    const newInbox = {
      id: crypto.randomUUID(),
      emailAddress: canonicalRecipient,
      accessTokenHash: hashAccessToken(publicToken),
      isPrivate: false,
      createdAt,
      expiresAt,
      status: 'active' as const,
    };
    await db.insert(inboxes).values(newInbox);
    inbox = newInbox;
  } else if (inbox.status !== 'active' || inbox.expiresAt.getTime() <= Date.now()) {
    return { status: 'rejected', httpStatus: 410, reason: 'Recipient inbox has expired' };
  }

  const [emailCountRow] = await db
    .select({ value: count() })
    .from(emails)
    .where(eq(emails.inboxId, inbox.id));
  if (Number(emailCountRow?.value ?? 0) >= env.MAX_EMAILS_PER_INBOX) {
    return { status: 'rejected', httpStatus: 429, reason: 'Inbox message limit reached' };
  }

  const [attBytesRow] = await db
    .select({ total: sql<number>`coalesce(sum(${attachments.fileSize}), 0)` })
    .from(attachments)
    .innerJoin(emails, eq(attachments.emailId, emails.id))
    .where(eq(emails.inboxId, inbox.id));
  const usedBytes = Number(attBytesRow?.total ?? 0);
  if (usedBytes + params.rawBuffer.byteLength > env.MAX_INBOX_STORAGE_BYTES) {
    return { status: 'rejected', httpStatus: 429, reason: 'Inbox storage limit reached' };
  }

  const parsed = await parseRawMimeEmail(params.rawBuffer, envelopeSender);

  // Also check parsed From header against blocked_senders
  if (parsed.senderEmail && parsed.senderEmail !== envelopeSender) {
    const blockedHeader = await db
      .select({ id: blockedSenders.id })
      .from(blockedSenders)
      .where(eq(blockedSenders.senderEmail, parsed.senderEmail))
      .limit(1);
    if (blockedHeader.length > 0) {
      return { status: 'rejected', httpStatus: 403, reason: 'Sender is blocked' };
    }
  }

  const now = new Date();
  const partition = datePartition(now);
  const emailId = crypto.randomUUID();
  const rawStoragePath = `emails/${partition}/${emailId}.eml`;

  await params.storage.put(rawStoragePath, params.rawBuffer);

  const storedAttachments: Array<{
    id: string;
    originalFilename: string;
    storedFilename: string;
    mimeType: string;
    fileSize: number;
    storagePath: string;
  }> = [];

  try {
    for (const att of parsed.attachments) {
      if (att.content.byteLength > env.MAX_ATTACHMENT_SIZE_BYTES) {
        continue; // Skip oversized individual attachment without failing the message
      }
      const attId = crypto.randomUUID();
      const storedFilename = `${attId}.bin`;
      const storagePath = `attachments/${partition}/${storedFilename}`;
      await params.storage.put(storagePath, att.content);

      storedAttachments.push({
        id: attId,
        originalFilename: att.originalFilename,
        storedFilename,
        mimeType: att.mimeType,
        fileSize: att.content.byteLength,
        storagePath,
      });
    }

    db.transaction((tx) => {
      tx.insert(emails)
        .values({
          id: emailId,
          inboxId: inbox.id,
          messageId: parsed.messageId,
          senderName: parsed.senderName,
          senderEmail: parsed.senderEmail,
          recipientEmail: recipient,
          subject: parsed.subject,
          textBody: parsed.textBody,
          htmlBody: parsed.htmlBody,
          rawStoragePath,
          receivedAt: parsed.receivedAt,
          isRead: false,
          createdAt: now,
        })
        .run();

      for (const att of storedAttachments) {
        tx.insert(attachments)
          .values({
            id: att.id,
            emailId,
            originalFilename: att.originalFilename,
            storedFilename: att.storedFilename,
            mimeType: att.mimeType,
            fileSize: att.fileSize,
            storagePath: att.storagePath,
            createdAt: now,
          })
          .run();
      }
    });
  } catch (err) {
    // Roll back written disk files if DB transaction fails
    await params.storage.delete(rawStoragePath).catch(() => null);
    for (const att of storedAttachments) {
      await params.storage.delete(att.storagePath).catch(() => null);
    }
    throw err;
  }

  emitNewEmail(inbox.id, emailId);

  return { status: 'accepted', httpStatus: 201, emailId };
}

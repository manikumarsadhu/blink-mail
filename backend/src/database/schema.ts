import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const inboxes = sqliteTable(
  'inboxes',
  {
    id: text('id').primaryKey(),
    emailAddress: text('email_address').notNull(),
    accessTokenHash: text('access_token_hash').notNull(),
    isPrivate: integer('is_private', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    status: text('status', { enum: ['active', 'expired', 'deleted'] })
      .notNull()
      .default('active'),
  },
  (table) => [
    uniqueIndex('inboxes_email_address_uidx').on(table.emailAddress),
    index('inboxes_expires_at_idx').on(table.expiresAt),
    index('inboxes_status_idx').on(table.status),
  ]
);

export const emails = sqliteTable(
  'emails',
  {
    id: text('id').primaryKey(),
    inboxId: text('inbox_id')
      .notNull()
      .references(() => inboxes.id, { onDelete: 'cascade' }),
    messageId: text('message_id'),
    senderName: text('sender_name').notNull().default(''),
    senderEmail: text('sender_email').notNull(),
    recipientEmail: text('recipient_email').notNull(),
    subject: text('subject').notNull().default('(No Subject)'),
    textBody: text('text_body'),
    htmlBody: text('html_body'),
    rawStoragePath: text('raw_storage_path').notNull(),
    receivedAt: integer('received_at', { mode: 'timestamp_ms' }).notNull(),
    isRead: integer('is_read', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('emails_inbox_id_received_at_idx').on(table.inboxId, table.receivedAt),
  ]
);

export const attachments = sqliteTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    emailId: text('email_id')
      .notNull()
      .references(() => emails.id, { onDelete: 'cascade' }),
    originalFilename: text('original_filename').notNull(),
    storedFilename: text('stored_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    storagePath: text('storage_path').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('attachments_email_id_idx').on(table.emailId)]
);

export const blockedSenders = sqliteTable(
  'blocked_senders',
  {
    id: text('id').primaryKey(),
    senderEmail: text('sender_email').notNull(),
    reason: text('reason').notNull().default(''),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [uniqueIndex('blocked_senders_email_uidx').on(table.senderEmail)]
);

export const adminSettings = sqliteTable(
  'admin_settings',
  {
    id: text('id').primaryKey(),
    settingKey: text('setting_key').notNull(),
    settingValue: text('setting_value').notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [uniqueIndex('admin_settings_key_uidx').on(table.settingKey)]
);

export const contactMessages = sqliteTable(
  'contact_messages',
  {
    id: text('id').primaryKey(),
    topic: text('topic', { enum: ['suggestion', 'bug', 'abuse', 'general'] }).notNull(),
    message: text('message').notNull(),
    replyEmail: text('reply_email'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('contact_messages_created_at_idx').on(table.createdAt)]
);

export const customDomains = sqliteTable(
  'custom_domains',
  {
    id: text('id').primaryKey(),
    domain: text('domain').notNull(),
    ownerTokenHash: text('owner_token_hash').notNull(),
    verificationToken: text('verification_token').notNull(),
    status: text('status', { enum: ['pending', 'verified'] })
      .notNull()
      .default('pending'),
    isPrivate: integer('is_private', { mode: 'boolean' }).notNull().default(true),
    verifiedAt: integer('verified_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('custom_domains_domain_uidx').on(table.domain),
    index('custom_domains_owner_idx').on(table.ownerTokenHash),
    index('custom_domains_status_idx').on(table.status),
  ]
);

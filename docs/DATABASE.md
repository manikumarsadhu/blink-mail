# BlinkMail Database Design

**Engine:** SQLite (`better-sqlite3`, WAL mode, `foreign_keys = ON`, `busy_timeout = 5000`)  
**ORM:** Drizzle ORM (`backend/src/database/schema.ts`, migrations in `backend/drizzle/`)

---

## Tables

1. **`inboxes`**
   - `id` (TEXT PK), `email_address` (TEXT UNIQUE), `access_token_hash` (TEXT), `created_at` (INT ms), `expires_at` (INT ms), `status` (`active` | `expired` | `deleted`).
   - Indexes: `inboxes_email_address_uidx`, `inboxes_expires_at_idx`, `inboxes_status_idx`.
2. **`emails`**
   - `id` (TEXT PK), `inbox_id` (TEXT FK -> `inboxes.id` ON DELETE CASCADE), `message_id`, `sender_name`, `sender_email`, `recipient_email`, `subject`, `text_body`, `html_body`, `raw_storage_path`, `received_at`, `is_read`, `created_at`.
   - Indexes: `emails_inbox_id_received_at_idx`.
3. **`attachments`**
   - `id` (TEXT PK), `email_id` (TEXT FK -> `emails.id` ON DELETE CASCADE), `original_filename`, `stored_filename`, `mime_type`, `file_size`, `storage_path`, `created_at`.
   - Indexes: `attachments_email_id_idx`.
4. **`blocked_senders`**
   - `id` (TEXT PK), `sender_email` (TEXT UNIQUE), `reason`, `created_at`.
5. **`admin_settings`**
   - `id` (TEXT PK), `setting_key` (TEXT UNIQUE), `setting_value`, `updated_at`.

---

## Migrations & Scaling Path

- Generate migrations: `npm --workspace=backend run db:generate`
- Apply migrations: `npm --workspace=backend run db:migrate` (also runs automatically on server startup).
- **Scaling SQLite → PostgreSQL:** Drizzle schema types and queries map cleanly to `drizzle-orm/pg-core`; swap `LocalDiskStorageProvider` for Cloudflare R2/S3 and move rate-limiting/replay caches to Redis when scaling beyond a single VM.

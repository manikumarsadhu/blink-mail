#!/usr/bin/env bash
set -euo pipefail

# BlinkMail Backup Script (SQLite online backup + storage archive + integrity check)
DATABASE_PATH="${DATABASE_PATH:-/var/lib/blinkmail/blinkmail.db}"
STORAGE_PATH="${BLINKMAIL_STORAGE_PATH:-/var/lib/blinkmail/storage}"
BACKUP_DIR="${BACKUP_DIR:-/var/lib/blinkmail/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DB_BACKUP="${BACKUP_DIR}/blinkmail-${TIMESTAMP}.db"
STORAGE_ARCHIVE="${BACKUP_DIR}/storage-${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"
chmod 750 "${BACKUP_DIR}"

echo "[backup] Starting online SQLite backup..."
sqlite3 "${DATABASE_PATH}" ".backup '${DB_BACKUP}'"

echo "[backup] Verifying SQLite backup integrity..."
INTEGRITY="$(sqlite3 "${DB_BACKUP}" "PRAGMA integrity_check;")"
if [[ "${INTEGRITY}" != "ok" ]]; then
  echo "[backup] ERROR: Integrity check failed (${INTEGRITY})" >&2
  rm -f "${DB_BACKUP}"
  exit 1
fi
gzip -f "${DB_BACKUP}"

if [[ -d "${STORAGE_PATH}" ]]; then
  echo "[backup] Archiving storage directory..."
  tar -czf "${STORAGE_ARCHIVE}" -C "$(dirname "${STORAGE_PATH}")" "$(basename "${STORAGE_PATH}")"
fi

echo "[backup] Pruning local backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -type f \( -name "blinkmail-*.db.gz" -o -name "storage-*.tar.gz" \) -mtime "+${RETENTION_DAYS}" -delete

# Optional off-VM sync (uncomment when rclone + Cloudflare R2 / B2 remote is configured):
# rclone sync "${BACKUP_DIR}" "r2:blinkmail-backups" --transfers=4

echo "[backup] Completed successfully at ${TIMESTAMP}"

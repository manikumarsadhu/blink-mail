#!/usr/bin/env bash
set -euo pipefail

# BlinkMail Restore Script
# Usage: ./restore.sh <path-to-blinkmail-TIMESTAMP.db.gz> [path-to-storage-TIMESTAMP.tar.gz]

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <db-backup.db.gz> [storage-backup.tar.gz]" >&2
  exit 1
fi

DB_BACKUP_GZ="$1"
STORAGE_ARCHIVE="${2:-}"
DATABASE_PATH="${DATABASE_PATH:-/var/lib/blinkmail/blinkmail.db}"
STORAGE_PATH="${BLINKMAIL_STORAGE_PATH:-/var/lib/blinkmail/storage}"
SERVICE_NAME="${SERVICE_NAME:-blinkmail-backend}"

if [[ ! -f "${DB_BACKUP_GZ}" ]]; then
  echo "[restore] ERROR: Database backup not found: ${DB_BACKUP_GZ}" >&2
  exit 1
fi

TMP_DB="$(mktemp /tmp/blinkmail-restore-XXXXXX.db)"
trap 'rm -f "${TMP_DB}"' EXIT

echo "[restore] Decompressing and verifying SQLite backup..."
gunzip -c "${DB_BACKUP_GZ}" > "${TMP_DB}"
INTEGRITY="$(sqlite3 "${TMP_DB}" "PRAGMA integrity_check;")"
if [[ "${INTEGRITY}" != "ok" ]]; then
  echo "[restore] ERROR: Backup failed integrity check (${INTEGRITY})" >&2
  exit 1
fi

echo "[restore] Stopping ${SERVICE_NAME}..."
sudo systemctl stop "${SERVICE_NAME}" || true

echo "[restore] Restoring SQLite database to ${DATABASE_PATH}..."
rm -f "${DATABASE_PATH}-wal" "${DATABASE_PATH}-shm"
cp "${TMP_DB}" "${DATABASE_PATH}"
chown blinkmail:blinkmail "${DATABASE_PATH}"
chmod 640 "${DATABASE_PATH}"

if [[ -n "${STORAGE_ARCHIVE}" && -f "${STORAGE_ARCHIVE}" ]]; then
  echo "[restore] Restoring storage archive to ${STORAGE_PATH}..."
  mkdir -p "$(dirname "${STORAGE_PATH}")"
  tar -xzf "${STORAGE_ARCHIVE}" -C "$(dirname "${STORAGE_PATH}")"
  chown -R blinkmail:blinkmail "${STORAGE_PATH}"
fi

echo "[restore] Starting ${SERVICE_NAME}..."
sudo systemctl start "${SERVICE_NAME}"
echo "[restore] Restore complete."

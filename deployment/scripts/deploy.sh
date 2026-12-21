#!/usr/bin/env bash
set -euo pipefail

# BlinkMail Production Deployment Script
APP_DIR="${APP_DIR:-/opt/blinkmail}"

cd "${APP_DIR}"

echo "[deploy] Pulling latest code..."
git pull --ff-only

echo "[deploy] Installing dependencies..."
HOME=/tmp npm ci --cache /tmp/.npm

echo "[deploy] Building shared, backend, and frontend..."
HOME=/tmp npm run build

echo "[deploy] Running database migrations..."
HOME=/tmp "${APP_DIR}/deployment/scripts/migrate.sh"

echo "[deploy] Updating Caddyfile & systemd units..."
sudo cp "${APP_DIR}/deployment/caddy/Caddyfile" /etc/caddy/Caddyfile
sudo cp "${APP_DIR}/deployment/systemd/blinkmail-backend.service" /etc/systemd/system/
sudo cp "${APP_DIR}/deployment/systemd/blinkmail-cleanup.service" /etc/systemd/system/
sudo cp "${APP_DIR}/deployment/systemd/blinkmail-cleanup.timer" /etc/systemd/system/

sudo systemctl daemon-reload
sudo systemctl enable --now blinkmail-backend.service
sudo systemctl enable --now blinkmail-cleanup.timer
sudo systemctl restart blinkmail-backend.service
sudo systemctl reload caddy

echo "[deploy] Checking backend health..."
sleep 2
curl -fsS http://127.0.0.1:3000/api/health
echo ""
echo "[deploy] Deployment complete."

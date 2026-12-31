#!/usr/bin/env bash
set -euo pipefail

# Initial Ubuntu LTS VM Setup for BlinkMail (Google Cloud e2-micro)
# Run as root or with sudo.

echo "[setup] Updating packages..."
apt-get update -y
apt-get install -y curl git sqlite3 ufw build-essential debian-keyring debian-archive-keyring apt-transport-https

# Install Node.js LTS (22.x)
if ! command -v node >/dev/null 2>&1; then
  echo "[setup] Installing Node.js LTS..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# Install Caddy
if ! command -v caddy >/dev/null 2>&1; then
  echo "[setup] Installing Caddy..."
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

# Add 2 GB swap file for e2-micro (1 GB RAM safety buffer)
if [[ ! -f /swapfile ]]; then
  echo "[setup] Creating 2 GB swap file..."
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Create least-privilege system user and directories
if ! id -u blinkmail >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin blinkmail
fi

mkdir -p /opt/blinkmail /var/lib/blinkmail/storage /var/lib/blinkmail/backups /etc/blinkmail
chown -R blinkmail:blinkmail /opt/blinkmail /var/lib/blinkmail /etc/blinkmail
chmod 750 /var/lib/blinkmail /etc/blinkmail

# Configure UFW firewall (SSH, SMTP, HTTP, HTTPS; port 3000 stays localhost-only)
echo "[setup] Configuring UFW firewall..."
ufw allow OpenSSH
ufw allow 25/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "[setup] VM setup complete. Next: clone repo into /opt/blinkmail, configure /etc/blinkmail/backend.env, and run deploy.sh."

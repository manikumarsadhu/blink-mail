# BlinkMail Deployment Guide (Google Cloud + Cloudflare)

## 1. Provision Google Cloud VM
1. Create a Compute Engine VM in an Always Free US region (`us-west1`, `us-central1`, or `us-east1`).
2. Machine type: **`e2-micro`** (0.25–2 vCPU shared, 1 GB RAM).
3. Boot disk: **Ubuntu 24.04 LTS**, **Standard persistent disk (`pd-standard`)**, up to **30 GB** (do not select `pd-balanced` or `pd-ssd` if targeting Free Tier).
4. Allow HTTP (`80`) and HTTPS (`443`) in GCP VPC firewall rules.

## 2. Initial VM Setup
SSH into the VM and run:
```bash
sudo bash deployment/scripts/setup-vm.sh
```
Clone the repository into `/opt/blinkmail`:
```bash
sudo git clone https://github.com/<your-user>/blink-mail.git /opt/blinkmail
sudo chown -R blinkmail:blinkmail /opt/blinkmail
```

## 3. Configure Secrets & Environment
1. Copy `deployment/systemd/backend.env.example` to `/etc/blinkmail/backend.env`.
2. Generate strong secrets:
   ```bash
   openssl rand -hex 32
   ```
3. Set `EMAIL_DOMAIN`, `ALLOWED_DOMAINS`, `FRONTEND_ORIGIN`, `INTERNAL_HMAC_SECRET`, `TOKEN_PEPPER`, and `ADMIN_TOKEN`.
4. Restrict permissions:
   ```bash
   sudo chown blinkmail:blinkmail /etc/blinkmail/backend.env
   sudo chmod 600 /etc/blinkmail/backend.env
   ```

## 4. Deploy Application & Services
Update `deployment/caddy/Caddyfile` with your domain, then run:
```bash
sudo -u blinkmail bash /opt/blinkmail/deployment/scripts/deploy.sh
```
Verify services:
```bash
sudo systemctl status blinkmail-backend
sudo systemctl list-timers blinkmail-cleanup.timer
sudo systemctl status caddy
```

## 5. Manual Cloudflare DNS & Email Routing Setup
1. **DNS Records (Cloudflare):**
   - `A` / `AAAA` record for `@` (`blinkmail.com`) -> VM IP (Proxied / Orange Cloud).
   - `A` / `AAAA` record for `api` (`api.blinkmail.com`) -> VM IP (Proxied / Orange Cloud).
   - Ensure SSL/TLS mode is **Full (strict)** once Caddy obtains Let's Encrypt certificates (or use DNS-01 / Full while behind Cloudflare proxy).
2. **Cloudflare Email Routing:**
   - Enable Email Routing on your domain in the Cloudflare Dashboard (adds required `MX` and `TXT` SPF records).
   - Deploy the Worker:
     ```bash
     cd email-worker
     # Update ALLOWED_DOMAIN & BACKEND_RECEIVE_URL in wrangler.toml first
     npx wrangler secret put INTERNAL_HMAC_SECRET
     npx wrangler deploy
     ```
   - In **Email Routing -> Routing rules -> Catch-all address**, set Action to **Send to a Worker** -> `blinkmail-email-worker` and enable it.

## 6. Automated Backups
Add a root cron job (`sudo crontab -e`) to run daily at 03:00 UTC:
```cron
0 3 * * * /opt/blinkmail/deployment/backup/backup.sh >> /var/log/blinkmail-backup.log 2>&1
```
Configure `rclone` (e.g., to Cloudflare R2 10 GB free tier) for off-VM backups.

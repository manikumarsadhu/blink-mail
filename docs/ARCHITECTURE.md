# BlinkMail — Phase 1 Architecture & Feasibility Plan

> **Status:** Phase 1 Complete (Architecture & Feasibility)  
> **Tagline:** Email. Instantly. Privately.

---

## 1. Feasibility Summary

### 1.1 Cloudflare Email Routing & Email Workers
- **Dynamic / Arbitrary Local Parts:** **Supported.** A single **Catch-all** rule in Cloudflare Email Routing routes all unmatched `*@<EMAIL_DOMAIN>` addresses to a Cloudflare Email Worker. Explicit named rules (e.g., `admin@`, `abuse@`, `postmaster@`, `support@`, `hello@`) take precedence over the catch-all rule.
- **Original Recipient Identification:** **Supported.** The Worker receives a `ForwardableEmailMessage` object where `message.to` provides the SMTP envelope recipient (`RCPT TO`) and `message.from` provides the envelope sender.
- **Size & Execution Limits:**
  - **Edge Inbound Limit:** **25 MiB** total message size (including headers and attachments). Messages above 25 MiB are rejected by Cloudflare at the SMTP edge.
  - **Worker Free Plan Limits:** **128 MB** memory per isolate, **10 ms** CPU time per invocation, **100,000 requests/day**, **50 subrequests/invocation**.
  - **Streaming & Payload Transfer Design:** Because `message.raw` is a single-use `ReadableStream`, the Worker should enforce a configurable max size (default **15 MiB**, safely under the 25 MiB edge cap and 128 MB isolate RAM), read `message.raw` once into an `ArrayBuffer`, compute a `SHA-256` digest + `HMAC-SHA256` signature using WebCrypto (native, minimal CPU), and `POST` the raw binary `message/rfc822` payload directly to `POST /api/internal/email/receive` with metadata headers (`X-BlinkMail-To`, `X-BlinkMail-From`, `X-BlinkMail-Timestamp`, `X-BlinkMail-Request-Id`, `X-BlinkMail-Signature`). Binary transfer avoids base64/JSON overhead (+33% size and CPU).
  - **Failure & Retry Handling:** If the backend is unreachable or returns `5xx`, the Worker performs 1–2 short retries; if delivery still fails, it calls `message.setReject("Temporary delivery error")` so the sending MTA queues a standard SMTP retry rather than silently dropping the message.
- **Acceptable Use Policy (AUP) & Deliverability Risks:**
  - Operating a public disposable email service carries **abuse/spam risk** under Cloudflare's Self-Serve AUP and **third-party blocklist risk** (verification services frequently flag shared Cloudflare MX domains as disposable).
  - **Mitigations:** Receive-only (no outbound sending), strict rate limiting, `blocked_senders` table, reserved administrative addresses, short default TTL (24h), and a configurable `EMAIL_DOMAIN` design so domains can be changed without code edits.

### 1.2 Google Cloud Compute Engine (`e2-micro` Always Free)
- **Compute:** 1 non-preemptible `e2-micro` (shared vCPU, **1 GB RAM**) in `us-west1`, `us-central1`, or `us-east1`.
- **Disk:** Up to **30 GB-months** of **Standard Persistent Disk (`pd-standard`)** is free. (`pd-balanced` and `pd-ssd` incur charges.)
- **Network Egress:** **1 GB/month** free from North America to all regions (excluding China and Australia). Putting Cloudflare proxy in front of static assets and API responses minimizes VM egress, though heavy attachment downloads could exceed 1 GB/month.
- **Important ₹0 Caveat (External IPv4):** Google Cloud's Always Free tier does **not** include an external IPv4 address (which incurs a small hourly fee). Staying at ₹0 requires either GCP Free Trial credits or an **IPv6-only origin** behind Cloudflare's proxy.
- **1 GB RAM Tuning:** The Svelte 5 frontend will be built as static assets and served directly by **Caddy** (zero Node.js SSR overhead). Node.js backend memory will be bounded (`--max-old-space-size=512`) with a 1–2 GB swap file on the 30 GB disk as a safety buffer.

---

## 2. System Architecture

```text
Internet
   │
   ├──► Cloudflare DNS / Proxy (HTTPS)
   │       │
   │       ├──► Caddy (GCP e2-micro)
   │       │       ├──► Static Frontend (Svelte 5 + Tailwind)
   │       │       └──► Hono Backend (Node.js LTS, localhost:3000)
   │       │               ├──► SQLite (Drizzle ORM, WAL mode)
   │       │               └──► Storage Abstraction (/var/lib/blinkmail/...)
   │       │
   └──► Cloudflare Email Routing (MX)
           └──► Catch-All Email Worker
                   └──► Authenticated HTTPS POST (HMAC-SHA256 + Replay Guard)
                           └──► POST /api/internal/email/receive
```

### Core Design Decisions
1. **Static Frontend + API Backend Separation:** Caddy serves the compiled Svelte 5 SPA and reverse-proxies `/api/*` to Hono, keeping memory usage low and security headers centralized.
2. **Inbox Authorization:** Creating an inbox returns an email address and a separate high-entropy `access_token`. The backend stores only `SHA-256(access_token)` (`access_token_hash`). Public inbox names never grant access on their own.
3. **Storage Abstraction:** Raw `.eml` files and attachments are stored outside the web root under `BLINKMAIL_STORAGE_PATH` (`/var/lib/blinkmail/emails/YYYY/MM/` and `attachments/YYYY/MM/`) with randomized UUID filenames and strict path-traversal guards, behind a `StorageProvider` interface so local disk can later be swapped for Cloudflare R2.
4. **MIME & HTML Safety:** `postal-mime` (or `mailparser`) parses raw MIME on the backend. HTML emails are sanitized server-side/client-side (stripping scripts, event handlers, iframes, and blocking remote image auto-loading by default). Attachments are served with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
5. **Cleanup & Reliability:** A scheduled cleanup job (Node.js timer or `systemd` timer) deletes expired inboxes (`expires_at < now`), associated DB rows, raw `.eml` files, and attachment files in safe batches without blocking API requests.

---

## 3. Security & Cost Risks

| Category | Risk | Mitigation |
| :--- | :--- | :--- |
| **Security** | Unauthorized inbox access | High-entropy access token; store only hash; constant-time comparison |
| **Security** | Spoofed internal email delivery | HMAC-SHA256 signature + timestamp window (±5 min) + request ID replay cache |
| **Security** | XSS / Clickjacking via HTML emails | Strict HTML sanitization, CSP, sandboxed rendering, remote images blocked by default |
| **Security** | Path traversal / malicious attachments | Random internal filenames, `path.resolve` containment check, `nosniff` + `attachment` disposition |
| **Cost** | External IPv4 billing on GCP | Documented in `COSTS.md`; IPv6-only origin option or GCP Free Trial |
| **Cost** | Egress > 1 GB/month | Cloudflare caching for static assets; max email/attachment size caps |
| **Cost** | Disk exhaustion on 30 GB VM | Disk usage monitoring, attachment size caps, 24h TTL auto-cleanup |

---

## 4. Missing Credentials & Manual Prerequisites

Before production deployment (Phase 5 & Phase 7), the following must be provided/configured manually:
1. **Domain Name:** Confirmed domain managed on Cloudflare DNS (`EMAIL_DOMAIN`).
2. **Cloudflare Account:** Zone with Email Routing enabled and Workers deployment (`wrangler login` or API token).
3. **Google Cloud Account:** Billing-enabled GCP account with an `e2-micro` VM (`pd-standard` 30 GB) in `us-west1`, `us-central1`, or `us-east1` and SSH access.
4. **Runtime Secrets:** `INTERNAL_HMAC_SECRET`, `ADMIN_PASSWORD_HASH` / `ADMIN_TOKEN`, and `TOKEN_PEPPER`.

---

## 5. Phased Implementation Checklist

- [x] **Phase 1 — Architecture & Feasibility:** Workspace inspection, Cloudflare Email Routing & Workers verification, GCP Always Free analysis, architecture & risk plan.
- [ ] **Phase 2 — Project Initialization:** Monorepo structure (`frontend/`, `backend/`, `email-worker/`, `shared/`, `deployment/`, `docs/`), TypeScript strict mode, Tailwind CSS, Drizzle + SQLite, `.env.example`, Git init.
- [ ] **Phase 3 — Frontend:** Home page, inbox list, email detail view (sanitized HTML/text + attachments), privacy/FAQ/contact pages, responsive UI.
- [ ] **Phase 4 — Backend:** Drizzle schema & migrations, inbox generation & token hashing, public/internal/admin APIs, rate limiting, security headers, validation.
- [ ] **Phase 5 — Email Infrastructure:** Cloudflare Email Worker, HMAC-signed `POST /api/internal/email/receive`, MIME parser, storage abstraction, integration tests.
- [ ] **Phase 6 — Cleanup & Reliability:** Expiration cleanup service, backup/restore scripts, disk monitoring, structured logging.
- [ ] **Phase 7 — Deployment:** Caddyfile, `systemd` service & cleanup timer, firewall/permissions, manual DNS & SSL guide.
- [ ] **Phase 8 — Final Verification:** End-to-end tests, security checks, mobile responsiveness, cost & cleanup verification.

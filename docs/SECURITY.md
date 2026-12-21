# BlinkMail Security Architecture

## 1. Inbox Authentication & Privacy
- **High-Entropy Tokens:** Each inbox issues a 256-bit `base64url` access token (`crypto.randomBytes(32)`).
- **Hashed Storage:** Only `HMAC-SHA256(TOKEN_PEPPER, token)` is stored in SQLite. Public email addresses alone never grant read access.
- **Constant-Time Verification:** All token, admin, and HMAC comparisons use `crypto.timingSafeEqual`.
- **No Sensitive Logging:** Request logs record only method, path, status, and latency—never tokens, email bodies, or subjects.

## 2. Internal Email Delivery (`POST /api/internal/email/receive`)
- **HMAC-SHA256 Signature:** Worker signs `timestamp.requestId.sender.recipient.bodySha256` with `INTERNAL_HMAC_SECRET`.
- **Replay Protection:** Requests outside a `±300s` window or reusing a `X-BlinkMail-Request-Id` are rejected (`401` / `409`).
- **Body Integrity & Size Caps:** Payload `SHA-256` is verified against `X-BlinkMail-Body-Sha256`, and `MAX_EMAIL_SIZE_BYTES` (default 15 MiB) is enforced at both Worker and backend.

## 3. Untrusted Email & Attachment Handling
- **Defense-in-Depth HTML Sanitization:**
  - Backend sanitizes HTML on ingest via `sanitize-html` (stripping `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`).
  - Frontend re-sanitizes with `DOMPurify`, strips `javascript:` links, adds `rel="noopener noreferrer nofollow"`, **blocks remote images by default**, and renders inside `<iframe sandbox="allow-popups allow-popups-to-escape-sandbox">` (no `allow-scripts`, no `allow-same-origin`).
- **Safe Attachment Downloads:**
  - Files are stored outside the web root with randomized UUID filenames (`*.bin`) and `path.resolve` traversal containment.
  - Downloads stream with `Content-Type: application/octet-stream`, `Content-Disposition: attachment`, and `X-Content-Type-Options: nosniff`.

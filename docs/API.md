# BlinkMail API Reference

All endpoints return consistent JSON envelopes:
```json
{
  "success": true,
  "data": {},
  "message": "Optional status message"
}
```
Error responses return `{ "success": false, "error": "Reason" }` with an appropriate HTTP status code (`400`, `401`, `403`, `404`, `409`, `410`, `413`, `429`, `500`).

---

## Public Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | None | Health check (`status`, `domain`, `timestamp`). |
| `POST` | `/api/inboxes` | None | Generate a new temporary inbox and high-entropy `accessToken`. |
| `GET` | `/api/inboxes/me` | `X-Inbox-Token` | Get current inbox address, timestamps, and status. |
| `DELETE` | `/api/inboxes/me` | `X-Inbox-Token` | Delete current inbox and all associated files. |
| `GET` | `/api/inboxes/me/emails?page=1&limit=50` | `X-Inbox-Token` | Paginated list of emails in the inbox. |
| `GET` | `/api/inboxes/me/emails/:emailId` | `X-Inbox-Token` | Full email detail including attachments metadata. |
| `PATCH` | `/api/inboxes/me/emails/:emailId/read` | `X-Inbox-Token` | Mark an email as read. |
| `DELETE` | `/api/inboxes/me/emails/:emailId` | `X-Inbox-Token` | Delete an email and its stored files. |
| `GET` | `/api/inboxes/me/attachments/:attachmentId` | `X-Inbox-Token` | Stream attachment file with `Content-Disposition: attachment` and `nosniff`. |

---

## Internal Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/internal/email/receive` | HMAC-SHA256 + Replay Guard | Receives raw `message/rfc822` payload from Cloudflare Email Worker. |

Required headers: `X-BlinkMail-From`, `X-BlinkMail-To`, `X-BlinkMail-Timestamp`, `X-BlinkMail-Request-Id`, `X-BlinkMail-Body-Sha256`, `X-BlinkMail-Signature`.

---

## Admin Endpoints

Authenticated with `Authorization: Bearer <ADMIN_TOKEN>`. Never expose email bodies or inbox access tokens.

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/admin/stats` | Total/active/expired inboxes, email counts, storage bytes. |
| `GET` | `/api/admin/inboxes?page=1&limit=50` | Paginated inbox metadata (addresses, status, timestamps). |
| `GET` | `/api/admin/emails/stats` | Total emails, today's emails, total attachments. |
| `GET` | `/api/admin/storage` | Storage usage + filesystem capacity (`totalBytes`, `freeBytes`, `usedPercent`). |
| `GET` | `/api/admin/settings` | Runtime settings and blocked senders list. |
| `PATCH` | `/api/admin/settings` | Update `inbox_lifetime_hours`, `reserved_local_parts`, or `allowed_domains`. |
| `POST` | `/api/admin/blocked-senders` | Block an abusive sender email address. |
| `DELETE` | `/api/admin/blocked-senders/:senderEmail` | Unblock a sender email address. |

# BlinkMail Infrastructure Quotas & Cost Analysis

> **Important:** BlinkMail targets ₹0 initial infrastructure using eligible free-tier services, **not** a permanent zero-cost guarantee. A billing account is required by Google Cloud even for Always Free usage.

---

## 1. Google Cloud Compute Engine (Always Free Tier)

| Resource | Always Free Quota | Notes & Potential Charges |
| :--- | :--- | :--- |
| **Compute (`e2-micro`)** | 1 non-preemptible `e2-micro` 24/7 | Valid **only** in `us-west1`, `us-central1`, or `us-east1`. |
| **Persistent Disk** | Up to **30 GB-months** `pd-standard` | `pd-balanced` and `pd-ssd` are **not free** and incur monthly charges. |
| **Network Egress** | **1 GB/month** (North America to all regions, excl. China/Australia) | Exceeding 1 GB/month incurs per-GB egress fees (~$0.12/GB). Cloudflare caching reduces static asset egress. |
| **External IPv4 Address** | **Not free** | GCP charges a nominal hourly fee (~$3–$4/month) for external IPv4 unless covered by Free Trial credits or using an **IPv6-only** origin behind Cloudflare. |

---

## 2. Cloudflare (Free Plan)

| Service | Free Plan Quota | Notes |
| :--- | :--- | :--- |
| **DNS & Proxy** | Unlimited DNS queries & proxied bandwidth | Subject to Cloudflare Self-Serve AUP. |
| **Email Routing** | Free inbound routing + catch-all to Worker | **25 MiB** max inbound message size. |
| **Email Workers** | **100,000 requests/day**, **10 ms CPU/invocation**, **128 MB RAM** | Exceeding 100k/day or 10 ms CPU requires Workers Paid ($5/month). |

---

## 3. Off-VM Backups
- **VM disk is not a backup.**
- **Cloudflare R2 Free Tier:** 10 GB storage/month, 1M Class A ops, 10M Class B ops, **zero egress fees** (requires card on file; exceeding 10 GB costs ~$0.015/GB-month).

---

## 4. Scaling Costs (Beyond 10,000 emails/month)
When outgrowing `e2-micro` (1 GB RAM, 30 GB disk, 1 GB egress):
- Upgrade VM (`e2-small` / `e2-medium`), migrate SQLite to managed PostgreSQL, move local disk storage to Cloudflare R2, and consider Workers Paid ($5/month) if CPU/request volume grows.

import type { Context, Next } from 'hono';

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Simple in-memory fixed-window rate limiter per client IP.
 * ponytail: single-process in-memory map (ceiling: ~10k active IPs, single VM only;
 * upgrade to Cloudflare Rate Limiting or Redis when scaling to multiple instances).
 */
export function createRateLimiter(options: { windowMs: number; max: number }) {
  const buckets = new Map<string, RateBucket>();

  return async function rateLimitMiddleware(c: Context, next: Next) {
    const now = Date.now();
    const ip =
      c.req.header('cf-connecting-ip') ||
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
      'local';

    let bucket = buckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(ip, bucket);
    }

    bucket.count += 1;

    if (buckets.size > 10_000) {
      for (const [key, val] of buckets) {
        if (val.resetAt <= now) buckets.delete(key);
      }
    }

    if (bucket.count > options.max) {
      return c.json(
        { success: false, error: 'Rate limit exceeded. Please try again shortly.' },
        429
      );
    }

    await next();
  };
}

import crypto from 'node:crypto';
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { db } from '../../database/index.js';
import { adminSettings, customDomains } from '../../database/schema.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { constantTimeEqual } from '../../utils/crypto.js';
import type { StorageProvider } from '../storage/index.js';
import { ingestIncomingEmail } from './ingest.js';

const REPLAY_WINDOW_SECONDS = 300;

async function getAllowedDomains(): Promise<Set<string>> {
  const allowed = new Set(env.ALLOWED_DOMAINS);
  allowed.add(env.EMAIL_DOMAIN.toLowerCase());
  const row = await db
    .select()
    .from(adminSettings)
    .where(eq(adminSettings.settingKey, 'allowed_domains'))
    .limit(1);
  if (row[0]?.settingValue) {
    for (const d of row[0].settingValue.split(',')) {
      const clean = d.trim().toLowerCase();
      if (clean) allowed.add(clean);
    }
  }
  const verifiedCustom = await db
    .select({ domain: customDomains.domain })
    .from(customDomains)
    .where(eq(customDomains.status, 'verified'));
  for (const custom of verifiedCustom) {
    allowed.add(custom.domain.toLowerCase());
  }
  return allowed;
}

export function createInternalEmailRoutes(
  storage: StorageProvider,
  options?: { disableRateLimit?: boolean }
) {
  const router = new Hono();
  // ponytail: single-instance in-memory replay cache (ceiling: single VM; upgrade to Redis for multi-instance).
  const seenRequestIds = new Map<string, number>();

  if (!options?.disableRateLimit) {
    router.use('*', createRateLimiter({ windowMs: 60_000, max: 300 }));
  }

  router.get('/domains/check', async (c) => {
    const secret = c.req.header('x-internal-secret')?.trim() ?? '';
    if (!secret || !constantTimeEqual(secret, env.INTERNAL_HMAC_SECRET)) {
      return c.json({ success: false, error: 'Unauthorized' }, 401);
    }
    const domain = (c.req.query('domain') ?? '').trim().toLowerCase();
    if (!domain) {
      return c.json({ success: true, data: { allowed: false } });
    }
    const allowedDomains = await getAllowedDomains();
    return c.json({ success: true, data: { allowed: allowedDomains.has(domain) } });
  });

  router.post('/receive', async (c) => {
    const sender = c.req.header('x-blinkmail-from')?.trim();
    const recipient = c.req.header('x-blinkmail-to')?.trim();
    const timestampStr = c.req.header('x-blinkmail-timestamp')?.trim();
    const requestId = c.req.header('x-blinkmail-request-id')?.trim();
    const bodySha256 = c.req.header('x-blinkmail-body-sha256')?.trim().toLowerCase();
    const signature = c.req.header('x-blinkmail-signature')?.trim().toLowerCase();

    if (!sender || !recipient || !timestampStr || !requestId || !bodySha256 || !signature) {
      return c.json({ success: false, error: 'Missing required authentication headers' }, 401);
    }

    const timestampSec = Number(timestampStr);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(timestampSec) || Math.abs(nowSec - timestampSec) > REPLAY_WINDOW_SECONDS) {
      return c.json({ success: false, error: 'Request timestamp outside allowed window' }, 401);
    }

    const contentLength = Number(c.req.header('content-length') || 0);
    if (contentLength > env.MAX_EMAIL_SIZE_BYTES) {
      return c.json({ success: false, error: 'Email exceeds maximum allowed size' }, 413);
    }

    // Verify HMAC signature before reading/hashing large bodies? We need bodySha256 in the signed string,
    // so verify signature over the claimed headers first to reject unauthenticated callers immediately.
    const signingPayload = `${timestampStr}.${requestId}.${sender}.${recipient}.${bodySha256}`;
    const expectedSig = crypto
      .createHmac('sha256', env.INTERNAL_HMAC_SECRET)
      .update(signingPayload)
      .digest('hex');

    if (!constantTimeEqual(signature, expectedSig)) {
      return c.json({ success: false, error: 'Invalid HMAC signature' }, 401);
    }

    // Replay check after signature verification so attackers cannot pollute the cache
    for (const [id, exp] of seenRequestIds) {
      if (exp <= nowSec) seenRequestIds.delete(id);
    }
    if (seenRequestIds.has(requestId)) {
      return c.json({ success: false, error: 'Duplicate request ID (replay rejected)' }, 409);
    }
    seenRequestIds.set(requestId, nowSec + REPLAY_WINDOW_SECONDS);

    // Validate recipient domain
    const atIdx = recipient.lastIndexOf('@');
    if (atIdx <= 0) {
      return c.json({ success: false, error: 'Invalid recipient address' }, 400);
    }
    const domain = recipient.slice(atIdx + 1).toLowerCase();
    const allowedDomains = await getAllowedDomains();
    if (!allowedDomains.has(domain)) {
      return c.json({ success: false, error: 'Recipient domain not allowed' }, 403);
    }

    const arrayBuf = await c.req.arrayBuffer();
    if (arrayBuf.byteLength === 0) {
      return c.json({ success: false, error: 'Empty email payload' }, 400);
    }
    if (arrayBuf.byteLength > env.MAX_EMAIL_SIZE_BYTES) {
      return c.json({ success: false, error: 'Email exceeds maximum allowed size' }, 413);
    }

    const rawBuffer = Buffer.from(arrayBuf);
    const actualSha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');
    if (!constantTimeEqual(actualSha256, bodySha256)) {
      return c.json({ success: false, error: 'Body SHA-256 mismatch' }, 401);
    }

    const result = await ingestIncomingEmail({
      envelopeFrom: sender,
      envelopeTo: recipient,
      rawBuffer,
      storage,
    });

    if (result.status === 'rejected') {
      return c.json({ success: false, error: result.reason ?? 'Rejected' }, result.httpStatus);
    }

    return c.json(
      {
        success: true,
        data: { emailId: result.emailId },
        message: 'Email received and processed',
      },
      201
    );
  });

  return router;
}

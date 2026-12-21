import type { Context, Next } from 'hono';
import { eq } from 'drizzle-orm';
import { db } from '../database/index.js';
import { inboxes } from '../database/schema.js';
import { env } from '../config/env.js';
import { constantTimeEqual, hashAccessToken } from '../utils/crypto.js';

export type AuthenticatedInbox = typeof inboxes.$inferSelect;

export async function requireInboxAuth(c: Context, next: Next) {
  const token =
    c.req.header('x-inbox-token') ||
    c.req.header('authorization')?.replace(/^Bearer\s+/i, '').trim();

  if (!token || token.length < 16) {
    return c.json({ success: false, error: 'Missing or invalid inbox access token' }, 401);
  }

  const tokenHash = hashAccessToken(token);
  const rows = await db
    .select()
    .from(inboxes)
    .where(eq(inboxes.accessTokenHash, tokenHash))
    .limit(1);

  const inbox = rows[0];
  if (!inbox || !constantTimeEqual(inbox.accessTokenHash, tokenHash)) {
    return c.json({ success: false, error: 'Unauthorized inbox access' }, 401);
  }

  if (inbox.status !== 'active') {
    return c.json({ success: false, error: 'Inbox is no longer active' }, 410);
  }

  if (inbox.expiresAt.getTime() <= Date.now()) {
    await db
      .update(inboxes)
      .set({ status: 'expired' })
      .where(eq(inboxes.id, inbox.id));
    return c.json({ success: false, error: 'Inbox has expired' }, 410);
  }

  c.set('inbox', inbox);
  await next();
}

export async function requireAdminAuth(c: Context, next: Next) {
  const authHeader = c.req.header('authorization');
  const token = authHeader?.replace(/^Bearer\s+/i, '').trim();

  if (!token || !constantTimeEqual(token, env.ADMIN_TOKEN)) {
    return c.json({ success: false, error: 'Unauthorized admin access' }, 401);
  }

  await next();
}

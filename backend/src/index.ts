import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { env } from './config/env.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { createAdminRoutes } from './modules/admin/routes.js';
import { createAssistantRoutes } from './modules/assistant/routes.js';
import { createAttachmentRoutes } from './modules/attachments/routes.js';
import { createContactRoutes } from './modules/contact/routes.js';
import { createDomainRoutes, type DnsResolver } from './modules/domains/routes.js';
import { createInternalEmailRoutes } from './modules/email/internalRoutes.js';
import { createEmailRoutes } from './modules/email/routes.js';
import { createInboxRoutes } from './modules/inbox/routes.js';
import { startCleanupScheduler } from './modules/cleanup/service.js';
import { LocalDiskStorageProvider, type StorageProvider } from './modules/storage/index.js';

export function createApp(options?: {
  storage?: StorageProvider;
  disableRateLimit?: boolean;
  dnsResolver?: DnsResolver;
}) {
  const storage = options?.storage ?? new LocalDiskStorageProvider(env.BLINKMAIL_STORAGE_PATH);
  const app = new Hono();

  app.use('*', secureHeaders());
  app.use(
    '/api/*',
    cors({
      origin: env.FRONTEND_ORIGIN,
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-Inbox-Token', 'X-Domain-Token'],
    })
  );

  // Privacy-preserving request logger (never logs bodies, tokens, or email content)
  app.use('/api/*', async (c, next) => {
    const start = Date.now();
    await next();
    if (env.NODE_ENV !== 'test') {
      const ms = Date.now() - start;
      console.log(`${c.req.method} ${c.req.path} ${c.res.status} ${ms}ms`);
    }
  });

  if (!options?.disableRateLimit) {
    app.use('/api/inboxes', createRateLimiter({ windowMs: 60_000, max: 30 }));
    app.use('/api/inboxes/*', createRateLimiter({ windowMs: 60_000, max: 120 }));
    app.use('/api/domains', createRateLimiter({ windowMs: 60_000, max: 20 }));
    app.use('/api/domains/*', createRateLimiter({ windowMs: 60_000, max: 40 }));
    app.use('/api/contact', createRateLimiter({ windowMs: 60_000, max: 10 }));
    app.use('/api/assistant', createRateLimiter({ windowMs: 60_000, max: 20 }));
    app.use('/api/admin/*', createRateLimiter({ windowMs: 60_000, max: 30 }));
  }

  // Prevent browser/proxy caching of private inbox and admin responses
  app.use('/api/inboxes/*', async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) {
      c.res.headers.set('Cache-Control', 'no-store');
    }
  });
  app.use('/api/admin/*', async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) {
      c.res.headers.set('Cache-Control', 'no-store');
    }
  });

  app.onError((err, c) => {
    console.error('Unhandled API error:', err instanceof Error ? err.message : 'Unknown error');
    return c.json({ success: false, error: 'Internal server error' }, 500);
  });

  app.get('/api/health', (c) => {
    return c.json({
      success: true,
      data: {
        status: 'ok',
        domain: env.EMAIL_DOMAIN,
        timestamp: new Date().toISOString(),
      },
      message: 'BlinkMail API is healthy',
    });
  });

  app.route('/api/inboxes', createInboxRoutes(storage));
  app.route('/api/domains', createDomainRoutes(options));
  app.route('/api/inboxes/me/emails', createEmailRoutes(storage));
  app.route('/api/inboxes/me/attachments', createAttachmentRoutes(storage));
  app.route('/api/contact', createContactRoutes());
  app.route('/api/assistant', createAssistantRoutes());
  app.route('/api/internal/email', createInternalEmailRoutes(storage, options));
  app.route('/api/admin', createAdminRoutes(storage));

  return app;
}

export const app = createApp();

if (process.env.NODE_ENV !== 'test') {
  const defaultStorage = new LocalDiskStorageProvider(env.BLINKMAIL_STORAGE_PATH);
  startCleanupScheduler(defaultStorage, env.CLEANUP_INTERVAL_MINUTES);

  serve(
    {
      fetch: app.fetch,
      port: env.PORT,
      hostname: env.HOST,
    },
    (info) => {
      console.log(`BlinkMail backend listening on http://${info.address}:${info.port}`);
    }
  );
}

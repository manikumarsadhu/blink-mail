import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { env } from './config/env.js';

export const app = new Hono();

app.use('*', secureHeaders());
app.use(
  '/api/*',
  cors({
    origin: env.FRONTEND_ORIGIN,
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Inbox-Token'],
  })
);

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

if (process.env.NODE_ENV !== 'test') {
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

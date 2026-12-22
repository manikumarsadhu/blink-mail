import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../../database/index.js';
import { contactMessages } from '../../database/schema.js';

const contactSchema = z.object({
  topic: z.enum(['suggestion', 'bug', 'abuse', 'general']),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(2000),
  replyEmail: z.string().trim().email('Invalid email address').max(320).optional().or(z.literal('')),
});

export function createContactRoutes() {
  const router = new Hono();

  router.post('/', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid feedback submission';
      return c.json({ success: false, error: msg }, 400);
    }

    const id = crypto.randomUUID();
    await db.insert(contactMessages).values({
      id,
      topic: parsed.data.topic,
      message: parsed.data.message,
      replyEmail: parsed.data.replyEmail || null,
      createdAt: new Date(),
    });

    return c.json(
      {
        success: true,
        data: { id },
        message: 'Thank you! Your feedback has been received.',
      },
      201
    );
  });

  return router;
}

import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('127.0.0.1'),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  EMAIL_DOMAIN: z.string().min(1).default('blinkmail.com'),
  ALLOWED_DOMAINS: z
    .string()
    .default('blinkmail.com')
    .transform((v) =>
      v
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean)
    ),
  EMAIL_LOCAL_PART_LENGTH: z.coerce.number().int().min(6).max(32).default(12),
  INBOX_LIFETIME_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  RESERVED_LOCAL_PARTS: z
    .string()
    .default('admin,support,hello,abuse,postmaster,security,noreply,root')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    ),
  DATABASE_PATH: z.string().default(path.resolve(process.cwd(), '../data/blinkmail.db')),
  BLINKMAIL_STORAGE_PATH: z.string().default(path.resolve(process.cwd(), '../data/storage')),
  MAX_EMAIL_SIZE_BYTES: z.coerce.number().int().positive().default(15 * 1024 * 1024),
  MAX_ATTACHMENT_SIZE_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  INTERNAL_HMAC_SECRET: z.string().min(16).default('dev-only-internal-hmac-secret-change-me'),
  TOKEN_PEPPER: z.string().min(16).default('dev-only-token-pepper-change-me'),
  ADMIN_TOKEN: z.string().min(12).default('dev-only-admin-token-change-me'),
  CLEANUP_INTERVAL_MINUTES: z.coerce.number().int().min(1).default(15),
});

export const env = envSchema.parse(process.env);

import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const DEV_DEFAULT_SECRETS = {
  INTERNAL_HMAC_SECRET: 'dev-only-internal-hmac-secret-change-me',
  TOKEN_PEPPER: 'dev-only-token-pepper-change-me',
  ADMIN_TOKEN: 'dev-only-admin-token-change-me',
} as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    HOST: z.string().default('127.0.0.1'),
    FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
    EMAIL_DOMAIN: z.string().min(1).default('blinkmail.com'),
    MX_HOSTNAME: z.string().min(1).default('mx.sadhugmail.com'),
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
    MAX_EMAILS_PER_INBOX: z.coerce.number().int().positive().default(100),
    MAX_INBOX_STORAGE_BYTES: z.coerce.number().int().positive().default(50 * 1024 * 1024),
    INTERNAL_HMAC_SECRET: z.string().min(16).default(DEV_DEFAULT_SECRETS.INTERNAL_HMAC_SECRET),
    TOKEN_PEPPER: z.string().min(16).default(DEV_DEFAULT_SECRETS.TOKEN_PEPPER),
    ADMIN_TOKEN: z.string().min(12).default(DEV_DEFAULT_SECRETS.ADMIN_TOKEN),
    CLEANUP_INTERVAL_MINUTES: z.coerce.number().int().min(1).default(15),
    GEMINI_API_KEY: z.string().trim().optional(),
    GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  })
  .superRefine((val, ctx) => {
    if (val.NODE_ENV !== 'production') return;
    for (const [key, devVal] of Object.entries(DEV_DEFAULT_SECRETS)) {
      const actual = val[key as keyof typeof DEV_DEFAULT_SECRETS];
      if (!actual || actual === devVal || actual.startsWith('dev-only-')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} must be set to a secure non-default value in production`,
        });
      }
    }
  });

export function parseEnv(rawEnv: Record<string, string | undefined>) {
  return envSchema.parse(rawEnv);
}

export const env = parseEnv(process.env);

import crypto from 'node:crypto';
import { env } from '../config/env.js';

const LOCAL_PART_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Generates a cryptographically random lowercase alphanumeric local part
 * avoiding ambiguous characters (i, l, o, 0, 1).
 */
export function generateRandomLocalPart(length: number = env.EMAIL_LOCAL_PART_LENGTH): string {
  const bytes = crypto.randomBytes(length);
  let result = '';
  for (let i = 0; i < length; i++) {
    const idx = bytes[i]! % LOCAL_PART_ALPHABET.length;
    result += LOCAL_PART_ALPHABET[idx];
  }
  return result;
}

export function generateAccessToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function generatePublicAccessToken(emailAddress: string): string {
  const sig = crypto
    .createHmac('sha256', env.TOKEN_PEPPER)
    .update(`public:${emailAddress.toLowerCase().trim()}`)
    .digest('base64url');
  return `pub_${sig}`;
}

export function hashAccessToken(token: string): string {
  return crypto.createHmac('sha256', env.TOKEN_PEPPER).update(token).digest('hex');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isValidLocalPart(localPart: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{1,62}[a-z0-9]$/.test(localPart);
}

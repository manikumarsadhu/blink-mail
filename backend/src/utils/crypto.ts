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

const READABLE_ADJECTIVES = [
  'amber', 'brisk', 'calm', 'clear', 'coral', 'crisp', 'dawn', 'fern',
  'frost', 'gold', 'green', 'lunar', 'maple', 'misty', 'noble', 'north',
  'olive', 'polar', 'quiet', 'rapid', 'river', 'sage', 'silver', 'solar',
  'swift', 'tidy', 'vivid', 'warm', 'wild', 'zen',
];

const READABLE_NOUNS = [
  'badger', 'birch', 'brook', 'cedar', 'cloud', 'comet', 'crane', 'delta',
  'eagle', 'ember', 'falcon', 'finch', 'flame', 'flint', 'fox', 'grove',
  'harbor', 'hawk', 'heron', 'island', 'lark', 'lotus', 'lynx', 'meadow',
  'otter', 'owl', 'peak', 'pine', 'reed', 'robin', 'spark', 'stone',
];

function randomInt(maxExclusive: number): number {
  return crypto.randomInt(0, maxExclusive);
}

/**
 * Generates a flexible local part supporting random, readable (word.word.NN),
 * and prefix-based (prefix-xxxx) styles with configurable target length (6..32).
 */
export function generateFlexibleLocalPart(options?: {
  style?: 'random' | 'readable' | 'prefix';
  length?: number;
  prefix?: string;
}): string {
  const rawLen = Number(options?.length ?? env.EMAIL_LOCAL_PART_LENGTH);
  const targetLen = Number.isFinite(rawLen) ? Math.min(32, Math.max(6, Math.round(rawLen))) : 12;
  const style = options?.style ?? 'random';

  if (style === 'readable') {
    const adj = READABLE_ADJECTIVES[randomInt(READABLE_ADJECTIVES.length)]!;
    const noun = READABLE_NOUNS[randomInt(READABLE_NOUNS.length)]!;
    const digits = String(randomInt(90) + 10);
    const full = `${adj}.${noun}.${digits}`;
    if (full.length <= targetLen) return full;

    const twoPart = `${adj}.${noun}`;
    if (twoPart.length <= targetLen) return twoPart;

    const shortSingle = `${adj}.${digits}`;
    if (shortSingle.length <= targetLen) return shortSingle;

    return `${adj.slice(0, Math.max(2, targetLen - 3))}.${digits}`;
  }

  if (style === 'prefix') {
    const cleaned = (options?.prefix ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
      .slice(0, Math.max(2, targetLen - 5));
    const base = cleaned || 'mail';
    const suffixLen = Math.max(4, targetLen - base.length - 1);
    return `${base}-${generateRandomLocalPart(suffixLen)}`.slice(0, 64);
  }

  return generateRandomLocalPart(targetLen);
}

/**
 * Strips +tag subaddressing from a recipient address to resolve the canonical inbox.
 */
export function resolveCanonicalRecipient(emailAddress: string): string {
  const normalized = emailAddress.toLowerCase().trim();
  const atIdx = normalized.lastIndexOf('@');
  if (atIdx <= 0) return normalized;
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  const plusIdx = local.indexOf('+');
  if (plusIdx <= 0) return normalized;
  return `${local.slice(0, plusIdx)}@${domain}`;
}

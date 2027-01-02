import type { Readable } from 'node:stream';
import PostalMime from 'postal-mime';
import sanitizeHtml from 'sanitize-html';

export type EmailAuthResult =
  | 'pass'
  | 'fail'
  | 'softfail'
  | 'neutral'
  | 'none'
  | 'temperror'
  | 'permerror'
  | 'unknown';

export interface EmailAuthDiagnostics {
  spf: {
    status: EmailAuthResult;
    detail?: string;
  };
  dkim: {
    status: EmailAuthResult;
    domain?: string;
    detail?: string;
  };
  dmarc: {
    status: EmailAuthResult;
    policy?: string;
    detail?: string;
  };
  authservId?: string;
  rawAuthenticationResults?: string;
}

export interface ParsedAttachment {
  originalFilename: string;
  mimeType: string;
  content: Buffer;
}

export interface ParsedEmailData {
  messageId: string | null;
  senderName: string;
  senderEmail: string;
  subject: string;
  textBody: string | null;
  htmlBody: string | null;
  receivedAt: Date;
  attachments: ParsedAttachment[];
}

const SAFE_INLINE_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
]);
const MAX_INLINE_IMAGE_BYTES = 10 * 1024 * 1024;

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'table', 'tbody', 'td', 'th',
    'thead', 'tr', 'u', 'ul',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
    '*': ['style'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    img: ['http', 'https', 'data'],
  },
  disallowedTagsMode: 'discard',
};

function inlineCidImages(
  html: string,
  attachments: Array<{ contentId?: string | null; mimeType?: string | null; content: string | ArrayBuffer | Uint8Array }>
): string {
  const cidMap = new Map<string, string>();
  for (const att of attachments) {
    const cid = att.contentId?.replace(/^<|>$/g, '').trim();
    const mime = (att.mimeType || '').toLowerCase().split(';')[0]?.trim() || '';
    if (!cid || !SAFE_INLINE_IMAGE_MIMES.has(mime)) continue;
    const buf = toBuffer(att.content);
    if (buf.byteLength > MAX_INLINE_IMAGE_BYTES) continue;
    cidMap.set(cid, `data:${mime};base64,${buf.toString('base64')}`);
  }
  if (cidMap.size === 0) return html;
  return html.replace(/cid:([^"'\s>]+)/gi, (match, cidVal: string) => {
    return cidMap.get(cidVal.trim()) ?? match;
  });
}

function sanitizeFilename(name: string | null | undefined, index: number): string {
  const cleaned = (name ?? '').replace(/[\x00-\x1f/\\:*?"<>|]+/g, '_').trim();
  return cleaned.slice(0, 180) || `attachment-${index + 1}.bin`;
}

function toBuffer(content: string | ArrayBuffer | Uint8Array): Buffer {
  if (typeof content === 'string') return Buffer.from(content, 'utf8');
  if (content instanceof ArrayBuffer) return Buffer.from(new Uint8Array(content));
  return Buffer.from(content.buffer, content.byteOffset, content.byteLength);
}

/**
 * Parses raw RFC 5322 MIME bytes using postal-mime with safe fallbacks for malformed messages.
 */
export async function parseRawMimeEmail(
  rawBuffer: Buffer,
  envelopeFrom: string
): Promise<ParsedEmailData> {
  try {
    const parsed = await PostalMime.parse(rawBuffer);
    const senderEmail = (parsed.from?.address || envelopeFrom).toLowerCase().trim();
    const senderName = (parsed.from?.name || '').trim();
    const subject = (parsed.subject || '(No Subject)').trim();
    const parsedDate = parsed.date ? new Date(parsed.date) : new Date();
    const receivedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const htmlWithInline = parsed.html
      ? inlineCidImages(parsed.html, parsed.attachments ?? [])
      : null;
    const cleanHtml = htmlWithInline ? sanitizeHtml(htmlWithInline, SANITIZE_OPTIONS) : null;

    const parsedAttachments: ParsedAttachment[] = (parsed.attachments ?? []).map((att, idx) => ({
      originalFilename: sanitizeFilename(att.filename, idx),
      mimeType: (att.mimeType || 'application/octet-stream').toLowerCase(),
      content: toBuffer(att.content),
    }));

    return {
      messageId: parsed.messageId ?? null,
      senderName,
      senderEmail,
      subject,
      textBody: parsed.text ?? null,
      htmlBody: cleanHtml,
      receivedAt,
      attachments: parsedAttachments,
    };
  } catch {
    return {
      messageId: null,
      senderName: '',
      senderEmail: envelopeFrom.toLowerCase().trim(),
      subject: '(Malformed Message)',
      textBody: rawBuffer.toString('utf8', 0, Math.min(rawBuffer.length, 64 * 1024)),
      htmlBody: null,
      receivedAt: new Date(),
      attachments: [],
    };
  }
}

const VALID_AUTH_RESULTS = new Set<EmailAuthResult>([
  'pass',
  'fail',
  'softfail',
  'neutral',
  'none',
  'temperror',
  'permerror',
]);

function normalizeAuthResult(raw?: string): EmailAuthResult {
  const val = (raw ?? '').trim().toLowerCase();
  return VALID_AUTH_RESULTS.has(val as EmailAuthResult) ? (val as EmailAuthResult) : 'unknown';
}

function splitSemicolonOutsideParens(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inQuotes = false;
  let start = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"' && input[i - 1] !== '\\') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')' && depth > 0) depth--;
      else if (ch === ';' && depth === 0) {
        parts.push(input.slice(start, i).trim());
        start = i + 1;
      }
    }
  }
  const tail = input.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/**
 * Extracts SPF, DKIM, and DMARC verdicts from raw RFC 5322 email headers
 * (e.g. Cloudflare Email Routing's Authentication-Results / Received-SPF).
 */
export function extractAuthDiagnosticsFromRaw(rawEmailText: string): EmailAuthDiagnostics {
  const headerEndMatch = /\r?\n\r?\n/.exec(rawEmailText);
  const headerBlock = headerEndMatch ? rawEmailText.slice(0, headerEndMatch.index) : rawEmailText;
  const unfolded = headerBlock.replace(/\r?\n[ \t]+/g, ' ');

  const authResultsHeaders: string[] = [];
  let receivedSpfHeader: string | undefined;

  for (const line of unfolded.split(/\r?\n/)) {
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const name = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();
    if (!value) continue;

    if (name === 'authentication-results') {
      authResultsHeaders.push(value);
    } else if (name === 'received-spf' && !receivedSpfHeader) {
      receivedSpfHeader = value;
    }
  }

  const diagnostics: EmailAuthDiagnostics = {
    spf: { status: 'none' },
    dkim: { status: 'none' },
    dmarc: { status: 'none' },
  };

  const chosenAuthHeader =
    authResultsHeaders.find((h) => /\b(spf|dkim|dmarc)=/i.test(h)) ?? authResultsHeaders[0];

  if (chosenAuthHeader) {
    diagnostics.rawAuthenticationResults = chosenAuthHeader;
    const segments = splitSemicolonOutsideParens(chosenAuthHeader);
    const firstSeg = segments[0];
    if (firstSeg && !/^(spf|dkim|dmarc)=/i.test(firstSeg)) {
      const cleanedId = firstSeg.replace(/\([^)]*\)/g, '').trim();
      if (cleanedId) diagnostics.authservId = cleanedId;
    }

    const clauses =
      firstSeg && !/^(spf|dkim|dmarc)=/i.test(firstSeg) ? segments.slice(1) : segments;

    for (const clause of clauses) {
      const spfMatch = /^spf=([a-z]+)/i.exec(clause);
      if (spfMatch) {
        const status = normalizeAuthResult(spfMatch[1]);
        const mailFrom = /\bsmtp\.mailfrom=([^\s;]+)/i.exec(clause)?.[1];
        diagnostics.spf = mailFrom ? { status, detail: mailFrom } : { status };
        continue;
      }

      const dkimMatch = /^dkim=([a-z]+)/i.exec(clause);
      if (dkimMatch) {
        const status = normalizeAuthResult(dkimMatch[1]);
        const domain =
          /\bheader\.d=([^\s;]+)/i.exec(clause)?.[1] ??
          /\bheader\.i=[^@\s;]*@([^\s;]+)/i.exec(clause)?.[1];
        const selector = /\bheader\.s=([^\s;]+)/i.exec(clause)?.[1];
        // Prefer a passing DKIM signature if multiple signatures are present
        if (diagnostics.dkim.status === 'none' || (diagnostics.dkim.status !== 'pass' && status === 'pass')) {
          diagnostics.dkim = {
            status,
            ...(domain ? { domain } : {}),
            ...(selector ? { detail: `s=${selector}` } : {}),
          };
        }
        continue;
      }

      const dmarcMatch = /^dmarc=([a-z]+)/i.exec(clause);
      if (dmarcMatch) {
        const status = normalizeAuthResult(dmarcMatch[1]);
        const policy =
          /\bp=([a-z]+)/i.exec(clause)?.[1]?.toLowerCase() ??
          /\baction=([a-z]+)/i.exec(clause)?.[1]?.toLowerCase();
        const headerFrom = /\bheader\.from=([^\s;]+)/i.exec(clause)?.[1];
        diagnostics.dmarc = {
          status,
          ...(policy ? { policy } : {}),
          ...(headerFrom ? { detail: headerFrom } : {}),
        };
      }
    }
  }

  if (diagnostics.spf.status === 'none' && receivedSpfHeader) {
    const spfToken = /^([a-z]+)\b/i.exec(receivedSpfHeader)?.[1];
    if (spfToken) {
      diagnostics.spf = {
        status: normalizeAuthResult(spfToken),
        detail: receivedSpfHeader.slice(0, 200),
      };
    }
  }

  return diagnostics;
}

/**
 * Reads only the RFC 5322 header section (up to maxBytes) from an email stream.
 */
export async function readEmailHeaderBlock(
  stream: Readable,
  maxBytes = 64 * 1024
): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const finish = (text: string) => {
      if (settled) return;
      settled = true;
      stream.destroy();
      resolve(text);
    };

    stream.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        finish(Buffer.concat(chunks, total).toString('utf8'));
        return;
      }
      const slice = buf.length > remaining ? buf.subarray(0, remaining) : buf;
      chunks.push(slice);
      total += slice.length;

      const combined = Buffer.concat(chunks, total).toString('utf8');
      const boundary = /\r?\n\r?\n/.exec(combined);
      if (boundary) {
        finish(combined.slice(0, boundary.index));
      } else if (total >= maxBytes) {
        finish(combined);
      }
    });

    stream.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks, total).toString('utf8'));
      }
    });

    stream.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

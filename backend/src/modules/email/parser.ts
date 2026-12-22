import PostalMime from 'postal-mime';
import sanitizeHtml from 'sanitize-html';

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

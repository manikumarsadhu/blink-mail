const OTP_BEFORE_RE =
  /(?:otp|verification\s*code|security\s*code|confirm(?:ation)?\s*code|login\s*code|passcode|auth(?:entication)?\s*code|2fa\s*code|pin\s*code|one[- ]time\s*(?:password|passcode|code)|verify(?:\s+your\s+\w+)?\s*(?:with|using|code)?)\s*(?:is|:|-|–|#)?\s*\b(\d{3}-\d{3}|\d{4,8})\b/i;

const OTP_AFTER_RE =
  /\b(\d{3}-\d{3}|\d{4,8})\b\s+(?:is\s+(?:your|the)\s+)?(?:otp|verification\s*code|security\s*code|confirmation\s*code|login\s*code|passcode|2fa\s*code|one[- ]time\s*(?:password|passcode|code))/i;

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ');
}

function cleanText(input: string): string {
  return input
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\S+@\S+\.\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchOtpInText(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = cleanText(raw);
  const match = OTP_BEFORE_RE.exec(text) ?? OTP_AFTER_RE.exec(text);
  return match?.[1] ? match[1].replace(/-/g, '') : null;
}

/**
 * Extracts a 4–8 digit verification/OTP code when verification context is present.
 */
export function extractOtp(email: {
  subject?: string | null;
  textBody?: string | null;
  htmlBody?: string | null;
}): string | null {
  const fromSubject = matchOtpInText(email.subject);
  if (fromSubject) return fromSubject;

  const body = email.textBody?.trim()
    ? email.textBody
    : email.htmlBody
      ? stripHtmlToText(email.htmlBody)
      : null;

  return matchOtpInText(body);
}

export interface VerificationLink {
  url: string;
  label: string;
  host: string;
}

const VERIFY_TEXT_RE =
  /\b(verify|confirm|activate|validate|authorize|sign\s*in|log\s*in|magic\s*link|reset\s*password|accept\s*invite|complete\s*registration)\b/i;

const VERIFY_URL_RE =
  /(?:verify|confirm|activate|magic|auth|reset|callback|invitation|accept|[?&](?:token|code|otp|key)=)/i;

const IGNORE_LINK_RE =
  /(?:unsubscribe|opt[-_]?out|preferences|privacy|terms|mailto:|twitter\.com|x\.com|facebook\.com|instagram\.com|linkedin\.com|youtube\.com)/i;

export function isVerificationLink(url: string, label = ''): boolean {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (IGNORE_LINK_RE.test(trimmed) || IGNORE_LINK_RE.test(label)) return false;
  return VERIFY_TEXT_RE.test(label) || VERIFY_URL_RE.test(trimmed);
}

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'yclid',
  'ref_src',
]);

function stripTrackingParams(parsed: URL): string {
  for (const key of Array.from(parsed.searchParams.keys())) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
      parsed.searchParams.delete(key);
    }
  }
  return parsed.toString();
}

/**
 * Extracts up to 3 likely verification / confirmation links from HTML or plain-text email bodies.
 */
export function extractVerificationLinks(email: {
  textBody?: string | null;
  htmlBody?: string | null;
}): VerificationLink[] {
  const seen = new Set<string>();
  const results: VerificationLink[] = [];

  const pushLink = (rawUrl: string, rawLabel: string) => {
    if (results.length >= 3) return;
    const trimmedUrl = rawUrl.trim().replace(/[),.;]+$/, '');
    const label = rawLabel.replace(/\s+/g, ' ').trim();
    if (!isVerificationLink(trimmedUrl, label)) return;
    try {
      const parsed = new URL(trimmedUrl);
      const cleanUrl = stripTrackingParams(parsed);
      if (seen.has(cleanUrl)) return;
      seen.add(cleanUrl);
      results.push({
        url: cleanUrl,
        label: label || parsed.hostname,
        host: parsed.hostname,
      });
    } catch {
      // Ignore malformed URLs
    }
  };

  if (email.htmlBody) {
    const anchorRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;
    while ((match = anchorRe.exec(email.htmlBody)) !== null) {
      const href = match[1] ?? '';
      const text = (match[2] ?? '').replace(/<[^>]+>/g, ' ');
      pushLink(href, text);
    }
  }

  if (email.textBody) {
    const urlRe = /https?:\/\/[^\s<>"']+/gi;
    let match: RegExpExecArray | null;
    while ((match = urlRe.exec(email.textBody)) !== null) {
      pushLink(match[0], '');
    }
  }

  return results;
}

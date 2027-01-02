import DOMPurify from 'dompurify';
import { isVerificationLink } from './otp.js';

export interface SanitizeResult {
  html: string;
  blockedRemoteImages: number;
}

const ALLOWED_PROTOCOLS = /^(https?:|mailto:)/i;
const SAFE_INLINE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,/i;
const CSS_URL_PATTERN = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;

/**
 * Sanitizes untrusted HTML email bodies.
 * Strips scripts, iframes, forms, and event handlers.
 * Blocks remote images unless allowRemoteImages is true.
 */
export function sanitizeEmailHtml(
  rawHtml: string,
  allowRemoteImages = false
): SanitizeResult {
  let blockedRemoteImages = 0;

  DOMPurify.removeAllHooks();

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') ?? '';
      if (!ALLOWED_PROTOCOLS.test(href.trim())) {
        node.removeAttribute('href');
      } else {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer nofollow');
        if (isVerificationLink(href, node.textContent ?? '')) {
          const existingStyle = node.getAttribute('style') ?? '';
          if (!/background/i.test(existingStyle)) {
            node.setAttribute('class', `${node.getAttribute('class') ?? ''} blink-verify-link`.trim());
          }
        }
      }
    }

    if (node.tagName === 'IMG') {
      const src = (node.getAttribute('src') ?? '').trim();
      const isSafeInline = SAFE_INLINE_DATA_IMAGE.test(src);
      const isRemoteOrUnsafeSrc =
        !isSafeInline && (/^https?:/i.test(src) || src.startsWith('//') || /^data:/i.test(src));
      if (isRemoteOrUnsafeSrc && !allowRemoteImages) {
        blockedRemoteImages += 1;
        node.removeAttribute('src');
        node.setAttribute('alt', node.getAttribute('alt') || '[Image hidden]');
        node.setAttribute(
          'style',
          'display:inline-block;padding:4px 8px;border:1px dashed #cbd5e1;color:#64748b;font-size:12px;border-radius:4px;'
        );
      }
    }

    if (!allowRemoteImages && node.hasAttribute('style')) {
      const styleVal = node.getAttribute('style') ?? '';
      if (CSS_URL_PATTERN.test(styleVal)) {
        CSS_URL_PATTERN.lastIndex = 0;
        const cleanedStyle = styleVal.replace(CSS_URL_PATTERN, (full, _q, urlVal: string) => {
          const trimmed = urlVal.trim();
          if (SAFE_INLINE_DATA_IMAGE.test(trimmed)) return full;
          blockedRemoteImages += 1;
          return 'none';
        });
        node.setAttribute('style', cleanedStyle);
      }
    }
  });

  const clean = DOMPurify.sanitize(rawHtml, {
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'base', 'meta', 'link'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'formaction'],
    ALLOW_DATA_ATTR: false,
  });

  DOMPurify.removeAllHooks();

  return { html: clean, blockedRemoteImages };
}

/**
 * Wraps sanitized email HTML in a minimal document for sandboxed iframe rendering.
 */
export function buildSandboxedSrcDoc(sanitizedHtml: string, allowRemoteImages = false): string {
  const imgSrc = allowRemoteImages ? 'https: http: data:' : 'data:';
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src ${imgSrc}; font-src 'none'; media-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none';`;

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="${csp}" />
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      html, body { max-width: 100%; }
      body {
        margin: 0;
        padding: 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: #0f172a;
        word-break: break-word;
      }
      table { max-width: 100% !important; }
      img { max-width: 100%; height: auto; }
      @media (max-width: 480px) {
        body { padding: 8px !important; }
        table, td, th, div { max-width: 100% !important; }
        table[width], td[width], table[style*="width"] { width: 100% !important; min-width: 0 !important; }
      }
      pre, code { white-space: pre-wrap; word-break: break-all; }
      a { color: #2563eb; }
      a.blink-verify-link {
        background: #eef2ff;
        color: #4338ca;
        padding: 2px 6px;
        border-radius: 6px;
        font-weight: 600;
        text-decoration: underline;
      }
    </style>
  </head>
  <body>${sanitizedHtml}</body>
</html>`;
}

import DOMPurify from 'dompurify';

export interface SanitizeResult {
  html: string;
  blockedRemoteImages: number;
}

const ALLOWED_PROTOCOLS = /^(https?:|mailto:)/i;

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
      }
    }

    if (node.tagName === 'IMG') {
      const src = (node.getAttribute('src') ?? '').trim();
      const isImageSrc = /^https?:/i.test(src) || src.startsWith('//') || /^data:/i.test(src);
      if (isImageSrc && !allowRemoteImages) {
        blockedRemoteImages += 1;
        node.removeAttribute('src');
        node.setAttribute('alt', node.getAttribute('alt') || '[Image hidden]');
        node.setAttribute(
          'style',
          'display:inline-block;padding:4px 8px;border:1px dashed #cbd5e1;color:#64748b;font-size:12px;border-radius:4px;'
        );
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
export function buildSandboxedSrcDoc(sanitizedHtml: string): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body {
        margin: 0;
        padding: 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: #0f172a;
        word-break: break-word;
      }
      img { max-width: 100%; height: auto; }
      pre, code { white-space: pre-wrap; word-break: break-all; }
      a { color: #2563eb; }
    </style>
  </head>
  <body>${sanitizedHtml}</body>
</html>`;
}

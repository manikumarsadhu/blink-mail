import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { buildFaqJsonLd, FAQS } from './src/utils/faqs.js';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function buildNoscriptForRoute(slug: string): string {
  const nav =
    '<nav><a href="/">Inbox</a> | <a href="/html-to-email">HTML to Email</a> | <a href="/faq">FAQ</a> | <a href="/privacy">Privacy Policy</a> | <a href="/contact">Contact</a></nav>';

  if (slug === 'faq') {
    const items = FAQS.map(
      (item) => `<dt><strong>${escapeHtml(item.q)}</strong></dt><dd>${escapeHtml(item.a)}</dd>`
    ).join('');
    return `<noscript><main style="max-width:48rem;margin:2rem auto;padding:1.5rem;font-family:system-ui,sans-serif;line-height:1.6"><h1>Frequently Asked Questions - SadhuGmail</h1><p>Common questions about SadhuGmail temporary inboxes.</p><dl>${items}</dl>${nav}</main></noscript>`;
  }

  if (slug === 'privacy') {
    return `<noscript><main style="max-width:48rem;margin:2rem auto;padding:1.5rem;font-family:system-ui,sans-serif;line-height:1.6"><h1>Privacy Policy - SadhuGmail</h1><p>SadhuGmail is built for privacy-first disposable email without accounts or tracking.</p><ul><li><strong>Open vs. Private Mode:</strong> Private Access Token mode stores only a cryptographic hash of your token on the server.</li><li><strong>24-Hour Auto-Deletion:</strong> Expired or deleted inboxes, raw MIME emails, and attachments are permanently purged from disk and database.</li><li><strong>Minimal Logging:</strong> Request logs record only HTTP method, path, status code, and duration—never bodies, tokens, or email contents.</li></ul>${nav}</main></noscript>`;
  }

  if (slug === 'html-to-email') {
    return `<noscript><main style="max-width:48rem;margin:2rem auto;padding:1.5rem;font-family:system-ui,sans-serif;line-height:1.6"><h1>HTML to Email Converter Online - Get Clean Email Code in Seconds</h1><p>Upload or paste an HTML email template to get clean, sanitized email HTML in seconds and inspect how it renders on desktop and mobile — 100% locally in your browser.</p>${nav}</main></noscript>`;
  }

  return `<noscript><main style="max-width:48rem;margin:2rem auto;padding:1.5rem;font-family:system-ui,sans-serif;line-height:1.6"><h1>Contact SadhuGmail</h1><p>Submit feature suggestions, bug reports, or abuse notices without registration. Please enable JavaScript to use the contact form.</p>${nav}</main></noscript>`;
}

const STATIC_ROUTES = [
  {
    slug: 'html-to-email',
    title: 'HTML to Email Converter Online - Get Clean Email Code in Seconds',
    description:
      'HTML to Email Converter Online: get clean, sanitized email HTML in seconds with XSS & tracker blocking, OTP detection, and desktop/mobile preview.',
  },
  {
    slug: 'faq',
    title: 'Frequently Asked Questions - SadhuGmail',
    description:
      'Answers to common questions about SadhuGmail disposable email addresses, expiration, security, and privacy.',
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy - SadhuGmail',
    description:
      'Learn how SadhuGmail protects your privacy with hashed session tokens, sandboxed HTML rendering, and automatic 24-hour inbox deletion.',
  },
  {
    slug: 'contact',
    title: 'Feedback, Bug Reports & Contact - SadhuGmail',
    description:
      'Submit feature suggestions, report bugs, or contact SadhuGmail support and abuse teams without registration.',
  },
];

function staticRouteMetaPlugin(): Plugin {
  return {
    name: 'static-route-meta',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;
      const baseHtml = fs.readFileSync(indexPath, 'utf8');
      const homeTitle = 'SadhuGmail - Free Temporary Email | Private Disposable Inbox';
      const homeDesc =
        'Create free, instant disposable @sadhugmail.com or custom-domain email addresses with OTP &amp; verification link extraction, SPF/DKIM/DMARC diagnostics, Private Token Security, and automatic 24-hour deletion.';

      for (const route of STATIC_ROUTES) {
        const url = `https://sadhugmail.com/${route.slug}`;
        let html = baseHtml
          .replaceAll(homeTitle, route.title)
          .replaceAll(homeDesc, route.description)
          .replaceAll('https://sadhugmail.com/"', `${url}"`)
          .replace(/<noscript>[\s\S]*?<\/noscript>/, buildNoscriptForRoute(route.slug));
        if (route.slug === 'faq') {
          html = html.replace(
            '</head>',
            `    <script type="application/ld+json">${buildFaqJsonLd()}</script>\n  </head>`
          );
        }
        const outDir = path.join(distDir, route.slug);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
      }
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), svelte(), staticRouteMetaPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
});

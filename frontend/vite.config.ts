import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { buildFaqJsonLd } from './src/utils/faqs.js';

const STATIC_ROUTES = [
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
          .replaceAll('https://sadhugmail.com/"', `${url}"`);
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

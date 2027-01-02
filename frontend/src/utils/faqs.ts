export interface FaqItem {
  q: string;
  a: string;
}

export const FAQS: FaqItem[] = [
  {
    q: 'What is SadhuGmail?',
    a: 'SadhuGmail is a fast, privacy-focused temporary email service that gives you a disposable address immediately without registration.',
  },
  {
    q: 'How long does a temporary inbox last?',
    a: 'Inboxes last 24 hours by default. You can also delete your inbox or individual messages manually at any time.',
  },
  {
    q: 'Can anyone else read my temporary inbox?',
    a: 'No. Generating an inbox issues a separate high-entropy access token stored only in your current browser session, and the server stores only its cryptographic hash.',
  },
  {
    q: 'Are HTML emails and attachments safe to open?',
    a: 'HTML emails are sanitized to strip scripts, iframes, and event handlers, rendered inside a sandboxed frame, and remote tracking images are blocked unless you explicitly load them.',
  },
  {
    q: 'How fast do emails arrive?',
    a: 'Most emails arrive within 2–8 seconds. Click Refresh (or enable Auto-refresh) to check for newly arrived messages.',
  },
  {
    q: 'Can I send emails from SadhuGmail?',
    a: 'No. SadhuGmail is strictly receive-only to prevent spam and abuse.',
  },
  {
    q: 'Can I use SadhuGmail for website logins and sign-ups?',
    a: 'Yes for short-term sign-ups, free trials, one-time downloads, and testing. However, do not use it for permanent or critical accounts (banking, healthcare, government, or primary logins) because inboxes automatically expire after 24 hours—you will not be able to receive future password resets or login codes, and some websites block disposable email domains.',
  },
];

export function buildFaqJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  });
}

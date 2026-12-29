<script lang="ts">
  const faqs = [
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

  const faqJsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  });
</script>

<svelte:head>
  {@html `<script type="application/ld+json">${faqJsonLd}<\/script>`}
</svelte:head>

<article class="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
  <div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Frequently Asked Questions</h1>
    <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">Common questions about SadhuGmail temporary inboxes.</p>
  </div>

  <dl class="divide-y divide-slate-100 dark:divide-slate-800">
    {#each faqs as item}
      <div class="py-4 first:pt-0 last:pb-0">
        <dt class="text-sm font-semibold text-slate-900 dark:text-white">{item.q}</dt>
        <dd class="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.a}</dd>
      </div>
    {/each}
  </dl>
</article>

<script lang="ts">
  const faqs = [
    {
      q: 'What is BlinkMail?',
      a: 'BlinkMail is a fast, privacy-focused temporary email service that gives you a disposable address immediately without registration.',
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
      q: 'Can I send emails from BlinkMail?',
      a: 'No. BlinkMail is strictly receive-only to prevent spam and abuse.',
    },
  ];
</script>

<article class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 space-y-6">
  <div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900">Frequently Asked Questions</h1>
    <p class="mt-1 text-sm text-slate-500">Common questions about BlinkMail temporary inboxes.</p>
  </div>

  <dl class="divide-y divide-slate-100">
    {#each faqs as item}
      <div class="py-4 first:pt-0 last:pb-0">
        <dt class="text-sm font-semibold text-slate-900">{item.q}</dt>
        <dd class="mt-1.5 text-sm leading-relaxed text-slate-600">{item.a}</dd>
      </div>
    {/each}
  </dl>
</article>

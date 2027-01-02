<script lang="ts">
  import { buildFaqJsonLd, FAQS } from '../utils/faqs.js';

  const faqJsonLd = buildFaqJsonLd();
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
    {#each FAQS as item}
      <div class="py-4 first:pt-0 last:pb-0">
        <dt class="text-sm font-semibold text-slate-900 dark:text-white">{item.q}</dt>
        <dd class="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.a}</dd>
      </div>
    {/each}
  </dl>
</article>

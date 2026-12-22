<script lang="ts">
  let topic = $state('general');
  let message = $state('');
  let submitted = $state(false);

  function handleSubmit(e: Event) {
    e.preventDefault();
    if (!message.trim()) return;
    submitted = true;
    message = '';
  }
</script>

<article class="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
  <div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Contact &amp; Abuse Reporting</h1>
    <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
      Reach the SadhuGmail operators without creating an account.
    </p>
  </div>

  <div class="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
    <p>
      <strong class="text-slate-900 dark:text-white">General Support:</strong>
      <span class="font-mono text-indigo-600 dark:text-indigo-400">support@</span> (configured domain)
    </p>
    <p>
      <strong class="text-slate-900 dark:text-white">Abuse &amp; Security Reports:</strong>
      <span class="font-mono text-indigo-600 dark:text-indigo-400">abuse@</span> (configured domain)
    </p>
  </div>

  {#if submitted}
    <div class="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
      Thank you. Your inquiry details have been prepared. For urgent abuse reports, please contact
      the domain's <span class="font-mono">abuse@</span> address directly.
    </div>
  {/if}

  <form onsubmit={handleSubmit} class="space-y-4">
    <div>
      <label for="topic" class="block text-sm font-medium text-slate-700 dark:text-slate-300">Topic</label>
      <select
        id="topic"
        bind:value={topic}
        class="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
      >
        <option value="general">General Question</option>
        <option value="abuse">Report Abuse / Spam</option>
        <option value="security">Security Vulnerability</option>
      </select>
    </div>

    <div>
      <label for="message" class="block text-sm font-medium text-slate-700 dark:text-slate-300">Message</label>
      <textarea
        id="message"
        rows="4"
        required
        bind:value={message}
        placeholder="Describe your question or report..."
        class="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
      ></textarea>
    </div>

    <button
      type="submit"
      class="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
    >
      Send Message
    </button>
  </form>
</article>

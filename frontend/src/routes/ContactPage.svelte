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

<article class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 space-y-6">
  <div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900">Contact &amp; Abuse Reporting</h1>
    <p class="mt-1 text-sm text-slate-500">
      Reach the BlinkMail operators without creating an account.
    </p>
  </div>

  <div class="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 space-y-1.5">
    <p>
      <strong>General Support:</strong>
      <span class="font-mono text-slate-900">support@</span> (configured domain)
    </p>
    <p>
      <strong>Abuse &amp; Security Reports:</strong>
      <span class="font-mono text-slate-900">abuse@</span> (configured domain)
    </p>
  </div>

  {#if submitted}
    <div class="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
      Thank you. Your inquiry details have been prepared. For urgent abuse reports, please contact
      the domain's <span class="font-mono">abuse@</span> address directly.
    </div>
  {/if}

  <form onsubmit={handleSubmit} class="space-y-4">
    <div>
      <label for="topic" class="block text-sm font-medium text-slate-700">Topic</label>
      <select
        id="topic"
        bind:value={topic}
        class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
      >
        <option value="general">General Question</option>
        <option value="abuse">Report Abuse / Spam</option>
        <option value="security">Security Vulnerability</option>
      </select>
    </div>

    <div>
      <label for="message" class="block text-sm font-medium text-slate-700">Message</label>
      <textarea
        id="message"
        rows="4"
        required
        bind:value={message}
        placeholder="Describe your question or report..."
        class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
      ></textarea>
    </div>

    <button
      type="submit"
      class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
    >
      Send Message
    </button>
  </form>
</article>

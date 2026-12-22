<script lang="ts">
  let topic = $state<'suggestion' | 'bug' | 'abuse' | 'general'>('suggestion');
  let replyEmail = $state('');
  let message = $state('');
  let submitting = $state(false);
  let submitted = $state(false);
  let errorMsg = $state<string | null>(null);

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!message.trim()) return;
    submitting = true;
    errorMsg = null;
    submitted = false;

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          message: message.trim(),
          replyEmail: replyEmail.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as { success?: boolean; error?: string } | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `Submission failed (${res.status})`);
      }
      submitted = true;
      message = '';
      replyEmail = '';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Unable to send feedback right now.';
    } finally {
      submitting = false;
    }
  }
</script>

<article class="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
  <div>
    <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
      Feedback, Bug Reports &amp; Contact
    </h1>
    <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
      Help improve SadhuGmail - share feature suggestions, report issues, or report abuse without creating an account.
    </p>
  </div>

  <div class="grid gap-3 sm:grid-cols-2">
    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/60">
      <p class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        General Support
      </p>
      <a
        href="mailto:support@sadhugmail.com"
        class="mt-1 inline-block font-mono text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
      >
        support@sadhugmail.com
      </a>
      <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Typical response: 24–48 hours</p>
    </div>

    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/60">
      <p class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Abuse &amp; Security
      </p>
      <a
        href="mailto:abuse@sadhugmail.com"
        class="mt-1 inline-block font-mono text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
      >
        abuse@sadhugmail.com
      </a>
      <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Priority review for spam or security issues</p>
    </div>
  </div>

  {#if submitted}
    <div class="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
      Thank you! Your feedback has been saved and will help us improve SadhuGmail.
    </div>
  {/if}

  {#if errorMsg}
    <div class="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {errorMsg}
    </div>
  {/if}

  <form onsubmit={handleSubmit} class="space-y-4">
    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label for="topic" class="block text-sm font-medium text-slate-700 dark:text-slate-300">
          What is this about?
        </label>
        <select
          id="topic"
          bind:value={topic}
          class="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="suggestion">Feature Suggestion</option>
          <option value="bug">Report a Problem / Bug</option>
          <option value="abuse">Report Abuse / Spam</option>
          <option value="general">General Question</option>
        </select>
      </div>

      <div>
        <label for="replyEmail" class="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Your Email <span class="text-xs font-normal text-slate-400">(optional, if you want a reply)</span>
        </label>
        <input
          id="replyEmail"
          type="email"
          bind:value={replyEmail}
          placeholder="you@example.com"
          class="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>
    </div>

    <div>
      <label for="message" class="block text-sm font-medium text-slate-700 dark:text-slate-300">
        Suggestion or Problem Details
      </label>
      <textarea
        id="message"
        rows="4"
        required
        minlength="5"
        maxlength="2000"
        bind:value={message}
        placeholder="Tell us what feature you'd like or describe the problem you encountered..."
        class="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
      ></textarea>
    </div>

    <button
      type="submit"
      disabled={submitting || message.trim().length < 5}
      class="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
    >
      {submitting ? 'Sending...' : 'Submit Feedback'}
    </button>
  </form>
</article>

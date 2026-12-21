<script lang="ts">
  import { onMount } from 'svelte';
  import { inboxStore } from '../stores/inbox.js';
  import { formatCountdown } from '../utils/format.js';

  let copied = $state(false);
  let nowMs = $state(Date.now());

  onMount(() => {
    const timer = setInterval(() => {
      nowMs = Date.now();
    }, 1000);
    return () => clearInterval(timer);
  });

  async function copyEmail() {
    const addr = $inboxStore.inbox?.emailAddress;
    if (!addr) return;
    try {
      await navigator.clipboard.writeText(addr);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  }

  let countdown = $derived(
    $inboxStore.inbox ? formatCountdown($inboxStore.inbox.expiresAt, nowMs) : '24:00:00'
  );
  let messageCountLabel = $derived(
    `${$inboxStore.emails.length} ${$inboxStore.emails.length === 1 ? 'Message' : 'Messages'}`
  );
</script>

<section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
  <div class="text-center max-w-2xl mx-auto">
    <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
      Get Your Temporary Email Instantly.
    </h1>
    <p class="mt-2 text-sm text-slate-600 sm:text-base">
      Protect your real inbox from spam, trackers, and data leaks. No sign-up required.
    </p>
  </div>

  <div class="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
    <p class="text-xs font-medium uppercase tracking-wider text-slate-500 text-center">
      Your temporary email address
    </p>

    <div class="mt-2 flex flex-col items-center justify-center gap-3 sm:flex-row">
      <div
        class="w-full sm:w-auto sm:min-w-[320px] rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-center font-mono text-sm font-semibold text-slate-900 sm:text-base select-all"
      >
        {#if $inboxStore.loadingInbox}
          <span class="text-slate-400">Generating address...</span>
        {:else if $inboxStore.inbox}
          {$inboxStore.inbox.emailAddress}
        {:else}
          <span class="text-red-600">Unavailable</span>
        {/if}
      </div>

      <div class="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onclick={copyEmail}
          disabled={!$inboxStore.inbox || $inboxStore.loadingInbox}
          class="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          {copied ? 'Copied!' : 'Copy Email'}
        </button>

        <button
          type="button"
          onclick={() => inboxStore.refreshEmails()}
          disabled={!$inboxStore.inbox || $inboxStore.loadingEmails}
          class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
        >
          {$inboxStore.loadingEmails ? 'Refreshing...' : 'Refresh'}
        </button>

        <button
          type="button"
          onclick={() => inboxStore.generateNewInbox()}
          disabled={$inboxStore.loadingInbox}
          class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
        >
          Generate New
        </button>

        <button
          type="button"
          onclick={() => inboxStore.deleteCurrentInbox()}
          disabled={!$inboxStore.inbox || $inboxStore.loadingInbox}
          class="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
        >
          Delete Inbox
        </button>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-600">
      <span class="font-medium">{messageCountLabel}</span>
      <span>
        Inbox expires in <strong class="font-mono text-slate-900">{countdown}</strong>
      </span>
      <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={$inboxStore.autoRefresh}
          onchange={() => inboxStore.toggleAutoRefresh()}
          class="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <span>Auto-refresh (10s)</span>
      </label>
    </div>
  </div>
</section>

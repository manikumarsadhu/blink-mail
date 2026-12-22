<script lang="ts">
  import { onMount } from 'svelte';
  import { inboxStore } from '../stores/inbox.js';
  import { formatCountdown } from '../utils/format.js';

  let copied = $state(false);
  let nowMs = $state(Date.now());
  let showCustom = $state(false);
  let customName = $state('');

  onMount(() => {
    const timer = setInterval(() => {
      nowMs = Date.now();
    }, 1000);
    return () => clearInterval(timer);
  });

  async function handleCustomSubmit(e: Event) {
    e.preventDefault();
    const clean = customName.trim().toLowerCase();
    if (!clean) return;
    const ok = await inboxStore.generateNewInbox(clean);
    if (ok) {
      customName = '';
      showCustom = false;
    }
  }

  let domainSuffix = $derived(
    $inboxStore.inbox?.emailAddress.includes('@')
      ? $inboxStore.inbox.emailAddress.split('@')[1]
      : 'blinkmail.com'
  );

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

<section class="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-10">
  <div class="mx-auto max-w-2xl text-center">
    <div class="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
      <span class="relative flex h-2 w-2">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
        <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
      </span>
      Live • Zero Registration Required
    </div>

    <h1 class="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
      Get Your Temporary Email Instantly.
    </h1>
    <p class="mt-2.5 text-sm text-slate-600 dark:text-slate-400 sm:text-base">
      Shield your real inbox from spam, trackers, and leaks. Auto-expires in 24 hours.
    </p>
  </div>

  <div class="mt-7 rounded-2xl border border-slate-200/90 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-950/70 sm:p-5">
    <p class="text-center text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
      Your disposable email address
    </p>

    <div class="mt-3 flex flex-col items-stretch justify-center gap-2.5 lg:flex-row lg:items-center">
      <div
        class="flex min-w-0 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono text-sm font-semibold text-slate-900 shadow-xs dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-100 sm:text-base select-all"
      >
        {#if $inboxStore.loadingInbox}
          <span class="animate-pulse text-slate-400 dark:text-slate-500">Generating secure address...</span>
        {:else if $inboxStore.inbox}
          <span class="truncate">{$inboxStore.inbox.emailAddress}</span>
        {:else}
          <span class="text-red-600 dark:text-red-400">Unavailable</span>
        {/if}
      </div>

      <div class="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onclick={copyEmail}
          disabled={!$inboxStore.inbox || $inboxStore.loadingInbox}
          class="inline-flex items-center gap-1.5 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50 {copied
            ? 'bg-emerald-600 hover:bg-emerald-600 shadow-emerald-500/20'
            : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/25'}"
        >
          {#if copied}
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            Copied!
          {:else}
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            Copy Email
          {/if}
        </button>

        <button
          type="button"
          onclick={() => inboxStore.refreshEmails()}
          disabled={!$inboxStore.inbox || $inboxStore.loadingEmails}
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <svg
            class="h-4 w-4 {$inboxStore.loadingEmails ? 'animate-spin' : ''}"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h5M20 20v-5h-5M5.6 15A8 8 0 0019 9M18.4 9A8 8 0 005 15" />
          </svg>
          Refresh
        </button>

        <button
          type="button"
          onclick={() => inboxStore.generateNewInbox()}
          disabled={$inboxStore.loadingInbox}
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          New Address
        </button>

        <button
          type="button"
          onclick={() => (showCustom = !showCustom)}
          disabled={$inboxStore.loadingInbox}
          class="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 {showCustom
            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}"
        >
          Custom
        </button>

        <button
          type="button"
          onclick={() => inboxStore.deleteCurrentInbox()}
          disabled={!$inboxStore.inbox || $inboxStore.loadingInbox}
          class="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
        >
          Delete
        </button>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
      <span class="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
        <span class="h-1.5 w-1.5 rounded-full bg-indigo-500"></span>
        {messageCountLabel}
      </span>
      <span>
        Expires in <strong class="font-mono text-slate-900 dark:text-white">{countdown}</strong>
      </span>
      <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={$inboxStore.autoRefresh}
          onchange={() => inboxStore.toggleAutoRefresh()}
          class="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
        />
        <span>Auto-refresh (10s)</span>
      </label>
    </div>

    {#if showCustom}
      <form
        onsubmit={handleCustomSubmit}
        class="mt-4 flex flex-col items-stretch justify-center gap-2 border-t border-slate-200/80 pt-4 dark:border-slate-800 sm:flex-row sm:items-center"
      >
        <div class="flex flex-1 items-center overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-indigo-500 dark:border-slate-700 dark:bg-slate-900">
          <input
            type="text"
            bind:value={customName}
            placeholder="e.g. mani, tarun, abhi"
            minlength="3"
            maxlength="64"
            required
            aria-label="Custom email local part"
            class="min-w-0 flex-1 bg-transparent px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
          />
          <span class="border-l border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400">
            @{domainSuffix}
          </span>
        </div>
        <button
          type="submit"
          disabled={$inboxStore.loadingInbox || !customName.trim()}
          class="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
        >
          Create Custom
        </button>
      </form>
    {/if}
  </div>
</section>

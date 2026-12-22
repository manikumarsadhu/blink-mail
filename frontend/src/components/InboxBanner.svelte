<script lang="ts">
  import { inboxStore } from '../stores/inbox.js';

  let {
    onShowEmails,
    loading = false,
  }: { onShowEmails: (customLocalPart?: string, isPrivate?: boolean) => void; loading?: boolean } = $props();

  let copied = $state(false);
  let showMenu = $state(false);
  let localPartInput = $state('');
  let isPrivate = $state(true);

  let currentLocalPart = $derived(
    $inboxStore.inbox?.emailAddress.split('@')[0] ?? ''
  );
  let domainSuffix = $derived(
    $inboxStore.inbox?.emailAddress.includes('@')
      ? $inboxStore.inbox.emailAddress.split('@')[1]
      : 'sadhugmail.com'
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

  function submitOrShow(e?: Event) {
    e?.preventDefault();
    let clean = localPartInput.trim().toLowerCase();
    const suffix = `@${(domainSuffix ?? 'sadhugmail.com').toLowerCase()}`;
    if (clean.endsWith(suffix)) {
      clean = clean.slice(0, -suffix.length);
      localPartInput = clean;
    }
    if (clean && clean !== currentLocalPart) {
      onShowEmails(clean, isPrivate);
    } else {
      onShowEmails(undefined, isPrivate);
    }
  }
  let isFetching = $derived(loading || $inboxStore.loadingInbox);
</script>

<section class="relative rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-10">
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
    <form onsubmit={submitOrShow} class="flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
      <!-- Editable custom local-part input + domain suffix + copy icon -->
      <div class="flex min-w-0 flex-1 items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-xs focus-within:border-indigo-500 dark:border-slate-700/80 dark:bg-slate-900">
        {#if $inboxStore.loadingInbox && !localPartInput}
          <span class="flex-1 py-1 font-mono text-sm animate-pulse text-slate-400 dark:text-slate-500">
            Generating secure address...
          </span>
        {:else}
          <input
            type="text"
            bind:value={localPartInput}
            placeholder="Enter email name (e.g. mani)"
            minlength="3"
            maxlength="64"
            required
            aria-label="Custom email address name"
            class="min-w-0 flex-1 bg-transparent py-1 font-mono text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 sm:text-base"
          />
          <span class="shrink-0 font-mono text-sm font-medium text-slate-500 dark:text-slate-400 sm:text-base select-none">
            @{domainSuffix}
          </span>
        {/if}

        <button
          type="button"
          onclick={copyEmail}
          disabled={!$inboxStore.inbox || $inboxStore.loadingInbox}
          title="Copy email address"
          aria-label="Copy email address"
          class="ml-2 shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 {copied
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'}"
        >
          {#if copied}
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            <span>Copied</span>
          {:else}
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
          {/if}
        </button>
      </div>

      <div class="flex items-center justify-center gap-2">
        <button
          type="submit"
          disabled={isFetching}
          class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-500/25 hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {#if isFetching}
            <svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" d="M12 3a9 9 0 109 9" />
            </svg>
            Loading...
          {:else}
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            Show Emails
          {/if}
        </button>

        <div class="relative">
          <button
            type="button"
            onclick={() => (showMenu = !showMenu)}
            aria-label="More inbox actions"
            aria-expanded={showMenu}
            class="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-3 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>

          {#if showMenu}
            <div class="absolute right-0 z-20 mt-2 w-48 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onclick={() => {
                  showMenu = false;
                  void inboxStore.refreshEmails();
                }}
                class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Refresh Inbox
              </button>
              <button
                type="button"
                onclick={async () => {
                  showMenu = false;
                  const ok = await inboxStore.generateNewInbox();
                  if (ok && $inboxStore.inbox) {
                    localPartInput = $inboxStore.inbox.emailAddress.split('@')[0] ?? '';
                  }
                }}
                class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                New Random Address
              </button>
              <div class="my-1 border-t border-slate-100 dark:border-slate-800"></div>
              <button
                type="button"
                onclick={() => {
                  showMenu = false;
                  void inboxStore.deleteCurrentInbox();
                }}
                class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10 cursor-pointer"
              >
                Delete Inbox
              </button>
            </div>
          {/if}
        </div>
      </div>
    </form>

    {#if $inboxStore.error}
      <p class="mt-3 text-center text-xs font-medium text-red-600 dark:text-red-400">
        {$inboxStore.error}
      </p>
    {/if}

    <div class="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
      <label
        class="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium text-slate-700 dark:text-slate-200"
        title="When checked, only your browser session can read this inbox. Uncheck for a public inbox that accepts mail before opening."
      >
        <input
          type="checkbox"
          bind:checked={isPrivate}
          class="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
        />
        <span>🔒 Private Access Token</span>
      </label>

      {#if $inboxStore.inbox && localPartInput.trim().toLowerCase() === currentLocalPart}
        <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={$inboxStore.autoRefresh}
            onchange={() => inboxStore.toggleAutoRefresh()}
            class="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <span>Auto-refresh (10s)</span>
        </label>
      {/if}
    </div>
    <p class="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
      {isPrivate
        ? 'Private mode: protected by a secret token so nobody else can read your emails.'
        : 'Open mode: receives mail before opening, but anyone with the name can view it.'}
    </p>
  </div>
</section>

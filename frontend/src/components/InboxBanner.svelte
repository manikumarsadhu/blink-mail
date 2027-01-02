<script lang="ts">
  import type { EmailGeneratorStyle } from '../../../shared/types/index.js';
  import { inboxStore } from '../stores/inbox.js';
  import CustomDomainModal from './CustomDomainModal.svelte';

  let {
    onShowEmails,
    loading = false,
  }: {
    onShowEmails: (customLocalPart?: string, isPrivate?: boolean, domain?: string) => void;
    loading?: boolean;
  } = $props();

  let copied = $state(false);
  let tokenCopied = $state(false);
  let showMenu = $state(false);
  let showUnlock = $state(false);
  let showCustomDomains = $state(false);
  let unlockTokenInput = $state('');
  let localPartInput = $state('');
  let isPrivate = $state(false);
  let showGenerator = $state(false);
  let generatorStyle = $state<EmailGeneratorStyle>('readable');
  let generatorLength = $state(14);
  let generatorPrefix = $state('');
  let aliasTagInput = $state('');
  let aliasCopied = $state(false);

  let currentLocalPart = $derived(
    $inboxStore.inbox?.emailAddress.split('@')[0] ?? ''
  );
  let currentDomain = $derived(
    $inboxStore.inbox?.emailAddress.includes('@')
      ? $inboxStore.inbox.emailAddress.split('@')[1]
      : 'sadhugmail.com'
  );
  let domainSuffix = $derived($inboxStore.selectedDomain || currentDomain || 'sadhugmail.com');
  let availableDomains = $derived(
    $inboxStore.domains.length > 0 ? $inboxStore.domains : [domainSuffix]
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

  async function copyAccessToken() {
    const token = $inboxStore.accessToken;
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      tokenCopied = true;
      setTimeout(() => (tokenCopied = false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  }

  async function handleUnlock(e: Event) {
    e.preventDefault();
    const ok = await inboxStore.unlockWithToken(unlockTokenInput);
    if (ok && $inboxStore.inbox) {
      localPartInput = $inboxStore.inbox.emailAddress.split('@')[0] ?? '';
      isPrivate = Boolean($inboxStore.inbox.isPrivate);
      unlockTokenInput = '';
      showUnlock = false;
      onShowEmails(undefined, isPrivate);
    }
  }

  function submitOrShow(e?: Event) {
    e?.preventDefault();
    let clean = localPartInput.trim().toLowerCase();
    for (const d of availableDomains) {
      const suffix = `@${d.toLowerCase()}`;
      if (clean.endsWith(suffix)) {
        clean = clean.slice(0, -suffix.length);
        localPartInput = clean;
        break;
      }
    }
    const domainChanged = Boolean($inboxStore.inbox && domainSuffix !== currentDomain);
    if (clean && (clean !== currentLocalPart || domainChanged)) {
      onShowEmails(clean, isPrivate, domainSuffix);
    } else {
      onShowEmails(undefined, isPrivate, domainSuffix);
    }
  }
  async function handleGenerateWithOptions() {
    const ok = await inboxStore.generateNewInbox(undefined, isPrivate, domainSuffix, {
      style: generatorStyle,
      length: generatorLength,
      ...(generatorStyle === 'prefix' && generatorPrefix.trim()
        ? { prefix: generatorPrefix.trim() }
        : {}),
    });
    if (ok && $inboxStore.inbox) {
      localPartInput = $inboxStore.inbox.emailAddress.split('@')[0] ?? '';
    }
  }

  async function copyPlusAlias() {
    const base = currentLocalPart;
    const tag = aliasTagInput.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '');
    if (!base || !tag) return;
    const aliasAddr = `${base}+${tag}@${currentDomain}`;
    try {
      await navigator.clipboard.writeText(aliasAddr);
      aliasCopied = true;
      setTimeout(() => (aliasCopied = false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  }

  let isFetching = $derived(loading || $inboxStore.loadingInbox);
</script>

<section class="relative rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-10">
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
    <p class="mt-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 sm:text-base">
      Shield your real inbox from spam, trackers, and leaks. Auto-expires in 24 hours.
    </p>
  </div>

  <div class="mt-7 rounded-2xl border border-slate-200/90 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-950/70 sm:p-5">
    <form onsubmit={submitOrShow} class="flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
      <!-- Editable custom local-part input + domain suffix + copy icon -->
      <div class="flex min-w-0 flex-1 items-center rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-xs focus-within:border-indigo-500 dark:border-slate-700/80 dark:bg-slate-900 sm:px-3.5">
        {#if $inboxStore.loadingInbox && !localPartInput}
          <span class="flex-1 py-1 font-mono text-sm animate-pulse text-slate-400 dark:text-slate-500">
            Generating secure address...
          </span>
        {:else}
          <input
            type="text"
            bind:value={localPartInput}
            placeholder="enter name"
            minlength="3"
            maxlength="64"
            required
            aria-label="Custom email address name"
            class="min-w-0 w-full flex-1 bg-transparent py-1 font-mono text-[13px] font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 sm:text-base"
          />
          {#if availableDomains.length > 1}
            <select
              aria-label="Email domain"
              value={domainSuffix}
              onchange={(e) => inboxStore.setSelectedDomain((e.currentTarget as HTMLSelectElement).value)}
              class="shrink-0 bg-transparent font-mono text-[13px] font-medium text-slate-600 focus:outline-none dark:bg-slate-900 dark:text-slate-300 sm:text-base cursor-pointer"
            >
              {#each availableDomains as d}
                <option value={d}>@{d}</option>
              {/each}
            </select>
          {:else}
            <span class="shrink-0 font-mono text-[13px] font-medium text-slate-500 dark:text-slate-400 sm:text-base select-none">
              @{domainSuffix}
            </span>
          {/if}
        {/if}

        <button
          type="button"
          onclick={copyEmail}
          disabled={!$inboxStore.inbox || $inboxStore.loadingInbox}
          title="Copy email address"
          aria-label="Copy email address"
          class="ml-1.5 sm:ml-2 shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 {copied
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'}"
        >
          {#if copied}
            <span class="material-symbols-rounded text-[16px]" aria-hidden="true">check</span>
            <span class="hidden sm:inline">Copied</span>
          {:else}
            <span class="material-symbols-rounded text-[17px]" aria-hidden="true">content_copy</span>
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
            <span class="material-symbols-rounded text-[18px]" aria-hidden="true">mail</span>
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
                  const ok = await inboxStore.generateNewInbox(undefined, isPrivate);
                  if (ok && $inboxStore.inbox) {
                    localPartInput = $inboxStore.inbox.emailAddress.split('@')[0] ?? '';
                  }
                }}
                class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                New Random Address
              </button>
              <button
                type="button"
                onclick={() => {
                  showMenu = false;
                  showUnlock = !showUnlock;
                }}
                class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Unlock with Token
              </button>
              <button
                type="button"
                onclick={() => {
                  showMenu = false;
                  showCustomDomains = true;
                }}
                class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Custom Domains
              </button>
              {#if $inboxStore.inbox?.isPrivate && $inboxStore.accessToken}
                <button
                  type="button"
                  onclick={() => {
                    showMenu = false;
                    void copyAccessToken();
                  }}
                  class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10 cursor-pointer"
                >
                  {tokenCopied ? 'Token Copied' : 'Copy Access Token'}
                </button>
              {/if}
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

    {#if showUnlock}
      <form onsubmit={handleUnlock} class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          bind:value={unlockTokenInput}
          placeholder="Paste private access token..."
          minlength="16"
          required
          aria-label="Private access token"
          class="min-w-0 w-full flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        <div class="flex items-center justify-end gap-2">
          <button
            type="submit"
            disabled={isFetching}
            class="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            Unlock
          </button>
          <button
            type="button"
            onclick={() => {
              showUnlock = false;
              unlockTokenInput = '';
            }}
            class="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </form>
    {/if}

    {#if $inboxStore.error}
      <p class="mt-3 text-center text-xs font-medium text-red-600 dark:text-red-400">
        {$inboxStore.error}
      </p>
    {/if}

    <div class="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-700 dark:text-slate-300">
      <label
        class="inline-flex items-center gap-1.5 cursor-pointer select-none font-semibold text-slate-800 dark:text-slate-100"
        title="When checked, only your browser session can read this inbox. Uncheck for a public inbox that accepts mail before opening."
      >
        <input
          type="checkbox"
          bind:checked={isPrivate}
          class="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
        />
        <span class="material-symbols-rounded text-[16px] text-indigo-600 dark:text-indigo-400" aria-hidden="true">
          {isPrivate ? 'lock' : 'lock_open'}
        </span>
        <span>Private Access Token</span>
      </label>

      <button
        type="button"
        onclick={() => (showGenerator = !showGenerator)}
        aria-expanded={showGenerator}
        class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        <span class="material-symbols-rounded text-[15px] text-indigo-600 dark:text-indigo-400" aria-hidden="true">tune</span>
        <span>Generator &amp; +Alias</span>
      </button>

      {#if $inboxStore.inbox?.isPrivate && $inboxStore.accessToken}
        <button
          type="button"
          onclick={copyAccessToken}
          title="Copy your Private Access Token to open this inbox on another browser or device"
          class="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
        >
          <span class="material-symbols-rounded text-[14px]" aria-hidden="true">
            {tokenCopied ? 'check' : 'key'}
          </span>
          <span>{tokenCopied ? 'Token Copied' : 'Copy Token'}</span>
        </button>
      {/if}

      <button
        type="button"
        onclick={() => (showUnlock = !showUnlock)}
        class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
      >
        <span class="material-symbols-rounded text-[14px]" aria-hidden="true">vpn_key</span>
        <span>Unlock with Token</span>
      </button>

      {#if $inboxStore.inbox && localPartInput.trim().toLowerCase() === currentLocalPart}
        <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={$inboxStore.autoRefresh}
            onchange={() => inboxStore.toggleAutoRefresh()}
            class="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <span>Auto-refresh ({$inboxStore.autoRefreshCountdown}s)</span>
        </label>
      {/if}
    </div>

    {#if showGenerator}
      <div class="mt-3 rounded-xl border border-slate-200/90 bg-white p-3.5 text-left dark:border-slate-800 dark:bg-slate-900">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-xs font-semibold text-slate-600 dark:text-slate-400">Style:</span>
            {#each [['random', 'Random'], ['readable', 'Readable'], ['prefix', 'Prefix']] as [styleVal, styleLabel]}
              <button
                type="button"
                onclick={() => (generatorStyle = styleVal as EmailGeneratorStyle)}
                class="rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer {generatorStyle === styleVal
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}"
              >
                {styleLabel}
              </button>
            {/each}
          </div>

          <label class="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span class="font-semibold">Length: <span class="font-mono text-slate-900 dark:text-slate-100">{generatorLength}</span></span>
            <input
              type="range"
              min="6"
              max="32"
              bind:value={generatorLength}
              aria-label="Generated address length"
              class="w-24 accent-indigo-600 cursor-pointer"
            />
          </label>
        </div>

        <div class="mt-2.5 flex flex-wrap items-center gap-2">
          {#if generatorStyle === 'prefix'}
            <input
              type="text"
              bind:value={generatorPrefix}
              placeholder="Prefix (e.g. netflix)"
              maxlength="24"
              aria-label="Address prefix"
              class="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          {/if}
          <button
            type="button"
            disabled={isFetching}
            onclick={handleGenerateWithOptions}
            class="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <span class="material-symbols-rounded text-[15px]" aria-hidden="true">auto_awesome</span>
            Generate
          </button>

          {#if currentLocalPart}
            <div class="ml-auto flex min-w-0 flex-1 items-center gap-1.5 sm:max-w-xs">
              <span class="font-mono text-xs text-slate-400">+</span>
              <input
                type="text"
                bind:value={aliasTagInput}
                placeholder="tag (e.g. shop)"
                maxlength="24"
                aria-label="Plus alias tag"
                class="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={!aliasTagInput.trim()}
                onclick={copyPlusAlias}
                class="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {aliasCopied ? 'Copied!' : 'Copy +Alias'}
              </button>
            </div>
          {/if}
        </div>
      </div>
    {/if}
    <p class="mt-1.5 text-center text-xs text-slate-600 dark:text-slate-400">
      {isPrivate
        ? 'Private mode: protected by a secret token so nobody else can read your emails.'
        : 'Open mode (default): receives mail before opening, anyone with the name can view it.'}
    </p>
  </div>

  <CustomDomainModal open={showCustomDomains} onClose={() => (showCustomDomains = false)} />
</section>

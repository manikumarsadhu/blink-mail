<script lang="ts">
  import { onMount } from 'svelte';
  import {
    blinkApi,
    getStoredDomainToken,
    setStoredDomainToken,
    type CustomDomainItem,
  } from '../services/api.js';
  import { inboxStore } from '../stores/inbox.js';

  let {
    open = false,
    onClose,
  }: {
    open: boolean;
    onClose: () => void;
  } = $props();

  let domains = $state<CustomDomainItem[]>([]);
  let domainInput = $state('');
  let isPrivate = $state(true);
  let domainToken = $state<string | null>(getStoredDomainToken());
  let restoreTokenInput = $state('');
  let loading = $state(false);
  let verifyingDomain = $state<string | null>(null);
  let error = $state<string | null>(null);
  let successMsg = $state<string | null>(null);
  let copiedKey = $state<string | null>(null);

  async function loadList() {
    if (!getStoredDomainToken()) {
      domains = [];
      return;
    }
    try {
      const res = await blinkApi.listCustomDomains();
      domains = res.domains;
    } catch {
      domains = [];
    }
  }

  onMount(() => {
    if (open) void loadList();
  });

  $effect(() => {
    if (open) {
      domainToken = getStoredDomainToken();
      void loadList();
    }
  });

  async function copyText(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      copiedKey = id;
      setTimeout(() => (copiedKey = null), 2000);
    } catch {
      // Ignore clipboard errors
    }
  }

  async function handleAdd(e: Event) {
    e.preventDefault();
    const clean = domainInput.trim().toLowerCase();
    if (!clean) return;
    loading = true;
    error = null;
    successMsg = null;
    try {
      const res = await blinkApi.addCustomDomain(clean, isPrivate);
      if (res.domainToken) {
        setStoredDomainToken(res.domainToken);
        domainToken = res.domainToken;
      }
      domainInput = '';
      await loadList();
      successMsg = `Added ${res.domain}. Add the DNS records below and click Verify.`;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to add domain';
    } finally {
      loading = false;
    }
  }

  async function handleVerify(domain: string) {
    verifyingDomain = domain;
    error = null;
    successMsg = null;
    try {
      await blinkApi.verifyCustomDomain(domain);
      await loadList();
      await inboxStore.loadDomains();
      inboxStore.setSelectedDomain(domain);
      successMsg = `${domain} verified! You can now select @${domain}.`;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Verification failed';
    } finally {
      verifyingDomain = null;
    }
  }

  async function handleDelete(domain: string) {
    error = null;
    successMsg = null;
    try {
      await blinkApi.deleteCustomDomain(domain);
      await loadList();
      await inboxStore.loadDomains();
      successMsg = `Removed ${domain}.`;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to remove domain';
    }
  }

  async function handleRestoreToken(e: Event) {
    e.preventDefault();
    const clean = restoreTokenInput.trim();
    if (clean.length < 16) {
      error = 'Domain key must be at least 16 characters.';
      return;
    }
    setStoredDomainToken(clean);
    domainToken = clean;
    restoreTokenInput = '';
    error = null;
    await loadList();
    await inboxStore.loadDomains();
    successMsg = 'Domain key restored.';
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    role="dialog"
    aria-modal="true"
    aria-label="Custom Domains"
  >
    <div class="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div class="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div>
          <h2 class="text-base font-semibold text-slate-900 dark:text-white">Custom Domains</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Use your own domain privately or publicly with DNS verification.
          </p>
        </div>
        <button
          type="button"
          onclick={onClose}
          class="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
        >
          Close
        </button>
      </div>

      {#if error}
        <div class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      {/if}

      {#if successMsg}
        <div class="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          {successMsg}
        </div>
      {/if}

      <form onsubmit={handleAdd} class="mt-4 space-y-2.5">
        <div class="flex gap-2">
          <input
            type="text"
            bind:value={domainInput}
            placeholder="mail.yourdomain.com"
            required
            class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={loading}
            class="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Adding...' : 'Add Domain'}
          </button>
        </div>
        <label class="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" bind:checked={isPrivate} class="rounded border-slate-300 text-indigo-600" />
          Private domain (only accessible with your Domain Key)
        </label>
      </form>

      {#if domains.length > 0}
        <div class="mt-5 space-y-3">
          {#each domains as item}
            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    @{item.domain}
                  </span>
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase {item.status === 'verified'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'}">
                    {item.status}
                  </span>
                  {#if item.isPrivate}
                    <span class="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Private
                    </span>
                  {/if}
                </div>
                <div class="flex items-center gap-2">
                  {#if item.status === 'pending'}
                    <button
                      type="button"
                      disabled={verifyingDomain === item.domain}
                      onclick={() => handleVerify(item.domain)}
                      class="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                    >
                      {verifyingDomain === item.domain ? 'Checking DNS...' : 'Verify DNS'}
                    </button>
                  {/if}
                  <button
                    type="button"
                    onclick={() => handleDelete(item.domain)}
                    class="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>

              {#if item.status === 'pending'}
                <div class="mt-3 space-y-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <div class="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 font-mono dark:bg-slate-900">
                    <span class="truncate">
                      <strong>TXT</strong> @ → {item.dnsRecords.txt.value}
                    </span>
                    <button
                      type="button"
                      onclick={() => copyText(`${item.domain}-txt`, item.dnsRecords.txt.value)}
                      class="shrink-0 text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      {copiedKey === `${item.domain}-txt` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div class="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 font-mono dark:bg-slate-900">
                    <span class="truncate">
                      <strong>MX</strong> @ → {item.dnsRecords.mx.priority} {item.dnsRecords.mx.value}
                    </span>
                    <button
                      type="button"
                      onclick={() => copyText(`${item.domain}-mx`, item.dnsRecords.mx.value)}
                      class="shrink-0 text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      {copiedKey === `${item.domain}-mx` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}

      <div class="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
        {#if domainToken}
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="text-slate-500 dark:text-slate-400">
              Domain Key (save this to access your private domains elsewhere):
            </span>
            <button
              type="button"
              onclick={() => domainToken && copyText('domain-token', domainToken)}
              class="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copiedKey === 'domain-token' ? 'Copied Key!' : 'Copy Domain Key'}
            </button>
          </div>
        {/if}

        <form onsubmit={handleRestoreToken} class="mt-3 flex gap-2">
          <input
            type="password"
            bind:value={restoreTokenInput}
            placeholder="Paste existing Domain Key to restore..."
            class="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            class="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Restore Key
          </button>
        </form>
      </div>
    </div>
  </div>
{/if}

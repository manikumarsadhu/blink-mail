<script lang="ts">
  import { onMount } from 'svelte';
  import InboxBanner from '../components/InboxBanner.svelte';
  import SplitInbox from '../components/SplitInbox.svelte';
  import { inboxStore } from '../stores/inbox.js';

  let showEmailsPane = $state(false);
  let loadingShowEmails = $state(false);

  onMount(() => {
    inboxStore.hydrateFromSession();

    const interval = setInterval(() => {
      if ($inboxStore.autoRefresh && $inboxStore.accessToken && !$inboxStore.loadingEmails) {
        void inboxStore.refreshEmails();
      }
    }, 10000);

    return () => clearInterval(interval);
  });

  async function handleShowEmails(customLocalPart?: string, isPrivate = true) {
    loadingShowEmails = true;
    try {
      if (customLocalPart) {
        const ok = await inboxStore.generateNewInbox(customLocalPart, isPrivate);
        if (!ok) return;
      } else if (!$inboxStore.inbox) {
        return;
      } else {
        await inboxStore.refreshEmails();
      }
      showEmailsPane = true;
      const first = $inboxStore.emails[0];
      if (first && !$inboxStore.selectedEmail) {
        await inboxStore.openEmail(first.id);
      }
      document.getElementById('blinkmail-split-inbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      loadingShowEmails = false;
    }
  }
</script>

<div class="space-y-6">
  <InboxBanner onShowEmails={handleShowEmails} loading={loadingShowEmails} />

  {#if showEmailsPane}
    <SplitInbox />
  {/if}

  <section class="grid gap-4 sm:grid-cols-3">
    <div class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
      <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path stroke-linecap="round" d="M7 11V7a5 5 0 0110 0v4" />
        </svg>
      </div>
      <h3 class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Private Token Security</h3>
      <p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Unlike public temp-mail sites, SadhuGmail locks private inboxes with a hashed access token — nobody can read your mail even if they guess the address.
      </p>
    </div>

    <div class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
      <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      </div>
      <h3 class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Tracker &amp; XSS Shield</h3>
      <p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Scripts are stripped, HTML runs in a strict sandbox, and tracking pixels stay blocked.
      </p>
    </div>

    <div class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
      <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10" />
          <path stroke-linecap="round" d="M12 6v6l4 2" />
        </svg>
      </div>
      <h3 class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Auto-Purge in 24h</h3>
      <p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Expired inboxes, raw MIME files, and attachments are permanently wiped from disk.
      </p>
    </div>
  </section>
</div>

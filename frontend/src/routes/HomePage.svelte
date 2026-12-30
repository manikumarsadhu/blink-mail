<script lang="ts">
  import { onMount } from 'svelte';
  import InboxBanner from '../components/InboxBanner.svelte';
  import SplitInbox from '../components/SplitInbox.svelte';
  import { inboxStore } from '../stores/inbox.js';

  let showEmailsPane = $state(false);
  let loadingShowEmails = $state(false);

  onMount(() => {
    inboxStore.hydrateFromSession();
    void inboxStore.loadDomains();

    const interval = setInterval(() => {
      inboxStore.tickAutoRefresh();
    }, 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        inboxStore.refreshOnFocus();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      inboxStore.stopStream();
    };
  });

  let activeStreamKey = '';
  $effect(() => {
    const token = $inboxStore.accessToken;
    const enabled = $inboxStore.autoRefresh;
    const nextKey = token && enabled ? token : '';
    if (nextKey === activeStreamKey) return;
    activeStreamKey = nextKey;
    if (nextKey) {
      inboxStore.startStream();
    } else {
      inboxStore.stopStream();
    }
  });

  async function handleShowEmails(customLocalPart?: string, isPrivate = false, domain?: string) {
    loadingShowEmails = true;
    try {
      if (customLocalPart) {
        const ok = await inboxStore.generateNewInbox(customLocalPart, isPrivate, domain);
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
    <p class="text-center text-xs text-slate-600 dark:text-slate-400">
      Note: Emails usually arrive in 2-8 seconds - click Show Emails first, then Refresh.
    </p>
    <SplitInbox />
  {/if}

  <section class="grid gap-4 sm:grid-cols-3">
    <div class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
      <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
        <span class="material-symbols-rounded text-[20px]" aria-hidden="true">lock</span>
      </div>
      <h2 class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Private Token Security</h2>
      <p class="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        Unlike public temp-mail sites, SadhuGmail lets you lock any inbox with a hashed access token - nobody can read your mail even if they guess the address.
      </p>
    </div>

    <div class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
      <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
        <span class="material-symbols-rounded text-[20px]" aria-hidden="true">verified_user</span>
      </div>
      <h2 class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Tracker &amp; XSS Shield</h2>
      <p class="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        Scripts are stripped, HTML runs in a strict sandbox, and tracking pixels stay blocked.
      </p>
    </div>

    <div class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
      <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
        <span class="material-symbols-rounded text-[20px]" aria-hidden="true">auto_delete</span>
      </div>
      <h2 class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Auto-Purge in 24h</h2>
      <p class="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        Expired inboxes, raw MIME files, and attachments are permanently wiped from disk.
      </p>
    </div>
  </section>

  <section class="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80 sm:p-7">
    <h2 class="text-base font-bold text-slate-900 dark:text-white">
      Free Disposable Email for Sign-Ups, OTPs &amp; Privacy
    </h2>
    <p class="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
      SadhuGmail gives you an instant temporary email address on <span class="font-mono text-slate-800 dark:text-slate-200">@sadhugmail.com</span> with zero sign-up.
      Use it as an OTP inbox for verification codes, trial sign-ups, or downloads without exposing your primary inbox to spam, data brokers, or phishing.
      Every message arrives in seconds, renders safely with tracking pixels blocked, and automatically expires after 24 hours.
    </p>

    <div class="mt-6 grid gap-4 border-t border-slate-100 pt-5 dark:border-slate-800 sm:grid-cols-3">
      <div>
        <h3 class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          1. Pick or Generate Address
        </h3>
        <p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Enter any custom username or generate a random disposable email address in one click.
        </p>
      </div>
      <div>
        <h3 class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          2. Receive OTPs &amp; Links
        </h3>
        <p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Watch incoming verification emails arrive live with one-click OTP code copy and highlighted confirmation links.
        </p>
      </div>
      <div>
        <h3 class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          3. Stay Private or Auto-Purge
        </h3>
        <p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Lock any inbox with a Private Access Token across devices, or let it auto-delete cleanly after 24 hours.
        </p>
      </div>
    </div>
  </section>
</div>

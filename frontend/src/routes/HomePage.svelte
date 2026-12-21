<script lang="ts">
  import { onMount } from 'svelte';
  import InboxBanner from '../components/InboxBanner.svelte';
  import InboxList from '../components/InboxList.svelte';
  import EmailDetail from '../components/EmailDetail.svelte';
  import { inboxStore } from '../stores/inbox.js';

  onMount(() => {
    void inboxStore.init();

    const interval = setInterval(() => {
      if ($inboxStore.autoRefresh && $inboxStore.accessToken && !$inboxStore.loadingEmails) {
        void inboxStore.refreshEmails();
      }
    }, 10000);

    return () => clearInterval(interval);
  });
</script>

<div class="space-y-6">
  <InboxBanner />

  {#if $inboxStore.loadingDetail}
    <div class="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
      Loading email...
    </div>
  {:else if $inboxStore.selectedEmail}
    <EmailDetail email={$inboxStore.selectedEmail} />
  {:else}
    <InboxList />
  {/if}

  <section class="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
    <h2 class="text-base font-semibold text-slate-900">Why BlinkMail?</h2>
    <div class="mt-3 grid gap-4 sm:grid-cols-3">
      <div>
        <h3 class="font-medium text-slate-800">Zero Registration</h3>
        <p class="mt-1 text-xs leading-relaxed">
          Your disposable address and private access token are generated instantly for your session.
        </p>
      </div>
      <div>
        <h3 class="font-medium text-slate-800">Safe HTML Rendering</h3>
        <p class="mt-1 text-xs leading-relaxed">
          Scripts, trackers, and remote images are blocked by default before messages ever render.
        </p>
      </div>
      <div>
        <h3 class="font-medium text-slate-800">Automatic Deletion</h3>
        <p class="mt-1 text-xs leading-relaxed">
          Inboxes, raw MIME data, and attachments automatically expire and are permanently purged.
        </p>
      </div>
    </div>
  </section>
</div>

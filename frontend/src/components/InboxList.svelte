<script lang="ts">
  import { inboxStore } from '../stores/inbox.js';
  import { formatRelativeDate } from '../utils/format.js';

  function getInitial(name: string, email: string): string {
    const src = (name || email || '?').trim();
    return src.charAt(0).toUpperCase();
  }
</script>

<section class="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
  <div class="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
    <div class="flex items-center gap-2.5">
      <h2 class="text-sm font-semibold text-slate-900 dark:text-white">Inbox</h2>
      <span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        {$inboxStore.emails.length}
      </span>
    </div>
    {#if $inboxStore.loadingEmails}
      <span class="inline-flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400">
        <span class="h-1.5 w-1.5 animate-ping rounded-full bg-indigo-500"></span>
        Syncing...
      </span>
    {/if}
  </div>

  {#if $inboxStore.error}
    <div class="border-b border-red-200 bg-red-50 px-5 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {$inboxStore.error}
    </div>
  {/if}

  {#if $inboxStore.emails.length === 0}
    <div class="px-6 py-16 text-center">
      <div class="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
        <svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </div>
      <p class="mt-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
        Your inbox is empty. Waiting for incoming emails...
      </p>
      <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Messages sent to your temporary address appear here automatically.
      </p>
    </div>
  {:else}
    <ul class="divide-y divide-slate-100 dark:divide-slate-800/80">
      {#each $inboxStore.emails as email (email.id)}
        <li
          class="group relative flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50 {!email.isRead
            ? 'bg-indigo-50/30 dark:bg-indigo-500/5'
            : ''}"
        >
          {#if !email.isRead}
            <span class="absolute inset-y-2 left-0 w-1 rounded-r-full bg-indigo-600 dark:bg-indigo-400"></span>
          {/if}

          <button
            type="button"
            onclick={() => inboxStore.openEmail(email.id)}
            class="flex min-w-0 flex-1 items-center gap-3.5 text-left cursor-pointer"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold {!email.isRead
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}"
            >
              {getInitial(email.senderName, email.senderEmail)}
            </span>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span
                  class="truncate text-sm {email.isRead
                    ? 'font-medium text-slate-700 dark:text-slate-300'
                    : 'font-bold text-slate-900 dark:text-white'}"
                >
                  {email.senderName || email.senderEmail}
                </span>
                <span class="hidden sm:inline truncate text-xs text-slate-400 dark:text-slate-500">
                  &lt;{email.senderEmail}&gt;
                </span>
              </div>
              <div class="mt-0.5 flex items-center gap-2">
                <p
                  class="truncate text-sm {email.isRead
                    ? 'text-slate-500 dark:text-slate-400'
                    : 'font-semibold text-slate-800 dark:text-slate-100'}"
                >
                  {email.subject || '(No Subject)'}
                </p>
                {#if email.hasAttachments}
                  <span
                    class="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    title="{email.attachmentCount} attachment(s)"
                  >
                    📎 {email.attachmentCount}
                  </span>
                {/if}
              </div>
            </div>
          </button>

          <div class="flex shrink-0 items-center gap-2.5">
            <span class="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
              {formatRelativeDate(email.receivedAt)}
            </span>
            <button
              type="button"
              onclick={() => inboxStore.deleteEmail(email.id)}
              class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400 cursor-pointer"
              title="Delete email"
              aria-label="Delete email"
            >
              <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

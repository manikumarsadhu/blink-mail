<script lang="ts">
  import { inboxStore } from '../stores/inbox.js';
  import { formatRelativeDate } from '../utils/format.js';
</script>

<section class="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
  <div class="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
    <h2 class="text-sm font-semibold text-slate-900">Inbox</h2>
    {#if $inboxStore.loadingEmails}
      <span class="text-xs text-slate-500">Checking for new mail...</span>
    {/if}
  </div>

  {#if $inboxStore.error}
    <div class="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">
      {$inboxStore.error}
    </div>
  {/if}

  {#if $inboxStore.emails.length === 0}
    <div class="px-6 py-14 text-center">
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </div>
      <p class="mt-3 text-sm font-medium text-slate-700">
        Your inbox is empty. Waiting for incoming emails...
      </p>
      <p class="mt-1 text-xs text-slate-500">
        New messages appear automatically when sent to your temporary address.
      </p>
    </div>
  {:else}
    <ul class="divide-y divide-slate-100">
      {#each $inboxStore.emails as email (email.id)}
        <li class="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50 transition-colors">
          <button
            type="button"
            onclick={() => inboxStore.openEmail(email.id)}
            class="min-w-0 flex-1 text-left cursor-pointer"
          >
            <div class="flex items-center gap-2">
              {#if !email.isRead}
                <span class="h-2 w-2 shrink-0 rounded-full bg-blue-600" title="Unread"></span>
              {/if}
              <span class="truncate text-sm {email.isRead ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}">
                {email.senderName || email.senderEmail}
              </span>
              <span class="hidden sm:inline truncate text-xs text-slate-400">
                &lt;{email.senderEmail}&gt;
              </span>
            </div>
            <div class="mt-1 flex items-center gap-2">
              <p class="truncate text-sm {email.isRead ? 'text-slate-600' : 'font-medium text-slate-900'}">
                {email.subject || '(No Subject)'}
              </p>
              {#if email.hasAttachments}
                <span
                  class="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600"
                  title="{email.attachmentCount} attachment(s)"
                >
                  📎 {email.attachmentCount}
                </span>
              {/if}
            </div>
          </button>

          <div class="flex shrink-0 items-center gap-3">
            <span class="text-xs text-slate-500 whitespace-nowrap">
              {formatRelativeDate(email.receivedAt)}
            </span>
            <button
              type="button"
              onclick={() => inboxStore.deleteEmail(email.id)}
              class="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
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

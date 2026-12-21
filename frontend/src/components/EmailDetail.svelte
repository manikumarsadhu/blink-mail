<script lang="ts">
  import type { EmailDetail } from '../../../shared/types/index.js';
  import { blinkApi } from '../services/api.js';
  import { inboxStore } from '../stores/inbox.js';
  import { formatBytes, formatRelativeDate } from '../utils/format.js';
  import { buildSandboxedSrcDoc, sanitizeEmailHtml } from '../utils/sanitize.js';

  let { email }: { email: EmailDetail } = $props();

  let viewMode = $state<'html' | 'text'>('html');
  let allowRemoteImages = $state(false);
  let downloadError = $state<string | null>(null);

  $effect(() => {
    // Reset per-email view state when switching messages
    email.id;
    allowRemoteImages = false;
    downloadError = null;
    viewMode = email.htmlBody ? 'html' : 'text';
  });

  let sanitized = $derived(
    email.htmlBody ? sanitizeEmailHtml(email.htmlBody, allowRemoteImages) : null
  );
  let srcDoc = $derived(sanitized ? buildSandboxedSrcDoc(sanitized.html) : '');

  async function handleDownload(attachmentId: string, filename: string) {
    const token = $inboxStore.accessToken;
    if (!token) return;
    downloadError = null;
    try {
      await blinkApi.downloadAttachment(token, attachmentId, filename);
    } catch (err) {
      downloadError = err instanceof Error ? err.message : 'Download failed.';
    }
  }
</script>

<section class="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
  <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
    <button
      type="button"
      onclick={() => inboxStore.closeEmail()}
      class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
    >
      ← Back to Inbox
    </button>

    <div class="flex items-center gap-2">
      {#if email.htmlBody && email.textBody}
        <div class="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
          <button
            type="button"
            onclick={() => (viewMode = 'html')}
            class="rounded-md px-2.5 py-1 font-medium cursor-pointer {viewMode === 'html'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900'}"
          >
            HTML
          </button>
          <button
            type="button"
            onclick={() => (viewMode = 'text')}
            class="rounded-md px-2.5 py-1 font-medium cursor-pointer {viewMode === 'text'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900'}"
          >
            Plain Text
          </button>
        </div>
      {/if}

      <button
        type="button"
        onclick={() => inboxStore.deleteEmail(email.id)}
        class="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
      >
        Delete
      </button>
    </div>
  </div>

  <div class="border-b border-slate-100 px-5 py-4 space-y-1.5">
    <h2 class="text-lg font-semibold text-slate-900">
      {email.subject || '(No Subject)'}
    </h2>
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <div>
        <span class="font-medium text-slate-800">From:</span>
        {email.senderName ? `${email.senderName} <${email.senderEmail}>` : email.senderEmail}
      </div>
      <div>
        <span class="font-medium text-slate-800">Received:</span>
        {formatRelativeDate(email.receivedAt)}
      </div>
    </div>
    <div class="text-xs text-slate-500">
      <span class="font-medium text-slate-700">To:</span>
      {email.recipientEmail}
    </div>
  </div>

  {#if viewMode === 'html' && sanitized && sanitized.blockedRemoteImages > 0 && !allowRemoteImages}
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-800">
      <span>
        {sanitized.blockedRemoteImages} remote image(s) blocked to protect your privacy.
      </span>
      <button
        type="button"
        onclick={() => (allowRemoteImages = true)}
        class="rounded border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
      >
        Load remote images
      </button>
    </div>
  {/if}

  <div class="p-5">
    {#if viewMode === 'html' && email.htmlBody}
      <iframe
        title="Sanitized email content"
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        srcdoc={srcDoc}
        class="w-full min-h-[360px] rounded-lg border border-slate-200 bg-white"
      ></iframe>
    {:else if email.textBody}
      <pre class="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800">{email.textBody}</pre>
    {:else}
      <p class="text-sm text-slate-500 italic">This message has no readable body content.</p>
    {/if}
  </div>

  {#if email.attachments.length > 0}
    <div class="border-t border-slate-200 bg-slate-50 px-5 py-4">
      <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">
        Attachments ({email.attachments.length})
      </h3>
      {#if downloadError}
        <p class="mt-2 text-xs text-red-600">{downloadError}</p>
      {/if}
      <ul class="mt-2.5 flex flex-wrap gap-2">
        {#each email.attachments as att (att.id)}
          <li>
            <button
              type="button"
              onclick={() => handleDownload(att.id, att.originalFilename)}
              class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <span>📎 {att.originalFilename}</span>
              <span class="text-slate-400">({formatBytes(att.fileSize)})</span>
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</section>

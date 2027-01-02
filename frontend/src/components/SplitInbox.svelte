<script lang="ts">
  import { blinkApi } from '../services/api.js';
  import { inboxStore } from '../stores/inbox.js';
  import { formatBytes, formatRelativeDate } from '../utils/format.js';
  import { extractOtp, extractVerificationLinks } from '../utils/otp.js';
  import { buildSandboxedSrcDoc, sanitizeEmailHtml } from '../utils/sanitize.js';
  import AuthDiagnosticsBadges from './AuthDiagnosticsBadges.svelte';

  let viewMode = $state<'html' | 'text'>('html');
  let allowRemoteImages = $state(false);
  let downloadError = $state<string | null>(null);
  let otpCopied = $state(false);
  let copiedLinkUrl = $state<string | null>(null);
  let searchQuery = $state('');

  let selectedEmail = $derived($inboxStore.selectedEmail);
  let normalizedQuery = $derived(searchQuery.trim().toLowerCase());
  let filteredEmails = $derived(
    normalizedQuery
      ? $inboxStore.emails.filter(
          (e) =>
            e.subject.toLowerCase().includes(normalizedQuery) ||
            e.senderName.toLowerCase().includes(normalizedQuery) ||
            e.senderEmail.toLowerCase().includes(normalizedQuery)
        )
      : $inboxStore.emails
  );
  let detectedOtp = $derived(selectedEmail ? extractOtp(selectedEmail) : null);
  let verificationLinks = $derived(selectedEmail ? extractVerificationLinks(selectedEmail) : []);

  $effect(() => {
    selectedEmail?.id;
    allowRemoteImages = false;
    downloadError = null;
    otpCopied = false;
    copiedLinkUrl = null;
    viewMode = selectedEmail?.htmlBody ? 'html' : 'text';
  });

  async function copyOtp(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      otpCopied = true;
      setTimeout(() => (otpCopied = false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      copiedLinkUrl = url;
      setTimeout(() => {
        if (copiedLinkUrl === url) copiedLinkUrl = null;
      }, 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  }

  let sanitized = $derived(
    selectedEmail?.htmlBody ? sanitizeEmailHtml(selectedEmail.htmlBody, allowRemoteImages) : null
  );
  let srcDoc = $derived(sanitized ? buildSandboxedSrcDoc(sanitized.html, allowRemoteImages) : '');

  const RISKY_EXT_RE =
    /\.(exe|msi|bat|cmd|ps1|vbs|vbe|js|jse|wsf|scr|pif|com|hta|html|htm|svg|jar|app|dmg|pkg|sh)$/i;

  function isRiskyAttachment(filename: string): boolean {
    return RISKY_EXT_RE.test(filename.trim());
  }

  async function handleDownload(attachmentId: string, filename: string) {
    const token = $inboxStore.accessToken;
    if (!token) return;
    if (
      isRiskyAttachment(filename) &&
      !window.confirm(
        `Warning: "${filename}" is an executable or script file type that can be unsafe to open locally. Download anyway?`
      )
    ) {
      return;
    }
    downloadError = null;
    try {
      await blinkApi.downloadAttachment(token, attachmentId, filename);
    } catch (err) {
      downloadError = err instanceof Error ? err.message : 'Download failed.';
    }
  }
</script>

<section
  id="blinkmail-split-inbox"
  class="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
>
  {#if $inboxStore.error}
    <div class="border-b border-red-200 bg-red-50 px-5 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {$inboxStore.error}
    </div>
  {/if}

  <div class="grid min-h-[520px] grid-cols-1 lg:grid-cols-[340px_1fr]">
    <!-- Left Pane: Total Mails List -->
    <aside class="flex flex-col border-b border-slate-200/80 dark:border-slate-800 lg:border-b-0 lg:border-r">
      <div class="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div class="flex items-center gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Inbox
          </span>
          <span class="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            {$inboxStore.emails.length}
          </span>
        </div>

        <button
          type="button"
          onclick={() => inboxStore.refreshEmails()}
          disabled={$inboxStore.loadingEmails}
          title="Refresh emails"
          class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
        >
          <svg
            class="h-3.5 w-3.5 {$inboxStore.loadingEmails ? 'animate-spin' : ''}"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h5M20 20v-5h-5M5.6 15A8 8 0 0019 9M18.4 9A8 8 0 005 15" />
          </svg>
          Refresh
        </button>
      </div>

      {#if $inboxStore.emails.length > 0}
        <div class="border-b border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
          <div class="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 focus-within:border-indigo-500 dark:border-slate-700/80 dark:bg-slate-950/60">
            <span class="material-symbols-rounded text-[16px] text-slate-400" aria-hidden="true">search</span>
            <input
              type="text"
              bind:value={searchQuery}
              placeholder="Search sender or subject..."
              aria-label="Search inbox messages"
              class="min-w-0 w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {#if searchQuery}
              <button
                type="button"
                onclick={() => (searchQuery = '')}
                aria-label="Clear search"
                class="rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <span class="material-symbols-rounded text-[15px]" aria-hidden="true">close</span>
              </button>
            {/if}
          </div>
        </div>
      {/if}

      {#if $inboxStore.loadingEmails && $inboxStore.emails.length === 0}
        <div class="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <svg class="h-7 w-7 animate-spin text-indigo-600 dark:text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" d="M12 3a9 9 0 109 9" />
          </svg>
          <p class="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">Fetching emails...</p>
        </div>
      {:else if $inboxStore.emails.length === 0}
        <div class="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
            <span class="material-symbols-rounded text-[24px]" aria-hidden="true">mark_email_unread</span>
          </div>
          <p class="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">No messages yet</p>
          <p class="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Emails usually arrive in 2–8 seconds. Click Refresh or enable Auto-refresh.
          </p>
        </div>
      {:else if filteredEmails.length === 0}
        <div class="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <span class="material-symbols-rounded text-[28px] text-slate-400" aria-hidden="true">search_off</span>
          <p class="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">No matching messages</p>
          <button
            type="button"
            onclick={() => (searchQuery = '')}
            class="mt-2 rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            Clear search
          </button>
        </div>
      {:else}
        <ul class="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[260px] lg:max-h-[460px] dark:divide-slate-800/80">
          {#each filteredEmails as email (email.id)}
            <li>
              <button
                type="button"
                onclick={() => {
                  void inboxStore.openEmail(email.id);
                  if (window.innerWidth < 1024) {
                    document.getElementById('blinkmail-email-reader')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                class="relative w-full px-4 py-3.5 text-left transition-colors cursor-pointer {selectedEmail?.id === email.id
                  ? 'bg-indigo-50/80 dark:bg-indigo-500/15'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}"
              >
                {#if selectedEmail?.id === email.id}
                  <span class="absolute inset-y-0 left-0 w-1 bg-amber-500 dark:bg-indigo-400"></span>
                {:else if !email.isRead}
                  <span class="absolute inset-y-2 left-0 w-1 rounded-r-full bg-indigo-600 dark:bg-indigo-400"></span>
                {/if}

                <div class="flex items-baseline justify-between gap-2">
                  <span
                    class="truncate text-sm {email.isRead
                      ? 'font-medium text-slate-700 dark:text-slate-300'
                      : 'font-bold text-slate-900 dark:text-white'}"
                  >
                    {email.senderName || email.senderEmail}
                  </span>
                  <span class="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
                    {formatRelativeDate(email.receivedAt)}
                  </span>
                </div>

                <div class="mt-1 flex items-center justify-between gap-2">
                  <p
                    class="truncate text-xs {email.isRead
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'font-semibold text-slate-800 dark:text-slate-200'}"
                  >
                    {email.subject || '(No Subject)'}
                  </p>
                  {#if email.hasAttachments}
                    <span class="shrink-0 inline-flex items-center gap-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      <span class="material-symbols-rounded text-[14px]" aria-hidden="true">attach_file</span>
                      {email.attachmentCount}
                    </span>
                  {/if}
                </div>
              </button>
            </li>
          {/each}
        </ul>
      {/if}

      <div class="border-t border-slate-200/80 bg-slate-50/60 px-4 py-2 text-center text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
        {#if normalizedQuery}
          {filteredEmails.length} of {$inboxStore.emails.length} {$inboxStore.emails.length === 1 ? 'email' : 'emails'}
        {:else}
          {$inboxStore.emails.length} {$inboxStore.emails.length === 1 ? 'email' : 'emails'} • page 1
        {/if}
      </div>
    </aside>

    <!-- Right Pane: Selected Email Detail -->
    <div id="blinkmail-email-reader" class="flex min-w-0 flex-col">
      {#if $inboxStore.loadingDetail}
        <div class="flex flex-1 items-center justify-center p-12 text-sm text-slate-500 dark:text-slate-400">
          Loading message...
        </div>
      {:else if selectedEmail}
        <div class="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <h2 class="text-lg font-bold text-slate-900 dark:text-white">
              {selectedEmail.subject || '(No Subject)'}
            </h2>

            <div class="flex items-center gap-2">
              {#if selectedEmail.htmlBody && selectedEmail.textBody}
                <div class="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onclick={() => (viewMode = 'html')}
                    class="rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer {viewMode === 'html'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
                  >
                    HTML
                  </button>
                  <button
                    type="button"
                    onclick={() => (viewMode = 'text')}
                    class="rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer {viewMode === 'text'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
                  >
                    Plain Text
                  </button>
                </div>
              {/if}

              <button
                type="button"
                onclick={() => inboxStore.deleteEmail(selectedEmail.id)}
                class="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>

          <div class="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
            <div>
              <span class="font-semibold text-slate-800 dark:text-slate-200">From:</span>
              {selectedEmail.senderName
                ? `${selectedEmail.senderName} <${selectedEmail.senderEmail}>`
                : selectedEmail.senderEmail}
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span class="font-semibold text-slate-800 dark:text-slate-200">To:</span>
                <span class="font-mono">{selectedEmail.recipientEmail}</span>
              </div>
              <span>{formatRelativeDate(selectedEmail.receivedAt)}</span>
            </div>
            {#if selectedEmail.authDiagnostics}
              <AuthDiagnosticsBadges auth={selectedEmail.authDiagnostics} />
            {/if}
          </div>
        </div>

        {#if detectedOtp}
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/80 bg-indigo-50/80 px-5 py-2.5 dark:border-indigo-500/30 dark:bg-indigo-500/10">
            <div class="flex items-center gap-2 text-xs font-medium text-indigo-900 dark:text-indigo-200">
              <span class="material-symbols-rounded text-[16px] text-indigo-600 dark:text-indigo-400" aria-hidden="true">pin</span>
              <span>Verification code:</span>
              <span class="rounded-lg bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-wider text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300">
                {detectedOtp}
              </span>
            </div>
            <button
              type="button"
              onclick={() => copyOtp(detectedOtp)}
              class="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <span class="material-symbols-rounded text-[14px]" aria-hidden="true">
                {otpCopied ? 'check' : 'content_copy'}
              </span>
              <span>{otpCopied ? 'Copied' : 'Copy OTP'}</span>
            </button>
          </div>
        {/if}

        {#if verificationLinks.length > 0}
          <div class="space-y-2 border-b border-emerald-200/80 bg-emerald-50/70 px-5 py-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            {#each verificationLinks as link (link.url)}
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-2 text-xs font-medium text-emerald-900 dark:text-emerald-200">
                  <span class="material-symbols-rounded shrink-0 text-[16px] text-emerald-600 dark:text-emerald-400" aria-hidden="true">link</span>
                  <span class="truncate">{link.label}</span>
                  <span class="shrink-0 rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[11px] text-emerald-700 dark:bg-slate-900 dark:text-emerald-300">
                    {link.host}
                  </span>
                </div>
                <div class="flex shrink-0 items-center gap-1.5">
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    class="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                  >
                    <span>Open</span>
                    <span class="material-symbols-rounded text-[14px]" aria-hidden="true">open_in_new</span>
                  </a>
                  <button
                    type="button"
                    onclick={() => copyLink(link.url)}
                    class="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer"
                  >
                    <span class="material-symbols-rounded text-[14px]" aria-hidden="true">
                      {copiedLinkUrl === link.url ? 'check' : 'content_copy'}
                    </span>
                    <span>{copiedLinkUrl === link.url ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            {/each}
          </div>
        {/if}

        {#if viewMode === 'html' && sanitized && sanitized.blockedRemoteImages > 0 && !allowRemoteImages}
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <span class="inline-flex items-center gap-1.5">
              <span class="material-symbols-rounded text-[16px]" aria-hidden="true">shield</span>
              {sanitized.blockedRemoteImages} image(s) hidden to load faster &amp; protect privacy.
            </span>
            <button
              type="button"
              onclick={() => (allowRemoteImages = true)}
              class="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-500/20 cursor-pointer"
            >
              Show pictures
            </button>
          </div>
        {/if}

        <div class="flex-1 p-5">
          {#if viewMode === 'html' && selectedEmail.htmlBody}
            <iframe
              title="Sanitized email content"
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcdoc={srcDoc}
              class="min-h-[380px] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-700"
            ></iframe>
          {:else if selectedEmail.textBody}
            <pre class="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800 dark:text-slate-200">{selectedEmail.textBody}</pre>
          {:else}
            <p class="text-sm italic text-slate-500 dark:text-slate-400">
              This message has no readable body content.
            </p>
          {/if}
        </div>

        {#if selectedEmail.attachments.length > 0}
          <div class="border-t border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/60">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Attachments ({selectedEmail.attachments.length})
            </h3>
            {#if downloadError}
              <p class="mt-2 text-xs text-red-600 dark:text-red-400">{downloadError}</p>
            {/if}
            <ul class="mt-2.5 flex flex-wrap gap-2">
              {#each selectedEmail.attachments as att (att.id)}
                {@const risky = isRiskyAttachment(att.originalFilename)}
                <li>
                  <button
                    type="button"
                    onclick={() => handleDownload(att.id, att.originalFilename)}
                    title={risky ? 'Potentially unsafe executable or script file' : 'Download attachment'}
                    class="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer {risky
                      ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}"
                  >
                    <span class="material-symbols-rounded text-[16px]" aria-hidden="true">
                      {risky ? 'warning' : 'attach_file'}
                    </span>
                    <span>{att.originalFilename}</span>
                    {#if risky}
                      <span class="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900 dark:bg-amber-500/30 dark:text-amber-200">
                        Risky
                      </span>
                    {/if}
                    <span class="text-slate-400 dark:text-slate-500">({formatBytes(att.fileSize)})</span>
                  </button>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      {:else}
        <div class="flex flex-1 flex-col items-center justify-center p-12 text-center">
          <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <p class="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">
            Select an email to read
          </p>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Choose a message from the left list to inspect its contents safely.
          </p>
        </div>
      {/if}
    </div>
  </div>
</section>

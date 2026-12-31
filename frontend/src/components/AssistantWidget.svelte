<script lang="ts">
  import { tick } from 'svelte';
  import { blinkApi } from '../services/api.js';
  import { inboxStore } from '../stores/inbox.js';
  import { currentRoute } from '../utils/router.js';

  interface ChatMessage {
    role: 'user' | 'assistant';
    text: string;
    source?: 'builtin' | 'ai';
  }

  const QUICK_PROMPTS = [
    'Use my custom domain on another browser',
    'Private Access Token vs Domain Key',
    'How to verify a custom domain DNS?',
    'How long do emails stay before expiry?',
  ];

  let open = $state(false);
  let input = $state('');
  let loading = $state(false);
  let messages = $state<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hi! Ask me anything about SadhuGmail—private tokens, custom domains, DNS setup, or troubleshooting errors.',
      source: 'builtin',
    },
  ]);
  let listEl: HTMLDivElement | undefined = $state();

  function formatSafeHtml(raw: string): string {
    const escaped = raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return escaped
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code class="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] dark:bg-slate-800">$1</code>')
      .replace(/\n/g, '<br />');
  }

  async function scrollToBottom() {
    await tick();
    if (listEl) {
      listEl.scrollTop = listEl.scrollHeight;
    }
  }

  async function sendQuestion(text?: string) {
    const q = (text ?? input).trim();
    if (!q || loading) return;

    if (!text) input = '';
    const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    messages = [...messages, { role: 'user', text: q }];
    loading = true;
    await scrollToBottom();

    try {
      const res = await blinkApi.askAssistant({
        message: q,
        history,
        context: {
          route: $currentRoute,
          ...($inboxStore.error ? { lastError: $inboxStore.error } : {}),
          hasInbox: Boolean($inboxStore.inbox),
          ...(typeof $inboxStore.inbox?.isPrivate === 'boolean'
            ? { isPrivate: $inboxStore.inbox.isPrivate }
            : {}),
        },
      });
      messages = [
        ...messages,
        { role: 'assistant', text: res.reply, source: res.source },
      ];
    } catch (err) {
      messages = [
        ...messages,
        {
          role: 'assistant',
          text:
            err instanceof Error
              ? `Sorry, I could not process that right now (${err.message}).`
              : 'Sorry, I could not process that right now.',
          source: 'builtin',
        },
      ];
    } finally {
      loading = false;
      await scrollToBottom();
    }
  }

  function handleSubmit(e: Event) {
    e.preventDefault();
    void sendQuestion();
  }
</script>

<div class="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 sm:bottom-6 sm:right-6">
  {#if open}
    <section
      aria-label="SadhuGmail Assistant"
      class="flex h-[28rem] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
    >
      <header class="flex items-center justify-between border-b border-slate-100 bg-indigo-600 px-4 py-3 text-white dark:border-slate-800">
        <div class="flex items-center gap-2">
          <span class="material-symbols-rounded text-[20px]" aria-hidden="true">smart_toy</span>
          <div>
            <h2 class="text-sm font-semibold leading-tight">SadhuGmail Assistant</h2>
            <p class="text-[11px] text-indigo-100">Instant help &amp; troubleshooting</p>
          </div>
        </div>
        <button
          type="button"
          onclick={() => (open = false)}
          aria-label="Close assistant"
          class="rounded-lg p-1 text-indigo-100 hover:bg-indigo-500/50 hover:text-white cursor-pointer"
        >
          <span class="material-symbols-rounded text-[18px]" aria-hidden="true">close</span>
        </button>
      </header>

      <div bind:this={listEl} class="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
        {#if $inboxStore.error}
          <button
            type="button"
            onclick={() => void sendQuestion(`Why am I seeing this error: "${$inboxStore.error}"?`)}
            class="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left text-[11px] font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200 cursor-pointer"
          >
            <span class="truncate">Troubleshoot: {$inboxStore.error}</span>
            <span class="shrink-0 font-semibold underline">Fix</span>
          </button>
        {/if}

        {#each messages as msg}
          <div class="flex {msg.role === 'user' ? 'justify-end' : 'justify-start'}">
            <div
              class="max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed {msg.role === 'user'
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200/80 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200'}"
            >
              {#if msg.role === 'assistant'}
                <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                <div>{@html formatSafeHtml(msg.text)}</div>
              {:else}
                <div>{msg.text}</div>
              {/if}
            </div>
          </div>
        {/each}

        {#if loading}
          <div class="flex justify-start">
            <div class="rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              Thinking...
            </div>
          </div>
        {/if}

        {#if messages.length <= 1}
          <div class="flex flex-wrap gap-1.5 pt-1">
            {#each QUICK_PROMPTS as prompt}
              <button
                type="button"
                onclick={() => void sendQuestion(prompt)}
                class="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-indigo-500/40 cursor-pointer"
              >
                {prompt}
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <form onsubmit={handleSubmit} class="flex items-center gap-2 border-t border-slate-100 p-2.5 dark:border-slate-800">
        <input
          type="text"
          bind:value={input}
          placeholder="Ask a question..."
          maxlength="500"
          disabled={loading}
          aria-label="Ask SadhuGmail Assistant"
          class="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          <span class="material-symbols-rounded text-[16px]" aria-hidden="true">send</span>
        </button>
      </form>
    </section>
  {/if}

  <button
    type="button"
    onclick={() => (open = !open)}
    aria-expanded={open}
    aria-label="Toggle SadhuGmail Assistant"
    class="relative inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/30 hover:bg-indigo-700 transition-colors cursor-pointer"
  >
    <span class="material-symbols-rounded text-[18px]" aria-hidden="true">
      {open ? 'close' : 'smart_toy'}
    </span>
    <span>{open ? 'Close Help' : 'Ask AI Help'}</span>
    {#if !open && $inboxStore.error}
      <span class="absolute -right-0.5 -top-0.5 flex h-3 w-3">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
        <span class="relative inline-flex h-3 w-3 rounded-full bg-amber-500"></span>
      </span>
    {/if}
  </button>
</div>

<script lang="ts">
  import { extractOtp, extractVerificationLinks } from '../utils/otp.js';
  import { buildSandboxedSrcDoc, sanitizeEmailHtml } from '../utils/sanitize.js';

  const SAMPLE_TEMPLATE = `<!doctype html>
<html>
  <body style="font-family: Arial, sans-serif; background: #f8fafc; padding: 24px;">
    <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 24px; border: 1px solid #e2e8f0;">
      <h2 style="margin: 0 0 12px; color: #0f172a;">Verify your account</h2>
      <p style="color: #475569; line-height: 1.6;">
        Use the verification code below to finish signing in:
      </p>
      <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px; color: #4f46e5; margin: 16px 0;">
        482910
      </p>
      <p style="margin: 20px 0;">
        <a href="https://example.com/verify?token=demo123" style="display: inline-block; background: #4f46e5; color: #ffffff; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: 600;">
          Verify Email Address
        </a>
      </p>
      <img src="https://tracker.example.com/open.png" alt="tracking pixel" width="1" height="1" />
    </div>
  </body>
</html>`;

  let htmlInput = $state(SAMPLE_TEMPLATE);
  let loadedFilename = $state<string | null>(null);
  let allowRemoteImages = $state(false);
  let viewport = $state<'desktop' | 'mobile'>('desktop');
  let layout = $state<'stacked' | 'split'>('stacked');
  let isDragging = $state(false);
  let fileError = $state<string | null>(null);
  let cleanCopied = $state(false);
  let sourceCopied = $state(false);
  let showVariables = $state(true);
  let variableValues = $state<Record<string, string>>({});

  let detectedVariables = $derived.by(() => {
    const found = new Set<string>();
    const regex = /\{\{\{?\s*([a-zA-Z0-9_.-]+)\s*\}\}\}?/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(htmlInput)) !== null) {
      if (match[1]) found.add(match[1]);
    }
    return Array.from(found);
  });

  let renderedHtml = $derived.by(() => {
    if (!htmlInput.trim()) return '';
    let out = htmlInput.replace(/\{\{\{?\s*([a-zA-Z0-9_.-]+)\s*\}\}\}?/g, (full, name: string) => {
      const val = variableValues[name];
      return val !== undefined && val !== '' ? val : full;
    });
    // Strip Mustache section wrappers {{#var}}...{{/var}} when var has a value
    out = out.replace(/\{\{\s*[#/]\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, name: string) => {
      const val = variableValues[name];
      return val !== undefined && val !== '' ? '' : full;
    });
    return out;
  });

  function isImageVar(name: string): boolean {
    return /(logo|img|image|avatar|banner|icon|photo)/i.test(name);
  }

  function handleVariableImage(name: string, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || file.size > MAX_PREVIEW_BYTES) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        variableValues = { ...variableValues, [name]: reader.result };
      }
    };
    reader.readAsDataURL(file);
  }

  async function copyWithFeedback(text: string | undefined, setCopied: (v: boolean) => void) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  }

  function copyCleanHtml() {
    void copyWithFeedback(sanitized?.html, (v) => (cleanCopied = v));
  }

  function copySourceHtml() {
    void copyWithFeedback(htmlInput, (v) => (sourceCopied = v));
  }

  const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;

  let sanitized = $derived(
    renderedHtml ? sanitizeEmailHtml(renderedHtml, allowRemoteImages) : null
  );
  let srcDoc = $derived(sanitized ? buildSandboxedSrcDoc(sanitized.html, allowRemoteImages) : '');
  let detectedOtp = $derived(
    renderedHtml
      ? extractOtp({ subject: '', textBody: null, htmlBody: renderedHtml })
      : null
  );
  let verificationLinks = $derived(
    renderedHtml
      ? extractVerificationLinks({ textBody: null, htmlBody: renderedHtml })
      : []
  );

  async function loadFile(file: File | undefined) {
    if (!file) return;
    fileError = null;
    if (file.size > MAX_PREVIEW_BYTES) {
      fileError = 'File exceeds 2 MB preview limit.';
      return;
    }
    try {
      htmlInput = await file.text();
      loadedFilename = file.name;
      allowRemoteImages = false;
    } catch {
      fileError = 'Could not read the selected file.';
    }
  }

  function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    void loadFile(input.files?.[0]);
    input.value = '';
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    isDragging = false;
    void loadFile(e.dataTransfer?.files?.[0]);
  }
</script>

<article class="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
  <div class="flex flex-wrap items-start justify-between gap-4">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
        HTML to Email Converter Online
      </h1>
      <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Get clean email code in seconds — upload or paste HTML to sanitize scripts, block trackers, and preview desktop &amp; mobile rendering locally in your browser.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <label class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors cursor-pointer">
        <span class="material-symbols-rounded text-[16px]" aria-hidden="true">upload_file</span>
        <span>Upload .html</span>
        <input
          type="file"
          accept=".html,.htm,.txt,text/html"
          onchange={handleFileChange}
          class="sr-only"
        />
      </label>
      <button
        type="button"
        disabled={!sanitized?.html}
        onclick={copyCleanHtml}
        class="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
      >
        <span class="material-symbols-rounded text-[15px]" aria-hidden="true">{cleanCopied ? 'check' : 'content_copy'}</span>
        <span>{cleanCopied ? 'Copied Clean HTML' : 'Copy Clean HTML'}</span>
      </button>
      <button
        type="button"
        onclick={() => {
          htmlInput = SAMPLE_TEMPLATE;
          loadedFilename = null;
          fileError = null;
          allowRemoteImages = false;
        }}
        class="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
      >
        Load Sample
      </button>
      <button
        type="button"
        onclick={() => {
          htmlInput = '';
          loadedFilename = null;
          fileError = null;
        }}
        class="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
      >
        Clear
      </button>
    </div>
  </div>

  {#if fileError}
    <p class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {fileError}
    </p>
  {/if}

  {#if detectedVariables.length > 0}
    <div class="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          onclick={() => (showVariables = !showVariables)}
          aria-expanded={showVariables}
          class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          <span class="material-symbols-rounded text-[16px] text-indigo-600 dark:text-indigo-400" aria-hidden="true">
            {showVariables ? 'expand_more' : 'chevron_right'}
          </span>
          <span>Template Variables ({detectedVariables.length})</span>
        </button>
        {#if Object.keys(variableValues).length > 0}
          <button
            type="button"
            onclick={() => (variableValues = {})}
            class="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            Reset values
          </button>
        {/if}
      </div>

      {#if showVariables}
        <div class="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {#each detectedVariables as varName (varName)}
            <div class="flex flex-col gap-1">
              <label for="var-{varName}" class="font-mono text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {`{{${varName}}}`}
              </label>
              <div class="flex items-center gap-1">
                <input
                  id="var-{varName}"
                  type="text"
                  value={variableValues[varName] ?? ''}
                  oninput={(e) => {
                    variableValues = {
                      ...variableValues,
                      [varName]: (e.currentTarget as HTMLInputElement).value,
                    };
                  }}
                  placeholder={isImageVar(varName) ? 'URL or upload image →' : `Value for ${varName}`}
                  class="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                {#if isImageVar(varName)}
                  <label
                    title="Embed local image as Base64"
                    class="shrink-0 inline-flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span class="material-symbols-rounded text-[15px]" aria-hidden="true">image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/gif,image/webp"
                      onchange={(e) => handleVariableImage(varName, e)}
                      class="sr-only"
                    />
                  </label>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}

  <div class="grid gap-5 {layout === 'split' ? 'lg:grid-cols-2' : ''}">
    <!-- HTML source / dropzone -->
    <div
      ondragover={(e) => {
        e.preventDefault();
        isDragging = true;
      }}
      ondragleave={() => (isDragging = false)}
      ondrop={handleDrop}
      role="region"
      aria-label="HTML template input"
      class="flex flex-col rounded-2xl border p-3 transition-colors {isDragging
        ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-500/10'
        : 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60'}"
    >
      <div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="font-semibold text-slate-700 dark:text-slate-300">
          HTML Source {loadedFilename ? `(${loadedFilename})` : ''}
        </span>
        <div class="flex items-center gap-2">
          <span class="hidden sm:inline text-slate-500 dark:text-slate-400">Drag &amp; drop .html file here</span>
          <button
            type="button"
            disabled={!htmlInput.trim()}
            onclick={copySourceHtml}
            class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span class="material-symbols-rounded text-[14px]" aria-hidden="true">{sourceCopied ? 'check' : 'content_copy'}</span>
            <span>{sourceCopied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <textarea
        bind:value={htmlInput}
        rows={layout === 'split' ? 18 : 8}
        spellcheck="false"
        placeholder="Paste your email HTML or drop an .html file..."
        aria-label="HTML email source"
        class="w-full flex-1 resize-y rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 {layout === 'split'
          ? 'min-h-[380px]'
          : 'min-h-[180px]'}"
      ></textarea>
    </div>

    <!-- Sandboxed email preview -->
    <div class="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <span class="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Sandboxed Email Preview
        </span>

        <div class="flex flex-wrap items-center gap-2">
          <div class="hidden lg:inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onclick={() => (layout = 'stacked')}
              class="rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer {layout === 'stacked'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
            >
              Full Width
            </button>
            <button
              type="button"
              onclick={() => (layout = 'split')}
              class="rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer {layout === 'split'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
            >
              Side-by-Side
            </button>
          </div>

          <div class="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onclick={() => (viewport = 'desktop')}
              class="rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer {viewport === 'desktop'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
            >
              Desktop
            </button>
            <button
              type="button"
              onclick={() => (viewport = 'mobile')}
              class="rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer {viewport === 'mobile'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
            >
              Mobile (375px)
            </button>
          </div>

          <button
            type="button"
            aria-pressed={allowRemoteImages}
            onclick={() => (allowRemoteImages = !allowRemoteImages)}
            class="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer {allowRemoteImages
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}"
          >
            <span class="material-symbols-rounded text-[14px]" aria-hidden="true">
              {allowRemoteImages ? 'image' : 'hide_image'}
            </span>
            <span>{allowRemoteImages ? 'Images: On' : 'Show Images'}</span>
          </button>
        </div>
      </div>

      {#if sanitized && sanitized.blockedRemoteImages > 0 && !allowRemoteImages}
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <span>{sanitized.blockedRemoteImages} remote image(s)/tracker(s) blocked.</span>
          <button
            type="button"
            onclick={() => (allowRemoteImages = true)}
            class="rounded-lg border border-amber-300 bg-white px-2.5 py-0.5 font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200 cursor-pointer"
          >
            Load remote images
          </button>
        </div>
      {/if}

      {#if detectedOtp || verificationLinks.length > 0}
        <div class="flex flex-wrap items-center gap-2 border-b border-indigo-200/80 bg-indigo-50/70 px-4 py-2 text-xs text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
          {#if detectedOtp}
            <span class="inline-flex items-center gap-1.5">
              <span>Detected OTP:</span>
              <code class="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-indigo-700 dark:bg-slate-900 dark:text-indigo-300">{detectedOtp}</code>
            </span>
          {/if}
          {#if verificationLinks.length > 0}
            <span class="inline-flex items-center gap-1">
              <span>Verification links found:</span>
              <strong class="font-mono">{verificationLinks.length}</strong>
            </span>
          {/if}
        </div>
      {/if}

      <div class="flex flex-1 justify-center p-3">
        {#if srcDoc}
          <iframe
            title="HTML email template preview"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcdoc={srcDoc}
            class="min-h-[600px] rounded-xl border border-slate-200 bg-white transition-all dark:border-slate-700 {viewport === 'mobile'
              ? 'w-[375px] max-w-full'
              : 'w-full'}"
          ></iframe>
        {:else}
          <p class="self-center text-sm italic text-slate-500 dark:text-slate-400">
            Paste or upload an HTML file to preview it here.
          </p>
        {/if}
      </div>
    </div>
  </div>
</article>

<script lang="ts">
  import type { EmailAuthDiagnostics, EmailAuthResult } from '../../../shared/types/index.js';

  let { auth }: { auth: EmailAuthDiagnostics } = $props();

  function authBadgeClass(status: EmailAuthResult): string {
    if (status === 'pass') {
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300';
    }
    if (status === 'fail' || status === 'permerror') {
      return 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300';
    }
    if (status === 'softfail' || status === 'temperror' || status === 'neutral') {
      return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300';
    }
    return 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400';
  }
</script>

<div class="pt-1.5">
  <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
    <span class="font-semibold text-slate-600 dark:text-slate-400">Auth:</span>
    <span
      class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono font-medium {authBadgeClass(auth.spf.status)}"
      title={auth.spf.detail || 'SPF'}
    >
      SPF: {auth.spf.status}
    </span>
    <span
      class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono font-medium {authBadgeClass(auth.dkim.status)}"
      title={auth.dkim.domain ? `Signed by ${auth.dkim.domain}` : 'DKIM'}
    >
      DKIM: {auth.dkim.status}{auth.dkim.domain ? ` (${auth.dkim.domain})` : ''}
    </span>
    <span
      class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono font-medium {authBadgeClass(auth.dmarc.status)}"
      title={auth.dmarc.policy ? `Policy: ${auth.dmarc.policy}` : 'DMARC'}
    >
      DMARC: {auth.dmarc.status}{auth.dmarc.policy ? ` (p=${auth.dmarc.policy})` : ''}
    </span>
  </div>
  <details class="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
    <summary class="cursor-pointer select-none font-medium hover:text-slate-700 dark:hover:text-slate-200">
      Authentication headers
    </summary>
    {#if auth.rawAuthenticationResults}
      <pre class="mt-1.5 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">{auth.rawAuthenticationResults}</pre>
    {:else}
      <p class="mt-1 italic">No Authentication-Results header was attached to this message.</p>
    {/if}
  </details>
</div>

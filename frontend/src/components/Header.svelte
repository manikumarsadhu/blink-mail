<script lang="ts">
  import { currentRoute, type RoutePath } from '../utils/router.js';
  import { themeStore, type ThemeMode } from '../stores/theme.js';

  const navItems: { path: RoutePath; label: string }[] = [
    { path: '/', label: 'Inbox' },
    { path: '/privacy', label: 'Privacy' },
    { path: '/faq', label: 'FAQ' },
    { path: '/contact', label: 'Contact' },
  ];

  const themes: { mode: ThemeMode; label: string }[] = [
    { mode: 'light', label: 'Light theme' },
    { mode: 'system', label: 'System theme' },
    { mode: 'dark', label: 'Dark theme' },
  ];

  function handleNav(event: MouseEvent, path: RoutePath) {
    event.preventDefault();
    currentRoute.navigate(path);
  }
</script>

<header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/80">
  <div class="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
    <a
      href="/"
      onclick={(e) => handleNav(e, '/')}
      class="flex items-center gap-2.5 text-slate-900 dark:text-white hover:opacity-90 transition-opacity"
    >
      <span
        class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-500/25"
        aria-hidden="true"
      >
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </span>
      <div class="leading-tight">
        <span class="text-base sm:text-lg font-bold tracking-tight">SadhuGmail</span>
        <span class="hidden md:inline-block ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          Email. Instantly. Privately.
        </span>
      </div>
    </a>

    <div class="flex items-center gap-2 sm:gap-3">
      <nav aria-label="Primary" class="flex items-center gap-0.5 sm:gap-1">
        {#each navItems as item}
          <a
            href={item.path}
            onclick={(e) => handleNav(e, item.path)}
            class="rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium transition-colors {$currentRoute === item.path
              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'}"
          >
            {item.label}
          </a>
        {/each}
      </nav>

      <div
        role="group"
        aria-label="Color theme"
        class="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-slate-900"
      >
        {#each themes as t}
          <button
            type="button"
            onclick={() => themeStore.setMode(t.mode)}
            title={t.label}
            aria-label={t.label}
            aria-pressed={$themeStore === t.mode}
            class="rounded-md p-1.5 transition-colors cursor-pointer {$themeStore === t.mode
              ? 'bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-400'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
          >
            {#if t.mode === 'light'}
              <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="4" />
                <path stroke-linecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
              </svg>
            {:else if t.mode === 'system'}
              <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <path stroke-linecap="round" d="M8 21h8m-4-4v4" />
              </svg>
            {:else}
              <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  </div>
</header>

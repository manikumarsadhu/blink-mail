<script lang="ts">
  import { currentRoute, type RoutePath } from '../utils/router.js';

  const navItems: { path: RoutePath; label: string }[] = [
    { path: '/', label: 'Inbox' },
    { path: '/privacy', label: 'Privacy' },
    { path: '/faq', label: 'FAQ' },
    { path: '/contact', label: 'Contact' },
  ];

  function handleNav(event: MouseEvent, path: RoutePath) {
    event.preventDefault();
    currentRoute.navigate(path);
  }
</script>

<header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
  <div class="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
    <a
      href="/"
      onclick={(e) => handleNav(e, '/')}
      class="flex items-center gap-2.5 text-slate-900 hover:opacity-90"
    >
      <span
        class="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm"
        aria-hidden="true"
      >
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </span>
      <div>
        <span class="text-lg font-bold tracking-tight">BlinkMail</span>
        <span class="hidden sm:inline-block ml-2 text-xs font-medium text-slate-500">
          Email. Instantly. Privately.
        </span>
      </div>
    </a>

    <nav aria-label="Primary" class="flex items-center gap-1 sm:gap-2">
      {#each navItems as item}
        <a
          href={item.path}
          onclick={(e) => handleNav(e, item.path)}
          class="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors {$currentRoute === item.path
            ? 'bg-blue-50 text-blue-700'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}"
        >
          {item.label}
        </a>
      {/each}
    </nav>
  </div>
</header>

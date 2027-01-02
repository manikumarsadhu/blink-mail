<script lang="ts">
  import { currentRoute, type RoutePath } from '../utils/router.js';

  function handleNav(event: MouseEvent, path: RoutePath) {
    event.preventDefault();
    currentRoute.navigate(path);
  }
</script>

<footer class="border-t border-slate-200/80 bg-white/80 dark:border-slate-800/80 dark:bg-slate-950/80">
  <div class="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 py-6 text-sm text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6">
    <p>
      <span class="font-semibold text-slate-800 dark:text-slate-200">SadhuGmail</span> - Email. Instantly. Privately.
    </p>
    <div class="flex items-center gap-5">
      <a href="/html-to-email" onclick={(e) => handleNav(e, '/html-to-email')} class="hover:text-slate-900 dark:hover:text-white transition-colors">
        HTML to Email Converter
      </a>
      <a href="/privacy" onclick={(e) => handleNav(e, '/privacy')} class="hover:text-slate-900 dark:hover:text-white transition-colors">
        Privacy Policy
      </a>
      <a href="/faq" onclick={(e) => handleNav(e, '/faq')} class="hover:text-slate-900 dark:hover:text-white transition-colors">
        FAQ
      </a>
      <a href="/contact" onclick={(e) => handleNav(e, '/contact')} class="hover:text-slate-900 dark:hover:text-white transition-colors">
        Contact
      </a>
    </div>
  </div>
</footer>

<script lang="ts">
  import { currentRoute, type RoutePath } from '../utils/router.js';

  function handleNav(event: MouseEvent, path: RoutePath) {
    event.preventDefault();
    currentRoute.navigate(path);
  }
</script>

<footer class="border-t border-slate-200 bg-white">
  <div class="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6">
    <p>
      <span class="font-semibold text-slate-700">BlinkMail</span> — Email. Instantly. Privately.
    </p>
    <div class="flex items-center gap-5">
      <a href="/privacy" onclick={(e) => handleNav(e, '/privacy')} class="hover:text-slate-900">
        Privacy Policy
      </a>
      <a href="/faq" onclick={(e) => handleNav(e, '/faq')} class="hover:text-slate-900">
        FAQ
      </a>
      <a href="/contact" onclick={(e) => handleNav(e, '/contact')} class="hover:text-slate-900">
        Contact
      </a>
    </div>
  </div>
</footer>

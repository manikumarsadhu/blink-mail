<script lang="ts">
  import type { Snippet } from 'svelte';
  import Header from '../components/Header.svelte';
  import Footer from '../components/Footer.svelte';
  import AssistantWidget from '../components/AssistantWidget.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<div class="relative flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
  <!-- Subtle ambient top glow -->
  <div
    aria-hidden="true"
    class="pointer-events-none fixed inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(79,70,229,0.12),transparent)] dark:bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(99,102,241,0.18),transparent)]"
  ></div>

  <Header />
  <main class="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
    {@render children()}
  </main>
  <Footer />
  <AssistantWidget />
</div>

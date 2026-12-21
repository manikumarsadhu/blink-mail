<script lang="ts">
  import type { Snippet } from 'svelte';
  import Header from '../components/Header.svelte';
  import Footer from '../components/Footer.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<div class="flex min-h-screen flex-col bg-slate-50 text-slate-900">
  <Header />
  <main class="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
    {@render children()}
  </main>
  <Footer />
</div>

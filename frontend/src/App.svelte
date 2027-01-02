<script lang="ts">
  import Layout from './layouts/Layout.svelte';
  import HomePage from './routes/HomePage.svelte';
  import PreviewPage from './routes/PreviewPage.svelte';
  import PrivacyPage from './routes/PrivacyPage.svelte';
  import FaqPage from './routes/FaqPage.svelte';
  import ContactPage from './routes/ContactPage.svelte';
  import { currentRoute } from './utils/router.js';
</script>

<Layout>
  {#if $currentRoute === '/html-to-email'}
    <PreviewPage />
  {:else if $currentRoute === '/privacy'}
    <PrivacyPage />
  {:else if $currentRoute === '/faq'}
    <FaqPage />
  {:else if $currentRoute === '/contact'}
    <ContactPage />
  {:else}
    <HomePage />
  {/if}
</Layout>

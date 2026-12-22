import { writable } from 'svelte/store';

export type RoutePath = '/' | '/privacy' | '/faq' | '/contact';

const VALID_ROUTES = new Set<RoutePath>(['/', '/privacy', '/faq', '/contact']);

const ROUTE_SEO: Record<RoutePath, { title: string; description: string }> = {
  '/': {
    title: 'SadhuGmail - Free Temporary Email | Email. Instantly. Privately.',
    description:
      'SadhuGmail — Email. Instantly. Privately. Create instant, free disposable temporary email addresses on sadhugmail.com without registration.',
  },
  '/privacy': {
    title: 'Privacy Policy - SadhuGmail',
    description:
      'Learn how SadhuGmail protects your privacy with hashed session tokens, sandboxed HTML rendering, and automatic 24-hour inbox deletion.',
  },
  '/faq': {
    title: 'Frequently Asked Questions - SadhuGmail',
    description:
      'Answers to common questions about SadhuGmail disposable email addresses, expiration, security, and privacy.',
  },
  '/contact': {
    title: 'Feedback, Bug Reports & Contact - SadhuGmail',
    description:
      'Submit feature suggestions, report bugs, or contact SadhuGmail support and abuse teams without registration.',
  },
};

function updateHeadSeo(path: RoutePath): void {
  if (typeof document === 'undefined') return;
  const seo = ROUTE_SEO[path];
  document.title = seo.title;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', seo.description);
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute('href', `https://sadhugmail.com${path === '/' ? '/' : path}`);
}

function normalizePath(pathname: string): RoutePath {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return VALID_ROUTES.has(clean as RoutePath) ? (clean as RoutePath) : '/';
}

function createRouter() {
  const initial: RoutePath =
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/';
  const { subscribe, set } = writable<RoutePath>(initial);

  if (typeof window !== 'undefined') {
    updateHeadSeo(initial);
    window.addEventListener('popstate', () => {
      const next = normalizePath(window.location.pathname);
      updateHeadSeo(next);
      set(next);
    });
  }

  function navigate(path: RoutePath): void {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    updateHeadSeo(path);
    set(path);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return { subscribe, navigate };
}

export const currentRoute = createRouter();

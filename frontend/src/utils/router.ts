import { writable } from 'svelte/store';

export type RoutePath = '/' | '/html-to-email' | '/privacy' | '/faq' | '/contact';

const VALID_ROUTES = new Set<RoutePath>(['/', '/html-to-email', '/privacy', '/faq', '/contact']);

const ROUTE_SEO: Record<RoutePath, { title: string; description: string }> = {
  '/': {
    title: 'SadhuGmail - Free Temporary Email | Private Disposable Inbox',
    description:
      'Create free, instant disposable @sadhugmail.com email addresses with Private Token Security, tracker & XSS protection, and automatic 24-hour deletion.',
  },
  '/html-to-email': {
    title: 'HTML to Email Converter Online - Get Clean Email Code in Seconds',
    description:
      'HTML to Email Converter Online: get clean, sanitized email HTML in seconds with XSS & tracker blocking, OTP detection, and desktop/mobile preview.',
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

function setMetaAttr(selector: string, attr: string, value: string): void {
  document.querySelector(selector)?.setAttribute(attr, value);
}

function updateHeadSeo(path: RoutePath): void {
  if (typeof document === 'undefined') return;
  const seo = ROUTE_SEO[path];
  const url = `https://sadhugmail.com${path === '/' ? '/' : path}`;
  document.title = seo.title;
  setMetaAttr('meta[name="description"]', 'content', seo.description);
  setMetaAttr('link[rel="canonical"]', 'href', url);
  setMetaAttr('meta[property="og:title"]', 'content', seo.title);
  setMetaAttr('meta[property="og:description"]', 'content', seo.description);
  setMetaAttr('meta[property="og:url"]', 'content', url);
  setMetaAttr('meta[name="twitter:title"]', 'content', seo.title);
  setMetaAttr('meta[name="twitter:description"]', 'content', seo.description);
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

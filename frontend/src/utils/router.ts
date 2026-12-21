import { writable } from 'svelte/store';

export type RoutePath = '/' | '/privacy' | '/faq' | '/contact';

const VALID_ROUTES = new Set<RoutePath>(['/', '/privacy', '/faq', '/contact']);

function normalizePath(pathname: string): RoutePath {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return VALID_ROUTES.has(clean as RoutePath) ? (clean as RoutePath) : '/';
}

function createRouter() {
  const initial: RoutePath =
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/';
  const { subscribe, set } = writable<RoutePath>(initial);

  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
      set(normalizePath(window.location.pathname));
    });
  }

  function navigate(path: RoutePath): void {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    set(path);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return { subscribe, navigate };
}

export const currentRoute = createRouter();

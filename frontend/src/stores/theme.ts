import { writable } from 'svelte/store';

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'blinkmail_theme';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
}

function createThemeStore() {
  const initial = getInitialTheme();
  const { subscribe, set } = writable<ThemeMode>(initial);

  if (typeof window !== 'undefined') {
    applyTheme(initial);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => {
      if (getInitialTheme() === 'system') {
        applyTheme('system');
      }
    });
  }

  function setMode(mode: ThemeMode): void {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
    applyTheme(mode);
    set(mode);
  }

  return { subscribe, setMode };
}

export const themeStore = createThemeStore();

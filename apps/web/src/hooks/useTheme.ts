import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';

export type ThemeMode = 'light' | 'dark' | 'system';

function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return mode;
}

export function applyTheme(mode: ThemeMode): void {
  const resolved = resolveTheme(mode);
  document.documentElement.setAttribute('data-bs-theme', resolved);
  try { localStorage.setItem('ayuob.theme', resolved); } catch { /* ignore */ }
}

export function useTheme() {
  // Start from 'light' so server-rendered markup matches the first client
  // render; the stored preference is applied after hydration.
  const [mode, setMode] = useState<ThemeMode>('light');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('ayuob.theme');
      if (stored === 'light' || stored === 'dark') setMode(stored);
      else if (window.matchMedia('(prefers-color-scheme: dark)').matches) setMode('dark');
    } catch { /* ignore */ }
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setMode(next);
    applyTheme(next);
    void api.patch('/api/profile/settings', { theme: next }).catch(() => undefined);
  }, []);

  const toggle = useCallback(() => {
    const current = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light';
    setTheme(current === 'dark' ? 'light' : 'dark');
  }, [setTheme]);

  return { mode, setTheme, toggle };
}

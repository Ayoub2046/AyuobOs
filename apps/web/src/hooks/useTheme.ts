import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import { useAuthOptional } from './useAuth';

export type ThemeMode = 'light' | 'dark' | 'system';

function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return mode;
}

export function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const resolved = resolveTheme(mode);
  document.documentElement.setAttribute('data-bs-theme', resolved);
}

export function useTheme() {
  const auth = useAuthOptional();
  const dbTheme = auth?.settings?.theme;
  const [mode, setMode] = useState<ThemeMode>(dbTheme ?? 'light');

  useEffect(() => {
    if (dbTheme) {
      setMode(dbTheme);
      applyTheme(dbTheme);
    }
  }, [dbTheme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setMode(next);
    applyTheme(next);
    if (auth?.updateSettings) {
      void auth.updateSettings({ theme: next }).catch(() => undefined);
    } else {
      void api.patch('/api/profile/settings', { theme: next }).catch(() => undefined);
    }
  }, [auth]);

  const toggle = useCallback(() => {
    const current = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light';
    setTheme(current === 'dark' ? 'light' : 'dark');
  }, [setTheme]);

  return { mode, setTheme, toggle };
}

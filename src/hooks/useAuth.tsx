import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  clearLocalSession,
  getSupabase,
  refreshAccessTokenDetailed,
  supabaseConfigured,
} from '../services/supabase';
import { api, ApiError } from '../services/api';
import { setLanguage } from '../services/i18n';
import type { Profile, UiPreferences, UserSettings } from '../types';

export interface SettingsPatch {
  theme?: 'light' | 'dark' | 'system';
  language?: 'en' | 'so';
  timezone?: string;
  notification_preferences?: Record<string, boolean>;
  ui_preferences?: UiPreferences;
  daily_goal_minutes?: number;
  weekly_goal_minutes?: number;
  financial_modules_enabled?: boolean;
  github_enabled?: boolean;
}

export interface AuthState {
  session: Session | null;
  profile: Profile | null;
  settings: UserSettings | null;
  loading: boolean;
  profileLoading: boolean;
  error: string | null;
  supabaseConfigured: boolean;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  updateSettings: (patch: SettingsPatch) => Promise<UserSettings>;
  signOut: () => Promise<void>;
}

function applyUiToDom(settings: UserSettings | null) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const mode = settings?.theme ?? 'light';
  const resolved = mode === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : mode;
  document.documentElement.setAttribute('data-bs-theme', resolved);

  const accent = settings?.ui_preferences?.accent_color || '#97f827';
  document.documentElement.style.setProperty('--ayuob-accent', accent);

  const density = settings?.ui_preferences?.density || 'comfortable';
  document.documentElement.setAttribute('data-density', density);

  setLanguage(settings?.language ?? 'en');
}

function useAuthState(): AuthState {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;

  const refreshSettings = useCallback(async () => {
    try {
      const s = await api.get<UserSettings>('/api/profile/settings');
      setSettings(s);
      applyUiToDom(s);
    } catch {
      // Non-fatal: keep defaults if settings fail transiently
    }
  }, []);

  const loadProfile = useCallback(async (opts?: { silent?: boolean }) => {
    if (inFlightRef.current) return inFlightRef.current;
    const isSilent = opts?.silent === true || profileRef.current !== null;
    const task = (async () => {
      try {
        // NEVER trigger blocking loading state once profile is already mounted — prevents full-app unmount/reset!
        if (!isSilent) setProfileLoading(true);
        const [me, userSettings] = await Promise.all([
          api.get<Profile>('/api/profile/me'),
          api.get<UserSettings>('/api/profile/settings').catch(() => null),
        ]);
        setProfile(me);
        if (userSettings) {
          setSettings(userSettings);
          applyUiToDom(userSettings);
        }
        setError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          // Only sign out if Supabase confirms the refresh token is permanently revoked/invalid!
          const refreshed = await refreshAccessTokenDetailed();
          if (refreshed.token) {
            try {
              const [me, userSettings] = await Promise.all([
                api.get<Profile>('/api/profile/me'),
                api.get<UserSettings>('/api/profile/settings').catch(() => null),
              ]);
              setProfile(me);
              if (userSettings) {
                setSettings(userSettings);
                applyUiToDom(userSettings);
              }
              setError(null);
              return;
            } catch {
              // Fall through below
            }
          }
          if (refreshed.permanentlyInvalid) {
            await clearLocalSession();
            setSession(null);
            setProfile(null);
            setSettings(null);
            setError(null);
            if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
              const next = encodeURIComponent(window.location.pathname + window.location.search);
              window.location.replace(`/login?expired=1&next=${next}`);
            }
            return;
          }
          // Transient network / wake-up error: keep the user's persisted session intact!
          if (!profileRef.current) {
            setError('Reconnecting to AYUOB OS… Tap Retry once your connection is steady.');
          }
          return;
        }
        // Preserve already-loaded profile on transient background refresh errors (never blank the app!)
        if (!profileRef.current) {
          setProfile(null);
          setSettings(null);
          setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Failed to load profile');
        }
      } finally {
        setProfileLoading(false);
        inFlightRef.current = null;
      }
    })();
    inFlightRef.current = task;
    return task;
  }, []);

  const updateSettings = useCallback(async (patch: SettingsPatch): Promise<UserSettings> => {
    // Optimistically reflect UI changes in memory + DOM while persisting to Supabase Postgres
    setSettings((prev) => {
      const base: UserSettings = prev ?? {
        id: 'pending',
        user_id: '',
        theme: 'light',
        language: 'en',
        timezone: 'UTC',
        notification_preferences: {},
        ui_preferences: {},
        daily_goal_minutes: 120,
        weekly_goal_minutes: 840,
        financial_modules_enabled: false,
        github_enabled: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const next: UserSettings = {
        ...base,
        ...patch,
        notification_preferences: patch.notification_preferences
          ? { ...base.notification_preferences, ...patch.notification_preferences }
          : base.notification_preferences,
        ui_preferences: patch.ui_preferences
          ? { ...(base.ui_preferences ?? {}), ...patch.ui_preferences }
          : base.ui_preferences,
      };
      applyUiToDom(next);
      return next;
    });

    const saved = await api.patch<UserSettings>('/api/profile/settings', patch);
    setSettings(saved);
    applyUiToDom(saved);
    return saved;
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) { setLoading(false); return; }
    let mounted = true;
    let lastUserId: string | null = null;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      let activeSession = data.session;
      // If user closed the app for >1h and reopened it, proactively refresh expired access token before rendering
      if (activeSession?.expires_at) {
        const nowSec = Math.floor(Date.now() / 1000);
        if (activeSession.expires_at - nowSec <= 90) {
          await refreshAccessTokenDetailed();
          const refreshed = await supabase.auth.getSession();
          if (refreshed.data.session) activeSession = refreshed.data.session;
        }
      }
      if (!mounted) return;
      setSession(activeSession);
      setLoading(false);
      if (activeSession) {
        lastUserId = activeSession.user.id;
        void loadProfile();
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        lastUserId = null;
        setSession(null);
        setProfile(null);
        setSettings(null);
        setError(null);
        applyUiToDom(null);
        return;
      }
      if (!newSession) return;
      setSession(newSession);
      // CRITICAL FIX: Supabase v2 fires SIGNED_IN / TOKEN_REFRESHED on tab refocus (visibilitychange).
      // Ignore same-user re-emissions so returning to the tab NEVER unmounts/reloads the app!
      if (
        lastUserId === newSession.user.id &&
        (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN' || event === 'USER_UPDATED')
      ) {
        return;
      }
      lastUserId = newSession.user.id;
      void loadProfile({ silent: profileRef.current !== null });
    });

    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await clearLocalSession();
    setSession(null);
    setProfile(null);
    setSettings(null);
    applyUiToDom(null);
    window.location.replace('/login');
  }, []);

  return {
    session,
    profile,
    settings,
    loading,
    profileLoading,
    error,
    supabaseConfigured,
    refreshProfile: loadProfile,
    refreshSettings,
    updateSettings,
    signOut,
  };
}

const AuthContext = createContext<AuthState | null>(null);

/** One shared auth/session/profile/settings state for the whole page. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useAuthState();
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function useAuthOptional(): AuthState | null {
  return useContext(AuthContext);
}

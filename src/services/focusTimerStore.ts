import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useAuthOptional } from '../hooks/useAuth';
import { useToast } from '../components/ui/Toast';
import type { ActiveFocusTimerState, FocusPresetKey, FocusSessionType } from '../types';

export interface FocusPresetMeta {
  label: string;
  shortLabel: string;
  mode: FocusSessionType;
  minutes: number;
  caption: string;
  emoji: string;
}

export const FOCUS_PRESETS: Record<FocusPresetKey, FocusPresetMeta> = {
  pomodoro: { label: 'Pomodoro Mode', shortLabel: 'Pomodoro', mode: 'focus', minutes: 25, caption: 'Focus Time', emoji: '🍅' },
  deep_work: { label: 'Deep Work (50m)', shortLabel: 'Deep Work', mode: 'custom', minutes: 50, caption: 'Deep Work', emoji: '⚡' },
  sprint: { label: 'Quick Sprint (15m)', shortLabel: 'Sprint', mode: 'focus', minutes: 15, caption: 'Sprint Focus', emoji: '🚀' },
  short_break: { label: 'Short Break (5m)', shortLabel: 'Break', mode: 'short_break', minutes: 5, caption: 'Short Break', emoji: '☕' },
  long_break: { label: 'Long Break (15m)', shortLabel: 'Long Break', mode: 'long_break', minutes: 15, caption: 'Long Break', emoji: '🌿' },
  custom: { label: 'Custom Timer', shortLabel: 'Custom', mode: 'custom', minutes: 30, caption: 'Custom Focus', emoji: '⏱️' },
};

export const DEFAULT_FOCUS_STATE: ActiveFocusTimerState = {
  status: 'idle',
  preset: 'pomodoro',
  mode: 'focus',
  total_seconds: 25 * 60,
  paused_remaining_seconds: 25 * 60,
  target_end_ms: null,
  started_at: null,
  project_id: null,
  task_id: null,
  label: null,
  floating_hud: false,
  updated_at: 0,
};

const FOCUS_EVENT = 'ayuob:focus-state-sync';
const FOCUS_COMPLETED_EVENT = 'ayuob:focus-completed';
const CACHE_PREFIX = 'ayuob.focus.clock.';
const COMPLETED_KEY_PREFIX = 'ayuob.focus.done.';

export function formatFocusClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeRemainingSeconds(state: ActiveFocusTimerState, nowMs = Date.now()): number {
  if (state.status === 'running' && typeof state.target_end_ms === 'number') {
    return Math.max(0, Math.ceil((state.target_end_ms - nowMs) / 1000));
  }
  return Math.max(0, Math.min(state.total_seconds, state.paused_remaining_seconds));
}

function readCachedClock(userId: string | null): ActiveFocusTimerState | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveFocusTimerState>;
    if (!parsed || typeof parsed.total_seconds !== 'number') return null;
    return { ...DEFAULT_FOCUS_STATE, ...parsed };
  } catch {
    return null;
  }
}

function writeCachedClock(userId: string | null, next: ActiveFocusTimerState): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${userId}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function playGentleChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // Audio playback blocked by browser autoplay policy
  }
}

function markSessionSaved(startedAt: string): boolean {
  if (typeof window === 'undefined') return true;
  const key = `${COMPLETED_KEY_PREFIX}${startedAt}`;
  try {
    if (window.sessionStorage.getItem(key) === '1') return false;
    window.sessionStorage.setItem(key, '1');
    return true;
  } catch {
    return true;
  }
}

/**
 * Global wall-clock Focus Timer hook shared across Navbar, Floating HUD, and /focus.
 * - Survives navigating between ALL pages with zero flicker & zero reload.
 * - Survives closing the browser/PWA and reopening later (wall-clock target_end_ms + Supabase sync).
 */
export function useGlobalFocusTimer(options: { handleAutoFinish?: boolean } = {}) {
  const { handleAutoFinish = false } = options;
  const auth = useAuthOptional();
  const toast = useToast();
  const userId = auth?.profile?.user_id ?? null;
  const remoteTimer = auth?.settings?.ui_preferences?.active_focus_timer ?? null;

  const [state, setState] = useState<ActiveFocusTimerState>(() => {
    const cached = readCachedClock(userId);
    if (cached && remoteTimer) {
      return (cached.updated_at ?? 0) >= (remoteTimer.updated_at ?? 0) ? cached : { ...DEFAULT_FOCUS_STATE, ...remoteTimer };
    }
    if (cached) return cached;
    if (remoteTimer) return { ...DEFAULT_FOCUS_STATE, ...remoteTimer };
    return DEFAULT_FOCUS_STATE;
  });

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const finishingRef = useRef(false);

  // Hydrate when userId or Supabase remote state arrives (keep whichever is newer!)
  useEffect(() => {
    if (!userId) return;
    const cached = readCachedClock(userId);
    const candidates = [cached, remoteTimer ? { ...DEFAULT_FOCUS_STATE, ...remoteTimer } : null].filter(
      (c): c is ActiveFocusTimerState => Boolean(c),
    );
    if (candidates.length === 0) return;
    candidates.sort((a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0));
    const newest = candidates[0];
    if ((newest.updated_at ?? 0) > (stateRef.current.updated_at ?? 0)) {
      setState(newest);
      writeCachedClock(userId, newest);
    }
  }, [userId, remoteTimer]);

  // Listen for cross-component & cross-tab timer updates
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onLocalSync = (e: Event) => {
      const detail = (e as CustomEvent<ActiveFocusTimerState>).detail;
      if (detail && (detail.updated_at ?? 0) >= (stateRef.current.updated_at ?? 0)) {
        setState(detail);
        setNowMs(Date.now());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (userId && e.key === `${CACHE_PREFIX}${userId}` && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as ActiveFocusTimerState;
          setState(parsed);
          setNowMs(Date.now());
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener(FOCUS_EVENT, onLocalSync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(FOCUS_EVENT, onLocalSync);
      window.removeEventListener('storage', onStorage);
    };
  }, [userId]);

  // Smooth wall-clock tick while running (2x/sec so display never skips a second)
  useEffect(() => {
    if (state.status !== 'running') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [state.status, state.target_end_ms]);

  const commitState = useCallback(
    (updater: (prev: ActiveFocusTimerState) => ActiveFocusTimerState, syncRemote = true) => {
      const next: ActiveFocusTimerState = {
        ...updater(stateRef.current),
        updated_at: Date.now(),
      };
      stateRef.current = next;
      setState(next);
      setNowMs(Date.now());
      writeCachedClock(userId, next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(FOCUS_EVENT, { detail: next }));
      }
      if (syncRemote && auth) {
        void auth.updateSettings({ ui_preferences: { active_focus_timer: next } }).catch(() => undefined);
      }
      return next;
    },
    [auth, userId],
  );

  const remainingSeconds = computeRemainingSeconds(state, nowMs);

  const finishAndSaveSession = useCallback(
    async (earlyComplete = false) => {
      const cur = stateRef.current;
      if (finishingRef.current) return;
      const elapsedSec = earlyComplete
        ? Math.max(60, cur.total_seconds - computeRemainingSeconds(cur))
        : cur.total_seconds;
      const durationMins = Math.max(1, Math.round(elapsedSec / 60));
      const startedKey = cur.started_at || new Date(Date.now() - elapsedSec * 1000).toISOString();

      if (!earlyComplete && !markSessionSaved(startedKey)) {
        // Another mounted instance already saved this session — just reset state cleanly
        commitState((prev) => ({
          ...prev,
          status: 'idle',
          paused_remaining_seconds: prev.total_seconds,
          target_end_ms: null,
          started_at: null,
        }));
        return;
      }

      finishingRef.current = true;
      setSaving(true);

      // Immediately transition timer back to idle so it never re-fires
      commitState((prev) => ({
        ...prev,
        status: 'idle',
        paused_remaining_seconds: prev.total_seconds,
        target_end_ms: null,
        started_at: null,
      }));

      try {
        await api.post('/api/focus', {
          session_type: cur.mode,
          duration_minutes: durationMins,
          started_at: startedKey,
          ended_at: new Date().toISOString(),
          completed: true,
          project_id: cur.project_id || null,
          task_id: cur.task_id || null,
          notes: cur.label ? `Focus: ${cur.label}` : null,
        });
        playGentleChime();
        const presetLabel = FOCUS_PRESETS[cur.preset]?.label ?? 'Focus Session';
        toast.success(`${presetLabel} completed!`, `${durationMins} minute${durationMins === 1 ? '' : 's'} saved to your Focus stats.`);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(FOCUS_COMPLETED_EVENT));
          window.dispatchEvent(new Event('ayuob:refresh-counts'));
        }
      } catch (err) {
        toast.error('Could not save focus session', err instanceof Error ? err.message : undefined);
      } finally {
        setSaving(false);
        finishingRef.current = false;
      }
    },
    [commitState, toast],
  );

  // Auto-finish handler (enabled on the single GlobalFocusTimer mounted in AppShell)
  useEffect(() => {
    if (!handleAutoFinish) return;
    if (state.status === 'running' && remainingSeconds <= 0) {
      void finishAndSaveSession(false);
    }
  }, [handleAutoFinish, state.status, remainingSeconds, finishAndSaveSession]);

  const selectPreset = useCallback(
    (preset: FocusPresetKey, customMinutes?: number, autoStart = false) => {
      const meta = FOCUS_PRESETS[preset];
      const mins = preset === 'custom' ? Math.min(240, Math.max(1, Number(customMinutes) || 30)) : meta.minutes;
      const secs = mins * 60;
      const now = Date.now();
      commitState((prev) => ({
        ...prev,
        preset,
        mode: meta.mode,
        total_seconds: secs,
        paused_remaining_seconds: secs,
        status: autoStart ? 'running' : 'idle',
        target_end_ms: autoStart ? now + secs * 1000 : null,
        started_at: autoStart ? new Date(now).toISOString() : null,
      }));
    },
    [commitState],
  );

  const setCustomDuration = useCallback(
    (minutes: number, autoStart = false) => {
      const clamped = Math.min(240, Math.max(1, Math.round(minutes) || 25));
      const secs = clamped * 60;
      const now = Date.now();
      commitState((prev) => ({
        ...prev,
        preset: 'custom',
        mode: 'custom',
        total_seconds: secs,
        paused_remaining_seconds: secs,
        status: autoStart ? 'running' : 'idle',
        target_end_ms: autoStart ? now + secs * 1000 : null,
        started_at: autoStart ? new Date(now).toISOString() : null,
      }));
    },
    [commitState],
  );

  const start = useCallback(() => {
    const now = Date.now();
    commitState((prev) => {
      const rem = prev.paused_remaining_seconds > 0 ? prev.paused_remaining_seconds : prev.total_seconds;
      return {
        ...prev,
        status: 'running',
        paused_remaining_seconds: rem,
        target_end_ms: now + rem * 1000,
        started_at: prev.started_at || new Date(now).toISOString(),
      };
    });
  }, [commitState]);

  const pause = useCallback(() => {
    const now = Date.now();
    commitState((prev) => {
      const rem = computeRemainingSeconds(prev, now);
      return {
        ...prev,
        status: 'paused',
        paused_remaining_seconds: Math.max(1, rem),
        target_end_ms: null,
      };
    });
  }, [commitState]);

  const toggle = useCallback(() => {
    if (stateRef.current.status === 'running') pause();
    else start();
  }, [pause, start]);

  const reset = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      status: 'idle',
      paused_remaining_seconds: prev.total_seconds,
      target_end_ms: null,
      started_at: null,
    }));
  }, [commitState]);

  const addMinutes = useCallback(
    (deltaMinutes: number) => {
      const deltaSec = deltaMinutes * 60;
      const now = Date.now();
      commitState((prev) => {
        const curRem = computeRemainingSeconds(prev, now);
        const nextRem = Math.max(60, Math.min(14400, curRem + deltaSec));
        const nextTotal = Math.max(prev.total_seconds, nextRem);
        return {
          ...prev,
          total_seconds: nextTotal,
          paused_remaining_seconds: nextRem,
          target_end_ms: prev.status === 'running' ? now + nextRem * 1000 : null,
        };
      });
    },
    [commitState],
  );

  const setLink = useCallback(
    (link: { projectId?: string | null; taskId?: string | null; label?: string | null }) => {
      commitState((prev) => ({
        ...prev,
        ...(link.projectId !== undefined ? { project_id: link.projectId } : {}),
        ...(link.taskId !== undefined ? { task_id: link.taskId } : {}),
        ...(link.label !== undefined ? { label: link.label } : {}),
      }));
    },
    [commitState],
  );

  const toggleFloatingHud = useCallback(
    (force?: boolean) => {
      commitState((prev) => ({
        ...prev,
        floating_hud: typeof force === 'boolean' ? force : !prev.floating_hud,
      }));
    },
    [commitState],
  );

  const progressRatio = state.total_seconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / state.total_seconds)) : 0;

  return {
    state,
    remainingSeconds,
    progressRatio,
    isRunning: state.status === 'running',
    isPaused: state.status === 'paused',
    isIdle: state.status === 'idle',
    saving,
    selectPreset,
    setCustomDuration,
    start,
    pause,
    toggle,
    reset,
    addMinutes,
    setLink,
    toggleFloatingHud,
    finishAndSaveSession,
  };
}

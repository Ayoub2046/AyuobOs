import { getSupabase } from './supabase';

export type RealtimeTopic =
  | 'tasks'
  | 'study'
  | 'habits'
  | 'focus'
  | 'projects'
  | 'goals'
  | 'calendar'
  | 'all';

export type RealtimeTable =
  | 'tasks'
  | 'subtasks'
  | 'learning_sessions'
  | 'courses'
  | 'habit_tracker_logs'
  | 'focus_sessions'
  | 'projects'
  | 'goals'
  | 'calendar_events';

const CHANNEL_NAME = 'ayuob-os-realtime';
const EVENT_NAME = 'ayuob:realtime-sync';

let sharedBroadcast: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!sharedBroadcast) {
    try {
      sharedBroadcast = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedBroadcast;
}

/** Infer which real-time topic an API mutation path belongs to. */
export function inferTopicFromApiPath(path: string): RealtimeTopic | null {
  const clean = path.split('?')[0].toLowerCase();
  if (clean.startsWith('/api/tasks') || clean.startsWith('/api/subtasks')) return 'tasks';
  if (clean.startsWith('/api/learning')) return 'study';
  if (clean.startsWith('/api/tracker')) return 'habits';
  if (clean.startsWith('/api/focus')) return 'focus';
  if (clean.startsWith('/api/projects')) return 'projects';
  if (clean.startsWith('/api/goals')) return 'goals';
  if (clean.startsWith('/api/calendar')) return 'calendar';
  if (
    clean.startsWith('/api/recycle-bin') ||
    clean.startsWith('/api/import') ||
    clean.startsWith('/api/bulk')
  ) {
    return 'all';
  }
  return null;
}

/**
 * Broadcast a real-time sync signal to both the current tab and any other open
 * AYUOB OS tabs / PWA windows (zero page reload, zero localStorage data).
 */
export function emitRealtimeSync(topic: RealtimeTopic, detail?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  const payload = { topic, ts: Date.now(), ...(detail ?? {}) };
  try {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: payload }));
  } catch {
    /* ignore */
  }
  try {
    getBroadcastChannel()?.postMessage(payload);
  } catch {
    /* ignore */
  }
}

function tableToTopic(table: RealtimeTable): RealtimeTopic {
  switch (table) {
    case 'tasks':
    case 'subtasks':
      return 'tasks';
    case 'learning_sessions':
    case 'courses':
      return 'study';
    case 'habit_tracker_logs':
      return 'habits';
    case 'focus_sessions':
      return 'focus';
    case 'projects':
      return 'projects';
    case 'goals':
      return 'goals';
    case 'calendar_events':
      return 'calendar';
  }
}

export interface RealtimeSubscribeOptions {
  /** Authenticated user's UUID — scopes Supabase postgres_changes strictly to their rows. */
  userId?: string | null;
  /** Topics to react to (in-tab & cross-tab BroadcastChannel). */
  topics: RealtimeTopic[];
  /** Optional Supabase tables to listen on via Realtime postgres_changes. */
  tables?: RealtimeTable[];
  /** Called (debounced) whenever matching data changes. Must be silent (no full-page reload). */
  onEvent: (source: 'local' | 'broadcast' | 'supabase' | 'visibility' | 'poll', topic: RealtimeTopic) => void;
  /** Debounce window to coalesce rapid bulk operations (default 220ms). */
  debounceMs?: number;
  /** Silent background reconciliation interval while tab is visible (0 to disable, default 25000ms). */
  pollIntervalMs?: number;
}

/**
 * Multi-layer real-time subscription:
 * 1. Instant same-tab events (`ayuob:realtime-sync` + legacy custom events)
 * 2. Instant cross-tab BroadcastChannel (`ayuob-os-realtime`)
 * 3. Cross-device Supabase Realtime `postgres_changes` scoped by `user_id`
 * 4. Silent visibility resume + gentle visible-only reconciliation timer
 */
export function subscribeRealtimeSync(options: RealtimeSubscribeOptions): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const {
    userId,
    topics,
    tables = [],
    onEvent,
    debounceMs = 220,
    pollIntervalMs = 25_000,
  } = options;

  const topicSet = new Set<RealtimeTopic>(topics);
  const matches = (t: RealtimeTopic) => t === 'all' || topicSet.has('all') || topicSet.has(t);

  let timer: number | null = null;
  let pendingSource: 'local' | 'broadcast' | 'supabase' | 'visibility' | 'poll' = 'local';
  let pendingTopic: RealtimeTopic = 'all';

  const trigger = (
    source: 'local' | 'broadcast' | 'supabase' | 'visibility' | 'poll',
    topic: RealtimeTopic,
  ) => {
    pendingSource = source;
    pendingTopic = topic;
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      onEvent(pendingSource, pendingTopic);
    }, debounceMs);
  };

  // 1. Same-tab events
  const onLocalEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ topic?: RealtimeTopic }>).detail;
    const topic = detail?.topic ?? 'all';
    if (matches(topic)) trigger('local', topic);
  };
  const onTrackerLegacy = () => {
    if (matches('habits')) trigger('local', 'habits');
  };
  const onFocusLegacy = () => {
    if (matches('focus')) trigger('local', 'focus');
  };
  const onCountsLegacy = () => {
    if (matches('tasks') || matches('all')) trigger('local', 'tasks');
  };
  const onRestLegacy = () => {
    trigger('local', 'all');
  };

  window.addEventListener(EVENT_NAME, onLocalEvent);
  window.addEventListener('ayuob:tracker-updated', onTrackerLegacy);
  window.addEventListener('ayuob:focus-completed', onFocusLegacy);
  window.addEventListener('ayuob:refresh-counts', onCountsLegacy);
  window.addEventListener('ayuob:rest-days-updated', onRestLegacy);

  // 2. Cross-tab BroadcastChannel
  let localBc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      localBc = new BroadcastChannel(CHANNEL_NAME);
      localBc.onmessage = (ev: MessageEvent<{ topic?: RealtimeTopic }>) => {
        const topic = ev.data?.topic ?? 'all';
        if (matches(topic)) trigger('broadcast', topic);
      };
    } catch {
      localBc = null;
    }
  }

  // 3. Cross-device Supabase Realtime (postgres_changes scoped to user_id)
  const supabase = userId && tables.length > 0 ? getSupabase() : null;
  const channelId = `ayuob-rt-${userId || 'anon'}-${Math.random().toString(36).slice(2, 8)}`;
  const sbChannel = supabase ? supabase.channel(channelId) : null;

  if (sbChannel && userId) {
    for (const table of tables) {
      sbChannel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `user_id=eq.${userId}`,
        },
        () => {
          trigger('supabase', tableToTopic(table));
        },
      );
    }
    try {
      sbChannel.subscribe();
    } catch {
      /* non-fatal — BroadcastChannel + silent visibility/poll still keep UI live */
    }
  }

  // 4. Silent visibility resume + gentle visible-only background sync
  let lastHiddenAt = 0;
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      lastHiddenAt = Date.now();
      return;
    }
    if (document.visibilityState === 'visible' && navigator.onLine !== false) {
      // Only refresh if user was away for > 2s (avoids double-fetch on quick clicks)
      if (!lastHiddenAt || Date.now() - lastHiddenAt > 2000) {
        trigger('visibility', 'all');
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  const pollId =
    pollIntervalMs > 0
      ? window.setInterval(() => {
          if (document.visibilityState === 'visible' && navigator.onLine !== false) {
            trigger('poll', 'all');
          }
        }, pollIntervalMs)
      : null;

  return () => {
    if (timer !== null) window.clearTimeout(timer);
    if (pollId !== null) window.clearInterval(pollId);
    window.removeEventListener(EVENT_NAME, onLocalEvent);
    window.removeEventListener('ayuob:tracker-updated', onTrackerLegacy);
    window.removeEventListener('ayuob:focus-completed', onFocusLegacy);
    window.removeEventListener('ayuob:refresh-counts', onCountsLegacy);
    window.removeEventListener('ayuob:rest-days-updated', onRestLegacy);
    document.removeEventListener('visibilitychange', onVisibility);
    if (localBc) {
      try { localBc.close(); } catch { /* ignore */ }
    }
    if (supabase && sbChannel) {
      try { void supabase.removeChannel(sbChannel); } catch { /* ignore */ }
    }
  };
}

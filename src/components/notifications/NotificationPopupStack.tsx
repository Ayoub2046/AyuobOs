import { useEffect, useState } from 'react';

export interface AnimatedNotifPopup {
  id: number;
  title: string;
  message?: string;
  type?: string;
  link?: string;
  badgeLabel?: string;
  durationMs?: number;
  closing?: boolean;
}

type Listener = (items: AnimatedNotifPopup[]) => void;

let items: AnimatedNotifPopup[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function emit() {
  const snapshot = [...items];
  for (const fn of listeners) fn(snapshot);
}

export function dismissAnimatedNotificationPopup(id: number) {
  const existingTimer = timers.get(id);
  if (existingTimer) {
    clearTimeout(existingTimer);
    timers.delete(id);
  }
  const target = items.find((i) => i.id === id);
  if (!target || target.closing) return;

  items = items.map((i) => (i.id === id ? { ...i, closing: true } : i));
  emit();

  setTimeout(() => {
    items = items.filter((i) => i.id !== id);
    emit();
  }, 260);
}

export function showAnimatedNotificationPopup(input: {
  title: string;
  message?: string;
  type?: string;
  link?: string;
  badgeLabel?: string;
  durationMs?: number;
}): number {
  const existingDup = items.find((i) => !i.closing && i.title === input.title);
  if (existingDup) return existingDup.id;

  const id = nextId++;
  const durationMs = input.durationMs ?? 6500;
  const next: AnimatedNotifPopup = {
    id,
    title: input.title,
    message: input.message,
    type: input.type || 'system',
    link: input.link || '/notifications',
    badgeLabel: input.badgeLabel,
    durationMs,
    closing: false,
  };

  // Keep max 3 floating popups visible at once so the screen stays clean
  items = [next, ...items].slice(0, 3);
  emit();

  const timer = setTimeout(() => {
    dismissAnimatedNotificationPopup(id);
  }, durationMs);
  timers.set(id, timer);
  return id;
}

function metaForType(type?: string, link?: string): {
  label: string;
  icon: string;
  accent: string;
  pillBg: string;
  pillColor: string;
} {
  if (type === 'motivation') {
    return {
      label: 'Motivation Win ✨',
      icon: 'bi-trophy-fill',
      accent: '#f59e0b',
      pillBg: 'linear-gradient(135deg, rgba(250, 204, 21, 0.25), rgba(151, 248, 39, 0.28))',
      pillColor: '#92400e',
    };
  }
  if (type === 'daily_tracker' || link?.startsWith('/tracker')) {
    return {
      label: 'Daily Tracker',
      icon: 'bi-calendar2-check-fill',
      accent: '#14b8a6',
      pillBg: 'rgba(20, 184, 166, 0.14)',
      pillColor: '#0f766e',
    };
  }
  if (type === 'overdue') {
    return {
      label: 'Overdue Alert',
      icon: 'bi-exclamation-circle-fill',
      accent: '#ef4444',
      pillBg: 'rgba(239, 68, 68, 0.14)',
      pillColor: '#dc2626',
    };
  }
  if (type === 'upcoming_deadline' || type === 'project_deadline' || link?.startsWith('/projects')) {
    return {
      label: 'Project Deadline',
      icon: 'bi-hourglass-split',
      accent: '#f97316',
      pillBg: 'rgba(249, 115, 22, 0.14)',
      pillColor: '#c2410c',
    };
  }
  if (type === 'calendar_event' || link?.startsWith('/calendar')) {
    return {
      label: 'Calendar Event',
      icon: 'bi-alarm-fill',
      accent: '#6366f1',
      pillBg: 'rgba(99, 102, 241, 0.14)',
      pillColor: '#4338ca',
    };
  }
  if (type === 'task_reminder' || link?.startsWith('/tasks')) {
    return {
      label: 'Task Reminder',
      icon: 'bi-check-circle-fill',
      accent: '#2563eb',
      pillBg: 'rgba(37, 99, 235, 0.14)',
      pillColor: '#1d4ed8',
    };
  }
  if (type === 'goal_reminder' || link?.startsWith('/goals')) {
    return {
      label: 'Goal Alert',
      icon: 'bi-trophy-fill',
      accent: '#f59e0b',
      pillBg: 'rgba(245, 158, 11, 0.16)',
      pillColor: '#b45309',
    };
  }
  return {
    label: 'Firebase Alert',
    icon: 'bi-bell-fill',
    accent: '#84e61f',
    pillBg: 'rgba(132, 230, 31, 0.18)',
    pillColor: '#166534',
  };
}

export default function NotificationPopupStack() {
  const [popups, setPopups] = useState<AnimatedNotifPopup[]>([]);
  const [pausedIds, setPausedIds] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const listener: Listener = (next) => setPopups(next);
    listeners.add(listener);
    listener(items);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  if (popups.length === 0) return null;

  function pauseTimer(id: number) {
    const existing = timers.get(id);
    if (existing) {
      clearTimeout(existing);
      timers.delete(id);
    }
    setPausedIds((prev) => ({ ...prev, [id]: true }));
  }

  function resumeTimer(id: number) {
    setPausedIds((prev) => ({ ...prev, [id]: false }));
    const timer = setTimeout(() => {
      dismissAnimatedNotificationPopup(id);
    }, 3500);
    timers.set(id, timer);
  }

  return (
    <div className="ayuob-notif-popup-stack" aria-live="polite" aria-atomic="false">
      {popups.map((item) => {
        const meta = metaForType(item.type, item.link);
        const isPaused = Boolean(pausedIds[item.id]);
        return (
          <div
            key={item.id}
            role="status"
            className={`ayuob-notif-popup ${item.type === 'motivation' ? 'is-motivation' : ''} ${item.closing ? 'is-closing' : ''} ${isPaused ? 'is-paused' : ''}`}
            style={{
              ['--popup-accent' as string]: meta.accent,
              ['--popup-duration' as string]: `${item.durationMs ?? 6500}ms`,
            }}
            onMouseEnter={() => pauseTimer(item.id)}
            onMouseLeave={() => resumeTimer(item.id)}
          >
            <div className="ayuob-notif-popup-body">
              {/* Prominent AYUOB OS App Logo Emblem */}
              <div className="ayuob-notif-popup-logo-wrap" aria-hidden="true">
                <img
                  src="/icons/icon-192.png"
                  alt="AYUOB OS"
                  className="ayuob-notif-popup-logo"
                />
                <span className="ayuob-notif-popup-subbadge" style={{ background: meta.accent }}>
                  <i className={`bi ${meta.icon}`} />
                </span>
              </div>

              <div className="flex-grow-1 min-w-0">
                <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <div className="d-flex align-items-center gap-1 flex-wrap min-w-0">
                    <span className="ayuob-notif-popup-brand">AYUOB OS</span>
                    <span
                      className="ayuob-notif-popup-pill"
                      style={{ background: meta.pillBg, color: meta.pillColor }}
                    >
                      {item.badgeLabel || meta.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ayuob-notif-popup-close"
                    aria-label="Dismiss notification"
                    onClick={() => dismissAnimatedNotificationPopup(item.id)}
                  >
                    <i className="bi bi-x-lg" />
                  </button>
                </div>

                <div className="ayuob-notif-popup-title">{item.title}</div>
                {item.message && (
                  <div className="ayuob-notif-popup-msg">{item.message}</div>
                )}

                <div className="d-flex align-items-center justify-content-between gap-2 mt-2">
                  <span className="ayuob-notif-popup-time">
                    <span className="ayuob-notif-live-dot" />
                    Just now
                  </span>
                  {item.link && (
                    <a
                      href={item.link}
                      className="ayuob-notif-popup-action"
                      onClick={() => dismissAnimatedNotificationPopup(item.id)}
                    >
                      Open <i className="bi bi-arrow-right-short" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="ayuob-notif-popup-progress" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
}

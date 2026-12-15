import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import type { AppNotification } from '../../types';
import { useToast } from '../ui/Toast';
import { showAnimatedNotificationPopup } from '../notifications/NotificationPopupStack';

interface NotificationDropdownProps {
  profileName?: string;
}

function visualFor(n: AppNotification): { icon: string; bg: string; color: string; label: string } {
  if (n.link?.startsWith('/tracker')) {
    return { icon: 'bi-calendar2-check-fill', bg: 'rgba(13, 148, 136, 0.14)', color: '#0d9488', label: 'Daily Tracker' };
  }
  if (n.link?.startsWith('/calendar')) {
    return { icon: 'bi-alarm-fill', bg: 'rgba(79, 70, 229, 0.14)', color: '#4f46e5', label: 'Calendar' };
  }
  if (n.type === 'overdue') {
    return { icon: 'bi-exclamation-circle-fill', bg: 'rgba(239, 68, 68, 0.14)', color: '#dc2626', label: 'Overdue' };
  }
  if (n.type === 'upcoming_deadline' && n.link?.startsWith('/projects')) {
    return { icon: 'bi-hourglass-split', bg: 'rgba(234, 88, 12, 0.14)', color: '#ea580c', label: 'Deadline' };
  }
  if (n.type === 'task_reminder') {
    return { icon: 'bi-check-circle-fill', bg: 'rgba(37, 99, 235, 0.14)', color: '#2563eb', label: 'Task' };
  }
  if (n.type === 'project_milestone') {
    return { icon: 'bi-folder-fill', bg: 'rgba(124, 58, 237, 0.14)', color: '#7c3aed', label: 'Milestone' };
  }
  if (n.type === 'goal_reminder') {
    return { icon: 'bi-trophy-fill', bg: 'rgba(245, 158, 11, 0.16)', color: '#d97706', label: 'Goal' };
  }
  return { icon: 'bi-bell-fill', bg: 'rgba(34, 197, 94, 0.14)', color: '#16a34a', label: 'System' };
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function NotificationDropdown({ profileName }: NotificationDropdownProps) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [ringing, setRinging] = useState(false);
  const prevUnreadRef = useRef(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const [list, count] = await Promise.all([
        api.get<AppNotification[]>('/api/notifications', { page_size: 8, sort: 'created_at', dir: 'desc' }),
        api.get<{ count: number }>('/api/notifications/unread-count'),
      ]);
      setItems(list);
      if (count.count > prevUnreadRef.current) {
        setRinging(true);
        setTimeout(() => setRinging(false), 950);
      }
      prevUnreadRef.current = count.count;
      setUnread(count.count);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    void load();
    const onRefresh = () => void load();
    window.addEventListener('ayuob:refresh-counts', onRefresh);
    return () => window.removeEventListener('ayuob:refresh-counts', onRefresh);
  }, [load]);

  // Close popup cleanly on outside click or Escape
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function markRead(id: string) {
    try {
      await api.patch(`/api/notifications/${id}/read`, { read: true });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnread((u) => {
        const next = Math.max(0, u - 1);
        prevUnreadRef.current = next;
        return next;
      });
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
    } catch {
      // Ignore
    }
  }

  async function markAll() {
    try {
      setLoading(true);
      await api.post('/api/notifications/read-all', {});
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      prevUnreadRef.current = 0;
      setUnread(0);
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error('Could not update notifications', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }

  async function quickSync() {
    try {
      setSyncing(true);
      const res = await api.post<{ created: number; alerts?: Array<{ type: string; title: string; message: string; link: string }> }>(
        '/api/notifications/sync',
        { send_push: true },
      );
      await load();
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      if (res.created > 0 && res.alerts?.[0]) {
        showAnimatedNotificationPopup({
          title: res.alerts[0].title,
          message: res.alerts[0].message,
          type: res.alerts[0].type,
          link: res.alerts[0].link,
        });
      } else {
        toast.info('Up to date', 'No new alerts found right now.');
      }
    } catch (err) {
      toast.error('Could not sync alerts', err instanceof Error ? err.message : undefined);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="position-relative" ref={containerRef}>
      <button
        type="button"
        className={`ayuob-bell-trigger ${unread > 0 ? 'has-unread' : ''} ${open ? 'is-open' : ''} ${ringing ? 'is-ringing' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
        title="Notifications"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void load();
        }}
      >
        <span className="ayuob-bell-logo-chip" aria-hidden="true">
          <img src="/icons/icon-192.png" alt="" className="ayuob-bell-logo-img" />
        </span>
        <i className="bi bi-bell-fill ayuob-bell-icon" />
        {unread > 0 && (
          <span className="ayuob-bell-count">
            <span className="ayuob-bell-pulse" aria-hidden="true" />
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="ayuob-notif-popover" role="dialog" aria-label="Notifications panel">
          {/* Branded Header with Prominent AYUOB OS App Logo */}
          <div className="ayuob-notif-popover-head">
            <div className="d-flex align-items-center gap-2 min-w-0">
              <span className="ayuob-notif-popover-logo-box">
                <img src="/icons/icon-192.png" alt="AYUOB OS" className="ayuob-notif-popover-logo" />
              </span>
              <div className="min-w-0">
                <div className="d-flex align-items-center gap-2">
                  <strong className="text-white" style={{ fontSize: '0.88rem' }}>Notifications</strong>
                  {unread > 0 && (
                    <span
                      className="badge rounded-pill fw-bold"
                      style={{ background: '#97f827', color: '#08172b', fontSize: '0.66rem' }}
                    >
                      {unread} new
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.68)' }}>
                  AYUOB OS · Firebase Live Alerts
                </div>
              </div>
            </div>

            <div className="d-flex align-items-center gap-1 flex-shrink-0">
              <button
                type="button"
                className="ayuob-notif-popover-head-btn"
                onClick={() => void quickSync()}
                disabled={syncing}
                title="Sync Daily Tracker, Deadlines & Tasks"
              >
                <i className={`bi bi-arrow-repeat ${syncing ? 'spin' : ''}`} />
              </button>
              <button
                type="button"
                className="ayuob-notif-popover-head-btn"
                disabled={loading || unread === 0}
                onClick={() => void markAll()}
                title="Mark all as read"
              >
                <i className="bi bi-check2-all" />
              </button>
            </div>
          </div>

          {/* Scrollable Animated List */}
          <div className="ayuob-notif-popover-list">
            {items.length === 0 ? (
              <div className="text-center py-4 px-3">
                <img
                  src="/icons/icon-192.png"
                  alt="AYUOB OS"
                  width={44}
                  height={44}
                  className="rounded-3 mb-2 shadow-sm"
                />
                <div className="fw-semibold small">You&apos;re all caught up!</div>
                <div className="text-muted-ayuob" style={{ fontSize: '0.74rem' }}>
                  Daily Tracker, Deadline &amp; Task alerts will appear here.
                </div>
              </div>
            ) : (
              items.map((n, idx) => {
                const vis = visualFor(n);
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`ayuob-notif-popover-item ${n.read ? '' : 'is-unread'}`}
                    style={{ animationDelay: `${Math.min(idx * 35, 220)}ms` }}
                    onClick={() => {
                      if (!n.read) void markRead(n.id);
                      setOpen(false);
                      if (n.link) window.location.assign(n.link);
                    }}
                  >
                    <span
                      className="ayuob-notif-popover-item-icon"
                      style={{ background: vis.bg, color: vis.color }}
                      aria-hidden="true"
                    >
                      <i className={`bi ${vis.icon}`} />
                    </span>
                    <span className="flex-grow-1 min-w-0 text-start">
                      <span className="d-flex align-items-center justify-content-between gap-2">
                        <span className="fw-semibold text-truncate" style={{ fontSize: '0.8rem' }}>{n.title}</span>
                        <span className="text-muted-ayuob flex-shrink-0" style={{ fontSize: '0.66rem' }}>
                          {relativeTime(n.created_at)}
                        </span>
                      </span>
                      {n.message && (
                        <span className="d-block text-muted-ayuob text-truncate" style={{ fontSize: '0.72rem' }}>
                          {n.message}
                        </span>
                      )}
                    </span>
                    {!n.read && <span className="ayuob-notif-popover-dot" aria-label="Unread" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="ayuob-notif-popover-foot">
            <a
              href="/notifications"
              className="btn btn-sm btn-accent rounded-pill w-100 fw-semibold"
              onClick={() => setOpen(false)}
            >
              Open Notifications Center <i className="bi bi-arrow-right ms-1" />
            </a>
          </div>
        </div>
      )}
      {profileName && <span className="visually-hidden">Signed in as {profileName}</span>}
    </div>
  );
}

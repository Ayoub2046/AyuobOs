import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { AppNotification } from '../../types';
import { useToast } from '../ui/Toast';

interface NotificationDropdownProps {
  profileName?: string;
}

export default function NotificationDropdown({ profileName }: NotificationDropdownProps) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const [list, count] = await Promise.all([
        api.get<AppNotification[]>('/api/notifications', { page_size: 8, sort: 'created_at', dir: 'desc' }),
        api.get<{ count: number }>('/api/notifications/unread-count'),
      ]);
      setItems(list);
      setUnread(count.count);
    } catch {
      // Notification center failures are non-fatal; show the empty icon.
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function markRead(id: string) {
    try {
      await api.patch(`/api/notifications/${id}/read`, { read: true });
      setItems((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));
      setUnread((u) => Math.max(0, u - 1));
    } catch { /* ignore */ }
  }

  async function markAll() {
    try {
      setLoading(true);
      await api.post('/api/notifications/read-all', {});
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnread(0);
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error('Could not update notifications', err instanceof Error ? err.message : undefined);
    } finally { setLoading(false); }
  }

  const iconFor: Record<string, string> = {
    overdue: 'bi-exclamation-octagon text-danger',
    task_reminder: 'bi-list-check text-primary',
    upcoming_deadline: 'bi-calendar-event text-warning',
    project_milestone: 'bi-flag-fill text-success',
    goal_reminder: 'bi-bullseye text-info',
    system: 'bi-info-circle text-secondary',
  };

  return (
    <div className="dropdown">
      <button className="btn btn-icon border-0 position-relative text-muted-ayuob" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`} title="Notifications">
        <i className="bi bi-bell fs-5" />
        {unread > 0 && <span className="position-absolute badge rounded-pill nav-badge-count" style={{ top: 2, right: 0, fontSize: '0.58rem' }}>{unread > 9 ? '9+' : unread}</span>}
      </button>
      <div className="dropdown-menu dropdown-menu-end shadow border-ayuob p-0" style={{ width: 340 }}>
        <div className="d-flex align-items-center justify-content-between px-3 py-2 border-ayuob">
          <strong style={{ fontSize: '0.9rem' }}>Notifications</strong>
          <button type="button" className="btn btn-link btn-sm p-0" disabled={loading || unread === 0} onClick={markAll}>Mark all read</button>
        </div>
        <div style={{ maxHeight: 340, overflowY: 'auto' }}>
          {items.length === 0 ? (
            <div className="text-center py-4 text-muted-ayuob small">
              <i className="bi bi-check2-circle d-block fs-4 mb-2" />You're all caught up.
            </div>
          ) : items.map((n) => (
            <button key={n.id} type="button" className={`dropdown-item d-flex gap-2 py-2 ${n.read ? '' : 'bg-body-tertiary'}`} onClick={() => { if (!n.read) void markRead(n.id); if (n.link) window.location.href = n.link; }}>
              <i className={`bi ${iconFor[n.type] ?? 'bi-bell'}`} />
              <span className="flex-grow-1">
                <span className="d-block fw-semibold" style={{ fontSize: '0.82rem' }}>{n.title}</span>
                {n.message && <span className="d-block text-muted-ayuob" style={{ fontSize: '0.72rem' }}>{n.message}</span>}
                <span className="d-block text-muted-ayuob" style={{ fontSize: '0.68rem' }}>{new Date(n.created_at).toLocaleString()}</span>
              </span>
            </button>
          ))}
        </div>
        <a className="dropdown-item text-center border-top border-ayuob py-2" href="/notifications" style={{ fontSize: '0.8rem' }}>View all notifications</a>
      </div>
      {profileName && <span className="visually-hidden">Signed in as {profileName}</span>}
    </div>
  );
}

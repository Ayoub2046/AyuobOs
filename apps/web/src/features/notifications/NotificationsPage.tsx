import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { AppNotification } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

const icons: Record<string, string> = {
  task_reminder: 'bi-list-check text-primary', overdue: 'bi-exclamation-octagon text-danger',
  upcoming_deadline: 'bi-calendar-event text-warning', project_milestone: 'bi-flag-fill text-success',
  goal_reminder: 'bi-bullseye text-info', system: 'bi-info-circle text-secondary',
};

export default function NotificationsPage() {
  const [filter, setFilter] = useState<'all' | 'unread' | string>('all');
  const [syncing, setSyncing] = useState(false);
  const notifications = useApiList<AppNotification>('/api/notifications', { page_size: 200, sort: 'created_at', dir: 'desc', ...(filter === 'unread' ? { read: 'false' } : filter === 'all' ? {} : { type: filter }) }, [filter]);
  const toast = useToast();

  async function markRead(n: AppNotification) {
    try { await api.patch(`/api/notifications/${n.id}/read`, { read: true }); await notifications.reload(); }
    catch (err) { toast.error('Could not update notification', err instanceof Error ? err.message : undefined); }
  }
  async function markAll() {
    try { await api.post('/api/notifications/read-all', {}); toast.success('All notifications marked as read'); await notifications.reload(); }
    catch (err) { toast.error('Could not update notifications', err instanceof Error ? err.message : undefined); }
  }
  async function sync() {
    try {
      setSyncing(true);
      const result = await api.post<{ created: number }>('/api/notifications/sync', {});
      toast.success('Reminders synced', `${result.created} new notification(s) from your records`);
      await notifications.reload();
    } catch (err) { toast.error('Could not sync reminders', err instanceof Error ? err.message : undefined); }
    finally { setSyncing(false); }
  }

  return (
    <ProtectedRoute>
      <AppShell title="Notifications" subtitle="Reminders and system messages" breadcrumbs={['Notifications']}
        actions={<>
          <button className="btn btn-outline-secondary btn-sm" onClick={() => void sync()} disabled={syncing}><i className="bi bi-arrow-repeat me-1" />{syncing ? 'Syncing…' : 'Sync reminders'}</button>
          <button className="btn btn-primary-ayuob btn-sm" onClick={() => void markAll()}>Mark all read</button>
        </>}>
        <div className="card-ayuob p-3 mb-3 d-flex flex-wrap gap-2 align-items-center">
          <div className="btn-group btn-group-sm" role="group" aria-label="Notification filter">
            {[['all', 'All'], ['unread', 'Unread'], ['overdue', 'Overdue'], ['upcoming_deadline', 'Deadlines'], ['task_reminder', 'Task reminders'], ['project_milestone', 'Milestones'], ['goal_reminder', 'Goals'], ['system', 'System']].map(([key, label]) => (
              <button key={key} className={`btn ${filter === key ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`} onClick={() => setFilter(key)}>{label}</button>
            ))}
          </div>
          <a className="btn btn-link btn-sm ms-auto" href="/settings">Notification preferences →</a>
        </div>

        <ErrorBanner error={notifications.error} onRetry={() => void notifications.reload()} />
        {notifications.loading ? <LoadingSkeleton rows={6} /> : notifications.items.length === 0 ? (
          <EmptyState icon="bi-bell" title="Nothing here" message="No notifications match this filter. Sync reminders to check your records." action={<button className="btn btn-accent btn-sm" onClick={() => void sync()}>Sync reminders</button>} />
        ) : (
          <div className="card-ayuob"><div className="list-group list-group-flush">
            {notifications.items.map((n) => (
              <div className={`list-group-item d-flex align-items-start gap-3 ${n.read ? '' : 'bg-primary-subtle bg-opacity-10'}`} key={n.id}>
                <i className={`bi ${icons[n.type] ?? 'bi-bell'} fs-5 mt-1`} />
                <div className="flex-grow-1">
                  <div className="d-flex align-items-center gap-2"><strong className="small">{n.title}</strong>{!n.read && <span className="badge" style={{ background: '#97f827', color: '#002244' }}>New</span>}</div>
                  {n.message && <div className="small text-muted-ayuob">{n.message}</div>}
                  <div className="small text-muted-ayuob" style={{ fontSize: '0.72rem' }}>{new Date(n.created_at).toLocaleString()}</div>
                  <div className="d-flex gap-2 mt-2">
                    {!n.read && <button className="btn btn-sm btn-outline-secondary" onClick={() => void markRead(n)}>Mark as read</button>}
                    {n.link && <a className="btn btn-sm btn-outline-primary" href={n.link}>Open</a>}
                  </div>
                </div>
                <ConfirmDialog title="Delete notification?" message={`Remove “${n.title}”?`} danger onConfirm={async () => { await api.del(`/api/notifications/${n.id}`); await notifications.reload(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger border-0" onClick={open} aria-label="Delete notification"><i className="bi bi-trash" /></button>} />
              </div>
            ))}
          </div></div>
        )}
      </AppShell>
    </ProtectedRoute>
  );
}

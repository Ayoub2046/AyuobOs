import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import type { AppNotification } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { useToast } from '../../components/ui/Toast';

type CategoryTab = 'all' | 'general' | 'tasks' | 'projects' | 'system' | 'others';
type DateWindow = 'all' | 'today' | '7d' | '30d';

const PAGE_SIZE = 8;

const notifVisual: Record<string, { icon: string; bg: string; color: string; stripe: string }> = {
  task_reminder: {
    icon: 'bi-check-circle-fill',
    bg: 'rgba(37, 99, 235, 0.14)',
    color: '#2563eb',
    stripe: '#3b82f6',
  },
  overdue: {
    icon: 'bi-exclamation-circle-fill',
    bg: 'rgba(239, 68, 68, 0.14)',
    color: '#dc2626',
    stripe: '#ef4444',
  },
  upcoming_deadline: {
    icon: 'bi-calendar-event-fill',
    bg: 'rgba(34, 197, 94, 0.15)',
    color: '#16a34a',
    stripe: '#22c55e',
  },
  project_milestone: {
    icon: 'bi-folder-fill',
    bg: 'rgba(124, 58, 237, 0.14)',
    color: '#7c3aed',
    stripe: '#8b5cf6',
  },
  goal_reminder: {
    icon: 'bi-trophy-fill',
    bg: 'rgba(245, 158, 11, 0.16)',
    color: '#f59e0b',
    stripe: '#f59e0b',
  },
  system: {
    icon: 'bi-info-circle-fill',
    bg: 'rgba(34, 197, 94, 0.14)',
    color: '#16a34a',
    stripe: '#4ade80',
  },
};

function categoryOf(n: AppNotification): Exclude<CategoryTab, 'all'> {
  if (n.type === 'task_reminder' || n.type === 'overdue') return 'tasks';
  if (n.type === 'project_milestone') return 'projects';
  if (n.type === 'system') return 'system';
  if (n.type === 'upcoming_deadline') return 'general';
  return 'others';
}

function isImportant(n: AppNotification): boolean {
  return n.type === 'overdue' || n.type === 'upcoming_deadline' || n.type === 'project_milestone';
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs === 1 ? '1 hour ago' : `${hrs} hours ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export default function NotificationsPage() {
  return (
    <ProtectedRoute>
      <NotificationsPageContent />
    </ProtectedRoute>
  );
}

function NotificationsPageContent() {
  const [tab, setTab] = useState<CategoryTab>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [importantOnly, setImportantOnly] = useState(false);
  const [dateWindow, setDateWindow] = useState<DateWindow>('all');
  const [page, setPage] = useState(1);
  const [syncing, setSyncing] = useState(false);
  const [pushState, setPushState] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');

  const allNotifications = useApiList<AppNotification>('/api/notifications', {
    page_size: 200,
    sort: 'created_at',
    dir: 'desc',
  });
  const toast = useToast();

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushState('unsupported');
      return;
    }
    setPushState(window.Notification.permission);
  }, []);

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1);
  }, [tab, unreadOnly, importantOnly, dateWindow]);

  const counts = useMemo(() => {
    const items = allNotifications.items;
    const total = items.length;
    const unread = items.filter((n) => !n.read).length;
    const readRate = total > 0 ? Math.round(((total - unread) / total) * 100) : 100;
    const byTab: Record<CategoryTab, number> = {
      all: total,
      general: 0,
      tasks: 0,
      projects: 0,
      system: 0,
      others: 0,
    };
    for (const n of items) {
      byTab[categoryOf(n)] += 1;
    }
    return { total, unread, readRate, byTab };
  }, [allNotifications.items]);

  const filtered = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const cutoff7d = now.getTime() - 7 * 864e5;
    const cutoff30d = now.getTime() - 30 * 864e5;

    return allNotifications.items.filter((n) => {
      if (tab !== 'all' && categoryOf(n) !== tab) return false;
      if (unreadOnly && n.read) return false;
      if (importantOnly && !isImportant(n)) return false;
      if (dateWindow !== 'all') {
        const ts = Date.parse(n.created_at);
        if (dateWindow === 'today' && ts < startOfToday) return false;
        if (dateWindow === '7d' && ts < cutoff7d) return false;
        if (dateWindow === '30d' && ts < cutoff30d) return false;
      }
      return true;
    });
  }, [allNotifications.items, tab, unreadOnly, importantOnly, dateWindow]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  const pageIds = useMemo(() => pageItems.map((n) => n.id), [pageItems]);
  const selection = useMultiSelect(pageIds);
  const [bulkBusy, setBulkBusy] = useState(false);

  async function deleteSelectedNotifications() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await bulkDeleteItems('notifications', selection.selectedIds);
      const removedSet = new Set(selection.selectedIds);
      allNotifications.setItems((prev) => prev.filter((x) => !removedSet.has(x.id)));
      selection.clear();
      toast.success(`Removed ${res.deleted} notification${res.deleted === 1 ? '' : 's'}`);
    } catch (err) {
      toast.error('Could not delete selected notifications', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  async function toggleRead(n: AppNotification, read: boolean) {
    try {
      await api.patch(`/api/notifications/${n.id}/read`, { read });
      allNotifications.setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read } : x)));
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
    } catch (err) {
      toast.error('Could not update notification', err instanceof Error ? err.message : undefined);
    }
  }

  async function removeNotification(n: AppNotification) {
    try {
      await api.del(`/api/notifications/${n.id}`);
      allNotifications.setItems((prev) => prev.filter((x) => x.id !== n.id));
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      toast.success('Notification removed');
    } catch (err) {
      toast.error('Could not remove notification', err instanceof Error ? err.message : undefined);
    }
  }

  async function markAll() {
    try {
      await api.post('/api/notifications/read-all', {});
      allNotifications.setItems((prev) => prev.map((x) => ({ ...x, read: true })));
      toast.success('All notifications marked as read');
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
    } catch (err) {
      toast.error('Could not update notifications', err instanceof Error ? err.message : undefined);
    }
  }

  async function sync() {
    try {
      setSyncing(true);
      const result = await api.post<{ created: number }>('/api/notifications/sync', {});
      toast.success('Reminders synced', `${result.created} new alert(s) found`);
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      await allNotifications.reload();
    } catch (err) {
      toast.error('Could not sync reminders', err instanceof Error ? err.message : undefined);
    } finally {
      setSyncing(false);
    }
  }

  async function handleEnablePush() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      await sync();
      return;
    }
    if (window.Notification.permission === 'granted') {
      await sync();
      return;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setPushState(perm);
      if (perm === 'granted') {
        toast.success('Notifications enabled', 'Real-time browser alerts are now active.');
        await sync();
      } else if (perm === 'denied') {
        toast.warning('Browser alerts blocked', 'Allow notifications in your browser site settings.');
      }
    } catch {
      await sync();
    }
  }

  const tabs: { key: CategoryTab; label: string; icon: string }[] = [
    { key: 'all', label: 'All', icon: 'bi-grid-fill' },
    { key: 'general', label: 'General', icon: 'bi-info-circle-fill' },
    { key: 'tasks', label: 'Tasks', icon: 'bi-check-circle-fill' },
    { key: 'projects', label: 'Projects', icon: 'bi-folder-fill' },
    { key: 'system', label: 'System', icon: 'bi-gear-fill' },
    { key: 'others', label: 'Others', icon: 'bi-three-dots' },
  ];

  const pageNumbers = useMemo(() => {
    const nums: number[] = [];
    const start = Math.max(1, safePage - 2);
    const end = Math.min(totalPages, start + 4);
    for (let i = start; i <= end; i += 1) nums.push(i);
    return nums;
  }, [safePage, totalPages]);

  return (
    <AppShell
      title="Notifications"
      subtitle="Stay updated with your activities, events, and important alerts."
      breadcrumbs={['Notifications']}
      hideHeader
    >
      {/* Top Header Row */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <span className="notif-hero-icon" aria-hidden="true">
            <i className="bi bi-bell-fill" />
          </span>
          <div>
            <h1 className="page-title fw-bold mb-0">Notifications</h1>
            <p className="page-subtitle mb-0">Stay updated with your activities, events, and important alerts.</p>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className="notif-header-btn"
            onClick={() => void sync()}
            disabled={syncing}
            title="Scan tasks, projects, and goals for new alerts"
          >
            <i className={`bi bi-arrow-repeat ${syncing ? 'spin' : ''}`} />
            <span>{syncing ? 'Syncing…' : 'Sync'}</span>
          </button>
          <button
            type="button"
            className="notif-header-btn"
            disabled={counts.unread === 0}
            onClick={() => void markAll()}
          >
            <i className="bi bi-check2" />
            <span>Mark All as Read</span>
          </button>
          <a className="notif-header-btn text-decoration-none" href="/settings">
            <i className="bi bi-gear-fill" />
            <span>Settings</span>
          </a>
        </div>
      </div>

      <ErrorBanner error={allNotifications.error} onRetry={() => void allNotifications.reload()} />

      <div className="row g-4 align-items-start">
        {/* Left Column: Category Pills + Stacked Notification Feed + Pagination */}
        <div className="col-12 col-xl-8">
          {/* Category Filter Pills */}
          <div className="notif-tabs-bar mb-3" role="tablist" aria-label="Notification categories">
            {tabs.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`notif-tab-pill ${active ? 'active' : ''}`}
                  onClick={() => setTab(t.key)}
                >
                  <i className={`bi ${t.icon}`} />
                  <span>
                    {t.label} ({counts.byTab[t.key]})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Notification Cards List */}
          {allNotifications.loading ? (
            <div className="dash-card p-3">
              <LoadingSkeleton rows={6} />
            </div>
          ) : pageItems.length === 0 ? (
            <div className="dash-card py-5">
              <EmptyState
                icon="bi-bell-slash"
                title="All caught up"
                message="No notifications match the active filters. Sync reminders to check for upcoming deadlines and tasks."
                action={
                  <div className="d-flex gap-2 justify-content-center">
                    {(tab !== 'all' || unreadOnly || importantOnly || dateWindow !== 'all') && (
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm rounded-pill px-3"
                        onClick={() => {
                          setTab('all');
                          setUnreadOnly(false);
                          setImportantOnly(false);
                          setDateWindow('all');
                        }}
                      >
                        Clear Filters
                      </button>
                    )}
                    <button type="button" className="btn btn-accent btn-sm rounded-pill px-3" onClick={() => void sync()}>
                      Sync Reminders
                    </button>
                  </div>
                }
              />
            </div>
          ) : (
            <>
              <BulkSelectBar
                totalVisible={pageItems.length}
                selection={selection}
                itemLabel="notifications"
                busy={bulkBusy}
                archivesToRecycleBin={false}
                onDeleteSelected={deleteSelectedNotifications}
                className="mb-2"
              />
              <div className="d-flex flex-column gap-2">
                {pageItems.map((n) => {
                  const vis = notifVisual[n.type] ?? notifVisual.system;
                  const isChecked = selection.isSelected(n.id);
                  return (
                    <div
                      key={n.id}
                      className={`notif-card-v2 ${!n.read ? 'is-unread' : ''} ${isChecked ? 'selectable-card-selected' : ''}`}
                      style={{ ['--notif-stripe' as string]: vis.stripe }}
                    >
                      <input
                        type="checkbox"
                        className="form-check-input m-0 flex-shrink-0 me-1"
                        checked={isChecked}
                        aria-label={`Select notification ${n.title}`}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => selection.toggle(n.id)}
                      />
                      <div
                        className="d-flex align-items-center gap-3 flex-grow-1 min-w-0 cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (!n.read) void toggleRead(n, true);
                        if (n.link) window.location.assign(n.link);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (!n.read) void toggleRead(n, true);
                          if (n.link) window.location.assign(n.link);
                        }
                      }}
                    >
                      <span
                        className="notif-card-icon"
                        style={{ background: vis.bg, color: vis.color }}
                        aria-hidden="true"
                      >
                        <i className={`bi ${vis.icon}`} />
                      </span>

                      <div className="flex-grow-1 min-w-0">
                        <div className="notif-card-title text-truncate">{n.title}</div>
                        {n.message && (
                          <div className="notif-card-msg text-truncate">{n.message}</div>
                        )}
                      </div>
                    </div>

                    <div className="d-flex align-items-center gap-2 flex-shrink-0 ms-2">
                      <span className="notif-card-time">{timeAgo(n.created_at)}</span>
                      {!n.read && <span className="notif-unread-dot" title="Unread" />}
                      <div className="dropdown">
                        <button
                          type="button"
                          className="notif-more-btn"
                          data-bs-toggle="dropdown"
                          aria-expanded="false"
                          aria-label="Notification actions"
                        >
                          <i className="bi bi-three-dots-vertical" />
                        </button>
                        <ul className="dropdown-menu dropdown-menu-end shadow-sm border-ayuob">
                          {n.link && (
                            <li>
                              <a className="dropdown-item small" href={n.link} onClick={() => { if (!n.read) void toggleRead(n, true); }}>
                                <i className="bi bi-box-arrow-up-right me-2" />Open item
                              </a>
                            </li>
                          )}
                          <li>
                            <button
                              type="button"
                              className="dropdown-item small"
                              onClick={() => void toggleRead(n, !n.read)}
                            >
                              <i className={`bi ${n.read ? 'bi-envelope' : 'bi-check2-circle'} me-2`} />
                              {n.read ? 'Mark as unread' : 'Mark as read'}
                            </button>
                          </li>
                          <li><hr className="dropdown-divider my-1" /></li>
                          <li>
                            <button
                              type="button"
                              className="dropdown-item small text-danger"
                              onClick={() => void removeNotification(n)}
                            >
                              <i className="bi bi-trash3 me-2" />Delete
                            </button>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                );
                })}
              </div>
            </>
          )}

          {/* Pagination Footer */}
          {!allNotifications.loading && filtered.length > 0 && (
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-1">
              <div className="small text-muted-ayuob">
                Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of {filtered.length} notification{filtered.length === 1 ? '' : 's'}
              </div>
              <nav aria-label="Notifications pagination" className="d-flex align-items-center gap-1">
                <button
                  type="button"
                  className="notif-page-btn"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <i className="bi bi-chevron-left" />
                </button>
                {pageNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    className={`notif-page-btn ${safePage === num ? 'active' : ''}`}
                    onClick={() => setPage(num)}
                    aria-current={safePage === num ? 'page' : undefined}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  className="notif-page-btn"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                >
                  <i className="bi bi-chevron-right" />
                </button>
              </nav>
            </div>
          )}
        </div>

        {/* Right Column: Notification Summary + Quick Filters + Enable Push CTA */}
        <div className="col-12 col-xl-4 d-flex flex-column gap-3">
          {/* Dark Navy Notification Summary Card */}
          <div className="notif-summary-dark">
            <svg className="notif-summary-wave" viewBox="0 0 360 72" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="ns-lime" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#22c55e" stopOpacity="0.15" />
                  <stop offset="45%" stopColor="#97f827" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.7" />
                </linearGradient>
              </defs>
              <path d="M0 58 C 95 22, 190 66, 360 18" fill="none" stroke="url(#ns-lime)" strokeWidth="3" />
              <path d="M0 66 C 120 34, 215 70, 360 32" fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="2" />
            </svg>

            <div className="d-flex align-items-center gap-2 mb-3 position-relative">
              <i className="bi bi-bar-chart-fill" style={{ color: '#97f827', fontSize: '1.15rem' }} />
              <h2 className="h6 fw-bold mb-0 text-white">Notification Summary</h2>
            </div>

            <div className="notif-summary-stats position-relative">
              <div className="notif-summary-col">
                <div className="notif-summary-val">{allNotifications.loading ? '…' : counts.total}</div>
                <div className="notif-summary-lbl">Total</div>
              </div>
              <div className="notif-summary-col has-divider">
                <div className="notif-summary-val is-accent">{allNotifications.loading ? '…' : counts.unread}</div>
                <div className="notif-summary-lbl">Unread</div>
              </div>
              <div className="notif-summary-col has-divider">
                <div className="notif-summary-val">{allNotifications.loading ? '…' : `${counts.readRate}%`}</div>
                <div className="notif-summary-lbl">Read Rate</div>
              </div>
            </div>
          </div>

          {/* Quick Filters Card */}
          <div className="dash-card p-3">
            <div className="d-flex align-items-center gap-2 mb-3">
              <i className="bi bi-funnel-fill text-primary" />
              <h3 className="h6 fw-bold mb-0">Quick Filters</h3>
            </div>

            <div className="d-flex flex-column gap-2">
              <label className="notif-filter-row" htmlFor="qf-unread">
                <span className="d-inline-flex align-items-center gap-2">
                  <i className="bi bi-bell text-muted-ayuob" />
                  <span>Unread Only</span>
                </span>
                <span className="form-check form-switch m-0">
                  <input
                    id="qf-unread"
                    className="form-check-input notif-switch"
                    type="checkbox"
                    checked={unreadOnly}
                    onChange={(e) => setUnreadOnly(e.target.checked)}
                  />
                </span>
              </label>

              <label className="notif-filter-row" htmlFor="qf-important">
                <span className="d-inline-flex align-items-center gap-2">
                  <i className="bi bi-star-fill text-warning" />
                  <span>Important Only</span>
                </span>
                <span className="form-check form-switch m-0">
                  <input
                    id="qf-important"
                    className="form-check-input notif-switch"
                    type="checkbox"
                    checked={importantOnly}
                    onChange={(e) => setImportantOnly(e.target.checked)}
                  />
                </span>
              </label>

              <hr className="my-1 border-ayuob" />

              {([
                ['today', "Today's Notifications", 'bi-calendar-check'],
                ['7d', 'Last 7 Days', 'bi-calendar-week'],
                ['30d', 'Last 30 Days', 'bi-calendar-month'],
              ] as [DateWindow, string, string][]).map(([win, label, icon]) => {
                const active = dateWindow === win;
                return (
                  <button
                    key={win}
                    type="button"
                    className={`notif-date-btn ${active ? 'active' : ''}`}
                    onClick={() => setDateWindow(active ? 'all' : win)}
                  >
                    <i className={`bi ${icon}`} />
                    <span>{label}</span>
                    {active && <i className="bi bi-check2 ms-auto text-success" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mint-Lime Enable Push Notifications Promo Card */}
          <div className="notif-cta-card text-center">
            <div className="notif-cta-bell" aria-hidden="true">
              <i className="bi bi-bell-fill" />
              <span className="notif-cta-dot" />
            </div>
            <h3 className="fw-bold mb-1" style={{ fontSize: '1.02rem', color: '#0c2444' }}>
              Never Miss Important Updates!
            </h3>
            <p className="mb-3" style={{ fontSize: '0.8rem', color: '#334155' }}>
              {pushState === 'granted'
                ? 'Real-time browser alerts are enabled. Sync anytime to scan for new reminders.'
                : 'Enable push notifications for real-time alerts.'}
            </p>
            <button
              type="button"
              className="notif-cta-btn"
              disabled={syncing}
              onClick={() => void handleEnablePush()}
            >
              <span>{pushState === 'granted' ? 'Notifications Enabled ✓' : 'Enable Notifications →'}</span>
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import {
  disableFirebasePush,
  enableFirebasePush,
  getNotificationPermissionState,
  showLocalDeviceNotification,
  type PushStatusResponse,
  type SyncPushResponse,
} from '../../services/firebaseMessaging';
import type { AppNotification } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { useToast } from '../../components/ui/Toast';
import { showAnimatedNotificationPopup } from '../../components/notifications/NotificationPopupStack';

type CategoryTab = 'all' | 'tracker' | 'tasks' | 'projects' | 'general' | 'system' | 'others';
type DateWindow = 'all' | 'today' | '7d' | '30d';

const PAGE_SIZE = 8;

const ALERT_PREF_OPTIONS: Array<{ key: string; label: string; icon: string }> = [
  { key: 'motivation_alerts', label: 'Motivation Celebrations ✨', icon: 'bi-trophy-fill' },
  { key: 'missing_work_reminders', label: 'Every-5-Min Missing Work', icon: 'bi-clock-history' },
  { key: 'daily_tracker', label: 'Daily Tracker Habits', icon: 'bi-calendar2-check-fill' },
  { key: 'upcoming_deadline', label: 'Project Deadlines', icon: 'bi-hourglass-split' },
  { key: 'overdue', label: 'Overdue Tasks', icon: 'bi-exclamation-circle-fill' },
  { key: 'task_reminder', label: 'Upcoming Tasks', icon: 'bi-check2-square' },
  { key: 'calendar_event', label: 'Calendar Events', icon: 'bi-alarm-fill' },
  { key: 'goal_reminder', label: 'Goal Targets', icon: 'bi-trophy-fill' },
];

interface MissingWorkStatusResponse {
  enabled: boolean;
  intervalMinutes: number;
  lastSentAt: string | null;
  nextReminderInSeconds: number;
  snapshot: {
    date: string;
    totalMissing: number;
    habits: Array<{ id: string; title: string; link: string }>;
    tasks: Array<{ id: string; title: string; link: string }>;
    deadlines: Array<{ id: string; title: string; link: string }>;
    milestones: Array<{ id: string; title: string; link: string }>;
    events: Array<{ id: string; title: string; link: string }>;
    university: Array<{ id: string; title: string; link: string }>;
    goals: Array<{ id: string; title: string; link: string }>;
    focus: { goalMinutes: number; loggedMinutes: number; remainingMinutes: number };
    summaryTitle: string;
    summaryBody: string;
  };
}

const INTERVAL_CHOICES: Array<{ mins: number; label: string }> = [
  { mins: 5, label: '5m' },
  { mins: 10, label: '10m' },
  { mins: 15, label: '15m' },
  { mins: 30, label: '30m' },
  { mins: 60, label: '1h' },
  { mins: 0, label: 'Off' },
];

function fmtCountdown(sec: number): string {
  if (sec <= 0) return 'Due now';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

const notifVisual: Record<string, { icon: string; bg: string; color: string; stripe: string }> = {
  daily_tracker: {
    icon: 'bi-calendar2-check-fill',
    bg: 'rgba(13, 148, 136, 0.14)',
    color: '#0d9488',
    stripe: '#14b8a6',
  },
  calendar_event: {
    icon: 'bi-alarm-fill',
    bg: 'rgba(79, 70, 229, 0.14)',
    color: '#4f46e5',
    stripe: '#6366f1',
  },
  project_deadline: {
    icon: 'bi-hourglass-split',
    bg: 'rgba(234, 88, 12, 0.14)',
    color: '#ea580c',
    stripe: '#f97316',
  },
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

function visualFor(n: AppNotification) {
  if (n.link?.startsWith('/tracker')) return notifVisual.daily_tracker;
  if (n.link?.startsWith('/calendar')) return notifVisual.calendar_event;
  if (n.type === 'upcoming_deadline' && n.link?.startsWith('/projects')) return notifVisual.project_deadline;
  return notifVisual[n.type] ?? notifVisual.system;
}

function categoryOf(n: AppNotification): Exclude<CategoryTab, 'all'> {
  if (n.link?.startsWith('/tracker')) return 'tracker';
  if (n.type === 'task_reminder' || n.type === 'overdue') return 'tasks';
  if (n.type === 'project_milestone' || (n.type === 'upcoming_deadline' && n.link?.startsWith('/projects'))) return 'projects';
  if (n.type === 'system') return 'system';
  if (n.type === 'upcoming_deadline') return 'general';
  return 'others';
}

function isImportant(n: AppNotification): boolean {
  return n.type === 'overdue' || n.type === 'upcoming_deadline' || n.type === 'project_milestone' || Boolean(n.link?.startsWith('/tracker'));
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
  const { settings, updateSettings } = useAuth();
  const [tab, setTab] = useState<CategoryTab>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [importantOnly, setImportantOnly] = useState(false);
  const [dateWindow, setDateWindow] = useState<DateWindow>('all');
  const [page, setPage] = useState(1);
  const [syncing, setSyncing] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [delayedTestCountdown, setDelayedTestCountdown] = useState<number | null>(null);
  const [pushState, setPushState] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const [pushStatus, setPushStatus] = useState<PushStatusResponse | null>(null);
  const [missingStatus, setMissingStatus] = useState<MissingWorkStatusResponse | null>(null);
  const [remindingNow, setRemindingNow] = useState(false);
  const [nextSec, setNextSec] = useState<number>(0);

  const allNotifications = useApiList<AppNotification>('/api/notifications', {
    page_size: 200,
    sort: 'created_at',
    dir: 'desc',
  });
  const toast = useToast();

  const loadPushStatus = useCallback(async () => {
    try {
      const [status, missing] = await Promise.all([
        api.get<PushStatusResponse>('/api/notifications/push/status'),
        api.get<MissingWorkStatusResponse>('/api/notifications/missing-today').catch(() => null),
      ]);
      setPushStatus(status);
      if (missing) {
        setMissingStatus(missing);
        setNextSec(missing.nextReminderInSeconds);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    setPushState(getNotificationPermissionState());
    void loadPushStatus();
  }, [loadPushStatus]);

  useEffect(() => {
    if (nextSec <= 0) return;
    const t = window.setInterval(() => {
      setNextSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [nextSec > 0]);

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
      tracker: 0,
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
      const result = await api.post<SyncPushResponse>('/api/notifications/sync', { send_push: true });
      const pushSummary = result.push?.sent
        ? ` · ${result.push.sent} Firebase push${result.push.sent === 1 ? '' : 'es'} sent`
        : '';
      toast.success('Reminders synced', `${result.created} new alert${result.created === 1 ? '' : 's'} found${pushSummary}`);

      // Show animated AYUOB OS logo popup immediately for top newly discovered alert
      if (result.created > 0 && result.alerts?.[0]) {
        const top = result.alerts[0];
        showAnimatedNotificationPopup({
          title: top.title,
          message: top.message,
          type: top.type,
          link: top.link,
        });
        if (!result.push?.sent && getNotificationPermissionState() === 'granted') {
          void showLocalDeviceNotification(top.title, top.message, top.link);
        }
      }

      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      await Promise.all([allNotifications.reload(), loadPushStatus()]);
    } catch (err) {
      toast.error('Could not sync reminders', err instanceof Error ? err.message : undefined);
    } finally {
      setSyncing(false);
    }
  }

  async function handleEnablePush() {
    try {
      setPushBusy(true);
      const { deviceLabel } = await enableFirebasePush();
      setPushState(getNotificationPermissionState());
      toast.success('Firebase Push Connected!', `Registered ${deviceLabel} for Daily Tracker, Deadline & Task alerts.`);
      await loadPushStatus();
      await sync();
    } catch (err) {
      setPushState(getNotificationPermissionState());
      const msg = err instanceof Error ? err.message : 'Could not enable Firebase push notifications';
      toast.error('Push setup issue', msg);
    } finally {
      setPushBusy(false);
    }
  }

  async function handleDisablePush() {
    try {
      setPushBusy(true);
      await disableFirebasePush();
      toast.info('Push disabled on this device');
      await loadPushStatus();
    } catch (err) {
      toast.error('Could not disable push', err instanceof Error ? err.message : undefined);
    } finally {
      setPushBusy(false);
    }
  }

  async function handleRemoveDevice(id: string) {
    try {
      await api.del('/api/notifications/push/register', { id });
      toast.success('Device removed');
      await loadPushStatus();
    } catch (err) {
      toast.error('Could not remove device', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleTestPush(delaySeconds = 0) {
    try {
      setTestingPush(true);
      // Refresh SW in background without delaying the push request
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.getRegistration('/').then((reg) => reg?.update()).catch(() => undefined);
      }

      if (delaySeconds > 0) {
        setDelayedTestCountdown(delaySeconds);
        const timer = window.setInterval(() => {
          setDelayedTestCountdown((prev) => {
            if (prev === null || prev <= 1) {
              window.clearInterval(timer);
              return null;
            }
            return prev - 1;
          });
        }, 1000);
        toast.info('Lock or minimize your phone now!', `A high-priority Firebase push will arrive in ${delaySeconds} seconds.`);
      }

      const res = await api.post<{ adminConfigured: boolean; devices: number; sent: number; failed: number; latencyMs?: number; reason?: string }>(
        '/api/notifications/push/test',
        delaySeconds > 0 ? { delay_seconds: delaySeconds } : {},
      );
      setDelayedTestCountdown(null);

      if (delaySeconds === 0) {
        showAnimatedNotificationPopup({
          title: 'AYUOB OS · Alerts Active!',
          message: res.sent > 0
            ? `Delivered to ${res.sent} registered device${res.sent === 1 ? '' : 's'}${res.latencyMs ? ` in ${res.latencyMs}ms` : ''}.`
            : 'Animated AYUOB OS notifications are active for your Daily Tracker, Project Deadlines & Tasks.',
          type: 'daily_tracker',
          link: '/notifications',
          badgeLabel: res.sent > 0 ? 'Firebase Live ✓' : 'Live Preview',
        });
      }

      if (res.sent > 0) {
        const speed = res.latencyMs ? ` in ${res.latencyMs}ms` : '';
        toast.success('Firebase Push Sent!', `Dispatched to ${res.sent} device${res.sent === 1 ? '' : 's'}${speed}.`);
      } else if (!res.adminConfigured) {
        const showedLocal = await showLocalDeviceNotification(
          'AYUOB OS · Device Alerts Ready',
          'Browser push token is saved! Add FIREBASE_SERVICE_ACCOUNT_BASE64 in Vercel to receive pushes while the app is closed.',
          '/notifications',
        );
        toast.info(
          showedLocal ? 'Local test alert shown' : 'Firebase Web Token Saved',
          'Import .env.vercel.firebase in Vercel Environment Variables for background pushes when closed.',
        );
      } else {
        // If FCM failed (e.g. stale token), also surface the exact error and show a local SW preview
        if (getNotificationPermissionState() === 'granted') {
          void showLocalDeviceNotification(
            'AYUOB OS · Alerts Active!',
            'Re-enable Push if this device token expired.',
            '/notifications',
          );
        }
        toast.warning('Push delivery warning', res.reason || 'Try clicking Disable then Enable Firebase Push again.');
      }
      await loadPushStatus();
    } catch (err) {
      setDelayedTestCountdown(null);
      toast.error('Test push failed', err instanceof Error ? err.message : undefined);
    } finally {
      setTestingPush(false);
    }
  }

  async function toggleAlertPref(key: string, enabled: boolean) {
    try {
      const current = settings?.notification_preferences ?? {};
      await updateSettings({
        notification_preferences: { ...current, [key]: enabled },
      });
      toast.success(enabled ? 'Alert enabled' : 'Alert muted');
      await loadPushStatus();
    } catch (err) {
      toast.error('Could not save preference', err instanceof Error ? err.message : undefined);
    }
  }

  async function setReminderInterval(mins: number) {
    try {
      const currentPrefs = settings?.notification_preferences ?? {};
      await updateSettings({
        ui_preferences: { reminder_interval_minutes: mins },
        notification_preferences: { ...currentPrefs, missing_work_reminders: mins > 0 },
      });
      toast.success(mins > 0 ? `Missing-work reminders set to every ${mins} min` : 'Auto-reminders paused');
      await loadPushStatus();
    } catch (err) {
      toast.error('Could not update reminder interval', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleRemindMissingNow() {
    try {
      setRemindingNow(true);
      const res = await api.post<MissingWorkStatusResponse & {
        allCaughtUp: boolean;
        skipped: boolean;
        push: { sent: number; latencyMs?: number; adminConfigured: boolean; reason?: string };
      }>('/api/notifications/remind-now', { force: true });

      setMissingStatus({
        enabled: res.enabled,
        intervalMinutes: res.intervalMinutes,
        lastSentAt: res.lastSentAt,
        nextReminderInSeconds: res.nextReminderInSeconds,
        snapshot: res.snapshot,
      });
      setNextSec(res.nextReminderInSeconds);

      if (res.allCaughtUp) {
        toast.success('All caught up today!', 'Every daily habit, task, and deadline scheduled for today is complete.');
      } else {
        const primaryLink = res.snapshot.habits.length > 0 ? '/tracker' : res.snapshot.tasks.length > 0 ? '/tasks' : '/dashboard';
        showAnimatedNotificationPopup({
          title: res.snapshot.summaryTitle,
          message: res.snapshot.summaryBody,
          type: res.snapshot.habits.length > 0 ? 'daily_tracker' : 'task_reminder',
          link: primaryLink,
          badgeLabel: `Every ${res.intervalMinutes || 5}m`,
        });
        if (res.push.sent > 0) {
          toast.success(
            'Missing Work Alert Sent!',
            `Pushed to ${res.push.sent} device${res.push.sent === 1 ? '' : 's'}${res.push.latencyMs ? ` in ${res.push.latencyMs}ms` : ''}.`,
          );
        } else if (getNotificationPermissionState() === 'granted') {
          void showLocalDeviceNotification(res.snapshot.summaryTitle, res.snapshot.summaryBody, primaryLink);
          toast.info('Reminder shown', res.push.reason || 'Checked all missing work for today.');
        } else {
          toast.info('Missing work scanned', res.snapshot.summaryBody);
        }
        window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
        await allNotifications.reload();
      }
    } catch (err) {
      toast.error('Could not send missing work reminder', err instanceof Error ? err.message : undefined);
    } finally {
      setRemindingNow(false);
    }
  }

  const tabs: { key: CategoryTab; label: string; icon: string }[] = [
    { key: 'all', label: 'All', icon: 'bi-grid-fill' },
    { key: 'tracker', label: 'Daily Tracker', icon: 'bi-calendar2-check-fill' },
    { key: 'tasks', label: 'Tasks', icon: 'bi-check-circle-fill' },
    { key: 'projects', label: 'Projects', icon: 'bi-folder-fill' },
    { key: 'general', label: 'Calendar', icon: 'bi-calendar-event-fill' },
    { key: 'system', label: 'System', icon: 'bi-gear-fill' },
    { key: 'others', label: 'Goals', icon: 'bi-trophy-fill' },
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
          <span className="notif-hero-icon notif-hero-brand" aria-hidden="true">
            <img src="/icons/icon-192.png" alt="AYUOB OS" className="notif-hero-logo-img" />
            <span className="notif-hero-bell-badge">
              <i className="bi bi-bell-fill" />
            </span>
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
                {pageItems.map((n, idx) => {
                  const vis = visualFor(n);
                  const isChecked = selection.isSelected(n.id);
                  return (
                    <div
                      key={n.id}
                      className={`notif-card-v2 notif-card-animated ${!n.read ? 'is-unread' : ''} ${isChecked ? 'selectable-card-selected' : ''}`}
                      style={{
                        ['--notif-stripe' as string]: vis.stripe,
                        animationDelay: `${Math.min(idx * 40, 260)}ms`,
                      }}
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

          {/* Every-5-Min Missing Work Coach Card */}
          <div className="dash-card p-3">
            <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
              <div className="d-flex align-items-center gap-2 min-w-0">
                <i className="bi bi-clock-history text-primary fs-5" />
                <h3 className="h6 fw-bold mb-0 text-truncate">Missing Work Coach</h3>
              </div>
              {(() => {
                const activeMins = settings?.ui_preferences?.reminder_interval_minutes ?? missingStatus?.intervalMinutes ?? 5;
                const isOn = settings?.notification_preferences?.missing_work_reminders !== false && activeMins > 0;
                return (
                  <span
                    className="badge rounded-pill fw-semibold"
                    style={isOn
                      ? { background: '#dcfce7', color: '#166534', fontSize: '0.68rem' }
                      : { background: 'var(--ayuob-soft)', color: 'var(--ayuob-muted)', fontSize: '0.68rem' }}
                  >
                    {isOn ? `Every ${activeMins}m · Active` : 'Paused'}
                  </span>
                );
              })()}
            </div>

            <p className="text-muted-ayuob mb-2" style={{ fontSize: '0.75rem' }}>
              Scans your Daily Habit Tracker, Tasks, Project Deadlines, University, Calendar &amp; Goals and reminds you of unfinished work today.
            </p>

            {/* Live Missing Counts Breakdown */}
            {missingStatus && (
              <div className="rounded-3 p-2 mb-2" style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}>
                {missingStatus.snapshot.totalMissing === 0 ? (
                  <div className="d-flex align-items-center gap-2 small fw-semibold text-success">
                    <i className="bi bi-check-circle-fill" />
                    <span>All habits, tasks &amp; deadlines done today!</span>
                  </div>
                ) : (
                  <>
                    <div className="d-flex flex-wrap gap-1 mb-2">
                      {missingStatus.snapshot.habits.length > 0 && (
                        <a href="/tracker" className="badge rounded-pill text-decoration-none" style={{ background: 'rgba(13,148,136,0.15)', color: '#0f766e', fontSize: '0.68rem' }}>
                          <i className="bi bi-calendar2-check-fill me-1" />{missingStatus.snapshot.habits.length} Habit{missingStatus.snapshot.habits.length === 1 ? '' : 's'}
                        </a>
                      )}
                      {missingStatus.snapshot.tasks.length > 0 && (
                        <a href="/tasks" className="badge rounded-pill text-decoration-none" style={{ background: 'rgba(37,99,235,0.14)', color: '#1d4ed8', fontSize: '0.68rem' }}>
                          <i className="bi bi-check2-square me-1" />{missingStatus.snapshot.tasks.length} Task{missingStatus.snapshot.tasks.length === 1 ? '' : 's'}
                        </a>
                      )}
                      {missingStatus.snapshot.deadlines.length > 0 && (
                        <a href="/projects" className="badge rounded-pill text-decoration-none" style={{ background: 'rgba(234,88,12,0.14)', color: '#c2410c', fontSize: '0.68rem' }}>
                          <i className="bi bi-hourglass-split me-1" />{missingStatus.snapshot.deadlines.length} Deadline{missingStatus.snapshot.deadlines.length === 1 ? '' : 's'}
                        </a>
                      )}
                      {missingStatus.snapshot.university.length > 0 && (
                        <a href="/university" className="badge rounded-pill text-decoration-none" style={{ background: 'rgba(124,58,237,0.14)', color: '#6d28d9', fontSize: '0.68rem' }}>
                          <i className="bi bi-mortarboard-fill me-1" />{missingStatus.snapshot.university.length} Uni
                        </a>
                      )}
                      {missingStatus.snapshot.events.length > 0 && (
                        <a href="/calendar" className="badge rounded-pill text-decoration-none" style={{ background: 'rgba(79,70,229,0.14)', color: '#4338ca', fontSize: '0.68rem' }}>
                          <i className="bi bi-alarm-fill me-1" />{missingStatus.snapshot.events.length} Event{missingStatus.snapshot.events.length === 1 ? '' : 's'}
                        </a>
                      )}
                      {missingStatus.snapshot.goals.length > 0 && (
                        <a href="/goals" className="badge rounded-pill text-decoration-none" style={{ background: 'rgba(245,158,11,0.16)', color: '#b45309', fontSize: '0.68rem' }}>
                          <i className="bi bi-trophy-fill me-1" />{missingStatus.snapshot.goals.length} Goal{missingStatus.snapshot.goals.length === 1 ? '' : 's'}
                        </a>
                      )}
                    </div>
                    <div className="small text-muted-ayuob" style={{ fontSize: '0.72rem', lineHeight: 1.35 }}>
                      {missingStatus.snapshot.summaryBody}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Quick Interval Selector */}
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
              <span className="small fw-semibold text-muted-ayuob" style={{ fontSize: '0.72rem' }}>Repeat every:</span>
              <div className="d-flex flex-wrap gap-1">
                {INTERVAL_CHOICES.map((choice) => {
                  const currentMins =
                    settings?.notification_preferences?.missing_work_reminders === false
                      ? 0
                      : (settings?.ui_preferences?.reminder_interval_minutes ?? missingStatus?.intervalMinutes ?? 5);
                  const active = currentMins === choice.mins;
                  return (
                    <button
                      key={choice.mins}
                      type="button"
                      className={`btn btn-sm rounded-pill px-2 py-0 fw-semibold ${active ? 'btn-accent' : 'btn-outline-secondary'}`}
                      style={{ fontSize: '0.7rem', height: 24 }}
                      onClick={() => void setReminderInterval(choice.mins)}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="d-flex align-items-center justify-content-between gap-2">
              <span className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                <i className="bi bi-stopwatch me-1" />
                Next auto-alert: <strong>{missingStatus?.snapshot.totalMissing === 0 ? 'Done today' : fmtCountdown(nextSec)}</strong>
              </span>
              <button
                type="button"
                className="btn btn-primary-ayuob btn-sm rounded-pill px-3 fw-semibold"
                style={{ fontSize: '0.74rem' }}
                disabled={remindingNow}
                onClick={() => void handleRemindMissingNow()}
              >
                <i className={`bi bi-bell-fill me-1 ${remindingNow ? 'spin' : ''}`} />
                {remindingNow ? 'Sending…' : 'Remind Me Now'}
              </button>
            </div>
          </div>

          {/* Firebase Cloud Messaging Push Notifications Card */}
          <div className="notif-cta-card text-center">
            <div className="d-flex justify-content-center flex-wrap gap-1 mb-2">
              <span
                className="badge rounded-pill fw-semibold px-2 py-1"
                style={{ background: 'rgba(12, 36, 68, 0.1)', color: '#0c2444', fontSize: '0.68rem' }}
              >
                <i className="bi bi-fire text-warning me-1" />
                Firebase · {pushStatus?.projectId || 'ayuob-os'}
              </span>
              <span
                className="badge rounded-pill fw-semibold px-2 py-1"
                style={pushStatus?.adminConfigured
                  ? { background: '#dcfce7', color: '#166534', fontSize: '0.68rem' }
                  : { background: '#fef3c7', color: '#92400e', fontSize: '0.68rem' }}
              >
                {pushStatus?.adminConfigured ? 'Background Push Live ✓' : 'Device Ready'}
              </span>
            </div>

            <div className="notif-cta-bell notif-cta-brand-emblem" aria-hidden="true">
              <img src="/icons/icon-192.png" alt="AYUOB OS" className="notif-cta-logo-img" />
              <span className="notif-cta-bell-chip">
                <i className="bi bi-bell-fill" />
              </span>
            </div>

            <h3 className="fw-bold mb-1" style={{ fontSize: '1.02rem', color: '#0c2444' }}>
              Firebase Push Alerts
            </h3>
            <p className="mb-3" style={{ fontSize: '0.78rem', color: '#334155' }}>
              {pushState === 'granted' && (pushStatus?.deviceCount ?? 0) > 0
                ? `${pushStatus?.deviceCount} registered device${pushStatus?.deviceCount === 1 ? '' : 's'} receiving Daily Tracker, Project Deadline, Task & Calendar alerts.`
                : 'Get real-time Firebase alerts on your phone & PC for Daily Tracker habits, project deadlines, overdue tasks, and calendar events.'}
            </p>

            <div className="d-flex flex-column gap-2">
              {pushState === 'granted' && (pushStatus?.deviceCount ?? 0) > 0 ? (
                <>
                  <button
                    type="button"
                    className="notif-cta-btn w-100"
                    disabled={syncing || pushBusy}
                    onClick={() => void sync()}
                  >
                    <i className={`bi bi-arrow-repeat me-1 ${syncing ? 'spin' : ''}`} />
                    <span>{syncing ? 'Scanning & Pushing…' : 'Sync & Push Alerts Now'}</span>
                  </button>
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-dark rounded-pill flex-grow-1 fw-semibold"
                      style={{ fontSize: '0.76rem' }}
                      disabled={testingPush || pushBusy}
                      onClick={() => void handleTestPush(0)}
                    >
                      <i className="bi bi-send-fill me-1" />
                      {testingPush && delayedTestCountdown === null ? 'Sending…' : 'Send Test'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary rounded-pill flex-grow-1 fw-semibold"
                      style={{ fontSize: '0.74rem' }}
                      disabled={testingPush || pushBusy}
                      title="Sends a Firebase push in 5 seconds so you can minimize/lock your phone and see the real pop-out"
                      onClick={() => void handleTestPush(5)}
                    >
                      <i className="bi bi-phone-vibrate me-1" />
                      {delayedTestCountdown !== null ? `Sending in ${delayedTestCountdown}s…` : 'Test in 5s'}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-secondary text-decoration-none p-0"
                    style={{ fontSize: '0.72rem' }}
                    disabled={pushBusy}
                    onClick={() => void handleDisablePush()}
                  >
                    Disable push on this device
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="notif-cta-btn w-100"
                  disabled={pushBusy || syncing}
                  onClick={() => void handleEnablePush()}
                >
                  <span>{pushBusy ? 'Connecting Firebase…' : 'Enable Firebase Push →'}</span>
                </button>
              )}
            </div>

            {/* Registered Devices List */}
            {pushStatus && pushStatus.devices.length > 0 && (
              <div className="mt-3 pt-2 text-start" style={{ borderTop: '1px solid rgba(12, 36, 68, 0.14)' }}>
                <div className="fw-semibold mb-1" style={{ fontSize: '0.72rem', color: '#0c2444' }}>
                  Connected Devices ({pushStatus.devices.length})
                </div>
                <div className="d-flex flex-column gap-1">
                  {pushStatus.devices.map((dev) => (
                    <div
                      key={dev.id}
                      className="d-flex align-items-center justify-content-between gap-2 rounded-3 px-2 py-1"
                      style={{ background: 'rgba(255,255,255,0.68)', fontSize: '0.72rem', color: '#0f172a' }}
                    >
                      <span className="text-truncate">
                        <i className="bi bi-phone-fill text-success me-1" />
                        {dev.device_label}
                      </span>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-danger"
                        title="Remove device"
                        aria-label={`Remove ${dev.device_label}`}
                        onClick={() => void handleRemoveDevice(dev.id)}
                      >
                        <i className="bi bi-x-lg" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pushStatus && !pushStatus.adminConfigured && (
              <div
                className="mt-3 p-2 rounded-3 text-start"
                style={{ background: 'rgba(255, 251, 235, 0.92)', border: '1px solid #fcd34d', fontSize: '0.7rem', color: '#78350f' }}
              >
                <strong>Enable background pushes when closed:</strong> Add <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> from Firebase Console → Project Settings → Service Accounts into your Vercel Environment Variables.
              </div>
            )}
          </div>

          {/* Alert Triggers Card */}
          <div className="dash-card p-3">
            <div className="d-flex align-items-center gap-2 mb-2">
              <i className="bi bi-sliders text-primary" />
              <h3 className="h6 fw-bold mb-0">Alert Triggers</h3>
            </div>
            <p className="text-muted-ayuob mb-2" style={{ fontSize: '0.74rem' }}>
              Choose which reminders trigger in-app &amp; Firebase push alerts.
            </p>
            <div className="d-flex flex-column gap-2">
              {ALERT_PREF_OPTIONS.map((opt) => {
                const enabled = settings?.notification_preferences?.[opt.key] !== false;
                return (
                  <label key={opt.key} className="notif-filter-row" htmlFor={`alert-pref-${opt.key}`}>
                    <span className="d-inline-flex align-items-center gap-2">
                      <i className={`bi ${opt.icon} text-primary`} />
                      <span>{opt.label}</span>
                    </span>
                    <span className="form-check form-switch m-0">
                      <input
                        id={`alert-pref-${opt.key}`}
                        className="form-check-input notif-switch"
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => void toggleAlertPref(opt.key, e.target.checked)}
                      />
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

import { useEffect } from 'react';
import { useAuthOptional } from '../../hooks/useAuth';
import { api } from '../../services/api';
import {
  getNotificationPermissionState,
  showLocalDeviceNotification,
  subscribeForegroundMessages,
  syncFirebaseTokenSilently,
} from '../../services/firebaseMessaging';
import NotificationPopupStack, { showAnimatedNotificationPopup } from './NotificationPopupStack';

interface RemindNowResponse {
  enabled: boolean;
  intervalMinutes: number;
  allCaughtUp: boolean;
  skipped: boolean;
  lastSentAt: string | null;
  nextReminderInSeconds: number;
  snapshot: {
    totalMissing: number;
    summaryTitle: string;
    summaryBody: string;
    habits: Array<{ id: string }>;
    tasks: Array<{ id: string }>;
  };
  push: {
    sent: number;
    adminConfigured: boolean;
  };
}

let lastAutoSyncAt = 0;
let remindInFlight = false;
const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Global Firebase Cloud Messaging bridge mounted inside AppShell:
 * - Keeps the active device's FCM token refreshed when push permission is granted
 * - Displays incoming foreground FCM alerts & SW pushes as animated AYUOB OS logo popups
 * - Checks every 60s and triggers the server-gated Every-5-Min Missing Work Reminder
 *   (Daily Habit Tracker, Today's/Overdue Tasks, Project Deadlines, University, Calendar, Goals, Focus)
 * - Refreshes navbar & sidebar unread badge counts immediately
 */
export default function PushNotificationBridge() {
  const auth = useAuthOptional();
  const userId = auth?.profile?.user_id ?? null;
  const remindersEnabled = auth?.settings?.notification_preferences?.missing_work_reminders !== false;
  const rawInterval = auth?.settings?.ui_preferences?.reminder_interval_minutes;
  const intervalMinutes = typeof rawInterval === 'number' && rawInterval >= 0 ? rawInterval : 5;

  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;

    let active = true;
    let unsubscribeFcm: (() => void) | undefined;

    void syncFirebaseTokenSilently();

    const triggerMissingWorkCheck = async () => {
      if (!active || remindInFlight) return;
      if (!remindersEnabled || intervalMinutes <= 0) return;

      remindInFlight = true;
      try {
        const res = await api.post<RemindNowResponse>('/api/notifications/remind-now', { force: false });
        if (!active) return;

        if (!res.skipped && !res.allCaughtUp && res.snapshot.totalMissing > 0) {
          const link = res.snapshot.habits.length > 0 ? '/tracker' : res.snapshot.tasks.length > 0 ? '/tasks' : '/dashboard';
          showAnimatedNotificationPopup({
            title: res.snapshot.summaryTitle,
            message: res.snapshot.summaryBody,
            type: res.snapshot.habits.length > 0 ? 'daily_tracker' : 'task_reminder',
            link,
            badgeLabel: `Every ${res.intervalMinutes}m`,
          });
          // If FCM push didn't fire (e.g. device token not yet registered), still notify locally when allowed
          if (!res.push?.sent && getNotificationPermissionState() === 'granted') {
            void showLocalDeviceNotification(res.snapshot.summaryTitle, res.snapshot.summaryBody, link);
          }
          window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
        }
      } catch {
        // Non-fatal background check
      } finally {
        remindInFlight = false;
      }
    };

    const maybeAutoSync = () => {
      if (!active || document.visibilityState !== 'visible') return;
      if (getNotificationPermissionState() !== 'granted') return;
      const now = Date.now();
      if (now - lastAutoSyncAt < AUTO_SYNC_INTERVAL_MS) return;
      lastAutoSyncAt = now;
      void api
        .post<{ created: number }>('/api/notifications/sync', { send_push: true })
        .then((res) => {
          if (res.created > 0) {
            window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
          }
        })
        .catch(() => undefined);
    };

    // Start checking immediately (3s after load), then poll every 60s so 5-minute server cooldown triggers right on time
    const startupTimer = window.setTimeout(() => {
      void triggerMissingWorkCheck();
    }, 3000);

    const missingWorkTimer = window.setInterval(() => {
      void triggerMissingWorkCheck();
    }, 60 * 1000);

    const syncTimer = window.setInterval(maybeAutoSync, 5 * 60 * 1000);
    let visSettleTimer: number | null = null;
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        // Let Supabase finish any token wake-up cleanly before firing background checks
        if (visSettleTimer) window.clearTimeout(visSettleTimer);
        visSettleTimer = window.setTimeout(() => {
          void triggerMissingWorkCheck();
          maybeAutoSync();
        }, 1800);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    void subscribeForegroundMessages((payload) => {
      if (!active) return;
      const title = payload.notification?.title || payload.data?.title || 'AYUOB OS Alert';
      const body = payload.notification?.body || payload.data?.body || '';
      const alertType = payload.data?.type || 'system';
      const link = payload.data?.link || '/notifications';
      showAnimatedNotificationPopup({
        title,
        message: body || undefined,
        type: alertType,
        link,
      });
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
    }).then((unsub) => {
      if (active) unsubscribeFcm = unsub;
      else unsub();
    });

    const onSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'AYUOB_PUSH_RECEIVED') {
        showAnimatedNotificationPopup({
          title: event.data.title || 'AYUOB OS Alert',
          message: event.data.body || undefined,
          type: event.data.alertType || 'system',
          link: event.data.link || '/notifications',
        });
        window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      }
    };

    const onMotivationEvent = (event: Event) => {
      const detail = (event as CustomEvent<{
        title?: string;
        message?: string;
        type?: string;
        link?: string;
        badgeLabel?: string;
      }>).detail;
      if (!detail?.title) return;
      showAnimatedNotificationPopup({
        title: detail.title,
        message: detail.message,
        type: detail.type || 'motivation',
        link: detail.link || '/notifications',
        badgeLabel: detail.badgeLabel || 'Motivation Win ✨',
        durationMs: 7000,
      });
    };

    window.addEventListener('ayuob:motivation', onMotivationEvent);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      active = false;
      window.clearTimeout(startupTimer);
      if (visSettleTimer) window.clearTimeout(visSettleTimer);
      window.clearInterval(missingWorkTimer);
      window.clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('ayuob:motivation', onMotivationEvent);
      unsubscribeFcm?.();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [userId, remindersEnabled, intervalMinutes]);

  return <NotificationPopupStack />;
}

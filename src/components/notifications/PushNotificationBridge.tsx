import { useEffect } from 'react';
import { useAuthOptional } from '../../hooks/useAuth';
import { api } from '../../services/api';
import {
  getNotificationPermissionState,
  subscribeForegroundMessages,
  syncFirebaseTokenSilently,
} from '../../services/firebaseMessaging';
import NotificationPopupStack, { showAnimatedNotificationPopup } from './NotificationPopupStack';

let lastAutoSyncAt = 0;
const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Global Firebase Cloud Messaging bridge mounted inside AppShell:
 * - Keeps the active device's FCM token refreshed when push permission is granted
 * - Displays incoming foreground FCM alerts & SW pushes as animated AYUOB OS logo popups
 * - Periodically syncs due Daily Tracker, Project Deadline, Task & Calendar alerts (every 15m)
 * - Refreshes navbar & sidebar unread badge counts immediately
 */
export default function PushNotificationBridge() {
  const auth = useAuthOptional();
  const userId = auth?.profile?.user_id ?? null;

  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;

    let active = true;
    let unsubscribeFcm: (() => void) | undefined;

    void syncFirebaseTokenSilently();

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

    const syncTimer = window.setInterval(maybeAutoSync, 5 * 60 * 1000);
    const onVisChange = () => maybeAutoSync();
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

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      active = false;
      window.clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', onVisChange);
      unsubscribeFcm?.();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [userId]);

  return <NotificationPopupStack />;
}

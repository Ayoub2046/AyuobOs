import { useEffect } from 'react';
import { useAuthOptional } from '../../hooks/useAuth';
import { subscribeForegroundMessages, syncFirebaseTokenSilently } from '../../services/firebaseMessaging';
import NotificationPopupStack, { showAnimatedNotificationPopup } from './NotificationPopupStack';

/**
 * Global Firebase Cloud Messaging bridge mounted inside AppShell:
 * - Keeps the active device's FCM token refreshed when push permission is granted
 * - Displays incoming foreground FCM alerts & SW pushes as animated AYUOB OS logo popups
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
      unsubscribeFcm?.();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [userId]);

  return <NotificationPopupStack />;
}

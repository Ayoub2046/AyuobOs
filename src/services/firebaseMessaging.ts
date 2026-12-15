import { initializeApp, getApps, type FirebaseApp } from '@firebase/app';
import {
  getMessaging,
  getToken,
  deleteToken,
  onMessage,
  isSupported,
  type Messaging,
  type MessagePayload,
} from '@firebase/messaging';
import { api } from './api';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
}

export interface PushDeviceInfo {
  id: string;
  device_label: string;
  token_preview: string;
  created_at: string;
  last_seen_at: string;
}

export interface PushStatusResponse {
  webConfigured: boolean;
  projectId: string;
  adminConfigured: boolean;
  adminReason: string | null;
  deviceCount: number;
  devices: PushDeviceInfo[];
}

export interface SyncPushResponse {
  created: number;
  alerts: Array<{ type: string; title: string; message: string; link: string }>;
  push: {
    adminConfigured: boolean;
    devices: number;
    sent: number;
    failed: number;
    reason?: string;
  };
}

const DEFAULT_FIREBASE_CONFIG: FirebaseClientConfig = {
  apiKey: 'AIzaSyDvkmv_z9lbdQCt9I3p3fVVKdAjw4RsGV0',
  authDomain: 'ayuob-os.firebaseapp.com',
  projectId: 'ayuob-os',
  storageBucket: 'ayuob-os.firebasestorage.app',
  messagingSenderId: '462763051781',
  appId: '1:462763051781:web:55d4e7441101e5bdb6056c',
  vapidKey: 'BOK7IKPOoWF6zMwpL8DlCoD2hR9TGeneDnDhhlFGdmVHERbrwR4pGFzV8oSnMA1mLQREfiqxLmtE-qWte0j2GU4',
};

let firebaseApp: FirebaseApp | null = null;
let messagingInstance: Messaging | null = null;
let silentSyncedThisSession = false;

export function getFirebaseClientConfig(): FirebaseClientConfig {
  const rt = typeof window !== 'undefined' ? window.__AYUOB_PUBLIC_CONFIG__?.firebase : undefined;
  return {
    apiKey: (rt?.apiKey || DEFAULT_FIREBASE_CONFIG.apiKey).trim(),
    authDomain: (rt?.authDomain || DEFAULT_FIREBASE_CONFIG.authDomain).trim(),
    projectId: (rt?.projectId || DEFAULT_FIREBASE_CONFIG.projectId).trim(),
    storageBucket: (rt?.storageBucket || DEFAULT_FIREBASE_CONFIG.storageBucket).trim(),
    messagingSenderId: (rt?.messagingSenderId || DEFAULT_FIREBASE_CONFIG.messagingSenderId).trim(),
    appId: (rt?.appId || DEFAULT_FIREBASE_CONFIG.appId).trim(),
    vapidKey: (rt?.vapidKey || DEFAULT_FIREBASE_CONFIG.vapidKey).trim(),
  };
}

export function getNotificationPermissionState(): 'default' | 'granted' | 'denied' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Device';
  const ua = navigator.userAgent || '';
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);

  let os = 'Web';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/macintosh|mac os/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browser = 'Safari';

  return isStandalone ? `${os} · ${browser} (PWA)` : `${os} · ${browser}`;
}

async function getMessagingClient(): Promise<Messaging | null> {
  if (typeof window === 'undefined') return null;
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  if (!firebaseApp) {
    const cfg = getFirebaseClientConfig();
    const existing = getApps().find((a) => a.name === 'ayuob-os-web');
    firebaseApp =
      existing ||
      initializeApp(
        {
          apiKey: cfg.apiKey,
          authDomain: cfg.authDomain,
          projectId: cfg.projectId,
          storageBucket: cfg.storageBucket,
          messagingSenderId: cfg.messagingSenderId,
          appId: cfg.appId,
        },
        'ayuob-os-web',
      );
  }
  if (!messagingInstance) {
    messagingInstance = getMessaging(firebaseApp);
  }
  return messagingInstance;
}

async function ensureServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported in this browser.');
  }
  let reg = await navigator.serviceWorker.getRegistration('/');
  if (!reg) {
    reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  }
  return navigator.serviceWorker.ready;
}

/**
 * Requests browser push permission, obtains a Firebase Cloud Messaging (FCM)
 * token bound to `/sw.js`, and stores it in Supabase for this user's devices.
 */
export async function enableFirebasePush(): Promise<{ token: string; deviceLabel: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    throw new Error('This browser does not support push notifications.');
  }

  let permission = window.Notification.permission;
  if (permission === 'default') {
    permission = await window.Notification.requestPermission();
  }
  if (permission === 'denied') {
    throw new Error('Notifications are blocked in your browser settings. Please allow notifications for this site.');
  }
  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted.');
  }

  const messaging = await getMessagingClient();
  if (!messaging) {
    throw new Error('Firebase Push Messaging is not supported on this device/browser (on iPhone, install AYUOB OS to Home Screen first).');
  }

  const registration = await ensureServiceWorkerRegistration();
  const cfg = getFirebaseClientConfig();

  const token = await getToken(messaging, {
    vapidKey: cfg.vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    throw new Error('Could not obtain Firebase registration token. Make sure push notifications are allowed.');
  }

  const deviceLabel = detectDeviceLabel();
  await api.post('/api/notifications/push/register', {
    token,
    device_label: deviceLabel,
  });

  silentSyncedThisSession = true;
  return { token, deviceLabel };
}

/** Silently refreshes the current device's FCM token once per session if already granted. */
export async function syncFirebaseTokenSilently(): Promise<void> {
  if (silentSyncedThisSession) return;
  if (getNotificationPermissionState() !== 'granted') return;
  silentSyncedThisSession = true;

  try {
    const messaging = await getMessagingClient();
    if (!messaging) return;
    const registration = await ensureServiceWorkerRegistration();
    const cfg = getFirebaseClientConfig();
    const token = await getToken(messaging, {
      vapidKey: cfg.vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (token) {
      await api.post('/api/notifications/push/register', {
        token,
        device_label: detectDeviceLabel(),
      });
    }
  } catch {
    // Non-fatal background refresh
  }
}

/** Disables Firebase push notifications on the current browser/device. */
export async function disableFirebasePush(): Promise<void> {
  const messaging = await getMessagingClient();
  if (!messaging) return;

  try {
    const registration = await ensureServiceWorkerRegistration();
    const cfg = getFirebaseClientConfig();
    const token = await getToken(messaging, {
      vapidKey: cfg.vapidKey,
      serviceWorkerRegistration: registration,
    }).catch(() => '');

    if (token) {
      await api.del('/api/notifications/push/register', { token }).catch(() => undefined);
    }
    await deleteToken(messaging).catch(() => undefined);
  } catch {
    // Best-effort cleanup
  }
}

/** Subscribes to foreground Firebase messages while AYUOB OS is open. */
export async function subscribeForegroundMessages(
  handler: (payload: MessagePayload) => void,
): Promise<() => void> {
  const messaging = await getMessagingClient();
  if (!messaging) return () => undefined;
  return onMessage(messaging, handler);
}

/** Shows a native browser/PWA notification via the active service worker as a local fallback. */
export async function showLocalDeviceNotification(
  title: string,
  body: string,
  link = '/notifications',
): Promise<boolean> {
  if (getNotificationPermissionState() !== 'granted') return false;
  try {
    const iconUrl = new URL('/icons/icon-192.png', window.location.origin).href;
    const badgeUrl = new URL('/icons/badge-monochrome.png', window.location.origin).href;
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body,
        icon: iconUrl,
        badge: badgeUrl,
        data: { link },
        tag: `ayuob-local-${Date.now()}`,
        silent: false,
      });
      return true;
    }
    new window.Notification(title, { body, icon: iconUrl });
    return true;
  } catch {
    return false;
  }
}

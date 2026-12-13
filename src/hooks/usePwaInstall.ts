import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __ayuobDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
  return Boolean(mediaStandalone || iosStandalone);
}

function detectIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleMobile || isIpadOs;
}

export function usePwaInstall() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    setInstalled(detectStandalone());
    setIsIos(detectIos());

    if (window.__ayuobDeferredPrompt) {
      setDeferred(window.__ayuobDeferredPrompt);
    }

    const onReady = () => {
      if (window.__ayuobDeferredPrompt) setDeferred(window.__ayuobDeferredPrompt);
    };
    const onPrompt = (e: Event) => {
      e.preventDefault();
      const ev = e as BeforeInstallPromptEvent;
      window.__ayuobDeferredPrompt = ev;
      setDeferred(ev);
    };
    const onInstalled = () => {
      window.__ayuobDeferredPrompt = null;
      setDeferred(null);
      setInstalled(true);
    };

    window.addEventListener('ayuob:pwa-installable', onReady);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('ayuob:pwa-installable', onReady);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'> => {
    if (installed) return 'accepted';
    const ev = deferred ?? window.__ayuobDeferredPrompt ?? null;
    if (ev) {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice.outcome === 'accepted') {
        window.__ayuobDeferredPrompt = null;
        setDeferred(null);
        setInstalled(true);
      }
      return choice.outcome;
    }
    if (isIos) return 'ios';
    return 'unavailable';
  }, [deferred, installed, isIos]);

  const canInstall = !installed && (Boolean(deferred) || isIos);

  return { canInstall, hasNativePrompt: Boolean(deferred), isIos, installed, promptInstall };
}

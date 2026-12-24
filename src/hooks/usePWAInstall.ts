import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface ShareAppPayload {
  title: string;
  text: string;
  url: string;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window === 'undefined') return null;
    return (
      (window as unknown as { __vbDeferredInstallPrompt?: BeforeInstallPromptEvent })
        .__vbDeferredInstallPrompt ?? null
    );
  });
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [autoInstallRequested, setAutoInstallRequested] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const iosMatch =
      /iphone|ipad|ipod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const androidMatch = /android/.test(ua);
    const tabletMatch =
      /ipad|tablet|playbook|silk/.test(ua) ||
      (androidMatch && !/mobile/.test(ua)) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    setIsIOS(iosMatch);
    setIsAndroid(androidMatch);
    setIsTablet(tabletMatch);

    const params = new URLSearchParams(window.location.search);
    setAutoInstallRequested(params.get('install') === '1');

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    const earlyPrompt = (
      window as unknown as { __vbDeferredInstallPrompt?: BeforeInstallPromptEvent }
    ).__vbDeferredInstallPrompt;
    if (earlyPrompt) {
      setDeferredPrompt(earlyPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      (
        window as unknown as { __vbDeferredInstallPrompt?: BeforeInstallPromptEvent }
      ).__vbDeferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      (
        window as unknown as { __vbDeferredInstallPrompt?: BeforeInstallPromptEvent | null }
      ).__vbDeferredInstallPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      (
        window as unknown as { __vbDeferredInstallPrompt?: BeforeInstallPromptEvent | null }
      ).__vbDeferredInstallPrompt = null;
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const shareApp = useCallback(
    async ({ title, text, url }: ShareAppPayload): Promise<'shared' | 'copied' | 'failed'> => {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url });
          return 'shared';
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return 'failed';
          }
        }
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          return 'copied';
        } catch {
          return 'failed';
        }
      }
      return 'failed';
    },
    [],
  );

  const deviceType: 'mobile' | 'tablet' | 'desktop' = isTablet
    ? 'tablet'
    : isAndroid || isIOS
      ? 'mobile'
      : 'desktop';

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isTablet,
    deviceType,
    isInIframe,
    autoInstallRequested,
    canNativeShare,
    install,
    shareApp,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

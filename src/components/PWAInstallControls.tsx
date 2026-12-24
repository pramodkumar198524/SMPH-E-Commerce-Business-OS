import React, { useState } from 'react';
import { Check, Download, ExternalLink, Share2, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenDownloadCenter: () => void;
  className?: string;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onOpenDownloadCenter,
  className = '',
  label,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Hide install button when already running inside standalone installed PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    onOpenDownloadCenter();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={
        className ||
        'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0'
      }
    >
      <Download className="w-3.5 h-3.5" />
      <span>{label || (isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'Get App')}</span>
    </button>
  );
};

interface PWAShareButtonProps {
  storeName: string;
  appUrl?: string;
  onOpenShareModal: () => void;
  className?: string;
  compact?: boolean;
}

export const PWAShareButton: React.FC<PWAShareButtonProps> = ({
  storeName,
  appUrl,
  onOpenShareModal,
  className = '',
  compact = false,
}) => {
  const { canNativeShare, shareApp } = usePWAInstall();
  const [sharedFeedback, setSharedFeedback] = useState<'shared' | 'copied' | null>(null);

  const targetUrl =
    appUrl ||
    (typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/?install=1`
      : 'https://vyaparbazaar.in/?install=1');

  const handleShare = async () => {
    if (canNativeShare) {
      const result = await shareApp({
        title: `${storeName} — Mobile App`,
        text: `Open & install ${storeName} app in 1 tap on your mobile:`,
        url: targetUrl,
      });
      if (result === 'shared' || result === 'copied') {
        setSharedFeedback(result);
        setTimeout(() => setSharedFeedback(null), 2200);
        return;
      }
    }
    onOpenShareModal();
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      title={`Share ${storeName} mobile app link & QR code`}
      className={
        className ||
        'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0'
      }
    >
      {sharedFeedback ? (
        <Check className="w-3.5 h-3.5 text-emerald-700" />
      ) : (
        <Share2 className="w-3.5 h-3.5 text-emerald-900" />
      )}
      {!compact && (
        <span>
          {sharedFeedback === 'copied'
            ? 'Copied!'
            : sharedFeedback === 'shared'
              ? 'Shared!'
              : 'Share'}
        </span>
      )}
    </button>
  );
};

interface MobileOneClickInstallBarProps {
  storeName: string;
  onOpenInstallModal: () => void;
  onOpenShareModal: () => void;
}

export const MobileOneClickInstallBar: React.FC<MobileOneClickInstallBarProps> = ({
  storeName,
  onOpenInstallModal,
  onOpenShareModal,
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    autoInstallRequested,
    canNativeShare,
    install,
    shareApp,
  } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  // Show automatically on mobile devices or whenever ?install=1 link is opened
  const shouldShow = isInstallable || autoInstallRequested || isAndroid || isIOS;
  if (!shouldShow) {
    return null;
  }

  const installUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/?install=1`
      : '';

  const handleOneTapInstall = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    onOpenInstallModal();
  };

  const handleQuickShare = async () => {
    if (canNativeShare && installUrl) {
      const res = await shareApp({
        title: `${storeName} — App`,
        text: `Install ${storeName} on your phone in 1 tap:`,
        url: installUrl,
      });
      if (res === 'shared') return;
    }
    onOpenShareModal();
  };

  return (
    <div className="bg-emerald-950 text-white border-b border-emerald-800 px-3 sm:px-4 py-2">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="font-medium truncate">
            {isInstallable
              ? `${storeName} is ready — install on this device in 1 click`
              : isInIframe
                ? `Open in phone browser to install ${storeName} in 1 tap`
                : `Install ${storeName} on this device for fast offline access`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isInIframe && installUrl ? (
            <a
              href={installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-emerald-950 font-bold rounded-md hover:bg-emerald-50 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              Open &amp; Install
            </a>
          ) : (
            <button
              type="button"
              onClick={handleOneTapInstall}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-emerald-950 font-bold rounded-md hover:bg-emerald-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              {isInstallable ? '1-Click Install' : 'Install App'}
            </button>
          )}
          <button
            type="button"
            onClick={handleQuickShare}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-800 text-white font-semibold rounded-md hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Share2 className="w-3 h-3" />
            Share
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss quick install bar"
            className="p-1 text-emerald-300 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>Offline Mode — Cached storefront data is active.</span>
    </div>
  );
};

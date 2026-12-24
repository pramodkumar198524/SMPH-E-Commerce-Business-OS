import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Laptop,
  MessageCircle,
  QrCode,
  Share2,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DeliveryBoy, Order } from '../types/commerce';
import { downloadOfflineDeliveryAppHtml } from '../utils/offlineWebsiteExport';

interface DeliveryAppDownloadModalProps {
  storeName: string;
  storeHubAddress: string;
  orders: Order[];
  deliveryBoys: DeliveryBoy[];
  activeRiderName?: string;
  onClose: () => void;
}

type ModalTab = 'install' | 'share' | 'offline';

export const DeliveryAppDownloadModal: React.FC<DeliveryAppDownloadModalProps> = ({
  storeName,
  storeHubAddress,
  orders,
  deliveryBoys,
  activeRiderName,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('install');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [installNotice, setInstallNotice] = useState('');
  const [downloadedHtml, setDownloadedHtml] = useState(false);

  const { isInstallable, isInstalled, isIOS, deviceType, isInIframe, install } = usePWAInstall();

  const deliveryAppUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/?app=delivery-boy`;
    }
    return 'https://vyaparbazaar.in/?app=delivery-boy';
  }, []);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(deliveryAppUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [deliveryAppUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleInstallClick = async () => {
    setInstallNotice('');
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstallNotice(
          'Delivery Boy App installed! You can launch it directly from your home screen, tablet dock, or desktop apps.',
        );
      } else {
        setInstallNotice('Install prompt dismissed. You can tap Install again anytime.');
      }
      return;
    }

    if (isIOS) {
      setInstallNotice(
        deviceType === 'tablet'
          ? 'On iPad Safari: tap the Share button in the top toolbar and choose "Add to Home Screen".'
          : 'On iPhone Safari: tap the Share icon in the bottom toolbar and choose "Add to Home Screen".',
      );
      return;
    }

    if (isInIframe) {
      setInstallNotice(
        'Open the direct Rider App link in your browser tab first, then tap "Install Delivery Boy App" or browser menu → Install App.',
      );
      return;
    }

    setInstallNotice(
      deviceType === 'desktop'
        ? 'In Chrome or Edge desktop: click the Install icon in the address bar or open Menu (⋮) → Save and share → Install page as app.'
        : 'Open browser menu (⋮) and tap "Install app" or "Add to Home screen" to install on this device.',
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(deliveryAppUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    const text = `Download & Install ${storeName} Delivery Boy App (Works on Mobile, Tablet & Desktop): ${deliveryAppUrl}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${storeName} — Delivery Boy App`,
          text,
          url: deliveryAppUrl,
        });
        return;
      } catch {
        // User cancelled or share unavailable; fallback to copy
      }
    }
    await handleCopy();
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `*${storeName} — Delivery Boy Rider App*\nInstall on any Mobile, Tablet, or Desktop in 1 tap:\n${deliveryAppUrl}\n\nOpen link in Chrome/Safari and tap "Install Delivery Boy App".`,
  )}`;

  const handleDownloadOfflineFile = () => {
    downloadOfflineDeliveryAppHtml(
      storeName,
      storeHubAddress,
      orders,
      deliveryAppUrl,
      activeRiderName,
    );
    setDownloadedHtml(true);
    setTimeout(() => setDownloadedHtml(false), 3500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Download, Install & Share Delivery Boy App"
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-emerald-200 uppercase tracking-wider">
              Mobile · Tablet · Desktop Rider App
            </p>
            <h3 className="text-lg font-bold leading-snug">
              Download, Install &amp; Share Delivery Boy App
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-emerald-100 hover:text-white rounded-lg hover:bg-emerald-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 bg-[#F9F9F8]">
          {/* Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-200/80 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab('install')}
              className={`py-2 px-3 rounded-lg transition-colors ${
                tab === 'install'
                  ? 'bg-white text-stone-900 shadow-xs font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Install on Device
            </button>
            <button
              type="button"
              onClick={() => setTab('share')}
              className={`py-2 px-3 rounded-lg transition-colors ${
                tab === 'share'
                  ? 'bg-white text-stone-900 shadow-xs font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Share App &amp; QR
            </button>
            <button
              type="button"
              onClick={() => setTab('offline')}
              className={`py-2 px-3 rounded-lg transition-colors ${
                tab === 'offline'
                  ? 'bg-white text-stone-900 shadow-xs font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Offline File (.html)
            </button>
          </div>

          {tab === 'install' && (
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-stone-900">
                      {storeName} — Rider Console
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Detected device:{' '}
                      <strong className="text-stone-800 capitalize">{deviceType}</strong> · Works on
                      Android, iPhone, iPad, Android Tablet, Windows &amp; Mac
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0">
                    {deviceType === 'tablet' ? (
                      <Tablet className="w-3.5 h-3.5" />
                    ) : deviceType === 'desktop' ? (
                      <Laptop className="w-3.5 h-3.5" />
                    ) : (
                      <Smartphone className="w-3.5 h-3.5" />
                    )}
                    <span className="capitalize">{deviceType}</span>
                  </div>
                </div>

                {isInstalled ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-900 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    Delivery Boy App is installed on this device!
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    {isInstallable
                      ? 'Install Delivery Boy App Now (1-Click)'
                      : isIOS
                        ? `Install on ${deviceType === 'tablet' ? 'iPad' : 'iPhone'}`
                        : `Install on This ${deviceType === 'desktop' ? 'Computer' : deviceType === 'tablet' ? 'Tablet' : 'Phone'}`}
                  </button>
                )}

                {isInIframe && (
                  <a
                    href={deliveryAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-emerald-800 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-50 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Standalone Rider App in New Tab
                  </a>
                )}

                {installNotice && (
                  <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3 leading-relaxed">
                    {installNotice}
                  </p>
                )}
              </div>

              {/* 3 Device Cards: Mobile, Tablet, Desktop */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                    <Smartphone className="w-4 h-4 text-emerald-800" />
                    Mobile (Android / iOS)
                  </div>
                  <p className="text-stone-600 leading-relaxed">
                    Open link in Chrome (Android) or Safari (iPhone) and tap <strong>Install App</strong> or <em>Add to Home Screen</em>.
                  </p>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                    <Tablet className="w-4 h-4 text-emerald-800" />
                    Tablet / iPad
                  </div>
                  <p className="text-stone-600 leading-relaxed">
                    Adaptive landscape &amp; portrait layout. Install from Chrome/Edge or iPad Safari Share menu.
                  </p>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                    <Laptop className="w-4 h-4 text-emerald-800" />
                    Desktop / Laptop
                  </div>
                  <p className="text-stone-600 leading-relaxed">
                    Click the address-bar Install icon in Chrome or Edge to pin as a standalone Windows/Mac app.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'share' && (
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-36 h-36 bg-white border border-stone-200 rounded-xl flex items-center justify-center shrink-0 p-2">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR code to install Delivery Boy App"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-10 h-10 text-stone-400" />
                  )}
                </div>
                <div className="space-y-2 text-xs text-center sm:text-left min-w-0">
                  <p className="text-sm font-bold text-stone-900">
                    Scan QR or Send Link to Any Rider
                  </p>
                  <p className="text-stone-600 leading-relaxed">
                    Any delivery partner on mobile, tablet, or desktop can scan this QR code or open the link below to install the Delivery Boy App directly.
                  </p>
                  <p className="font-mono text-[11px] bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1.5 text-stone-700 break-all">
                    {deliveryAppUrl}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share App
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-emerald-800 text-white text-xs font-semibold rounded-lg hover:bg-emerald-900"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Share on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Link Copied!' : 'Copy Link'}
                </button>
              </div>

              {deliveryBoys.length > 0 && (
                <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-stone-900">
                    Direct Send to Registered Delivery Boys
                  </p>
                  <div className="divide-y divide-stone-100 max-h-40 overflow-y-auto">
                    {deliveryBoys.map((boy) => {
                      const digits = boy.phone.replace(/\D/g, '');
                      const waDirect = `https://wa.me/${
                        digits.length === 10 ? `91${digits}` : digits
                      }?text=${encodeURIComponent(
                        `Namaste ${boy.name}, install our ${storeName} Delivery Boy App for your zone (${boy.zone}):\n${deliveryAppUrl}\n\nOpen in Chrome/Safari and tap "Install Delivery Boy App".`,
                      )}`;
                      return (
                        <div
                          key={boy.id}
                          className="py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-stone-900 truncate">{boy.name}</p>
                            <p className="text-[11px] text-stone-500">
                              {boy.phone} · {boy.zone}
                            </p>
                          </div>
                          <a
                            href={waDirect}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-lg font-semibold hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3 h-3" />
                            Send App
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'offline' && (
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-emerald-50 text-emerald-900 rounded-lg shrink-0">
                  <FileCode2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-stone-900">
                    Portable Delivery Boy App (.html)
                  </p>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                    Download a standalone rider file containing all{' '}
                    {orders.filter((o) => o.status !== 'cancelled').length} active deliveries,
                    pickup addresses, website product links, Google Maps route links, COD amounts,
                    and customer phone/WhatsApp buttons. Send it to any phone, tablet, or desktop!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadOfflineFile}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors"
              >
                {downloadedHtml ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {downloadedHtml
                  ? 'Rider App Downloaded (.html)'
                  : 'Download Offline Rider App (.html)'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

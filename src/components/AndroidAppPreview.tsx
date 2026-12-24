import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileCode2,
  Home,
  MessageCircle,
  Package,
  QrCode,
  Share2,
  ShoppingBag,
  Smartphone,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { CartLine, Product, PublicStoreSettings, ServiceOffering } from '../types/commerce';
import { downloadAndroidApkBuildKit } from '../utils/androidApkKit';
import { buildWhatsAppLink, formatINR, playOrderAlertSound } from '../utils/commerceHelpers';
import { downloadOfflineWebsiteHtml } from '../utils/offlineWebsiteExport';
import { ProductImage } from './ProductImage';

interface AndroidAppPreviewProps {
  settings: PublicStoreSettings;
  products: Product[];
  services: ServiceOffering[];
  cart: CartLine[];
  onAddToCart: (product: Product) => void;
  onClose: () => void;
  onOpenSettings: () => void;
  initialTab?: LeftTab;
}

export type AndroidModalTab = 'install' | 'share' | 'apk' | 'offline';
type LeftTab = AndroidModalTab;

export function AndroidAppPreview({
  settings,
  products,
  services,
  cart,
  onAddToCart,
  onClose,
  onOpenSettings,
  initialTab = 'install',
}: AndroidAppPreviewProps) {
  const [leftTab, setLeftTab] = useState<LeftTab>(initialTab);
  const [phoneTab, setPhoneTab] = useState<'home' | 'services' | 'bag'>('home');
  const [pushBanner, setPushBanner] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [installNotice, setInstallNotice] = useState('');
  const [downloadedHtml, setDownloadedHtml] = useState(false);
  const [downloadedApkKit, setDownloadedApkKit] = useState(false);

  const { isInstallable, isInstalled, isIOS, isInIframe, install, shareApp } = usePWAInstall();

  useEffect(() => {
    setLeftTab(initialTab);
  }, [initialTab]);

  const appUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return `https://${settings.customDomain}`;
  }, [settings.customDomain]);

  const oneTapInstallUrl = useMemo(() => `${appUrl}/?install=1`, [appUrl]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(oneTapInstallUrl, {
      width: 196,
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
  }, [appUrl]);

  const bagCount = cart.reduce((s, c) => s + c.qty, 0);
  const bagTotal = cart.reduce((s, c) => s + c.product.price * c.qty, 0);

  const triggerSamplePush = () => {
    playOrderAlertSound();
    setPushBanner(`Order #VB-APP-804 confirmed! Delivery boy Ravi is assigned.`);
    setTimeout(() => setPushBanner(null), 4000);
  };

  const handleOneClickInstall = async () => {
    setInstallNotice('');
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstallNotice('App installed on your device! Open it anytime from your Home Screen.');
      } else {
        setInstallNotice('Install cancelled. You can tap Install App again anytime.');
      }
      return;
    }
    if (isIOS) {
      setInstallNotice('On iPhone/iPad Safari: tap Share icon at the bottom, then tap "Add to Home Screen".');
      return;
    }
    if (isInIframe) {
      setInstallNotice('Preview frame detected: tap "Open in Phone Browser" below, then tap Install App in Chrome.');
      return;
    }
    setInstallNotice('Open browser menu (⋮) and tap "Install app" or "Add to Home screen".');
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(oneTapInstallUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    const shareText = `Download & install ${settings.androidAppName} (${settings.storeName}) on your phone in 1 tap: ${oneTapInstallUrl}`;
    const res = await shareApp({
      title: settings.androidAppName,
      text: shareText,
      url: oneTapInstallUrl,
    });
    if (res === 'copied') {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDownloadWebsiteFile = () => {
    downloadOfflineWebsiteHtml(settings, products, services, appUrl);
    setDownloadedHtml(true);
    setTimeout(() => setDownloadedHtml(false), 3500);
  };

  const handleDownloadApkKit = () => {
    downloadAndroidApkBuildKit(settings, appUrl);
    setDownloadedApkKit(true);
    setTimeout(() => setDownloadedApkKit(false), 3500);
  };

  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Install ${settings.androidAppName} (${settings.storeName}) on your mobile in 1 tap:\n${oneTapInstallUrl}\n\nOpen in Chrome & tap "1-Click Install" to add it like a native Android app.`,
  )}`;

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-stone-200 rounded-2xl max-w-4xl w-full grid grid-cols-1 md:grid-cols-12 overflow-hidden shadow-2xl my-auto">
        {/* Left: 1-Click App Download, Share to Any Phone & Offline Website */}
        <div className="md:col-span-6 p-5 sm:p-7 flex flex-col justify-between bg-[#F9F9F8] border-b md:border-b-0 md:border-r border-stone-200">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-emerald-900 text-xs font-semibold">
                <Smartphone className="w-4 h-4" />
                Download App &amp; Website
              </div>
              <button
                onClick={onClose}
                aria-label="Close app download dialog"
                className="md:hidden p-1 text-stone-500 hover:text-stone-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900 mb-1">
              {settings.androidAppName}
            </h2>
            <p className="text-[11px] font-mono text-stone-500 mb-4 truncate">
              {settings.androidPackageId} · Works Offline · 1-Tap Install
            </p>

            {/* 4-Tab Switcher */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-stone-200/80 rounded-lg mb-4 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setLeftTab('install')}
                className={`py-1.5 px-1.5 rounded-md transition-colors truncate ${
                  leftTab === 'install'
                    ? 'bg-white text-stone-900 shadow-xs font-semibold'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                1-Click App
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('share')}
                className={`py-1.5 px-1.5 rounded-md transition-colors truncate ${
                  leftTab === 'share'
                    ? 'bg-white text-stone-900 shadow-xs font-semibold'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Share &amp; QR
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('apk')}
                className={`py-1.5 px-1.5 rounded-md transition-colors truncate ${
                  leftTab === 'apk'
                    ? 'bg-white text-stone-900 shadow-xs font-semibold'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                APK Kit
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('offline')}
                className={`py-1.5 px-1.5 rounded-md transition-colors truncate ${
                  leftTab === 'offline'
                    ? 'bg-white text-stone-900 shadow-xs font-semibold'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Offline File
              </button>
            </div>

            {leftTab === 'install' && (
              <div className="space-y-3">
                <div className="p-4 bg-white border border-stone-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-3">
                    <img
                      src="/pwa-192x192.png"
                      alt={settings.androidAppName}
                      className="w-12 h-12 rounded-xl border border-stone-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-stone-900 truncate">
                        {settings.androidAppName}
                      </p>
                      <p className="text-xs text-stone-500">
                        Installs on this Android phone or desktop in 1 tap (WebAPK) with home screen icon &amp; offline support.
                      </p>
                    </div>
                  </div>

                  {isInstalled ? (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-900 flex items-center gap-2">
                      <Check className="w-4 h-4 shrink-0" />
                      App is already installed on this device!
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOneClickInstall}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      {isInstallable
                        ? 'Download & Install App (1-Click)'
                        : isIOS
                          ? 'How to Install on iPhone / iPad'
                          : 'Install App on This Device'}
                    </button>
                  )}

                  {isInIframe && !isInstalled && (
                    <a
                      href={oneTapInstallUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-emerald-800 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-50 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Live App Link in Browser (for 1-Tap Install)
                    </a>
                  )}

                  {installNotice && (
                    <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 leading-relaxed">
                      {installNotice}
                    </p>
                  )}
                </div>

                <div className="p-3.5 bg-white border border-stone-200 rounded-xl text-xs text-stone-600 space-y-1.5">
                  <p className="font-semibold text-stone-900">1-Click Install on Current Device:</p>
                  <p>1. Open the store link in Chrome (Android) or Safari (iPhone).</p>
                  <p>2. Tap <strong>Install App</strong> (Chrome generates an Android WebAPK automatically; Safari uses Share → <em>Add to Home Screen</em>).</p>
                  <p>3. App icon appears in your phone launcher immediately.</p>
                </div>
              </div>
            )}

            {leftTab === 'share' && (
              <div className="space-y-3">
                <div className="p-4 bg-white border border-stone-200 rounded-xl flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-32 h-32 bg-white border border-stone-200 rounded-xl flex items-center justify-center shrink-0 p-1.5">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt="Scan QR to install app" className="w-full h-full object-contain" />
                    ) : (
                      <QrCode className="w-10 h-10 text-stone-400" />
                    )}
                  </div>
                  <div className="text-xs space-y-1.5 text-center sm:text-left min-w-0">
                    <p className="font-semibold text-stone-900">Scan QR from Any Phone</p>
                    <p className="text-stone-600 leading-relaxed">
                      Scan this QR code with any phone camera to open the 1-tap install page right away.
                    </p>
                    <p className="font-mono text-[10px] text-stone-500 break-all">{oneTapInstallUrl}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share App Link
                  </button>
                  <a
                    href={whatsappShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-emerald-800 text-white text-xs font-semibold rounded-lg hover:bg-emerald-900"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send on WhatsApp
                  </a>
                </div>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Install Link Copied!' : 'Copy 1-Tap Install Link'}
                </button>
              </div>
            )}

            {leftTab === 'apk' && (
              <div className="space-y-3">
                <div className="p-4 bg-white border border-stone-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-emerald-50 text-emerald-900 rounded-lg shrink-0">
                      <FileArchive className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-stone-900">
                        Android APK Build Kit (.zip)
                      </p>
                      <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                        Includes <code className="font-mono text-[11px]">twa-manifest.json</code>,{' '}
                        <code className="font-mono text-[11px]">capacitor.config.json</code>,{' '}
                        <code className="font-mono text-[11px]">assetlinks.json</code>, and{' '}
                        <code className="font-mono text-[11px]">build-apk.sh</code> pre-configured for{' '}
                        <strong className="font-mono">{settings.androidPackageId}</strong>.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadApkKit}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors"
                  >
                    {downloadedApkKit ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    {downloadedApkKit ? 'APK Build Kit Downloaded (.zip)' : 'Download Android APK Build Kit (.zip)'}
                  </button>

                  <a
                    href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(appUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Compile Signed .APK Online via PWABuilder
                  </a>
                </div>

                <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-stone-700 space-y-1.5">
                  <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-amber-700" />
                    About .APK vs 1-Click Phone Install
                  </p>
                  <p className="leading-relaxed">
                    A signed <code className="font-mono">.apk</code> file requires Android SDK/JDK compilation (via PWABuilder or <code className="font-mono">./build-apk.sh</code> from the kit). For immediate 1-tap auto-install on the device you are holding right now without Play Store or APK warnings, use the <strong>1-Click App</strong> tab.
                  </p>
                </div>
              </div>
            )}

            {leftTab === 'offline' && (
              <div className="space-y-3">
                <div className="p-4 bg-white border border-stone-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-emerald-50 text-emerald-900 rounded-lg shrink-0">
                      <FileCode2 className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-stone-900">
                        Portable Storefront Website (.html)
                      </p>
                      <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                        Download a complete self-contained website file with all {products.filter((p) => p.isPublished).length} products, prices, GST details, and 1-tap WhatsApp ordering. Save on any phone or share via WhatsApp/Bluetooth and open offline anytime.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadWebsiteFile}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors"
                  >
                    {downloadedHtml ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    {downloadedHtml ? 'Website Downloaded (.html)' : 'Download Offline Website (1-Click)'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-4 mt-4 border-t border-stone-200">
            <button
              type="button"
              onClick={triggerSamplePush}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800"
            >
              <Bell className="w-3.5 h-3.5" />
              Test Mobile Order Alert + Sound
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="w-full px-4 py-2 border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-white"
            >
              Customize App Name, Package &amp; Banner
            </button>
          </div>
        </div>

        {/* Right: Interactive Android Phone Simulator */}
        <div className="md:col-span-6 p-5 sm:p-6 bg-stone-100 flex flex-col items-center justify-center relative">
          <button
            onClick={onClose}
            aria-label="Close app download dialog"
            className="hidden md:block absolute top-4 right-4 p-2 text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-200"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-[300px] h-[560px] bg-white rounded-[32px] border-[6px] border-stone-900 shadow-xl flex flex-col overflow-hidden relative">
            {/* Android Top Bar */}
            <div className="bg-emerald-900 text-white px-4 pt-3 pb-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold leading-tight">{settings.androidAppName}</p>
                <p className="text-[10px] text-emerald-200">Delivering to {settings.storePincode}</p>
              </div>
              <span className="text-[11px] font-mono">100%</span>
            </div>

            {pushBanner && (
              <div className="mx-3 mt-2 p-2.5 bg-stone-900 text-white text-[11px] rounded-lg shadow">
                {pushBanner}
              </div>
            )}

            {/* Screen Body */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#F9F9F8]">
              {phoneTab === 'home' && (
                <>
                  <div className="bg-white border border-stone-200 rounded-xl p-3">
                    <p className="text-[11px] font-semibold text-emerald-900">
                      COD · {settings.partialPaymentPercent}% Partial Pay · GST Bill
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Free shipping on orders above {formatINR(settings.freeShippingAbove)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {products.slice(0, 4).map((p) => (
                      <div key={p.id} className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
                        <div className="aspect-[4/3] bg-stone-100">
                          <ProductImage src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="p-2 flex-1 flex flex-col justify-between">
                          <p className="text-[11px] font-semibold text-stone-900 line-clamp-2">{p.name}</p>
                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-xs font-bold tabular-nums">{formatINR(p.price)}</span>
                            <button
                              onClick={() => onAddToCart(p)}
                              className="px-2 py-1 text-[10px] font-semibold bg-emerald-900 text-white rounded"
                            >
                              + Add
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {phoneTab === 'services' && (
                <div className="space-y-2.5">
                  {services.map((s) => (
                    <div key={s.id} className="bg-white border border-stone-200 rounded-xl p-3">
                      <p className="text-xs font-semibold text-stone-900">{s.name}</p>
                      <p className="text-[11px] text-stone-500 mt-0.5">{s.durationMins} mins · {s.category}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-xs font-bold tabular-nums">{formatINR(s.price)}</span>
                        <a
                          href={buildWhatsAppLink(settings.whatsappNumber, `Hi, I want to book ${s.name} via Mobile App.`)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-semibold text-emerald-800"
                        >
                          Book via WhatsApp
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {phoneTab === 'bag' && (
                <div className="space-y-2.5">
                  {cart.length === 0 ? (
                    <div className="py-12 text-center text-xs text-stone-500">
                      <Package className="w-6 h-6 mx-auto mb-2 text-stone-400" />
                      Add items from Home to test mobile checkout.
                    </div>
                  ) : (
                    <>
                      {cart.map((c) => (
                        <div key={c.product.id} className="bg-white border border-stone-200 rounded-lg p-2.5 flex justify-between text-xs">
                          <span className="truncate pr-2">{c.product.name} × {c.qty}</span>
                          <span className="font-mono font-semibold">{formatINR(c.product.price * c.qty)}</span>
                        </div>
                      ))}
                      <div className="bg-emerald-900 text-white rounded-xl p-3 text-xs flex items-center justify-between">
                        <span>Total: {formatINR(bagTotal)}</span>
                        <a
                          href={buildWhatsAppLink(
                            settings.whatsappNumber,
                            `App Order (${bagCount} items) Total Rs.${bagTotal}`,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 bg-white text-emerald-900 px-2.5 py-1 rounded font-semibold"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp Pay
                        </a>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Android Bottom Navigation */}
            <div className="h-14 border-t border-stone-200 bg-white grid grid-cols-3 text-[11px] font-medium text-stone-500">
              <button
                onClick={() => setPhoneTab('home')}
                className={`flex flex-col items-center justify-center gap-0.5 ${phoneTab === 'home' ? 'text-emerald-900 font-semibold' : ''}`}
              >
                <Home className="w-4 h-4" />
                Home
              </button>
              <button
                onClick={() => setPhoneTab('services')}
                className={`flex flex-col items-center justify-center gap-0.5 ${phoneTab === 'services' ? 'text-emerald-900 font-semibold' : ''}`}
              >
                <Wrench className="w-4 h-4" />
                Services
              </button>
              <button
                onClick={() => setPhoneTab('bag')}
                className={`flex flex-col items-center justify-center gap-0.5 ${phoneTab === 'bag' ? 'text-emerald-900 font-semibold' : ''}`}
              >
                <ShoppingBag className="w-4 h-4" />
                Bag ({bagCount})
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

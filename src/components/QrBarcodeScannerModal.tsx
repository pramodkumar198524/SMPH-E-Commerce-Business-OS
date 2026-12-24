import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  ImageUp,
  Keyboard,
  QrCode,
  RefreshCw,
  ScanLine,
  X,
} from 'lucide-react';

export type ScannerMode = 'auto' | 'otp' | 'waybill';

export interface ParsedScanResult {
  raw: string;
  kind: 'otp' | 'waybill';
  otp?: string;
  orderNumber?: string;
  code?: string;
}

export function parseScannedDeliveryPayload(rawValue: string, preferredMode: ScannerMode = 'auto'): ParsedScanResult {
  const raw = rawValue.trim();

  // 1. Structured VyaparBazaar QR format: VYAPAR_OTP:<ORDER_NUMBER>:<OTP>
  if (raw.toUpperCase().startsWith('VYAPAR_OTP:')) {
    const parts = raw.split(':');
    const orderNumber = parts[1]?.trim() || undefined;
    const otpCandidate = (parts[2] || '').replace(/\D/g, '');
    if (otpCandidate.length >= 4 && otpCandidate.length <= 6) {
      return {
        raw,
        kind: 'otp',
        otp: otpCandidate,
        orderNumber,
        code: orderNumber,
      };
    }
  }

  // 2. JSON QR payload containing otp / orderNumber / awb
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const otpVal = String(parsed.otp ?? parsed.deliveryOtp ?? '').replace(/\D/g, '');
      const orderNum = String(parsed.orderNumber ?? parsed.orderNo ?? '').trim() || undefined;
      const awbVal = String(parsed.awb ?? parsed.awbNumber ?? parsed.waybill ?? '').trim() || undefined;
      if (otpVal.length >= 4 && otpVal.length <= 6 && preferredMode !== 'waybill') {
        return {
          raw,
          kind: 'otp',
          otp: otpVal,
          orderNumber: orderNum,
          code: awbVal || orderNum,
        };
      }
      if (awbVal || orderNum) {
        return {
          raw,
          kind: 'waybill',
          orderNumber: orderNum,
          code: awbVal || orderNum,
        };
      }
    } catch {
      // Fallback to raw text matching
    }
  }

  // 3. Plain 4-6 digit OTP code
  if (/^\d{4,6}$/.test(raw) && preferredMode !== 'waybill') {
    return {
      raw,
      kind: 'otp',
      otp: raw,
    };
  }

  // 4. If specifically scanning in OTP mode, extract any 4-6 digit token
  if (preferredMode === 'otp') {
    const digitMatch = raw.match(/\b(\d{4,6})\b/);
    if (digitMatch) {
      return {
        raw,
        kind: 'otp',
        otp: digitMatch[1],
      };
    }
  }

  // 5. Waybill / AWB barcode or Order #
  return {
    raw,
    kind: 'waybill',
    code: raw.replace(/\s+/g, '').toUpperCase(),
  };
}

interface QrBarcodeScannerModalProps {
  isOpen: boolean;
  initialMode?: ScannerMode;
  title?: string;
  subtitle?: string;
  expectedOrderNumber?: string;
  onClose: () => void;
  onScan: (result: ParsedScanResult) => { ok: boolean; message: string } | void;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
];

export function QrBarcodeScannerModal({
  isOpen,
  initialMode = 'auto',
  title,
  subtitle,
  expectedOrderNumber,
  onClose,
  onScan,
}: QrBarcodeScannerModalProps) {
  const reactId = useId();
  const scannerElementId = `qr-reader-${reactId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handledScanRef = useRef(false);

  const [mode, setMode] = useState<ScannerMode>(initialMode);
  const [cameraList, setCameraList] = useState<{ id: string; label: string }[]>([]);
  const [cameraIndex, setCameraIndex] = useState(0);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [scanningFile, setScanningFile] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setFeedback(null);
      setCameraError('');
      setManualCode('');
      handledScanRef.current = false;
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const stopCameraSafely = async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors on rapid unmount
    } finally {
      scannerRef.current = null;
      setTorchSupported(false);
      setTorchOn(false);
    }
  };

  const processRawCode = async (rawText: string) => {
    if (handledScanRef.current) return;
    const parsed = parseScannedDeliveryPayload(rawText, mode);
    const outcome = onScan(parsed);

    if (outcome && outcome.ok === false) {
      setFeedback(outcome);
      return;
    }

    handledScanRef.current = true;
    setFeedback(
      outcome || {
        ok: true,
        message:
          parsed.kind === 'otp'
            ? `OTP ${parsed.otp} scanned successfully.`
            : `Code ${parsed.code || parsed.raw} scanned successfully.`,
      },
    );
    await stopCameraSafely();
    window.setTimeout(() => {
      onClose();
    }, 650);
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const startScanner = async () => {
      setStarting(true);
      setCameraError('');
      setTorchSupported(false);
      setTorchOn(false);

      await stopCameraSafely();
      if (cancelled) return;

      const el = document.getElementById(scannerElementId);
      if (!el) {
        setStarting(false);
        return;
      }

      try {
        const html5Qr = new Html5Qrcode(scannerElementId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = html5Qr;

        let cameras: { id: string; label: string }[] = [];
        try {
          cameras = await Html5Qrcode.getCameras();
          if (!cancelled && cameras.length > 0) {
            setCameraList(cameras);
          }
        } catch {
          // Camera enumeration may fail until permission granted
        }

        const chosenCamera =
          cameras.length > 0
            ? cameras[cameraIndex % cameras.length].id
            : { facingMode: 'environment' };

        await html5Qr.start(
          chosenCamera,
          {
            fps: 12,
            qrbox: (vw, vh) => {
              const size = Math.max(180, Math.min(280, Math.floor(Math.min(vw, vh) * 0.72)));
              return mode === 'waybill'
                ? { width: Math.min(vw - 24, size + 60), height: Math.max(120, Math.floor(size * 0.52)) }
                : { width: size, height: size };
            },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            void processRawCode(decodedText);
          },
          () => {
            // Frame scan misses are expected during continuous live scanning
          },
        );

        if (cancelled) {
          await stopCameraSafely();
          return;
        }

        try {
          const capabilities = html5Qr.getRunningTrackCameraCapabilities();
          const torchCap = capabilities?.torchFeature?.();
          setTorchSupported(Boolean(torchCap && torchCap.isSupported()));
        } catch {
          setTorchSupported(false);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
            setCameraError(
              'Camera access blocked. Allow camera permission in your browser, upload a QR/barcode photo, or enter the code manually below.',
            );
          } else {
            setCameraError(
              'No live camera detected or camera is busy. Upload a QR/barcode image or enter the OTP / Waybill code below.',
            );
          }
        }
      } finally {
        if (!cancelled) {
          setStarting(false);
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      void stopCameraSafely();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, cameraIndex, scannerElementId]);

  const handleToggleTorch = async () => {
    const instance = scannerRef.current;
    if (!instance || !torchSupported) return;
    try {
      const torchFeature = instance.getRunningTrackCameraCapabilities()?.torchFeature?.();
      if (!torchFeature) return;
      const next = !torchOn;
      await torchFeature.apply(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanningFile(true);
    setFeedback(null);
    setCameraError('');
    try {
      await stopCameraSafely();
      const fileScanner = new Html5Qrcode(scannerElementId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      const decodedText = await fileScanner.scanFile(file, true);
      fileScanner.clear();
      await processRawCode(decodedText);
    } catch {
      setFeedback({
        ok: false,
        message: 'No readable QR code or Waybill barcode found in that image. Try a clearer photo.',
      });
    } finally {
      setScanningFile(false);
      e.target.value = '';
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    handledScanRef.current = false;
    await processRawCode(cleaned);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'QR and Waybill Barcode Scanner'}
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-stone-950/75 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-stone-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-600/90 text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold leading-snug truncate">
                {title || 'Scan Delivery OTP or Waybill'}
              </h3>
              <p className="text-[11px] text-stone-300 truncate">
                {subtitle ||
                  (expectedOrderNumber
                    ? `Target Order: ${expectedOrderNumber}`
                    : 'Supports QR codes, Code 128, Code 39 & EAN barcodes')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="p-2 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="px-4 pt-3 pb-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 p-0.5 bg-stone-200/80 rounded-lg text-xs">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'otp', label: 'Delivery OTP' },
                { id: 'waybill', label: 'Waybill / AWB' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMode(opt.id);
                  setFeedback(null);
                  handledScanRef.current = false;
                }}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  mode === opt.id
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {torchSupported && (
              <button
                type="button"
                onClick={handleToggleTorch}
                aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border text-xs transition-colors ${
                  torchOn
                    ? 'bg-amber-400 border-amber-500 text-stone-950'
                    : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {torchOn ? <FlashlightOff className="w-4 h-4" /> : <Flashlight className="w-4 h-4" />}
              </button>
            )}
            {cameraList.length > 1 && (
              <button
                type="button"
                onClick={() => setCameraIndex((i) => i + 1)}
                title="Switch camera"
                aria-label="Switch camera"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto flex-1">
          {/* Camera Viewfinder */}
          <div className="relative rounded-xl overflow-hidden bg-stone-950 border border-stone-800 min-h-[240px] flex items-center justify-center">
            <div id={scannerElementId} className="w-full" />

            {starting && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-stone-950/85 text-white text-xs">
                <Camera className="w-6 h-6 text-emerald-400" />
                <span>Starting camera viewfinder...</span>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center bg-stone-950 text-stone-200 text-xs">
                <ScanLine className="w-7 h-7 text-amber-400" />
                <p className="leading-relaxed max-w-xs">{cameraError}</p>
              </div>
            )}
          </div>

          {/* Scan Status Feedback */}
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                feedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <X className="w-4 h-4 text-rose-700 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Upload Photo / Screenshot Fallback */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleScanImageFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={scanningFile}
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-stone-50 text-stone-800 text-xs font-semibold hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-950 transition-colors disabled:opacity-50"
            >
              <ImageUp className="w-4 h-4 text-emerald-800" />
              {scanningFile ? 'Scanning image...' : 'Scan from Photo or Screenshot'}
            </button>
          </div>

          {/* Instant Manual Code Entry */}
          <form onSubmit={handleManualSubmit} className="pt-2 border-t border-stone-200 space-y-2">
            <label
              htmlFor={`manual-scan-${scannerElementId}`}
              className="flex items-center gap-1.5 text-xs font-semibold text-stone-700"
            >
              <Keyboard className="w-3.5 h-3.5 text-stone-500" />
              Or enter Delivery OTP / Waybill manually
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`manual-scan-${scannerElementId}`}
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={
                  mode === 'otp'
                    ? 'Enter 4-digit OTP (e.g. 4821)'
                    : 'Enter AWB, Order # or 4-digit OTP'
                }
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono border border-stone-300 rounded-xl focus:outline-none focus:border-emerald-800"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-xl hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

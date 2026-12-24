import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  Pencil,
  Power,
  QrCode,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { UpiPaymentConfig } from '../types/commerce';
import {
  buildUpiPayUri,
  DEFAULT_UPI_PAYMENT_CONFIG,
  isSafeQrImageUrl,
  isValidUpiId,
  normalizeUpiPaymentConfig,
  UPI_QR_IMAGE_MAX_LEN,
} from '../utils/upiPayment';
import { notifyError, notifySuccess } from '../utils/feedbackToast';

interface UpiPaymentSettingsCardProps {
  initialConfig?: UpiPaymentConfig;
  storeName?: string;
  onSaveConfig: (next: UpiPaymentConfig | null) => Promise<void>;
}

function compressQrImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const trySizes = [360, 280, 220];
        const tryQualities = [0.85, 0.72, 0.58];
        for (const maxSide of trySizes) {
          const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(80, Math.round((img.width || 240) * scale));
          const h = Math.max(80, Math.round((img.height || 240) * scale));
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          for (const q of tryQualities) {
            const out = canvas.toDataURL('image/jpeg', q);
            if (out.length <= UPI_QR_IMAGE_MAX_LEN) {
              resolve(out);
              return;
            }
          }
        }
        reject(new Error('QR image is too large. Upload a smaller PNG/JPG or use an image URL.'));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function UpiPaymentSettingsCard({
  initialConfig,
  storeName,
  onSaveConfig,
}: UpiPaymentSettingsCardProps) {
  const [draft, setDraft] = useState<UpiPaymentConfig>(() =>
    normalizeUpiPaymentConfig(initialConfig, storeName),
  );
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [previewQrDataUrl, setPreviewQrDataUrl] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(normalizeUpiPaymentConfig(initialConfig, storeName));
  }, [initialConfig, storeName]);

  useEffect(() => {
    let active = true;
    if (!isValidUpiId(draft.upiId)) {
      setPreviewQrDataUrl('');
      return;
    }
    const uri = buildUpiPayUri({
      upiId: draft.upiId,
      payeeName: draft.payeeName || storeName || 'Store',
      amount: 100,
      note: 'Order Preview',
    });
    QRCode.toDataURL(uri, {
      width: 220,
      margin: 1,
      color: { dark: '#0c0a09', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setPreviewQrDataUrl(url);
      })
      .catch(() => {
        if (active) setPreviewQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [draft.upiId, draft.payeeName, storeName]);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    if (kind === 'ok') notifySuccess(text, 'UPI Settings Saved');
    else notifyError(text, 'UPI Settings Error');
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const persist = async (next: UpiPaymentConfig, successMsg: string) => {
    if (next.enabled) {
      const hasValidDynamic = next.qrMode === 'dynamic' && isValidUpiId(next.upiId);
      const hasValidCustom =
        next.qrMode === 'custom_image' && isSafeQrImageUrl(next.qrImageUrl);
      if (!hasValidDynamic && !hasValidCustom) {
        showNotice(
          'err',
          next.qrMode === 'dynamic'
            ? 'Enter a valid UPI ID (e.g. name@okicici) before enabling UPI QR.'
            : 'Upload a QR image or paste a valid URL (or switch to Auto Dynamic QR).',
        );
        return false;
      }
      if (next.upiId.trim() && !isValidUpiId(next.upiId)) {
        showNotice('err', 'Invalid UPI ID format (example: merchant@upi).');
        return false;
      }
    }
    setSaving(true);
    try {
      const clean = normalizeUpiPaymentConfig(
        { ...next, updatedAtIso: new Date().toISOString() },
        storeName,
      );
      await onSaveConfig(clean);
      setDraft(clean);
      showNotice('ok', successMsg);
      return true;
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Could not save UPI settings.',
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async () => {
    const nextEnabled = !draft.enabled;
    const ok = await persist(
      { ...draft, enabled: nextEnabled },
      nextEnabled ? 'UPI QR payment system enabled.' : 'UPI QR payment system disabled.',
    );
    if (!ok && nextEnabled) {
      setEditing(true);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await persist(draft, 'UPI QR code and UPI ID settings saved.');
    if (ok) setEditing(false);
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      await onSaveConfig(null);
      setDraft(normalizeUpiPaymentConfig(DEFAULT_UPI_PAYMENT_CONFIG, storeName));
      setEditing(false);
      setConfirmReset(false);
      showNotice('ok', 'UPI QR settings reset.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!draft.upiId.trim()) return;
    try {
      await navigator.clipboard.writeText(draft.upiId.trim());
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      showNotice('err', 'Copy failed. Please copy manually.');
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImg(true);
    try {
      const compressed = await compressQrImageFile(file);
      setDraft((prev) => ({
        ...prev,
        qrMode: 'custom_image',
        qrImageUrl: compressed,
      }));
      showNotice('ok', 'QR image ready — click Save Changes to apply.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not process QR image.');
    } finally {
      setUploadingImg(false);
    }
  };

  const displayQrSrc =
    draft.qrMode === 'custom_image' && isSafeQrImageUrl(draft.qrImageUrl)
      ? draft.qrImageUrl
      : previewQrDataUrl;

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-stone-100 bg-stone-50/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-stone-900">
                UPI QR Code &amp; UPI ID Payment System
              </h3>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  draft.enabled
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-stone-200 text-stone-600'
                }`}
              >
                {draft.enabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-stone-500">
              Show a scannable QR code on checkout; orders enter the UTR verification queue before being marked paid.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleToggleEnabled()}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              draft.enabled
                ? 'bg-emerald-900 text-white border-emerald-900 hover:bg-emerald-950'
                : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
            }`}
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Power className="w-3.5 h-3.5" />
            )}
            {draft.enabled ? 'Turn OFF' : 'Turn ON'}
          </button>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
          >
            {editing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
            {editing ? 'Close' : 'Edit'}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {notice && (
          <div
            className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
              notice.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{notice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 items-center bg-stone-50/70 border border-stone-200 rounded-xl p-3.5">
          <div className="flex flex-col items-center justify-center bg-white border border-stone-200 rounded-lg p-3 min-h-[164px]">
            {displayQrSrc ? (
              <img
                src={displayQrSrc}
                alt="UPI QR Preview"
                className="w-36 h-36 object-contain rounded"
              />
            ) : (
              <div className="text-center text-stone-400 space-y-1.5 py-4">
                <QrCode className="w-10 h-10 mx-auto opacity-50" />
                <p className="text-[10px]">Enter a valid UPI ID or upload a QR image</p>
              </div>
            )}
            <p className="text-[10px] text-stone-500 mt-1.5 font-medium">
              {draft.qrMode === 'custom_image' ? 'Custom QR Image' : 'Live Dynamic QR (₹100 Demo)'}
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-stone-500">UPI ID:</span>
              <span className="font-mono font-bold text-stone-900">
                {draft.upiId || 'Not configured'}
              </span>
              {draft.upiId && (
                <button
                  type="button"
                  onClick={() => void handleCopyUpi()}
                  className="px-2 py-0.5 text-[10px] font-semibold border border-stone-300 rounded bg-white hover:bg-stone-100 inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  {copiedId ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600">
              <span>
                Payee: <strong className="text-stone-800">{draft.payeeName || storeName || '—'}</strong>
              </span>
              <span>
                UTR Gate:{' '}
                <strong className={draft.requireUtrConfirmation ? 'text-emerald-800' : 'text-stone-600'}>
                  {draft.requireUtrConfirmation ? 'Required' : 'Optional'}
                </strong>
              </span>
              <span>
                Auto-Confirm Order:{' '}
                <strong className={draft.autoAcceptOnPayment ? 'text-emerald-800' : 'text-stone-600'}>
                  {draft.autoAcceptOnPayment ? 'Enabled' : 'Disabled'}
                </strong>
              </span>
            </div>
            {draft.instructions && (
              <p className="text-[11px] text-stone-600 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5">
                {draft.instructions}
              </p>
            )}
            <div className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
              <span>
                <strong>Security Note:</strong> Static UPI QR payments stay in <strong>Pending Verification</strong> until you match the 12-digit UTR in the Orders &amp; Couriers verification queue (or configure Razorpay/Cashfree webhooks on the server).
              </span>
            </div>
          </div>
        </div>

        {editing && (
          <form
            onSubmit={handleSaveEdit}
            className="border border-stone-200 rounded-xl p-4 bg-white space-y-3.5 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  UPI ID (VPA) *
                </label>
                <input
                  type="text"
                  value={draft.upiId}
                  onChange={(e) => setDraft({ ...draft, upiId: e.target.value.trim() })}
                  placeholder="example@okicici or 9876543210@ybl"
                  className="w-full px-3 py-2 font-mono border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
                {draft.upiId && !isValidUpiId(draft.upiId) && (
                  <p className="text-[10px] text-rose-600 mt-1">
                    Enter a valid UPI ID (example: shopname@oksbi)
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Payee / Store Name
                </label>
                <input
                  type="text"
                  value={draft.payeeName}
                  onChange={(e) => setDraft({ ...draft, payeeName: e.target.value })}
                  placeholder={storeName || 'Your Store Name'}
                  maxLength={80}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-stone-700">QR Code Mode</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`p-2.5 rounded-lg border cursor-pointer flex items-center gap-2 ${
                    draft.qrMode === 'dynamic'
                      ? 'border-emerald-900 bg-emerald-50/50 font-semibold'
                      : 'border-stone-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="upiQrMode"
                    checked={draft.qrMode === 'dynamic'}
                    onChange={() => setDraft({ ...draft, qrMode: 'dynamic' })}
                  />
                  <div>
                    <p className="text-stone-900">Auto Dynamic QR (Recommended)</p>
                    <p className="text-[10px] font-normal text-stone-500">
                      Automatically encodes the exact order amount
                    </p>
                  </div>
                </label>

                <label
                  className={`p-2.5 rounded-lg border cursor-pointer flex items-center gap-2 ${
                    draft.qrMode === 'custom_image'
                      ? 'border-emerald-900 bg-emerald-50/50 font-semibold'
                      : 'border-stone-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="upiQrMode"
                    checked={draft.qrMode === 'custom_image'}
                    onChange={() => setDraft({ ...draft, qrMode: 'custom_image' })}
                  />
                  <div>
                    <p className="text-stone-900">Upload Custom QR Image</p>
                    <p className="text-[10px] font-normal text-stone-500">
                      Use your PhonePe / GPay / Paytm standee QR
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {draft.qrMode === 'custom_image' && (
              <div className="space-y-2 bg-stone-50 border border-stone-200 rounded-lg p-3">
                <label className="block font-semibold text-stone-700">
                  QR Image URL or Upload
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={draft.qrImageUrl?.startsWith('data:') ? '' : draft.qrImageUrl || ''}
                    onChange={(e) => setDraft({ ...draft, qrImageUrl: e.target.value.trim() })}
                    placeholder="https://... (or upload below)"
                    className="flex-1 min-w-[200px] px-3 py-1.5 font-mono text-[11px] border border-stone-300 rounded-lg bg-white"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleImagePick(e)}
                  />
                  <button
                    type="button"
                    disabled={uploadingImg}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-stone-900 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-stone-800"
                  >
                    {uploadingImg ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    Choose QR Image
                  </button>
                  {draft.qrImageUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, qrImageUrl: '' })}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 bg-white hover:bg-rose-50 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
                {draft.qrImageUrl?.startsWith('data:') && (
                  <p className="text-[10px] text-emerald-800">
                    Compressed QR ready ({Math.round(draft.qrImageUrl.length / 1024)} KB)
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Customer Checkout Instructions
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={draft.instructions || ''}
                onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.requireUtrConfirmation}
                  onChange={(e) =>
                    setDraft({ ...draft, requireUtrConfirmation: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-stone-900">
                    Require 12-digit UTR &amp; Confirmation Before Placing Order
                  </strong>
                  <span className="block text-[10px] text-stone-500">
                    Blocks Place Order until the customer enters their UTR reference number and confirms payment.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoAcceptOnPayment}
                  onChange={(e) =>
                    setDraft({ ...draft, autoAcceptOnPayment: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-stone-900">
                    Auto-Confirm Order Status After UTR Submission
                  </strong>
                  <span className="block text-[10px] text-stone-500">
                    Payment status remains Pending Verification until approved in the UTR Verification Queue.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
              <div className="flex items-center gap-2">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-50 inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                    <span className="text-[11px] text-rose-800">Reset settings?</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleReset()}
                      className="px-2 py-0.5 rounded bg-rose-700 text-white text-[10px] font-semibold"
                    >
                      Yes, Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-0.5 rounded border border-stone-300 bg-white text-[10px]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(normalizeUpiPaymentConfig(initialConfig, storeName));
                    setEditing(false);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

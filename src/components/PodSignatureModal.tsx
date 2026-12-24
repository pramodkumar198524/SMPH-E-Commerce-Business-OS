import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Eraser,
  ImagePlus,
  PenLine,
  RefreshCw,
  Trash2,
  VideoOff,
  X,
} from 'lucide-react';
import { Order } from '../types/commerce';
import {
  buildPodWatermarkText,
  compressPodPhotoFile,
  compressPodPhotoSource,
  isSafePodPhotoDataUrl,
} from '../utils/podPhoto';

export interface PodProofPayload {
  podRecipientName: string;
  podSignatureDataUrl: string;
  podSignedAtIso: string;
  podPhotoDataUrl?: string;
  podPhotoCapturedAtIso?: string;
}

interface PodSignatureModalProps {
  order: Order | null;
  onClose: () => void;
  onSavePod: (order: Order, payload: PodProofPayload) => Promise<void>;
  readOnly?: boolean;
  initialOpenCamera?: boolean;
}

const formatPodTimestamp = (iso?: string): string => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const exportCanvasWithWhiteBg = (source: HTMLCanvasElement): string => {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const octx = out.getContext('2d');
  if (!octx) return source.toDataURL('image/png');
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(source, 0, 0);
  const png = out.toDataURL('image/png');
  if (png.length <= 59000) return png;
  const jpg = out.toDataURL('image/jpeg', 0.78);
  return jpg.length <= 59500 ? jpg : jpg.slice(0, 59500);
};

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });

export const PodSignatureModal: React.FC<PodSignatureModalProps> = ({
  order,
  onClose,
  onSavePod,
  readOnly = false,
  initialOpenCamera = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);

  const [hasStroke, setHasStroke] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string>('');
  const [capturedPhotoAtIso, setCapturedPhotoAtIso] = useState<string>('');
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [processingFile, setProcessingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraStarting(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      if (readOnly) return;
      stopCamera();
      setCameraError('');
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Live camera is not supported on this browser. Use "Take / Upload Photo" below.',
        );
        return;
      }
      setCameraStarting(true);
      setCameraOpen(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        stopCamera();
        setCameraError(
          'Camera access blocked or unavailable. Allow camera permission or use "Take / Upload Photo".',
        );
      } finally {
        setCameraStarting(false);
      }
    },
    [readOnly, stopCamera],
  );

  useEffect(() => {
    setRecipientName(order?.podRecipientName || '');
    setHasStroke(false);
    setCapturedPhotoUrl('');
    setCapturedPhotoAtIso('');
    setRemoveExistingPhoto(false);
    setCameraError('');
    setErrorMsg('');
    drawingRef.current = false;
    stopCamera();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (order && !readOnly && initialOpenCamera) {
      void startCamera('environment');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.podRecipientName, readOnly, initialOpenCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!order) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [order, saving, onClose, stopCamera]);

  if (!order) return null;

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getPos(e);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1c1917';
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawingRef.current = true;
    setHasStroke(true);
    setErrorMsg('');
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || readOnly) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    setErrorMsg('');
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is still warming up. Please try again in a second.');
      return;
    }
    try {
      const watermark = buildPodWatermarkText(order.orderNumber);
      const dataUrl = compressPodPhotoSource(
        video,
        video.videoWidth,
        video.videoHeight,
        watermark,
      );
      setCapturedPhotoUrl(dataUrl);
      setCapturedPhotoAtIso(new Date().toISOString());
      setRemoveExistingPhoto(false);
      setErrorMsg('');
      stopCamera();
    } catch {
      setCameraError('Could not capture photo from camera. Please try uploading instead.');
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    void startCamera(next);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingFile(true);
    setCameraError('');
    setErrorMsg('');
    try {
      const watermark = buildPodWatermarkText(order.orderNumber);
      const dataUrl = await compressPodPhotoFile(file, watermark);
      setCapturedPhotoUrl(dataUrl);
      setCapturedPhotoAtIso(new Date().toISOString());
      setRemoveExistingPhoto(false);
      stopCamera();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Could not process photo.');
    } finally {
      setProcessingFile(false);
    }
  };

  const savedSigUrl = order.podSignatureDataUrl || '';
  const savedPhotoUrl =
    !removeExistingPhoto && isSafePodPhotoDataUrl(order.podPhotoDataUrl)
      ? order.podPhotoDataUrl || ''
      : '';
  const activePhotoUrl = capturedPhotoUrl || savedPhotoUrl;
  const activePhotoTimestamp = capturedPhotoUrl
    ? capturedPhotoAtIso
    : !removeExistingPhoto
      ? order.podPhotoCapturedAtIso || ''
      : '';

  const handleDownloadReceipt = async () => {
    if (!order.podSignatureDataUrl && !isSafePodPhotoDataUrl(order.podPhotoDataUrl)) return;
    try {
      const sigImg = order.podSignatureDataUrl ? await loadImage(order.podSignatureDataUrl) : null;
      const photoImg = isSafePodPhotoDataUrl(order.podPhotoDataUrl)
        ? await loadImage(order.podPhotoDataUrl!)
        : null;

      const receipt = document.createElement('canvas');
      receipt.width = 640;
      receipt.height = photoImg ? 640 : 360;
      const ctx = receipt.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, receipt.width, receipt.height);

      ctx.fillStyle = '#064e3b';
      ctx.fillRect(0, 0, receipt.width, 64);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('Proof of Delivery Receipt', 24, 30);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(`Order: ${order.orderNumber}  ·  Customer: ${order.customerName}`, 24, 50);

      ctx.fillStyle = '#1c1917';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(`Received By: ${order.podRecipientName || order.customerName}`, 24, 98);
      ctx.fillStyle = '#57534e';
      ctx.font = '13px system-ui, sans-serif';
      const signedAtText =
        formatPodTimestamp(order.podSignedAtIso || order.podPhotoCapturedAtIso) || 'Verified';
      ctx.fillText(`Recorded At: ${signedAtText}`, 24, 120);
      ctx.fillText(`Order Status: ${order.status.replace(/_/g, ' ').toUpperCase()}`, 24, 142);

      let cursorY = 164;
      if (sigImg) {
        ctx.strokeStyle = '#d6d3d1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(24, cursorY, 592, 160);
        ctx.drawImage(sigImg, 36, cursorY + 10, 568, 140);
        cursorY += 176;
      }

      if (photoImg) {
        ctx.fillStyle = '#44403c';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillText('Delivery Photo Proof', 24, cursorY + 14);
        cursorY += 22;
        const boxH = Math.max(180, receipt.height - cursorY - 34);
        ctx.strokeStyle = '#d6d3d1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(24, cursorY, 592, boxH);
        const ratio = Math.min(576 / (photoImg.width || 1), (boxH - 16) / (photoImg.height || 1));
        const dw = Math.round((photoImg.width || 1) * ratio);
        const dh = Math.round((photoImg.height || 1) * ratio);
        ctx.drawImage(photoImg, 24 + (592 - dw) / 2, cursorY + (boxH - dh) / 2, dw, dh);
      }

      ctx.fillStyle = '#78716c';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(
        'Verified digital delivery confirmation (signature & photo proof)',
        24,
        receipt.height - 14,
      );

      const link = document.createElement('a');
      link.download = `POD-${order.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
      link.href = receipt.toDataURL('image/png');
      link.click();
    } catch {
      setErrorMsg('Could not generate receipt PNG. Please try again.');
    }
  };

  const handleSave = async () => {
    if (readOnly) return;
    const canvas = canvasRef.current;
    const hasExistingSig = Boolean(order.podSignatureDataUrl);
    const hasAnyPhoto = Boolean(capturedPhotoUrl || savedPhotoUrl);
    if (!hasStroke && !hasExistingSig && !hasAnyPhoto) {
      setErrorMsg('Please capture a delivery photo or draw the recipient signature before saving.');
      return;
    }

    const name = recipientName.trim() || order.customerName;
    const sigDataUrl =
      hasStroke && canvas
        ? exportCanvasWithWhiteBg(canvas)
        : order.podSignatureDataUrl || '';

    const payload: PodProofPayload = {
      podRecipientName: name.slice(0, 100),
      podSignatureDataUrl: sigDataUrl,
      podSignedAtIso: hasStroke
        ? new Date().toISOString()
        : order.podSignedAtIso || new Date().toISOString(),
    };

    if (capturedPhotoUrl) {
      payload.podPhotoDataUrl = capturedPhotoUrl;
      payload.podPhotoCapturedAtIso = capturedPhotoAtIso || new Date().toISOString();
    } else if (removeExistingPhoto) {
      payload.podPhotoDataUrl = '';
      payload.podPhotoCapturedAtIso = '';
    } else if (order.podPhotoDataUrl) {
      payload.podPhotoDataUrl = order.podPhotoDataUrl;
      if (order.podPhotoCapturedAtIso) {
        payload.podPhotoCapturedAtIso = order.podPhotoCapturedAtIso;
      }
    }

    setSaving(true);
    setErrorMsg('');
    try {
      stopCamera();
      await onSavePod(order, payload);
      setRecipientName('');
      setCapturedPhotoUrl('');
      setCapturedPhotoAtIso('');
      clearCanvas();
      onClose();
    } catch {
      setErrorMsg('Could not save proof of delivery. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const signedTimestamp = formatPodTimestamp(order.podSignedAtIso);
  const photoTimestamp = formatPodTimestamp(activePhotoTimestamp);
  const hasSavedAnyProof = Boolean(savedSigUrl || isSafePodPhotoDataUrl(order.podPhotoDataUrl));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      onClick={() => {
        if (!saving) {
          stopCamera();
          onClose();
        }
      }}
    >
      <div
        className="bg-white border border-stone-200 rounded-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-emerald-950 text-white sticky top-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-4 h-4 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                Proof of Delivery (Signature &amp; Photo)
              </h3>
              <p className="text-[11px] text-emerald-200 truncate">
                {order.orderNumber} · {order.customerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            disabled={saving}
            className="p-1.5 rounded-lg hover:bg-white/10 shrink-0 disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 text-xs">
          {/* Existing Saved Proof Summary */}
          {hasSavedAnyProof && (
            <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      {savedSigUrl
                        ? `Signed by ${order.podRecipientName || order.customerName}`
                        : `Photo proof saved for ${order.podRecipientName || order.customerName}`}
                    </span>
                  </p>
                  {signedTimestamp && (
                    <p className="text-[11px] text-emerald-700 mt-0.5 tabular-nums">
                      {signedTimestamp}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadReceipt()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-[11px] font-semibold hover:bg-emerald-100 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download POD
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {savedSigUrl && (
                  <div className="bg-white rounded-lg border border-emerald-200 p-1.5">
                    <p className="text-[10px] font-semibold text-stone-500 mb-1 px-1">Signature</p>
                    <img
                      src={savedSigUrl}
                      alt="Saved POD signature"
                      className="w-full h-24 object-contain"
                    />
                  </div>
                )}
                {isSafePodPhotoDataUrl(order.podPhotoDataUrl) && !removeExistingPhoto && (
                  <div className="bg-white rounded-lg border border-emerald-200 p-1.5">
                    <p className="text-[10px] font-semibold text-stone-500 mb-1 px-1">
                      Saved Photo
                    </p>
                    <img
                      src={order.podPhotoDataUrl}
                      alt="Saved POD delivery photo"
                      className="w-full h-24 object-cover rounded"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {!readOnly && (
            <>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Recipient Name
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder={order.customerName}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              {/* Camera Photo Proof Section */}
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-800">
                    <Camera className="w-3.5 h-3.5 text-emerald-800" />
                    <span>Photo Proof of Delivery</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!cameraOpen ? (
                      <button
                        type="button"
                        onClick={() => void startCamera(facingMode)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-[11px] font-semibold whitespace-nowrap"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        {activePhotoUrl ? 'Retake Photo' : 'Open Camera'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleFlipCamera}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-700 text-[11px] font-semibold hover:bg-stone-100 whitespace-nowrap"
                          title="Switch front/rear camera"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Flip
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-700 text-[11px] font-semibold hover:bg-stone-100 whitespace-nowrap"
                        >
                          <VideoOff className="w-3 h-3" />
                          Close
                        </button>
                      </>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => void handleFileChange(e)}
                    />
                    <button
                      type="button"
                      disabled={processingFile}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-800 text-[11px] font-semibold hover:bg-stone-100 whitespace-nowrap disabled:opacity-50"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {processingFile ? 'Loading...' : 'Upload'}
                    </button>
                  </div>
                </div>

                {cameraError && (
                  <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    {cameraError}
                  </p>
                )}

                {cameraOpen && (
                  <div className="space-y-2">
                    <div className="relative rounded-xl overflow-hidden bg-stone-950 border border-stone-300 aspect-video flex items-center justify-center">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      {cameraStarting && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-xs font-medium">
                          Starting camera...
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <Camera className="w-4 h-4" />
                      Capture Photo
                    </button>
                  </div>
                )}

                {!cameraOpen && activePhotoUrl && (
                  <div className="space-y-1.5">
                    <div className="relative rounded-xl overflow-hidden border border-emerald-200 bg-white">
                      <img
                        src={activePhotoUrl}
                        alt="Captured delivery photo proof"
                        className="w-full max-h-56 object-contain bg-stone-900/5"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="text-emerald-800 font-medium truncate">
                        {capturedPhotoUrl
                          ? `New photo captured (${Math.round(capturedPhotoUrl.length / 1024)} KB)${photoTimestamp ? ` · ${photoTimestamp}` : ''}`
                          : `Attached photo${photoTimestamp ? ` · ${photoTimestamp}` : ''}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (capturedPhotoUrl) {
                            setCapturedPhotoUrl('');
                            setCapturedPhotoAtIso('');
                          } else {
                            setRemoveExistingPhoto(true);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-900 font-semibold whitespace-nowrap"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                )}

                {!cameraOpen && !activePhotoUrl && (
                  <p className="text-[10px] text-stone-500">
                    Snap a quick photo of the parcel at the doorstep or customer handover. Timestamp watermark is added automatically.
                  </p>
                )}
              </div>

              {/* Signature Pad Section */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-stone-700 flex items-center gap-1.5">
                    <PenLine className="w-3.5 h-3.5 text-stone-600" />
                    <span>
                      {order.podSignatureDataUrl ? 'Replace Signature' : 'Customer Signature'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-800 whitespace-nowrap"
                  >
                    <Eraser className="w-3 h-3" />
                    Clear
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={130}
                  onPointerDown={handleDown}
                  onPointerMove={handleMove}
                  onPointerUp={handleUp}
                  onPointerLeave={handleUp}
                  onPointerCancel={handleUp}
                  className="w-full h-28 sm:h-32 rounded-xl border-2 border-dashed border-stone-300 bg-white touch-none cursor-crosshair"
                />
                <p className="text-[10px] text-stone-500 mt-1">
                  Ask recipient to sign with finger, mouse, or stylus inside the box above.
                </p>
              </div>
            </>
          )}

          {readOnly && !hasSavedAnyProof && (
            <p className="text-stone-500 py-4 text-center">
              No proof of delivery signature or photo has been captured for this order yet.
            </p>
          )}

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium">
              {errorMsg}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold hover:bg-stone-50 whitespace-nowrap disabled:opacity-50"
            >
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {!readOnly && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="px-4 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                {saving
                  ? 'Saving...'
                  : hasSavedAnyProof
                    ? 'Update Delivery Proof'
                    : 'Save Delivery Proof'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

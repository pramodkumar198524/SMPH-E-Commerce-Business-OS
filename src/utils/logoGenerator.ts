import type { StoreLogoFit, StoreLogoShape } from '../types/commerce';
import { authFetch } from './authFetch';

export type PresetLogoStyle =
  | 'emerald_crest'
  | 'heritage_brass'
  | 'modern_wordmark'
  | 'minimal_monogram';

export interface AiLogoGeometry {
  bgColor: string;
  primaryColor: string;
  accentColor: string;
  monogram: string;
  paths: Array<{
    d: string;
    fill: string;
    stroke: string;
    strokeWidth: number;
  }>;
  rationale: string;
}

export function computeStoreInitials(storeName: string): string {
  const words = String(storeName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  }
  const single = words[0] || 'VB';
  const caps = single.replace(/[^A-Z]/g, '');
  if (caps.length >= 2) {
    return caps.slice(0, 2);
  }
  return single.slice(0, 2).toUpperCase() || 'VB';
}

function getSlotDimensions(shape: StoreLogoShape): { width: number; height: number } {
  if (shape === 'wide') {
    return { width: 480, height: 160 };
  }
  return { width: 256, height: 256 };
}

/**
 * Scans excess transparent or uniform corner background margins (e.g. white padding around a logo)
 * and crops + centers the artwork cleanly so it fits inside the top-left header logo area.
 */
export function trimAndFitLogoCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  options: { shape: StoreLogoShape; fit: StoreLogoFit },
): string {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  const { width: targetW, height: targetH } = getSlotDimensions(options.shape);

  if (!srcW || !srcH) {
    const emptyCanvas = document.createElement('canvas');
    emptyCanvas.width = targetW;
    emptyCanvas.height = targetH;
    return emptyCanvas.toDataURL('image/png');
  }

  // Draw source at capped analysis size for fast pixel scanning
  const maxScan = 512;
  const scanScale = Math.min(1, maxScan / Math.max(srcW, srcH));
  const scanW = Math.max(1, Math.round(srcW * scanScale));
  const scanH = Math.max(1, Math.round(srcH * scanScale));

  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = scanW;
  scanCanvas.height = scanH;
  const scanCtx = scanCanvas.getContext('2d');

  let cropX = 0;
  let cropY = 0;
  let cropW = srcW;
  let cropH = srcH;

  if (scanCtx) {
    scanCtx.drawImage(source, 0, 0, scanW, scanH);
    try {
      const { data } = scanCtx.getImageData(0, 0, scanW, scanH);
      // Sample 4 corners to detect solid border/matte color if opaque
      const corners = [
        0,
        (scanW - 1) * 4,
        (scanH - 1) * scanW * 4,
        ((scanH - 1) * scanW + (scanW - 1)) * 4,
      ];
      const opaqueCorner = corners.find((idx) => data[idx + 3] > 235);
      const bgR = opaqueCorner !== undefined ? data[opaqueCorner] : 255;
      const bgG = opaqueCorner !== undefined ? data[opaqueCorner + 1] : 255;
      const bgB = opaqueCorner !== undefined ? data[opaqueCorner + 2] : 255;
      const hasSolidUniformCorners =
        opaqueCorner !== undefined &&
        corners.every((idx) => {
          if (data[idx + 3] < 200) return true;
          return (
            Math.abs(data[idx] - bgR) <= 18 &&
            Math.abs(data[idx + 1] - bgG) <= 18 &&
            Math.abs(data[idx + 2] - bgB) <= 18
          );
        });

      let minX = scanW;
      let minY = scanH;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < scanH; y += 1) {
        for (let x = 0; x < scanW; x += 1) {
          const i = (y * scanW + x) * 4;
          const a = data[i + 3];
          if (a <= 12) continue;

          if (hasSolidUniformCorners) {
            const diff =
              Math.abs(data[i] - bgR) +
              Math.abs(data[i + 1] - bgG) +
              Math.abs(data[i + 2] - bgB);
            if (diff <= 36) continue;
          }

          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }

      if (maxX > minX && maxY > minY) {
        const inv = 1 / scanScale;
        const padX = Math.max(2, Math.round((maxX - minX) * 0.04 * inv));
        const padY = Math.max(2, Math.round((maxY - minY) * 0.04 * inv));
        cropX = Math.max(0, Math.floor(minX * inv) - padX);
        cropY = Math.max(0, Math.floor(minY * inv) - padY);
        const right = Math.min(srcW, Math.ceil((maxX + 1) * inv) + padX);
        const bottom = Math.min(srcH, Math.ceil((maxY + 1) * inv) + padY);
        cropW = Math.max(1, right - cropX);
        cropH = Math.max(1, bottom - cropY);
      }
    } catch {
      // Cross-origin tainted canvas fallback: keep original bounds
      cropX = 0;
      cropY = 0;
      cropW = srcW;
      cropH = srcH;
    }
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, targetW, targetH);

  if (options.shape === 'circle') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(targetW / 2, targetH / 2, Math.min(targetW, targetH) / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }

  const safeMargin = options.fit === 'cover' ? 0 : options.shape === 'wide' ? 12 : 18;
  const availW = Math.max(1, targetW - safeMargin * 2);
  const availH = Math.max(1, targetH - safeMargin * 2);

  const scale =
    options.fit === 'cover'
      ? Math.max(availW / cropW, availH / cropH)
      : Math.min(availW / cropW, availH / cropH);

  const drawW = cropW * scale;
  const drawH = cropH * scale;
  const drawX = (targetW - drawW) / 2;
  const drawY = (targetH - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, cropX, cropY, cropW, cropH, drawX, drawY, drawW, drawH);

  if (options.shape === 'circle') {
    ctx.restore();
  }

  return outCanvas.toDataURL('image/png');
}

export function loadLogoSourceImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const trimmed = String(src || '').trim();
    if (!trimmed) {
      reject(new Error('Please provide a valid logo image or URL.'));
      return;
    }
    const effectiveSrc =
      /^https?:\/\//i.test(trimmed) && !trimmed.startsWith(window.location.origin)
        ? `/api/media/proxy?url=${encodeURIComponent(trimmed)}`
        : trimmed;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load logo image from that source.'));
    img.src = effectiveSrc;
  });
}

export async function uploadLogoPngDataUrl(
  dataUrl: string,
  prefix = 'logo',
): Promise<string> {
  const res = await authFetch('/api/media/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl: dataUrl,
      filenamePrefix: prefix,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Failed to upload brand logo.');
  }
  return data.url;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function generatePresetBrandLogo(params: {
  storeName: string;
  style: PresetLogoStyle;
  shape: StoreLogoShape;
}): string {
  const { width, height } = getSlotDimensions(params.shape);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const initials = computeStoreInitials(params.storeName);
  const cleanName = (params.storeName || 'VyaparBazaar').trim().slice(0, 22);

  const palettes: Record<
    PresetLogoStyle,
    { bg1: string; bg2: string; fg: string; accent: string; darkText: boolean }
  > = {
    emerald_crest: {
      bg1: '#064e3b',
      bg2: '#022c22',
      fg: '#ffffff',
      accent: '#fbbf24',
      darkText: false,
    },
    heritage_brass: {
      bg1: '#92400e',
      bg2: '#451a03',
      fg: '#fef3c7',
      accent: '#f59e0b',
      darkText: false,
    },
    modern_wordmark: {
      bg1: '#18181b',
      bg2: '#09090b',
      fg: '#ffffff',
      accent: '#10b981',
      darkText: false,
    },
    minimal_monogram: {
      bg1: '#f5f5f4',
      bg2: '#e7e5e4',
      fg: '#064e3b',
      accent: '#059669',
      darkText: true,
    },
  };

  const pal = palettes[params.style];

  ctx.save();
  if (params.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) / 2 - 4, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else {
    drawRoundedRectPath(ctx, 4, 4, width - 8, height - 8, params.shape === 'wide' ? 28 : 44);
    ctx.clip();
  }

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, pal.bg1);
  grad.addColorStop(1, pal.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative inner border
  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 4;
  if (params.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) / 2 - 14, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawRoundedRectPath(ctx, 14, 14, width - 28, height - 28, params.shape === 'wide' ? 20 : 34);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (params.shape === 'wide') {
    // Left emblem badge + clean wordmark on right
    const badgeSize = 96;
    const badgeX = 28;
    const badgeY = (height - badgeSize) / 2;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, 22);
    ctx.fillStyle = pal.accent;
    ctx.fill();

    ctx.fillStyle = pal.bg2;
    ctx.font = '800 42px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, badgeX + badgeSize / 2, badgeY + badgeSize / 2 + 2);

    ctx.fillStyle = pal.fg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const fontSize = cleanName.length > 16 ? 30 : cleanName.length > 11 ? 34 : 40;
    ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.fillText(cleanName, badgeX + badgeSize + 22, height / 2 - 10, width - (badgeX + badgeSize + 44));

    ctx.fillStyle = pal.accent;
    ctx.font = '600 15px Inter, system-ui, sans-serif';
    ctx.fillText('OFFICIAL STORE', badgeX + badgeSize + 22, height / 2 + 24);
  } else {
    // Centered emblem mark + monogram
    if (params.style === 'emerald_crest') {
      // Stylized diamond crown motif above monogram
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(width / 2, 42);
      ctx.lineTo(width / 2 + 28, 70);
      ctx.lineTo(width / 2, 82);
      ctx.lineTo(width / 2 - 28, 70);
      ctx.closePath();
      ctx.fill();
    } else if (params.style === 'heritage_brass') {
      // Heritage arch halo
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 76, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (params.style === 'modern_wordmark') {
      // Diagonal accent bar
      ctx.fillStyle = pal.accent;
      drawRoundedRectPath(ctx, width / 2 - 44, height - 56, 88, 10, 5);
      ctx.fill();
    }

    ctx.fillStyle = pal.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 84px Inter, system-ui, sans-serif';
    ctx.fillText(
      initials,
      width / 2,
      params.style === 'emerald_crest' ? height / 2 + 24 : height / 2 + 4,
    );
  }

  ctx.restore();
  return canvas.toDataURL('image/png');
}

export function renderAiGeometryToLogoDataUrl(params: {
  geometry: AiLogoGeometry;
  storeName: string;
  shape: StoreLogoShape;
}): string {
  const { width, height } = getSlotDimensions(params.shape);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const { geometry, shape, storeName } = params;
  const initials = geometry.monogram || computeStoreInitials(storeName);

  ctx.save();
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) / 2 - 4, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else {
    drawRoundedRectPath(ctx, 4, 4, width - 8, height - 8, shape === 'wide' ? 28 : 44);
    ctx.clip();
  }

  ctx.fillStyle = geometry.bgColor || '#064e3b';
  ctx.fillRect(0, 0, width, height);

  const emblemBox = shape === 'wide' ? 116 : 196;
  const offsetX = shape === 'wide' ? 22 : (width - emblemBox) / 2;
  const offsetY = (height - emblemBox) / 2;
  const scale = emblemBox / 120;

  let renderedPathCount = 0;
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  for (const p of geometry.paths || []) {
    try {
      const path2d = new Path2D(p.d);
      if (p.fill && p.fill !== 'none') {
        ctx.fillStyle = p.fill;
        ctx.fill(path2d);
      }
      if (p.stroke && p.stroke !== 'none' && p.strokeWidth > 0) {
        ctx.strokeStyle = p.stroke;
        ctx.lineWidth = p.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke(path2d);
      }
      renderedPathCount += 1;
    } catch {
      // Skip malformed path command safely
    }
  }
  ctx.restore();

  if (renderedPathCount === 0) {
    ctx.fillStyle = geometry.primaryColor || '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 72px Inter, system-ui, sans-serif';
    ctx.fillText(initials, offsetX + emblemBox / 2, height / 2 + 2);
  }

  if (shape === 'wide') {
    const cleanName = (storeName || 'VyaparBazaar').trim().slice(0, 22);
    const textX = offsetX + emblemBox + 18;
    ctx.fillStyle = geometry.primaryColor || '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const fontSize = cleanName.length > 16 ? 28 : cleanName.length > 11 ? 33 : 38;
    ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.fillText(cleanName, textX, height / 2 - 8, width - textX - 24);

    ctx.fillStyle = geometry.accentColor || '#fbbf24';
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.fillText(initials, textX, height / 2 + 24);
  }

  ctx.restore();
  return canvas.toDataURL('image/png');
}

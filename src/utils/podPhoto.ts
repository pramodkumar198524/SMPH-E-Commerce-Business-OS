export const POD_PHOTO_MAX_DATA_URL_LEN = 88000;

export function isSafePodPhotoDataUrl(val?: string | null): boolean {
  if (!val || typeof val !== 'string') return false;
  if (val.length > 90000) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val);
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  watermarkText?: string,
) {
  if (!watermarkText) return;
  const barH = Math.max(22, Math.round(height * 0.08));
  ctx.fillStyle = 'rgba(12, 10, 9, 0.62)';
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = '#fef3c7';
  const fontSize = Math.max(10, Math.round(barH * 0.5));
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(watermarkText.slice(0, 64), 10, height - barH / 2);
}

export function compressPodPhotoSource(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  watermarkText?: string,
): string {
  const safeW = Math.max(1, sourceWidth || 640);
  const safeH = Math.max(1, sourceHeight || 480);
  const maxSides = [640, 560, 480, 400, 320];
  const qualities = [0.68, 0.58, 0.48, 0.38, 0.3];
  const canvas = document.createElement('canvas');

  for (const maxSide of maxSides) {
    const scale = Math.min(1, maxSide / Math.max(safeW, safeH));
    const w = Math.max(120, Math.round(safeW * scale));
    const h = Math.max(90, Math.round(safeH * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    drawWatermark(ctx, w, h, watermarkText);
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= POD_PHOTO_MAX_DATA_URL_LEN) {
        return dataUrl;
      }
    }
  }

  // Final guaranteed compact fallback
  canvas.width = 280;
  canvas.height = Math.max(120, Math.round((safeH / safeW) * 280));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    drawWatermark(ctx, canvas.width, canvas.height, watermarkText);
  }
  const finalUrl = canvas.toDataURL('image/jpeg', 0.32);
  return finalUrl.length <= 90000 ? finalUrl : finalUrl.slice(0, 90000);
}

export function compressPodPhotoFile(
  file: File,
  watermarkText?: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected photo.'));
      img.onload = () => {
        try {
          const out = compressPodPhotoSource(
            img,
            img.naturalWidth || img.width,
            img.naturalHeight || img.height,
            watermarkText,
          );
          resolve(out);
        } catch {
          reject(new Error('Could not process the delivery photo.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function buildPodWatermarkText(orderNumber: string): string {
  const stamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `POD ${orderNumber} · ${stamp}`;
}

export type BackdropStyle = 'transparent' | 'white' | 'cream' | 'studio';

export interface PhotoAdjustmentState {
  brightness: number; // -50 to 50
  contrast: number; // -50 to 50
  saturation: number; // -50 to 50
  sharpness: number; // 0 to 100
  rotation: number; // 0, 90, 180, 270
  flipH: boolean;
  squareFit: boolean;
  backdrop: BackdropStyle;
}

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustmentState = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  sharpness: 0,
  rotation: 0,
  flipH: false,
  squareFit: false,
  backdrop: 'transparent',
};

export function loadEditableImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const trimmed = src.trim();
    if (!trimmed) {
      reject(new Error('No image selected to edit.'));
      return;
    }

    const isRemote = /^https?:\/\//i.test(trimmed);
    const loadUrl = isRemote
      ? `/api/media/proxy?url=${encodeURIComponent(trimmed)}`
      : trimmed;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Could not load this image for editing. Try uploading the photo file directly.'));
    img.src = loadUrl;
  });
}

function colorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Perceptual weighting
  return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
}

/**
 * Edge-connected smart background removal:
 * Starts from perimeter pixels and optional user-tapped seed points so exterior
 * backgrounds are removed while preserving bright highlights inside the product.
 */
export function computeSmartBgAlphaMask(
  imageData: ImageData,
  tolerance: number,
  feather: number,
  extraSeeds: Array<{ x: number; y: number }> = [],
): Uint8Array {
  const { width, height, data } = imageData;
  const total = width * height;
  const alpha = new Uint8Array(total);
  alpha.fill(255);

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Compute representative border clusters (sample corners & edges)
  const sampleCoords: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
  ];
  const refColors: Array<[number, number, number]> = sampleCoords.map(([sx, sy]) => {
    const idx = (sy * width + sx) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  });

  for (const seed of extraSeeds) {
    const sx = Math.max(0, Math.min(width - 1, Math.round(seed.x)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(seed.y)));
    const idx = (sy * width + sx) * 4;
    refColors.push([data[idx], data[idx + 1], data[idx + 2]]);
  }

  // Distance threshold scaled from tolerance (10..95)
  const baseThresh = Math.max(12, tolerance * 1.45);
  const baseThreshSq = baseThresh * baseThresh;
  const neighborThresh = Math.max(8, tolerance * 0.68);
  const neighborThreshSq = neighborThresh * neighborThresh;

  const matchesBackdrop = (pixelIdx: number): boolean => {
    const i4 = pixelIdx * 4;
    if (data[i4 + 3] < 20) return true;
    const r = data[i4];
    const g = data[i4 + 1];
    const b = data[i4 + 2];
    for (let k = 0; k < refColors.length; k++) {
      const [rr, rg, rb] = refColors[k];
      if (colorDistSq(r, g, b, rr, rg, rb) <= baseThreshSq) {
        return true;
      }
    }
    return false;
  };

  const enqueue = (pIdx: number) => {
    if (visited[pIdx]) return;
    visited[pIdx] = 1;
    queue[tail++] = pIdx;
  };

  // Seed outer perimeter
  for (let x = 0; x < width; x++) {
    const topIdx = x;
    if (matchesBackdrop(topIdx)) enqueue(topIdx);
    const botIdx = (height - 1) * width + x;
    if (matchesBackdrop(botIdx)) enqueue(botIdx);
  }
  for (let y = 1; y < height - 1; y++) {
    const leftIdx = y * width;
    if (matchesBackdrop(leftIdx)) enqueue(leftIdx);
    const rightIdx = y * width + (width - 1);
    if (matchesBackdrop(rightIdx)) enqueue(rightIdx);
  }

  // Seed extra user-clicked background points
  for (const seed of extraSeeds) {
    const sx = Math.max(0, Math.min(width - 1, Math.round(seed.x)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(seed.y)));
    enqueue(sy * width + sx);
  }

  while (head < tail) {
    const cur = queue[head++];
    alpha[cur] = 0;

    const cx = cur % width;
    const cy = (cur - cx) / width;
    const c4 = cur * 4;
    const cr = data[c4];
    const cg = data[c4 + 1];
    const cb = data[c4 + 2];

    const checkNeighbor = (nx: number, ny: number) => {
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
      const nIdx = ny * width + nx;
      if (visited[nIdx]) return;
      const n4 = nIdx * 4;
      if (data[n4 + 3] < 20) {
        enqueue(nIdx);
        return;
      }
      const nr = data[n4];
      const ng = data[n4 + 1];
      const nb = data[n4 + 2];
      // Accept if close to any backdrop color OR smooth continuation from current bg pixel
      if (matchesBackdrop(nIdx) && colorDistSq(cr, cg, cb, nr, ng, nb) <= neighborThreshSq * 2.2) {
        enqueue(nIdx);
      }
    };

    checkNeighbor(cx + 1, cy);
    checkNeighbor(cx - 1, cy);
    checkNeighbor(cx, cy + 1);
    checkNeighbor(cx, cy - 1);
  }

  // Soft edge feathering pass
  const featherPasses = Math.max(0, Math.min(3, Math.round(feather)));
  if (featherPasses > 0) {
    let curAlpha = new Uint8Array(alpha);
    for (let pass = 0; pass < featherPasses; pass++) {
      const nextAlpha = new Uint8Array(curAlpha);
      for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
          const idx = row + x;
          if (curAlpha[idx] === 255) {
            const hasZeroNeighbor =
              curAlpha[idx - 1] === 0 ||
              curAlpha[idx + 1] === 0 ||
              curAlpha[idx - width] === 0 ||
              curAlpha[idx + width] === 0;
            if (hasZeroNeighbor) {
              const avg =
                (curAlpha[idx - 1] +
                  curAlpha[idx + 1] +
                  curAlpha[idx - width] +
                  curAlpha[idx + width] +
                  curAlpha[idx] * 2) /
                6;
              nextAlpha[idx] = Math.round(avg);
            }
          }
        }
      }
      curAlpha = nextAlpha;
    }
    return curAlpha;
  }

  return alpha;
}

export function computeAutoEnhanceValues(imageData: ImageData): {
  brightness: number;
  contrast: number;
  saturation: number;
  sharpness: number;
} {
  const { data } = imageData;
  let minL = 255;
  let maxL = 0;
  let sumL = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 128) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
    sumL += lum;
    count++;
  }

  if (count === 0) {
    return { brightness: 6, contrast: 12, saturation: 10, sharpness: 25 };
  }

  const avgL = sumL / count;
  const spread = maxL - minL;
  const brightness = Math.max(-25, Math.min(25, Math.round((132 - avgL) * 0.25)));
  const contrast = spread < 180 ? Math.min(28, Math.round((210 - spread) * 0.18)) : 8;
  return {
    brightness,
    contrast,
    saturation: 12,
    sharpness: 30,
  };
}

export function renderEditedProductCanvas(
  baseCanvas: HTMLCanvasElement,
  alphaMask: Uint8Array | null,
  adjustments: PhotoAdjustmentState,
  outputCanvas: HTMLCanvasElement,
): void {
  const srcW = baseCanvas.width;
  const srcH = baseCanvas.height;
  if (!srcW || !srcH) return;

  // Apply pixel adjustments & alpha mask to an offscreen working canvas first
  const work = document.createElement('canvas');
  work.width = srcW;
  work.height = srcH;
  const wCtx = work.getContext('2d');
  if (!wCtx) return;

  wCtx.drawImage(baseCanvas, 0, 0);
  const imgData = wCtx.getImageData(0, 0, srcW, srcH);
  const px = imgData.data;

  const brightOffset = (adjustments.brightness / 50) * 45;
  const contrastFactor = Math.pow((adjustments.contrast + 100) / 100, 2);
  const satFactor = (adjustments.saturation + 50) / 50;

  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    let r = px[i];
    let g = px[i + 1];
    let b = px[i + 2];

    if (brightOffset !== 0 || adjustments.contrast !== 0) {
      r = (r - 128) * contrastFactor + 128 + brightOffset;
      g = (g - 128) * contrastFactor + 128 + brightOffset;
      b = (b - 128) * contrastFactor + 128 + brightOffset;
    }

    if (adjustments.saturation !== 0) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * satFactor;
      g = gray + (g - gray) * satFactor;
      b = gray + (b - gray) * satFactor;
    }

    px[i] = Math.max(0, Math.min(255, r));
    px[i + 1] = Math.max(0, Math.min(255, g));
    px[i + 2] = Math.max(0, Math.min(255, b));

    if (alphaMask) {
      px[i + 3] = Math.min(px[i + 3], alphaMask[p]);
    }
  }

  // Optional sharpness (fast 3x3 unsharp filter)
  if (adjustments.sharpness > 0) {
    const amount = (adjustments.sharpness / 100) * 0.65;
    const copy = new Uint8ClampedArray(px);
    const rowStride = srcW * 4;
    for (let y = 1; y < srcH - 1; y++) {
      for (let x = 1; x < srcW - 1; x++) {
        const idx = (y * srcW + x) * 4;
        if (copy[idx + 3] < 20) continue;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const blur =
            (copy[idx - 4 + c] +
              copy[idx + 4 + c] +
              copy[idx - rowStride + c] +
              copy[idx + rowStride + c]) *
            0.25;
          px[idx + c] = Math.max(0, Math.min(255, center + (center - blur) * amount));
        }
      }
    }
  }

  wCtx.putImageData(imgData, 0, 0);

  // Transform (rotate / flip / square framing + backdrop) onto outputCanvas
  const rotated90 = adjustments.rotation === 90 || adjustments.rotation === 270;
  const rotW = rotated90 ? srcH : srcW;
  const rotH = rotated90 ? srcW : srcH;

  const targetW = adjustments.squareFit ? Math.max(rotW, rotH) : rotW;
  const targetH = adjustments.squareFit ? Math.max(rotW, rotH) : rotH;

  outputCanvas.width = targetW;
  outputCanvas.height = targetH;
  const oCtx = outputCanvas.getContext('2d');
  if (!oCtx) return;

  oCtx.clearRect(0, 0, targetW, targetH);

  // Optional backdrop fill
  if (adjustments.backdrop === 'white') {
    oCtx.fillStyle = '#FFFFFF';
    oCtx.fillRect(0, 0, targetW, targetH);
  } else if (adjustments.backdrop === 'cream') {
    oCtx.fillStyle = '#F9F9F8';
    oCtx.fillRect(0, 0, targetW, targetH);
  } else if (adjustments.backdrop === 'studio') {
    const grad = oCtx.createRadialGradient(
      targetW * 0.5,
      targetH * 0.45,
      targetW * 0.08,
      targetW * 0.5,
      targetH * 0.5,
      targetW * 0.72,
    );
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(1, '#E6F0EC');
    oCtx.fillStyle = grad;
    oCtx.fillRect(0, 0, targetW, targetH);
  }

  const paddingScale = adjustments.squareFit ? 0.92 : 1;
  oCtx.save();
  oCtx.translate(targetW / 2, targetH / 2);
  oCtx.scale(adjustments.flipH ? -paddingScale : paddingScale, paddingScale);
  oCtx.rotate((adjustments.rotation * Math.PI) / 180);
  oCtx.drawImage(work, -srcW / 2, -srcH / 2);
  oCtx.restore();
}

import React, { useEffect, useState } from 'react';
import type { StoreLogoFit, StoreLogoShape } from '../types/commerce';
import { computeStoreInitials } from '../utils/logoGenerator';

interface StoreBrandLogoProps {
  storeName: string;
  logoUrl?: string;
  fit?: StoreLogoFit;
  shape?: StoreLogoShape;
  size?: 'header' | 'sidebar' | 'preview';
}

export function StoreBrandLogo({
  storeName,
  logoUrl,
  fit = 'contain',
  shape = 'square',
  size = 'header',
}: StoreBrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const trimmedUrl = (logoUrl || '').trim();
  const hasCustomLogo = Boolean(trimmedUrl) && !imgFailed;
  const initials = computeStoreInitials(storeName);

  const shapeRadiusClass =
    shape === 'circle'
      ? 'rounded-full'
      : shape === 'wide'
        ? 'rounded-lg'
        : 'rounded-xl';

  const boxSizeClass =
    size === 'preview'
      ? shape === 'wide'
        ? 'h-12 w-36'
        : 'h-12 w-12'
      : size === 'sidebar'
        ? shape === 'wide'
          ? 'h-9 w-28'
          : 'h-9 w-9'
        : shape === 'wide'
          ? 'h-9 sm:h-10 max-w-[132px] sm:max-w-[172px] min-w-[84px]'
          : 'h-9 w-9 sm:h-10 sm:w-10';

  const fitClass = fit === 'cover' ? 'object-cover' : 'object-contain';

  if (hasCustomLogo) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden bg-white border border-stone-200/90 shadow-xs flex items-center justify-center ${shapeRadiusClass} ${boxSizeClass}`}
      >
        <img
          src={trimmedUrl}
          alt={`${storeName} logo`}
          onError={() => setImgFailed(true)}
          className={`w-full h-full ${fitClass} ${fit === 'contain' ? 'p-0.5' : ''}`}
        />
      </div>
    );
  }

  // Automatic SVG Monogram Badge fallback when no custom logo is uploaded yet
  return (
    <div
      aria-label={`${storeName} emblem`}
      className={`relative shrink-0 overflow-hidden bg-gradient-to-br from-emerald-900 to-emerald-950 text-white border border-emerald-800/80 shadow-xs flex items-center justify-center ${shapeRadiusClass} ${boxSizeClass}`}
    >
      <svg
        viewBox="0 0 40 40"
        className="w-full h-full"
        role="img"
        aria-hidden="true"
      >
        <rect
          x="2.5"
          y="2.5"
          width="35"
          height="35"
          rx={shape === 'circle' ? '17.5' : '8'}
          fill="none"
          stroke="#fbbf24"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <text
          x="20"
          y="21.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#ffffff"
          fontSize="15"
          fontWeight="800"
          fontFamily="Inter, system-ui, sans-serif"
        >
          {initials}
        </text>
      </svg>
    </div>
  );
}

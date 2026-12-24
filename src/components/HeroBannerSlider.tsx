import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HeroBannerSlide } from '../types/commerce';

interface HeroBannerSliderProps {
  slides: HeroBannerSlide[];
  fallbackImage: string;
  storeName: string;
  onSelectCategory?: (category: string) => void;
}

export const HeroBannerSlider: React.FC<HeroBannerSliderProps> = ({
  slides,
  fallbackImage,
  storeName,
  onSelectCategory,
}) => {
  const [index, setIndex] = useState(0);
  const count = slides.length;

  useEffect(() => {
    if (count <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [count]);

  useEffect(() => {
    if (index >= count) setIndex(0);
  }, [count, index]);

  if (count === 0) {
    return (
      <img
        src={fallbackImage}
        alt={`${storeName} showcase`}
        className="w-full h-full object-cover"
      />
    );
  }

  const current = slides[index] || slides[0];

  return (
    <div className="relative w-full h-full overflow-hidden group">
      <img
        key={current.id}
        src={current.imageUrl || fallbackImage}
        alt={current.title}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover transition-all duration-500"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-5 text-white">
        <p className="text-base sm:text-lg font-bold leading-snug drop-shadow">
          {current.title}
        </p>
        {current.subtitle && (
          <p className="text-xs text-stone-200 mt-1 line-clamp-2">{current.subtitle}</p>
        )}
        {current.ctaText && (
          <button
            type="button"
            onClick={() => onSelectCategory?.(current.categoryFilter || 'All')}
            className="mt-2.5 self-start px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
          >
            {current.ctaText}
          </button>
        )}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev - 1 + count) % count)}
            aria-label="Previous banner"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/70"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((prev) => (prev + 1) % count)}
            aria-label="Next banner"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/70"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 right-4 flex items-center gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slide ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? 'w-5 bg-white' : 'w-1.5 bg-white/55'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Megaphone, Sparkles, X } from 'lucide-react';
import { AnnouncementBarConfig, AnnouncementBarItem } from '../types/commerce';
import {
  ANNOUNCEMENT_THEMES,
  sanitizeAnnouncementBarConfig,
  sanitizeAnnouncementUrl,
} from '../utils/announcementBar';

interface AnimatedAnnouncementBarProps {
  config?: AnnouncementBarConfig | null;
  previewMode?: boolean;
}

const SPEED_MARQUEE_SECONDS: Record<AnnouncementBarConfig['speed'], string> = {
  slow: '34s',
  normal: '22s',
  fast: '14s',
};

const SPEED_SLIDE_MS: Record<AnnouncementBarConfig['speed'], number> = {
  slow: 5500,
  normal: 3600,
  fast: 2200,
};

function renderMessageItem(item: AnnouncementBarItem, key: string) {
  const safeHref = sanitizeAnnouncementUrl(item.linkUrl);
  const isExternal = safeHref.startsWith('http://') || safeHref.startsWith('https://');
  if (safeHref) {
    return (
      <a
        key={key}
        href={safeHref}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        className="inline-flex items-center gap-1.5 hover:underline underline-offset-2 whitespace-nowrap"
      >
        <Sparkles className="w-3 h-3 shrink-0 opacity-85" />
        <span>{item.text}</span>
        {isExternal && <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-80" />}
      </a>
    );
  }
  return (
    <span key={key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Sparkles className="w-3 h-3 shrink-0 opacity-85" />
      <span>{item.text}</span>
    </span>
  );
}

/**
 * Slim top animated announcement bar supporting marquee ticker, slide/fade cycle,
 * shimmer pulse, and static styles — reused in both Storefront and Admin preview.
 */
export const AnimatedAnnouncementBar: React.FC<AnimatedAnnouncementBarProps> = ({
  config,
  previewMode = false,
}) => {
  const cfg = useMemo(() => sanitizeAnnouncementBarConfig(config), [config]);
  const [dismissed, setDismissed] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    setDismissed(false);
  }, [cfg.enabled, cfg.items.length]);

  useEffect(() => {
    if (cfg.animation !== 'slide' || cfg.items.length <= 1) return;
    const ms = SPEED_SLIDE_MS[cfg.speed];
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % cfg.items.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [cfg.animation, cfg.items.length, cfg.speed]);

  useEffect(() => {
    if (activeIdx >= cfg.items.length) setActiveIdx(0);
  }, [activeIdx, cfg.items.length]);

  if ((!cfg.enabled && !previewMode) || (!previewMode && dismissed) || cfg.items.length === 0) {
    return null;
  }

  const theme = ANNOUNCEMENT_THEMES[cfg.theme] || ANNOUNCEMENT_THEMES.emerald;
  const marqueeDur = SPEED_MARQUEE_SECONDS[cfg.speed];
  const currentSlide = cfg.items[activeIdx % cfg.items.length];

  return (
    <div
      role="region"
      aria-label="Store announcements"
      className={`relative overflow-hidden ${theme.bgClass} ${theme.textClass} ${
        previewMode ? 'rounded-lg' : ''
      } h-9 flex items-center text-[11px] sm:text-xs font-semibold`}
    >
      {/* Subtle animated sheen for pulse mode */}
      {cfg.animation === 'pulse' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-vb-announcement-sheen"
        />
      )}

      {cfg.animation === 'marquee' ? (
        <div className="vb-marquee-wrap flex-1 min-w-0 overflow-hidden px-2">
          <div
            className={`vb-marquee-track ${cfg.pauseOnHover !== false ? 'vb-marquee-track-pause' : ''}`}
            style={{ ['--vb-marquee-dur' as string]: marqueeDur }}
          >
            {[0, 1].map((copy) => (
              <div
                key={copy}
                aria-hidden={copy === 1}
                className="flex items-center gap-8 pr-8 shrink-0"
              >
                {cfg.items.map((item, idx) =>
                  renderMessageItem(item, `${copy}_${item.id}_${idx}`),
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="relative flex-1 min-w-0 px-3 sm:px-6 flex items-center justify-center gap-2 overflow-hidden">
          <Megaphone className="w-3.5 h-3.5 shrink-0 opacity-90" />
          <div
            key={cfg.animation === 'slide' ? `${currentSlide.id}_${activeIdx}` : 'static'}
            className={`truncate ${
              cfg.animation === 'slide'
                ? 'animate-vb-announcement-slide'
                : cfg.animation === 'pulse'
                  ? 'animate-pulse'
                  : ''
            }`}
          >
            {renderMessageItem(currentSlide, currentSlide.id)}
          </div>
        </div>
      )}

      {cfg.dismissible && !previewMode && (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Close announcement bar"
          className="shrink-0 px-2.5 h-full flex items-center justify-center opacity-80 hover:opacity-100 transition-opacity"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

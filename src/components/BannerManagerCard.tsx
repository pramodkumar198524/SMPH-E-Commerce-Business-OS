import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ImagePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { HeroBannerSlide, PublicStoreSettings } from '../types/commerce';

interface BannerManagerCardProps {
  settings: PublicStoreSettings;
  categories: string[];
  onSaveSettings: (patch: Partial<PublicStoreSettings>) => Promise<void>;
}

export const BannerManagerCard: React.FC<BannerManagerCardProps> = ({
  settings,
  categories,
  onSaveSettings,
}) => {
  const [slides, setSlides] = useState<HeroBannerSlide[]>(() => settings.heroBanners || []);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [ctaText, setCtaText] = useState('Shop Now');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const persist = async (next: HeroBannerSlide[]) => {
    setSaving(true);
    setNotice('');
    try {
      setSlides(next);
      await onSaveSettings({ heroBanners: next });
      setNotice('Homepage slider updated.');
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || slides.length >= 5) return;
    const cleanImg = imageUrl.trim();
    const slide: HeroBannerSlide = {
      id: `bnr_${Date.now().toString(36)}`,
      title: title.trim().slice(0, 90),
      ...(subtitle.trim() ? { subtitle: subtitle.trim().slice(0, 140) } : {}),
      ...(ctaText.trim() ? { ctaText: ctaText.trim().slice(0, 28) } : {}),
      ...(categoryFilter && categoryFilter !== 'All' ? { categoryFilter } : {}),
      ...(cleanImg && /^https?:\/\//i.test(cleanImg) ? { imageUrl: cleanImg.slice(0, 500) } : {}),
    };
    setTitle('');
    setSubtitle('');
    setImageUrl('');
    await persist([...slides, slide]);
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    await persist(next);
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-emerald-800" />
            Homepage Banner & Festival Slider Manager ({slides.length}/5)
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Schedule up to 5 rotating festival or category offer slides on the storefront hero.
          </p>
        </div>
        {notice && (
          <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {notice}
          </span>
        )}
      </div>

      {slides.length < 5 && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-stone-50 border border-stone-200 rounded-lg p-3"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Headline (e.g. Diwali Sale 20% Off) *"
            className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg lg:col-span-2"
          />
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Short subtitle"
            className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
          >
            <option value="All">Link: All Products</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                Link: {cat}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Slide
          </button>
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Optional HTTPS banner image URL (uses default hero image if blank)"
            className="sm:col-span-2 lg:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
          />
          <input
            type="text"
            value={ctaText}
            onChange={(e) => setCtaText(e.target.value)}
            placeholder="Button text (e.g. Shop Offer)"
            className="lg:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
          />
        </form>
      )}

      {slides.length === 0 ? (
        <p className="text-center text-xs text-stone-500 py-3">
          No custom slides yet — storefront is showing the default hero image.
        </p>
      ) : (
        <div className="space-y-2">
          {slides.map((s, idx) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-stone-200 bg-white text-xs"
            >
              <div className="min-w-0">
                <p className="font-bold text-stone-900">
                  #{idx + 1} · {s.title}
                </p>
                <p className="text-[11px] text-stone-500 truncate">
                  {s.subtitle || 'No subtitle'} · CTA: {s.ctaText || '—'} · Category:{' '}
                  {s.categoryFilter || 'All'}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0 || saving}
                  onClick={() => move(idx, -1)}
                  className="p-1.5 rounded border border-stone-200 text-stone-600 hover:bg-stone-50 disabled:opacity-30"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === slides.length - 1 || saving}
                  onClick={() => move(idx, 1)}
                  className="p-1.5 rounded border border-stone-200 text-stone-600 hover:bg-stone-50 disabled:opacity-30"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => persist(slides.filter((x) => x.id !== s.id))}
                  className="p-1.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-30"
                  title="Remove slide"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

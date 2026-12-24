import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Clock,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import { ProductImage } from './ProductImage';

export type PriceRangePreset =
  | 'all'
  | 'under_1000'
  | '1000_2500'
  | '2500_5000'
  | 'above_5000'
  | 'custom';

export interface PriceFilterState {
  preset: PriceRangePreset;
  minPrice?: number;
  maxPrice?: number;
}

export const DEFAULT_PRICE_FILTER: PriceFilterState = { preset: 'all' };

export const PRICE_RANGE_PRESETS: {
  id: PriceRangePreset;
  label: string;
  min?: number;
  max?: number;
}[] = [
  { id: 'all', label: 'Any Price' },
  { id: 'under_1000', label: 'Under ₹1,000', max: 999 },
  { id: '1000_2500', label: '₹1,000 – ₹2,500', min: 1000, max: 2500 },
  { id: '2500_5000', label: '₹2,500 – ₹5,000', min: 2500, max: 5000 },
  { id: 'above_5000', label: '₹5,000+', min: 5000 },
];

export const RATING_FILTER_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'All Ratings' },
  { value: 4.5, label: '4.5★ & up' },
  { value: 4.0, label: '4.0★ & up' },
  { value: 3.5, label: '3.5★ & up' },
];

export function getProductRating(
  product: Product,
  productRatings?: Record<string, number>,
): number {
  const orderRated = productRatings?.[product.id];
  if (typeof orderRated === 'number' && orderRated >= 1 && orderRated <= 5) {
    return Number(orderRated.toFixed(1));
  }
  if (typeof product.rating === 'number' && product.rating >= 1 && product.rating <= 5) {
    return Number(product.rating.toFixed(1));
  }
  // Deterministic 4.1 - 4.9 baseline rating from product SKU/ID so all products support rating filter consistently
  const seedStr = `${product.id}:${product.sku}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 997;
  }
  return Number((4.1 + (hash % 9) * 0.1).toFixed(1));
}

export function getEffectivePriceBounds(priceFilter: PriceFilterState): {
  min?: number;
  max?: number;
} {
  if (priceFilter.preset === 'custom') {
    return {
      min: typeof priceFilter.minPrice === 'number' && !Number.isNaN(priceFilter.minPrice) ? priceFilter.minPrice : undefined,
      max: typeof priceFilter.maxPrice === 'number' && !Number.isNaN(priceFilter.maxPrice) ? priceFilter.maxPrice : undefined,
    };
  }
  const found = PRICE_RANGE_PRESETS.find((p) => p.id === priceFilter.preset);
  return { min: found?.min, max: found?.max };
}

export function matchesSearchFilters(
  product: Product,
  filters: {
    selectedCategory: string;
    priceFilter: PriceFilterState;
    minRating: number;
  },
  productRatings?: Record<string, number>,
): boolean {
  if (filters.selectedCategory && filters.selectedCategory !== 'All' && product.category !== filters.selectedCategory) {
    return false;
  }
  const { min, max } = getEffectivePriceBounds(filters.priceFilter);
  if (typeof min === 'number' && product.price < min) return false;
  if (typeof max === 'number' && product.price > max) return false;
  if (filters.minRating > 0 && getProductRating(product, productRatings) < filters.minRating) {
    return false;
  }
  return true;
}

export interface ImageSearchState {
  fileName: string;
  previewUrl: string;
  extractedTokens: string[];
  colorHint: string;
}

interface SearchMatchResult {
  product: Product;
  score: number;
  matchReason: string;
  matchedKeyword?: string;
}

interface AnimatedProductSearchBarProps {
  products: Product[];
  categories?: string[];
  productRatings?: Record<string, number>;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  priceFilter: PriceFilterState;
  onPriceFilterChange: (next: PriceFilterState) => void;
  minRating: number;
  onMinRatingChange: (rating: number) => void;
  onAddToCart: (product: Product) => void;
  onSelectProduct?: (product: Product) => void;
  imageSearch: ImageSearchState | null;
  onImageSearchChange: (next: ImageSearchState | null) => void;
}

const STOP_WORDS = new Set([
  'with',
  'from',
  'your',
  'pure',
  'pack',
  'home',
  'best',
  'for',
  'and',
  'the',
  'img',
  'image',
  'photo',
  'pic',
  'picture',
  'whatsapp',
  'screenshot',
  'dsc',
  'pxl',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'avif',
  'src',
  'assets',
  'images',
]);

export function extractImageUrlTokens(imageUrl?: string): string[] {
  if (!imageUrl) return [];
  const lastPart = imageUrl.split('?')[0].split('/').pop() || '';
  return lastPart
    .replace(/\.[a-z0-9]+$/i, '')
    .split(/[^a-z0-9]+/i)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP_WORDS.has(w));
}

export function extractProductKeywords(products: Product[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const pushKeyword = (kw: string) => {
    const clean = kw.trim();
    if (clean.length < 2) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(clean);
  };

  // Interleave product names, categories, and descriptive keywords for rich ticker cycling
  products.forEach((p) => {
    pushKeyword(p.name);
    pushKeyword(p.category);
  });

  products.forEach((p) => {
    const words = `${p.name} ${p.description || ''}`
      .split(/[^a-zA-Z0-9-]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w.toLowerCase()));
    words.forEach((w) => pushKeyword(w));
    if (p.sku) pushKeyword(p.sku);
  });

  if (ordered.length === 0) {
    return ['Brass Kadhai', 'Kitchen Appliances', 'Organic Spices', 'Ayurvedic Care', 'Home Essentials'];
  }
  return ordered.slice(0, 28);
}

async function analyzeUploadedImage(file: File): Promise<{
  tokens: string[];
  colorHint: string;
  previewUrl: string;
}> {
  const previewUrl = URL.createObjectURL(file);
  const rawTokens = file.name
    .replace(/\.[a-z0-9]+$/i, '')
    .split(/[^a-zA-Z0-9]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !STOP_WORDS.has(t));

  let colorHint = '';
  const colorTokens: string[] = [];

  try {
    const img = new Image();
    img.src = previewUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
    });

    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, 24, 24);
      const { data } = ctx.getImageData(0, 0, 24, 24);
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        rSum += data[i];
        gSum += data[i + 1];
        bSum += data[i + 2];
      }
      const r = rSum / pixels;
      const g = gSum / pixels;
      const b = bSum / pixels;

      if (r > g + 22 && r > b + 30) {
        colorHint = 'Warm Gold / Copper / Spice tone';
        colorTokens.push('brass', 'copper', 'gold', 'oil', 'turmeric', 'spice', 'honey');
      } else if (g > r + 12 && g > b + 12) {
        colorHint = 'Herbal Green / Organic tone';
        colorTokens.push('herbal', 'ayurvedic', 'green', 'tea', 'organic', 'oil');
      } else if (r < 95 && g < 95 && b < 95) {
        colorHint = 'Dark Metallic / Appliance finish';
        colorTokens.push('steel', 'appliance', 'mixer', 'kettle', 'grinder', 'iron');
      } else {
        colorHint = 'Bright Ceramic / Home Essential tone';
        colorTokens.push('home', 'kitchen', 'ceramic', 'decor', 'linen');
      }
    }
  } catch {
    // Graceful filename-only fallback if canvas inspection cannot run
  }

  return {
    tokens: Array.from(new Set([...rawTokens, ...colorTokens])),
    colorHint,
    previewUrl,
  };
}

export function matchProductsForSearch(
  products: Product[],
  query: string,
  imageSearch: ImageSearchState | null,
): SearchMatchResult[] {
  const q = query.trim().toLowerCase();
  const imgTokens = imageSearch?.extractedTokens || [];
  const hasQuery = q.length > 0;
  const hasImg = imgTokens.length > 0;

  if (!hasQuery && !hasImg) return [];

  const qWords = q.split(/\s+/).filter((w) => w.length >= 2);
  const results: SearchMatchResult[] = [];

  for (const product of products) {
    const nameL = product.name.toLowerCase();
    const catL = product.category.toLowerCase();
    const skuL = (product.sku || '').toLowerCase();
    const descL = (product.description || '').toLowerCase();
    const imageTokens = extractImageUrlTokens(product.imageUrl);
    const searchableBlob = `${nameL} ${catL} ${skuL} ${descL} ${imageTokens.join(' ')}`;

    let score = 0;
    let matchReason = '';
    let matchedKeyword = '';

    if (hasQuery) {
      if (nameL === q) {
        score += 120;
        matchReason = 'Exact Product Name';
      } else if (nameL.includes(q)) {
        score += 90;
        matchReason = 'Product Name';
      }
      if (catL.includes(q)) {
        score += 75;
        if (!matchReason) matchReason = `Category · ${product.category}`;
      }
      if (skuL.includes(q)) {
        score += 70;
        if (!matchReason) matchReason = `SKU · ${product.sku}`;
      }
      if (descL.includes(q)) {
        score += 45;
        if (!matchReason) matchReason = 'Product Keyword';
        matchedKeyword = query.trim();
      }
      if (imageTokens.some((t) => t.includes(q) || q.includes(t))) {
        score += 55;
        if (!matchReason) matchReason = 'Image Keyword Match';
        matchedKeyword = imageTokens.find((t) => t.includes(q) || q.includes(t)) || '';
      }

      if (qWords.length > 1) {
        const matchedWords = qWords.filter((w) => searchableBlob.includes(w));
        if (matchedWords.length === qWords.length) {
          score += 40;
          if (!matchReason) matchReason = 'Multi-keyword Match';
        } else if (matchedWords.length > 0) {
          score += matchedWords.length * 14;
          if (!matchReason) {
            matchReason = 'Related Keyword';
            matchedKeyword = matchedWords[0];
          }
        }
      }
    }

    if (hasImg) {
      const matchedImgTokens = imgTokens.filter((t) => searchableBlob.includes(t));
      if (matchedImgTokens.length > 0) {
        score += 35 + matchedImgTokens.length * 15;
        const primaryTok = matchedImgTokens[0];
        if (!matchReason) {
          matchReason = `Visual / Image Match (${primaryTok})`;
          matchedKeyword = primaryTok;
        } else {
          matchReason = `${matchReason} · Image Match`;
        }
      }
    }

    if (score > 0) {
      results.push({ product, score, matchReason, matchedKeyword });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-emerald-100 text-emerald-950 rounded px-0.5 font-semibold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export function AnimatedProductSearchBar({
  products,
  categories: categoriesProp,
  productRatings,
  searchTerm,
  onSearchTermChange,
  selectedCategory,
  onSelectCategory,
  priceFilter,
  onPriceFilterChange,
  minRating,
  onMinRatingChange,
  onAddToCart,
  onSelectProduct,
  imageSearch,
  onImageSearchChange,
}: AnimatedProductSearchBarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const skipFocusDropdownRef = useRef(false);

  const [isFocused, setIsFocused] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const [keywordIndex, setKeywordIndex] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [cursorVisible, setCursorVisible] = useState(true);
  const [analyzingImage, setAnalyzingImage] = useState(false);

  // Voice Search (English & Hindi)
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Recent Searches (persisted in localStorage)
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('vyaparbazaar_recent_searches_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 6)
        : [];
    } catch {
      return [];
    }
  });

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        window.localStorage.setItem('vyaparbazaar_recent_searches_v1', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      try {
        window.localStorage.setItem('vyaparbazaar_recent_searches_v1', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem('vyaparbazaar_recent_searches_v1');
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
    };
  }, []);

  const handleToggleVoiceSearch = () => {
    setVoiceError('');
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setVoiceError('Voice search is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = voiceLang;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const latestIdx = event.results.length - 1;
        const transcript = event.results[latestIdx]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          onSearchTermChange(transcript);
          setFilterDropdownOpen(false);
          setDropdownOpen(true);
          saveRecentSearch(transcript);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed') {
          setVoiceError('Microphone access blocked. Allow microphone permission to use voice search.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceError('Could not capture voice. Please try speaking again.');
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setFilterDropdownOpen(false);
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError('Could not start voice search. Please try again.');
    }
  };

  const tickerKeywords = useMemo(() => extractProductKeywords(products), [products]);
  const currentTickerWord = tickerKeywords[keywordIndex % tickerKeywords.length] || 'Trending Products';

  // Blinking typing cursor for placeholder
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || searchTerm) {
      setCursorVisible(false);
      return;
    }
    const blinkTimer = window.setInterval(() => {
      setCursorVisible((prev) => !prev);
    }, 520);
    return () => window.clearInterval(blinkTimer);
  }, [searchTerm]);

  // Character-by-character typewriter effect cycling through trending product keywords & categories
  useEffect(() => {
    if (searchTerm || analyzingImage) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setCharCount(currentTickerWord.length);
      return;
    }

    let timeoutId: number;
    if (!isDeleting && charCount < currentTickerWord.length) {
      timeoutId = window.setTimeout(() => {
        setCharCount((prev) => prev + 1);
      }, 65);
    } else if (!isDeleting && charCount >= currentTickerWord.length) {
      timeoutId = window.setTimeout(() => {
        setIsDeleting(true);
      }, 1500);
    } else if (isDeleting && charCount > 0) {
      timeoutId = window.setTimeout(() => {
        setCharCount((prev) => prev - 1);
      }, 34);
    } else {
      timeoutId = window.setTimeout(() => {
        setIsDeleting(false);
        setKeywordIndex((prev) => (prev + 1) % tickerKeywords.length);
      }, 220);
    }

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm, analyzingImage, isDeleting, charCount, currentTickerWord, tickerKeywords.length]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setFilterDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setFilterDropdownOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const visibleTypedKeyword = currentTickerWord.slice(0, charCount);
  const animatedPlaceholder = analyzingImage
    ? 'Search · Matching product image...'
    : `Search "${visibleTypedKeyword}${cursorVisible ? '|' : ' '}"`;

  const allCategories = useMemo(() => {
    if (categoriesProp && categoriesProp.length > 0) return categoriesProp;
    const set = new Set<string>(['All']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [categoriesProp, products]);

  const filterMatchedPool = useMemo(
    () =>
      products.filter((p) =>
        matchesSearchFilters(p, { selectedCategory, priceFilter, minRating }, productRatings),
      ),
    [products, selectedCategory, priceFilter, minRating, productRatings],
  );

  const matches = useMemo(() => {
    const hasQueryOrImage = Boolean(searchTerm.trim() || imageSearch);
    if (!hasQueryOrImage) {
      return filterMatchedPool.map((product) => ({
        product,
        score: 50,
        matchReason:
          selectedCategory !== 'All'
            ? `Category · ${selectedCategory}`
            : minRating > 0
              ? `Rated ${getProductRating(product, productRatings)}★`
              : 'Filtered Price Match',
        matchedKeyword: '',
      }));
    }
    return matchProductsForSearch(filterMatchedPool, searchTerm, imageSearch);
  }, [filterMatchedPool, searchTerm, imageSearch, selectedCategory, minRating, productRatings]);

  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (priceFilter.preset !== 'all' ? 1 : 0) +
    (minRating > 0 ? 1 : 0);

  const resetStructuredFilters = () => {
    onSelectCategory('All');
    onPriceFilterChange(DEFAULT_PRICE_FILTER);
    onMinRatingChange(0);
  };

  const matchingCategories = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const cats = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    if (!q) return cats.slice(0, 6);
    return cats.filter((c) => c.toLowerCase().includes(q)).slice(0, 6);
  }, [products, searchTerm]);

  const suggestedKeywords = useMemo(() => {
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      return tickerKeywords.filter((k) => k.toLowerCase().includes(q)).slice(0, 5);
    }
    return tickerKeywords.slice(0, 6);
  }, [tickerKeywords, searchTerm]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzingImage(true);
    setDropdownOpen(true);
    try {
      if (imageSearch?.previewUrl) {
        URL.revokeObjectURL(imageSearch.previewUrl);
      }
      const analyzed = await analyzeUploadedImage(file);
      onImageSearchChange({
        fileName: file.name,
        previewUrl: analyzed.previewUrl,
        extractedTokens: analyzed.tokens,
        colorHint: analyzed.colorHint,
      });
    } finally {
      setAnalyzingImage(false);
      e.target.value = '';
    }
  };

  const clearAllSearch = () => {
    onSearchTermChange('');
    if (imageSearch?.previewUrl) {
      URL.revokeObjectURL(imageSearch.previewUrl);
    }
    onImageSearchChange(null);
    setDropdownOpen(false);
    setFilterDropdownOpen(false);
    skipFocusDropdownRef.current = true;
    inputRef.current?.focus();
    window.setTimeout(() => {
      skipFocusDropdownRef.current = false;
    }, 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      saveRecentSearch(searchTerm);
    }
    setDropdownOpen(true);
    const catalogEl = document.getElementById('catalog');
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const hasActiveFilter = Boolean(searchTerm.trim() || imageSearch || activeFilterCount > 0);
  const effectiveBounds = getEffectivePriceBounds(priceFilter);

  return (
    <div ref={containerRef} className="relative w-full max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <form
          onSubmit={handleSubmit}
          role="search"
          aria-label="Search store products by name, category, keyword, or image"
          className={`relative flex-1 min-w-0 overflow-hidden rounded-2xl bg-white border-2 transition-all duration-200 animate-search-spotlight ${
            isFocused || dropdownOpen
              ? 'border-emerald-800 ring-4 ring-emerald-900/12'
              : 'border-emerald-800/35 hover:border-emerald-800/60'
          }`}
        >
          {/* Subtle animated highlight sheen across search container */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-emerald-100/45 to-transparent animate-search-sheen"
          />

          <div className="relative flex items-center min-h-[50px] sm:min-h-[56px] px-2 sm:px-3 gap-1.5 sm:gap-2">
            <button
              type="submit"
              aria-label="Run search"
              className="flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-900 text-white hover:bg-emerald-950 transition-colors shrink-0"
            >
              <Search className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </button>

            <div className="relative flex-1 min-w-0 flex items-center">
              <input
                ref={inputRef}
                type="text"
                value={searchTerm}
                placeholder={animatedPlaceholder}
                onFocus={() => {
                  setIsFocused(true);
                  setFilterDropdownOpen(false);
                  if (!skipFocusDropdownRef.current) {
                    setDropdownOpen(true);
                  }
                }}
                onBlur={() => setIsFocused(false)}
                onClick={() => {
                  setFilterDropdownOpen(false);
                  setDropdownOpen(true);
                }}
                onChange={(e) => {
                  onSearchTermChange(e.target.value);
                  setFilterDropdownOpen(false);
                  setDropdownOpen(true);
                }}
                aria-label="Search products by keyword, category, name, or image"
                className={`w-full bg-transparent py-2.5 text-sm sm:text-base font-medium text-stone-900 placeholder:text-stone-500 placeholder:font-medium focus:outline-none ${
                  !searchTerm ? 'text-center px-2' : 'text-left pl-2 pr-11'
                } ${imageSearch && !searchTerm ? 'pr-11' : ''}`}
              />
              {(searchTerm.length > 0 || imageSearch) && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={clearAllSearch}
                  title="Clear search"
                  aria-label="Clear search query"
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Voice Search Language Toggle + Mic Button */}
              <div className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-50 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setVoiceLang((prev) => (prev === 'en-IN' ? 'hi-IN' : 'en-IN'))}
                  title={`Switch voice language (current: ${voiceLang === 'en-IN' ? 'English' : 'Hindi'})`}
                  aria-label={`Voice search language: ${voiceLang === 'en-IN' ? 'English' : 'Hindi'}. Click to switch.`}
                  className="px-1.5 h-9 rounded-lg text-[11px] font-semibold text-stone-700 hover:bg-white hover:text-emerald-950 transition-colors whitespace-nowrap"
                >
                  {voiceLang === 'en-IN' ? 'EN' : 'हि'}
                </button>
                <button
                  type="button"
                  onClick={handleToggleVoiceSearch}
                  aria-pressed={isListening}
                  title={isListening ? 'Stop voice search' : `Search by voice (${voiceLang === 'en-IN' ? 'English' : 'Hindi'})`}
                  aria-label={isListening ? 'Stop voice search' : 'Start voice search'}
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors shrink-0 ${
                    isListening
                      ? 'bg-rose-600 text-white hover:bg-rose-700 animate-pulse'
                      : 'text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                aria-label="Search products using an image"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Search by product image"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 h-10 rounded-xl border border-stone-200 bg-stone-50 text-stone-800 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4 text-emerald-800 shrink-0" />
                <span className="hidden sm:inline">By Image</span>
              </button>
            </div>
          </div>
        </form>

        {/* Instant Filter Dropdown Trigger Next to Search Bar */}
        <div className="relative shrink-0">
          <button
            type="button"
            aria-expanded={filterDropdownOpen}
            aria-haspopup="true"
            onClick={() => {
              setFilterDropdownOpen((prev) => !prev);
              setDropdownOpen(false);
            }}
            className={`w-full sm:w-auto min-h-[44px] sm:min-h-[56px] inline-flex items-center justify-center gap-2 px-4 rounded-2xl border-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              filterDropdownOpen || activeFilterCount > 0
                ? 'border-emerald-800 bg-emerald-900 text-white hover:bg-emerald-950'
                : 'border-stone-200 bg-white text-stone-800 hover:border-emerald-800/60 hover:bg-stone-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                filterDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Filter Dropdown Panel: Category, Price Range & Rating */}
          {filterDropdownOpen && (
            <div className="absolute right-0 left-0 sm:left-auto top-full mt-2 w-full sm:w-[400px] z-50 bg-white border border-stone-200 rounded-2xl shadow-xl p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
                <div>
                  <p className="text-sm font-bold text-stone-900">Filter Search Results</p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    {matches.length} {matches.length === 1 ? 'product' : 'products'} matching live
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFilterDropdownOpen(false)}
                  aria-label="Close filter dropdown"
                  className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 1. Category Filter */}
              <div className="space-y-2">
                <label
                  htmlFor="search-filter-category"
                  className="block text-xs font-semibold text-stone-700"
                >
                  Category
                </label>
                <select
                  id="search-filter-category"
                  value={selectedCategory}
                  onChange={(e) => onSelectCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium bg-stone-50 border border-stone-200 rounded-xl text-stone-800 focus:outline-none focus:border-emerald-800"
                >
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'All' ? 'All Categories' : cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Price Range Filter */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-stone-700">Price Range</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRICE_RANGE_PRESETS.map((preset) => {
                    const active = priceFilter.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onPriceFilterChange({
                            preset: preset.id,
                            minPrice: preset.min,
                            maxPrice: preset.max,
                          })
                        }
                        className={`px-2.5 py-2 text-xs font-medium rounded-lg border text-left transition-colors tabular-nums whitespace-nowrap ${
                          active
                            ? 'bg-emerald-900 border-emerald-900 text-white'
                            : 'bg-white border-stone-200 text-stone-700 hover:border-emerald-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label htmlFor="filter-min-price" className="block text-[11px] text-stone-500 mb-1">
                      Min ₹
                    </label>
                    <input
                      id="filter-min-price"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={effectiveBounds.min ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        onPriceFilterChange({
                          preset: 'custom',
                          minPrice: raw === '' ? undefined : Math.max(0, Number(raw)),
                          maxPrice: effectiveBounds.max,
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:border-emerald-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="filter-max-price" className="block text-[11px] text-stone-500 mb-1">
                      Max ₹
                    </label>
                    <input
                      id="filter-max-price"
                      type="number"
                      min={0}
                      placeholder="Any"
                      value={effectiveBounds.max ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        onPriceFilterChange({
                          preset: 'custom',
                          minPrice: effectiveBounds.min,
                          maxPrice: raw === '' ? undefined : Math.max(0, Number(raw)),
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:border-emerald-800"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Customer Rating Filter */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-stone-700">Customer Rating</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {RATING_FILTER_OPTIONS.map((opt) => {
                    const active = minRating === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onMinRatingChange(opt.value)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap tabular-nums ${
                          active
                            ? 'bg-emerald-900 border-emerald-900 text-white'
                            : 'bg-white border-stone-200 text-stone-700 hover:border-emerald-700'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active
                              ? 'fill-amber-300 text-amber-300'
                              : opt.value > 0
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-stone-400'
                          }`}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={activeFilterCount === 0}
                  onClick={resetStructuredFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterDropdownOpen(false);
                    setDropdownOpen(true);
                  }}
                  className="px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                >
                  Show {matches.length} Results
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Category Filter Pills for Instant 1-Tap Filtering */}
      {allCategories.length > 1 && (
        <div
          role="group"
          aria-label="Filter products by category"
          className="mt-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {allCategories.map((cat) => {
            const isActive = selectedCategory === cat;
            const count =
              cat === 'All'
                ? products.length
                : products.filter((p) => p.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectCategory(cat)}
                className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-1 ${
                  isActive
                    ? 'bg-emerald-900 border-emerald-900 text-white hover:bg-emerald-950'
                    : 'bg-white border-stone-200 text-stone-700 hover:border-emerald-800/50 hover:text-emerald-950 hover:bg-stone-50'
                }`}
              >
                <span>{cat === 'All' ? 'All' : cat}</span>
                <span
                  className={`tabular-nums text-[11px] font-medium ${
                    isActive ? 'text-emerald-100' : 'text-stone-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Concise Unboxed Active Filter Status Bar */}
      {activeFilterCount > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-stone-600">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="font-semibold text-emerald-900">Active Filters:</span>
            {selectedCategory !== 'All' && (
              <span>Category: {selectedCategory}</span>
            )}
            {priceFilter.preset !== 'all' && (
              <span>
                {selectedCategory !== 'All' ? '· ' : ''}
                Price:{' '}
                {priceFilter.preset === 'custom'
                  ? `₹${effectiveBounds.min ?? 0} – ${effectiveBounds.max ? `₹${effectiveBounds.max}` : 'Any'}`
                  : PRICE_RANGE_PRESETS.find((p) => p.id === priceFilter.preset)?.label}
              </span>
            )}
            {minRating > 0 && (
              <span>
                {(selectedCategory !== 'All' || priceFilter.preset !== 'all') ? '· ' : ''}
                Rating: {minRating}★+
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={resetStructuredFilters}
            className="text-xs font-semibold text-emerald-900 hover:underline whitespace-nowrap"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* Live Voice Listening / Error Feedback */}
      {(isListening || voiceError) && (
        <div
          className={`mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
            isListening
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="font-medium truncate">
            {isListening
              ? voiceLang === 'hi-IN'
                ? 'सुन रहे हैं... हिन्दी में प्रोडक्ट का नाम बोलें'
                : 'Listening... Speak a product name or category'
              : voiceError}
          </span>
          <button
            type="button"
            onClick={() => {
              if (isListening) handleToggleVoiceSearch();
              setVoiceError('');
            }}
            className="text-xs font-semibold underline shrink-0"
          >
            {isListening ? 'Stop' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Active Visual Image Query Strip */}
      {imageSearch && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-emerald-50/90 border border-emerald-200 rounded-xl text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={imageSearch.previewUrl}
              alt={imageSearch.fileName}
              className="w-8 h-8 rounded-md object-cover border border-emerald-300 shrink-0"
            />
            <div className="min-w-0">
              <p className="font-semibold text-emerald-950 truncate">
                Image Search: {imageSearch.fileName}
              </p>
              <p className="text-[11px] text-emerald-800 truncate">
                {imageSearch.colorHint ? `${imageSearch.colorHint} · ` : ''}
                Keywords: {imageSearch.extractedTokens.slice(0, 5).join(', ') || 'All products'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              URL.revokeObjectURL(imageSearch.previewUrl);
              onImageSearchChange(null);
            }}
            className="px-2.5 py-1 bg-white border border-emerald-200 rounded-lg text-[11px] font-semibold text-emerald-950 hover:bg-emerald-100 shrink-0"
          >
            Remove Image
          </button>
        </div>
      )}

      {/* Rich Dropdown Search Results Directly Below Search Bar */}
      {dropdownOpen && !filterDropdownOpen && (
        <div className="absolute left-0 right-0 top-full mt-2 z-40 bg-white border border-stone-200 rounded-2xl shadow-xl overflow-hidden max-h-[72vh] flex flex-col">
          {/* Quick Category, Recent Searches & Live Keyword Filters */}
          <div className="px-4 py-3 bg-stone-50/90 border-b border-stone-100 flex flex-col gap-2">
            {!searchTerm.trim() && recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-semibold text-stone-500 mr-1 flex items-center gap-1 shrink-0">
                    <Clock className="w-3 h-3 text-emerald-800" />
                    Recent:
                  </span>
                  {recentSearches.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center rounded-md bg-white border border-stone-200 text-[11px] font-medium text-stone-700 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSearchTermChange(item);
                          saveRecentSearch(item);
                          inputRef.current?.focus();
                        }}
                        className="px-2 py-0.5 hover:bg-emerald-50 hover:text-emerald-900 truncate max-w-[150px]"
                      >
                        {item}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item} from recent searches`}
                        onClick={() => removeRecentSearch(item)}
                        className="px-1 py-0.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-[11px] font-semibold text-stone-500 hover:text-stone-900 underline shrink-0"
                >
                  Clear All
                </button>
              </div>
            )}

            {matchingCategories.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-stone-500 mr-1 flex items-center gap-1 shrink-0">
                  <Tag className="w-3 h-3 text-emerald-800" />
                  Categories:
                </span>
                {matchingCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onSelectCategory(cat === selectedCategory ? 'All' : cat);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === cat
                        ? 'bg-emerald-900 text-white'
                        : 'bg-white border border-stone-200 text-stone-700 hover:border-emerald-700 hover:text-emerald-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {suggestedKeywords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-stone-500 mr-1 shrink-0">
                  Keywords:
                </span>
                {suggestedKeywords.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => {
                      onSearchTermChange(kw);
                      saveRecentSearch(kw);
                      inputRef.current?.focus();
                    }}
                    className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[11px] font-medium text-stone-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 transition-colors truncate max-w-[180px]"
                  >
                    {kw}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Search Results List with Product Image, Category, Keyword, Rating & Quick Add */}
          <div className="overflow-y-auto divide-y divide-stone-100">
            {!hasActiveFilter ? (
              <div className="p-4 space-y-2.5">
                <p className="text-xs font-semibold text-stone-600">
                  Featured Products in Catalogue ({products.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {products.slice(0, 6).map((p) => {
                    const rating = getProductRating(p, productRatings);
                    return (
                      <div
                        key={p.id}
                        className="flex items-center gap-3 p-2 rounded-xl border border-stone-200/80 hover:border-emerald-700/50 hover:bg-stone-50 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSearchTermChange(p.name);
                            onSelectProduct?.(p);
                            setDropdownOpen(false);
                          }}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left"
                        >
                          <ProductImage
                            src={p.imageUrl}
                            alt={p.name}
                            category={p.category}
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg object-cover shrink-0 bg-stone-100"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold text-stone-900 truncate">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-stone-500 truncate mt-0.5 tabular-nums">
                              {p.category} · {rating.toFixed(1)}★
                            </p>
                            <p className="text-xs font-semibold text-emerald-900 tabular-nums mt-0.5">
                              {formatINR(p.price)}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={p.stock <= 0}
                          onClick={() => onAddToCart(p)}
                          className="px-2.5 py-1.5 bg-stone-900 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-40 whitespace-nowrap shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : matches.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-stone-700">
                  No products match your search{activeFilterCount > 0 ? ' and active filters' : ''}.
                </p>
                <p className="text-xs text-stone-500">
                  Try widening your price range, rating threshold, category, or search keywords.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    resetStructuredFilters();
                    clearAllSearch();
                  }}
                  className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800"
                >
                  Reset Search &amp; Filters
                </button>
              </div>
            ) : (
              matches.slice(0, 8).map(({ product: p, matchReason, matchedKeyword }) => {
                const rating = getProductRating(p, productRatings);
                return (
                  <div
                    key={p.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-stone-50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (searchTerm.trim()) {
                          saveRecentSearch(searchTerm);
                        } else {
                          saveRecentSearch(p.name);
                        }
                        onSelectProduct?.(p);
                        setDropdownOpen(false);
                      }}
                      className="flex items-center gap-3.5 flex-1 min-w-0 text-left"
                    >
                      <ProductImage
                        src={p.imageUrl}
                        alt={p.name}
                        category={p.category}
                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover shrink-0 bg-stone-100 border border-stone-200/70"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-stone-900 truncate">
                          <HighlightText text={p.name} query={searchTerm} />
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500 mt-0.5 tabular-nums">
                          <span className="font-medium text-stone-700">{p.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 font-medium text-stone-800">
                            {rating.toFixed(1)}
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500 inline" />
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-800 font-medium">
                            {matchReason}
                            {matchedKeyword ? `: ${matchedKeyword}` : ''}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                          <span className="text-xs sm:text-sm font-bold text-stone-900">
                            {formatINR(p.price)}
                          </span>
                          {p.mrp > p.price && (
                            <span className="text-[11px] text-stone-400 line-through">
                              {formatINR(p.mrp)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => onAddToCart(p)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{p.stock > 0 ? 'Add' : 'Out'}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {hasActiveFilter && matches.length > 0 && (
            <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-3 text-xs">
              <span className="text-stone-600 tabular-nums">
                Showing {Math.min(matches.length, 8)} of {matches.length} matching products
              </span>
              <button
                type="button"
                onClick={() => {
                  setDropdownOpen(false);
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="font-semibold text-emerald-900 hover:underline whitespace-nowrap"
              >
                View all in Catalogue
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

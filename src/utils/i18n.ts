import { useEffect, useState } from 'react';

export type StoreLang = 'en' | 'hi';

export const DEFAULT_APP_LANG: StoreLang = 'en';
export const APP_LANG_STORAGE_KEY = 'vb_app_lang_v1';
const APP_LANG_EVENT = 'vb-app-lang-change';

export function getAppLang(): StoreLang {
  if (typeof window === 'undefined') return DEFAULT_APP_LANG;
  try {
    const raw = window.localStorage.getItem(APP_LANG_STORAGE_KEY);
    if (raw === 'hi' || raw === 'en') return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_APP_LANG;
}

export function setAppLang(next: StoreLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_LANG_STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  try {
    document.documentElement.lang = next;
  } catch {
    // ignore DOM errors
  }
  window.dispatchEvent(new CustomEvent<StoreLang>(APP_LANG_EVENT, { detail: next }));
}

export function useAppLang(): [StoreLang, (next: StoreLang) => void] {
  const [lang, setLangState] = useState<StoreLang>(() => getAppLang());

  useEffect(() => {
    try {
      document.documentElement.lang = lang;
    } catch {
      // ignore DOM errors
    }
  }, [lang]);

  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<StoreLang>).detail;
      if (detail === 'en' || detail === 'hi') {
        setLangState(detail);
      } else {
        setLangState(getAppLang());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === APP_LANG_STORAGE_KEY) {
        setLangState(getAppLang());
      }
    };
    window.addEventListener(APP_LANG_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(APP_LANG_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return [lang, setAppLang];
}

export interface StoreCopy {
  langToggleLabel: string;
  navProducts: string;
  navServices: string;
  navTrack: string;
  navBag: string;
  navBusinessOs: string;
  allProducts: string;
  wishlist: string;
  sortFeatured: string;
  sortPriceAsc: string;
  sortPriceDesc: string;
  sortRating: string;
  sortDiscount: string;
  buyNow: string;
  add: string;
  addToBag: string;
  added: string;
  outOfStock: string;
  outShort: string;
  leftSuffix: string;
  inStock: string;
  onlyLeftPrefix: string;
  gstInclusive: string;
  wholesaleBadge: string;
  bulkPricingTitle: string;
  qtyAndAbove: string;
  selectVariant: string;
  recentlyViewed: string;
  recentlyViewedSub: string;
  clearHistory: string;
  askWhatsApp: string;
  customerReviews: string;
  moreIn: string;
  yourBag: string;
  emptyBag: string;
  subtotal: string;
  gstTotal: string;
  discount: string;
  shipping: string;
  free: string;
  grandTotal: string;
  placeOrder: string;
  couponPlaceholder: string;
  apply: string;
  savedAddresses: string;
  estimateEta: string;
  deliveryAddress: string;
  fullName: string;
  phone: string;
  pincode: string;
  state: string;
  gstinOptional: string;
  bulkDiscountApplied: string;
  trackOrderTitle: string;
  reorder: string;
  requestReturn: string;
  share: string;
  copied: string;
  unitSuffix: string;
}

export const STORE_COPY: Record<StoreLang, StoreCopy> = {
  en: {
    langToggleLabel: 'हिं',
    navProducts: 'Products',
    navServices: 'Services',
    navTrack: 'Track Order',
    navBag: 'Bag',
    navBusinessOs: 'Business OS',
    allProducts: 'All Products',
    wishlist: 'Wishlist',
    sortFeatured: 'Featured',
    sortPriceAsc: 'Price: Low to High',
    sortPriceDesc: 'Price: High to Low',
    sortRating: 'Highest Rated',
    sortDiscount: 'Biggest Discount',
    buyNow: 'Buy Now',
    add: 'Add',
    addToBag: 'Add to Bag',
    added: 'Added',
    outOfStock: 'Out of Stock',
    outShort: 'Out',
    leftSuffix: 'left',
    inStock: 'In Stock',
    onlyLeftPrefix: 'Only',
    gstInclusive: 'GST',
    wholesaleBadge: 'Bulk Rate',
    bulkPricingTitle: 'Wholesale Slab Pricing',
    qtyAndAbove: 'qty & above',
    selectVariant: 'Select Option',
    recentlyViewed: 'Recently Viewed',
    recentlyViewedSub: 'Pick up where you left off',
    clearHistory: 'Clear History',
    askWhatsApp: 'Ask or Order on WhatsApp',
    customerReviews: 'Customer Reviews',
    moreIn: 'More in',
    yourBag: 'Your Bag',
    emptyBag: 'Your shopping bag is empty.',
    subtotal: 'Taxable Subtotal',
    gstTotal: 'Total GST',
    discount: 'Discount',
    shipping: 'Shipping',
    free: 'FREE',
    grandTotal: 'Grand Total',
    placeOrder: 'Place Order',
    couponPlaceholder: 'Enter coupon code',
    apply: 'Apply',
    savedAddresses: 'Saved Addresses',
    estimateEta: 'Estimated Delivery',
    deliveryAddress: 'Delivery Address',
    fullName: 'Full Name',
    phone: 'Mobile Number',
    pincode: 'Pincode',
    state: 'State',
    gstinOptional: 'Business GSTIN (optional)',
    bulkDiscountApplied: 'Wholesale slab rate applied',
    trackOrderTitle: 'Track Order',
    reorder: 'Reorder',
    requestReturn: 'Request Return / Refund',
    share: 'Share',
    copied: 'Copied',
    unitSuffix: 'unit',
  },
  hi: {
    langToggleLabel: 'EN',
    navProducts: 'प्रोडक्ट्स',
    navServices: 'सर्विसेज',
    navTrack: 'ऑर्डर ट्रैक करें',
    navBag: 'बैग',
    navBusinessOs: 'बिज़नेस OS',
    allProducts: 'सभी प्रोडक्ट्स',
    wishlist: 'पसंद सूची',
    sortFeatured: 'लोकप्रिय',
    sortPriceAsc: 'कीमत: कम से ज़्यादा',
    sortPriceDesc: 'कीमत: ज़्यादा से कम',
    sortRating: 'उच्च रेटिंग',
    sortDiscount: 'ज़्यादा छूट',
    buyNow: 'अभी खरीदें',
    add: 'जोड़ें',
    addToBag: 'बैग में जोड़ें',
    added: 'जुड़ गया',
    outOfStock: 'स्टॉक समाप्त',
    outShort: 'नहीं है',
    leftSuffix: 'बचे',
    inStock: 'उपलब्ध',
    onlyLeftPrefix: 'केवल',
    gstInclusive: 'GST',
    wholesaleBadge: 'थोक दर',
    bulkPricingTitle: 'थोक मात्रा छूट (स्लैब रेट)',
    qtyAndAbove: 'या अधिक मात्रा पर',
    selectVariant: 'वेरिएंट चुनें',
    recentlyViewed: 'हाल ही में देखे गए',
    recentlyViewedSub: 'जहाँ छोड़ा था वहीं से शुरू करें',
    clearHistory: 'इतिहास मिटाएं',
    askWhatsApp: 'WhatsApp पर पूछें या ऑर्डर करें',
    customerReviews: 'ग्राहक समीक्षाएं',
    moreIn: 'इस श्रेणी में और देखें:',
    yourBag: 'आपका बैग',
    emptyBag: 'आपका शॉपिंग बैग खाली है।',
    subtotal: 'टैक्स योग्य राशि',
    gstTotal: 'कुल GST',
    discount: 'छूट',
    shipping: 'डिलीवरी शुल्क',
    free: 'मुफ़्त',
    grandTotal: 'कुल राशि',
    placeOrder: 'ऑर्डर पक्का करें',
    couponPlaceholder: 'कूपन कोड दर्ज करें',
    apply: 'लागू करें',
    savedAddresses: 'सेव किए गए पते',
    estimateEta: 'अनुमानित डिलीवरी',
    deliveryAddress: 'डिलीवरी पता',
    fullName: 'पूरा नाम',
    phone: 'मोबाइल नंबर',
    pincode: 'पिनकोड',
    state: 'राज्य',
    gstinOptional: 'बिज़नेस GSTIN (वैकल्पिक)',
    bulkDiscountApplied: 'थोक दर लागू हुई',
    trackOrderTitle: 'ऑर्डर ट्रैक करें',
    reorder: 'फिर से ऑर्डर करें',
    requestReturn: 'रिटर्न / रिफंड अनुरोध',
    share: 'शेयर',
    copied: 'कॉपी हो गया',
    unitSuffix: 'पीस',
  },
};

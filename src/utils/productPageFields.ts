export type ProductPageFieldGroup =
  | 'header'
  | 'media'
  | 'pricing'
  | 'options'
  | 'specs'
  | 'actions'
  | 'sections';

export type ProductPageFieldKey =
  // Header
  | 'headerCategory'
  | 'headerSku'
  | 'headerMerchant'
  | 'wishlistButton'
  | 'shareButton'
  // Media & Zoom
  | 'galleryThumbnails'
  | 'zoomControls'
  // Title, Rating & Pricing
  | 'productTitle'
  | 'rating'
  | 'stockStatus'
  | 'sellingPrice'
  | 'mrpAndDiscount'
  | 'bulkAppliedBadge'
  | 'gstNote'
  // Options & Description
  | 'variants'
  | 'wholesaleSlabs'
  | 'description'
  // Specifications Table
  | 'specsTable'
  | 'specCategory'
  | 'specHsnCode'
  | 'specGstRate'
  | 'specUnit'
  | 'specEsinCode'
  // Cart & Actions
  | 'qtySelector'
  | 'addToBagButton'
  | 'buyNowButton'
  | 'whatsappButton'
  | 'restockWaitlist'
  | 'subscription'
  // Bottom Sections
  | 'reviews'
  | 'qa'
  | 'relatedProducts';

export interface ProductPageFieldMeta {
  key: ProductPageFieldKey;
  group: ProductPageFieldGroup;
  defaultLabel: string;
  labelEditable: boolean;
  titleHi: string;
  titleEn: string;
  hintHi: string;
  placeholder?: string;
}

export interface ProductPageFieldEntry {
  enabled: boolean;
  label: string;
}

export interface ProductPageConfig {
  fields: Record<ProductPageFieldKey, ProductPageFieldEntry>;
  customBannerEnabled: boolean;
  customBannerText: string;
}

export const PRODUCT_PAGE_FIELDS_STORAGE_KEY = 'vb_product_page_fields_v1';
export const PRODUCT_PAGE_FIELDS_EVENT = 'vb-product-page-fields-updated';

export const PRODUCT_PAGE_GROUP_META: {
  id: ProductPageFieldGroup;
  titleHi: string;
  titleEn: string;
  subtitleHi: string;
}[] = [
  {
    id: 'header',
    titleHi: 'हेडर और टॉप बटन',
    titleEn: 'Header & Top Actions',
    subtitleHi: 'कैटेगरी, SKU, सेलर नाम, विशलिस्ट और शेयर बटन',
  },
  {
    id: 'media',
    titleHi: 'प्रोडक्ट इमेज और ज़ूम',
    titleEn: 'Image Gallery & Zoom',
    subtitleHi: 'थंबनेल गैलरी और इमेज ज़ूम कंट्रोल',
  },
  {
    id: 'pricing',
    titleHi: 'नाम, रेटिंग और कीमत',
    titleEn: 'Title, Rating & Price',
    subtitleHi: 'टाइटल, स्टार रेटिंग, स्टॉक, कीमत, MRP छूट और GST नोट',
  },
  {
    id: 'options',
    titleHi: 'वेरिएंट, थोक रेट और विवरण',
    titleEn: 'Variants, Bulk & Description',
    subtitleHi: 'साइज/वेरिएंट, होलसेल स्लैब और प्रोडक्ट विवरण',
  },
  {
    id: 'specs',
    titleHi: 'स्पेसिफिकेशन टेबल',
    titleEn: 'Specifications Table',
    subtitleHi: 'कैटेगरी, HSN कोड, GST दर, यूनिट और प्रोडक्ट कोड (ESIN)',
  },
  {
    id: 'actions',
    titleHi: 'खरीद और व्हाट्सऐप बटन',
    titleEn: 'Quantity & Action Buttons',
    subtitleHi: 'मात्रा, कार्ट, बाय नाउ, व्हाट्सऐप, रीस्टॉक और सब्सक्रिप्शन',
  },
  {
    id: 'sections',
    titleHi: 'रिव्यू, प्रश्नोत्तर और मिलते-जुलते प्रोडक्ट',
    titleEn: 'Reviews, Q&A & Related',
    subtitleHi: 'कस्टमर रिव्यू, सवाल-जवाब और उसी कैटेगरी के अन्य प्रोडक्ट',
  },
];

export const PRODUCT_PAGE_FIELD_META: ProductPageFieldMeta[] = [
  // Header
  {
    key: 'headerCategory',
    group: 'header',
    defaultLabel: '',
    labelEditable: false,
    titleHi: 'हेडर कैटेगरी',
    titleEn: 'Header Category',
    hintHi: 'ऊपर बाईं ओर प्रोडक्ट की कैटेगरी दिखाएँ',
  },
  {
    key: 'headerSku',
    group: 'header',
    defaultLabel: 'SKU',
    labelEditable: true,
    titleHi: 'SKU कोड',
    titleEn: 'Header SKU Code',
    hintHi: 'उदा: SKU के आगे दिखने वाला लेबल बदलें या बंद करें',
    placeholder: 'SKU',
  },
  {
    key: 'headerMerchant',
    group: 'header',
    defaultLabel: 'Sold by',
    labelEditable: true,
    titleHi: 'सेलर / मर्चेंट नाम',
    titleEn: 'Sold by Merchant',
    hintHi: 'उदा: "Sold by" की जगह "विक्रेता:" लिख सकते हैं',
    placeholder: 'Sold by',
  },
  {
    key: 'wishlistButton',
    group: 'header',
    defaultLabel: 'Wishlist',
    labelEditable: false,
    titleHi: 'विशलिस्ट (दिल) बटन',
    titleEn: 'Wishlist Button',
    hintHi: 'ऊपर दाईं ओर सेव करने वाला बटन',
  },
  {
    key: 'shareButton',
    group: 'header',
    defaultLabel: 'Share',
    labelEditable: true,
    titleHi: 'शेयर बटन',
    titleEn: 'Share Button',
    hintHi: 'प्रोडक्ट लिंक कॉपी/शेयर करने का बटन',
    placeholder: 'Share',
  },

  // Media
  {
    key: 'galleryThumbnails',
    group: 'media',
    defaultLabel: '',
    labelEditable: false,
    titleHi: 'गैलरी थंबनेल और एरो',
    titleEn: 'Gallery Thumbnails & Arrows',
    hintHi: 'एक से ज़्यादा फोटो होने पर स्लाइड और थंबनेल दिखाएँ',
  },
  {
    key: 'zoomControls',
    group: 'media',
    defaultLabel: 'Click image to zoom · Move cursor to inspect',
    labelEditable: true,
    titleHi: 'ज़ूम संकेत व बटन',
    titleEn: 'Zoom Hint & Buttons',
    hintHi: 'इमेज के नीचे दिखने वाले ज़ूम इन/आउट बटन और टेक्स्ट',
    placeholder: 'Click image to zoom · Move cursor to inspect',
  },

  // Pricing
  {
    key: 'productTitle',
    group: 'pricing',
    defaultLabel: '',
    labelEditable: false,
    titleHi: 'प्रोडक्ट का नाम (टाइटल)',
    titleEn: 'Product Title',
    hintHi: 'पेज पर बड़ा प्रोडक्ट नाम दिखाएँ/छुपाएँ',
  },
  {
    key: 'rating',
    group: 'pricing',
    defaultLabel: 'Top-rated catalogue pick',
    labelEditable: true,
    titleHi: 'स्टार रेटिंग व रिव्यू गिनती',
    titleEn: 'Rating & Review Summary',
    hintHi: 'रिव्यू न होने पर दिखने वाला टेक्स्ट बदलें',
    placeholder: 'Top-rated catalogue pick',
  },
  {
    key: 'stockStatus',
    group: 'pricing',
    defaultLabel: 'In Stock',
    labelEditable: true,
    titleHi: 'स्टॉक स्टेटस',
    titleEn: 'Stock Status',
    hintHi: '"In Stock" का लेबल बदलें या पूरी स्टॉक लाइन छुपाएँ',
    placeholder: 'In Stock',
  },
  {
    key: 'sellingPrice',
    group: 'pricing',
    defaultLabel: '',
    labelEditable: false,
    titleHi: 'बिक्री कीमत (Selling Price)',
    titleEn: 'Selling Price',
    hintHi: 'बड़े अक्षरों में दिखने वाली मुख्य कीमत',
  },
  {
    key: 'mrpAndDiscount',
    group: 'pricing',
    defaultLabel: 'off · Save',
    labelEditable: true,
    titleHi: 'MRP और छूट (Discount)',
    titleEn: 'MRP & Discount Savings',
    hintHi: 'कटी हुई MRP कीमत और % बचत लाइन',
    placeholder: 'off · Save',
  },
  {
    key: 'bulkAppliedBadge',
    group: 'pricing',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'होलसेल डिस्काउंट बैज',
    titleEn: 'Bulk Discount Applied Badge',
    hintHi: 'खाली रखने पर भाषा के हिसाब से डिफ़ॉल्ट टेक्स्ट दिखेगा',
    placeholder: 'Bulk rate applied',
  },
  {
    key: 'gstNote',
    group: 'pricing',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'GST और इनवॉइस नोट',
    titleEn: 'GST & Invoice Note',
    hintHi: 'कीमत के नीचे दिखने वाली GST लाइन (खाली = डिफ़ॉल्ट)',
    placeholder: 'Inclusive of GST · Instant GST invoice generated at checkout',
  },

  // Options
  {
    key: 'variants',
    group: 'options',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'वेरिएंट चयन',
    titleEn: 'Variant Selector',
    hintHi: 'साइज़/रंग/पैक चुनने के बटन (खाली = डिफ़ॉल्ट शीर्षक)',
    placeholder: 'Select Variant',
  },
  {
    key: 'wholesaleSlabs',
    group: 'options',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'थोक / होलसेल स्लैब रेट',
    titleEn: 'Wholesale Slab Pricing',
    hintHi: 'ज़्यादा क्वांटिटी पर कम रेट वाला बॉक्स (खाली = डिफ़ॉल्ट)',
    placeholder: 'Bulk / Wholesale Pricing',
  },
  {
    key: 'description',
    group: 'options',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'प्रोडक्ट विवरण',
    titleEn: 'Product Description',
    hintHi: 'अगर हेडिंग लिखेंगे तो विवरण के ऊपर दिखाई देगी',
    placeholder: 'Optional heading (e.g. विवरण / Details)',
  },

  // Specs
  {
    key: 'specsTable',
    group: 'specs',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'पूरी स्पेसिफिकेशन टेबल',
    titleEn: 'Entire Specifications Section',
    hintHi: 'बंद करने पर नीचे के सभी स्पेसिफिकेशन एक साथ छिप जाएंगे',
    placeholder: 'Optional heading (e.g. Specifications)',
  },
  {
    key: 'specCategory',
    group: 'specs',
    defaultLabel: 'Category',
    labelEditable: true,
    titleHi: 'कैटेगरी पंक्ति',
    titleEn: 'Category Row',
    hintHi: 'स्पेसिफिकेशन में Category का लेबल बदलें',
    placeholder: 'Category',
  },
  {
    key: 'specHsnCode',
    group: 'specs',
    defaultLabel: 'HSN Code',
    labelEditable: true,
    titleHi: 'HSN कोड पंक्ति',
    titleEn: 'HSN Code Row',
    hintHi: 'स्पेसिफिकेशन में HSN Code का लेबल बदलें',
    placeholder: 'HSN Code',
  },
  {
    key: 'specGstRate',
    group: 'specs',
    defaultLabel: 'GST Rate',
    labelEditable: true,
    titleHi: 'GST दर पंक्ति',
    titleEn: 'GST Rate Row',
    hintHi: 'स्पेसिफिकेशन में GST Rate का लेबल बदलें',
    placeholder: 'GST Rate',
  },
  {
    key: 'specUnit',
    group: 'specs',
    defaultLabel: 'Packaging Unit',
    labelEditable: true,
    titleHi: 'पैकेजिंग यूनिट पंक्ति',
    titleEn: 'Packaging Unit Row',
    hintHi: 'स्पेसिफिकेशन में Packaging Unit का लेबल बदलें',
    placeholder: 'Packaging Unit',
  },
  {
    key: 'specEsinCode',
    group: 'specs',
    defaultLabel: 'Product Code (ESIN)',
    labelEditable: true,
    titleHi: 'प्रोडक्ट कोड (ESIN) पंक्ति',
    titleEn: 'Product Code (ESIN) Row',
    hintHi: 'स्पेसिफिकेशन में ESIN लेबल बदलें या बंद करें',
    placeholder: 'Product Code (ESIN)',
  },

  // Actions
  {
    key: 'qtySelector',
    group: 'actions',
    defaultLabel: '',
    labelEditable: false,
    titleHi: 'मात्रा (- / +) बटन',
    titleEn: 'Quantity Selector',
    hintHi: 'खरीदने से पहले संख्या बढ़ाने/घटाने का कंट्रोल',
  },
  {
    key: 'addToBagButton',
    group: 'actions',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'Add to Bag / कार्ट बटन',
    titleEn: 'Add to Bag Button',
    hintHi: 'खाली रखने पर डिफ़ॉल्ट भाषा का नाम दिखेगा',
    placeholder: 'Add to Bag',
  },
  {
    key: 'buyNowButton',
    group: 'actions',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'Buy Now / अभी खरीदें बटन',
    titleEn: 'Buy Now Button',
    hintHi: 'खाली रखने पर डिफ़ॉल्ट भाषा का नाम दिखेगा',
    placeholder: 'Buy Now',
  },
  {
    key: 'whatsappButton',
    group: 'actions',
    defaultLabel: '',
    labelEditable: true,
    titleHi: 'WhatsApp पर पूछें बटन',
    titleEn: 'Ask on WhatsApp Button',
    hintHi: 'खाली रखने पर डिफ़ॉल्ट भाषा का नाम दिखेगा',
    placeholder: 'Ask on WhatsApp',
  },
  {
    key: 'restockWaitlist',
    group: 'actions',
    defaultLabel: 'Notify Me When Back in Stock',
    labelEditable: true,
    titleHi: 'स्टॉक आने पर सूचना (Waitlist)',
    titleEn: 'Back-in-Stock Waitlist',
    hintHi: 'आउट ऑफ स्टॉक होने पर दिखने वाला अलर्ट फॉर्म',
    placeholder: 'Notify Me When Back in Stock',
  },
  {
    key: 'subscription',
    group: 'actions',
    defaultLabel: 'Subscribe & Repeat Delivery',
    labelEditable: true,
    titleHi: 'रिपीट डिलीवरी / सब्सक्रिप्शन',
    titleEn: 'Subscribe & Repeat Delivery',
    hintHi: 'नियमित रूप से मंगवाने का बॉक्स',
    placeholder: 'Subscribe & Repeat Delivery',
  },

  // Bottom Sections
  {
    key: 'reviews',
    group: 'sections',
    defaultLabel: 'Customer Reviews',
    labelEditable: true,
    titleHi: 'कस्टमर रिव्यू सेक्शन',
    titleEn: 'Customer Reviews',
    hintHi: 'रिव्यू लिस्ट और नया रिव्यू लिखने का फॉर्म',
    placeholder: 'Customer Reviews',
  },
  {
    key: 'qa',
    group: 'sections',
    defaultLabel: 'Questions & Answers',
    labelEditable: true,
    titleHi: 'सवाल-जवाब (Q&A) सेक्शन',
    titleEn: 'Questions & Answers',
    hintHi: 'खरीदारों के सवाल और विक्रेता के जवाब',
    placeholder: 'Questions & Answers',
  },
  {
    key: 'relatedProducts',
    group: 'sections',
    defaultLabel: 'More in',
    labelEditable: true,
    titleHi: 'मिलते-जुलते प्रोडक्ट',
    titleEn: 'Related Products',
    hintHi: 'हेडिंग के बाद कैटेगरी का नाम अपने आप जुड़ेगा',
    placeholder: 'More in',
  },
];

function buildDefaultFields(): Record<ProductPageFieldKey, ProductPageFieldEntry> {
  const out = {} as Record<ProductPageFieldKey, ProductPageFieldEntry>;
  for (const meta of PRODUCT_PAGE_FIELD_META) {
    out[meta.key] = {
      enabled: true,
      label: meta.defaultLabel,
    };
  }
  return out;
}

export const DEFAULT_PRODUCT_PAGE_CONFIG: ProductPageConfig = {
  fields: buildDefaultFields(),
  customBannerEnabled: false,
  customBannerText: '',
};

export function createDefaultProductPageConfig(): ProductPageConfig {
  return {
    fields: buildDefaultFields(),
    customBannerEnabled: false,
    customBannerText: '',
  };
}

export function normalizeProductPageConfig(raw: unknown): ProductPageConfig {
  const defaults = createDefaultProductPageConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<ProductPageConfig>;
  const rawFields = obj.fields && typeof obj.fields === 'object' ? obj.fields : {};

  for (const meta of PRODUCT_PAGE_FIELD_META) {
    const entry = (rawFields as Record<string, unknown>)[meta.key];
    if (entry && typeof entry === 'object') {
      const e = entry as Partial<ProductPageFieldEntry>;
      defaults.fields[meta.key] = {
        enabled: typeof e.enabled === 'boolean' ? e.enabled : true,
        label: typeof e.label === 'string' ? e.label.slice(0, 140) : meta.defaultLabel,
      };
    }
  }

  return {
    fields: defaults.fields,
    customBannerEnabled:
      typeof obj.customBannerEnabled === 'boolean' ? obj.customBannerEnabled : false,
    customBannerText:
      typeof obj.customBannerText === 'string' ? obj.customBannerText.slice(0, 220) : '',
  };
}

export function loadProductPageConfig(): ProductPageConfig {
  if (typeof window === 'undefined') return createDefaultProductPageConfig();
  try {
    const raw = window.localStorage.getItem(PRODUCT_PAGE_FIELDS_STORAGE_KEY);
    if (!raw) return createDefaultProductPageConfig();
    return normalizeProductPageConfig(JSON.parse(raw));
  } catch {
    return createDefaultProductPageConfig();
  }
}

export function saveProductPageConfig(config: ProductPageConfig): ProductPageConfig {
  const normalized = normalizeProductPageConfig(config);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        PRODUCT_PAGE_FIELDS_STORAGE_KEY,
        JSON.stringify(normalized),
      );
      window.dispatchEvent(new Event(PRODUCT_PAGE_FIELDS_EVENT));
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function hydrateProductPageConfig(raw: unknown): ProductPageConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  return saveProductPageConfig(raw as ProductPageConfig);
}

export function isProductFieldEnabled(
  config: ProductPageConfig,
  key: ProductPageFieldKey,
): boolean {
  return config.fields[key]?.enabled ?? true;
}

export function getProductFieldLabel(
  config: ProductPageConfig,
  key: ProductPageFieldKey,
  fallback: string,
): string {
  const custom = config.fields[key]?.label;
  if (typeof custom === 'string' && custom.trim().length > 0) {
    return custom.trim();
  }
  return fallback;
}

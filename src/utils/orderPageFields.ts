export type OrderPageLayout = 'centered_box' | 'drawer';
export type OrderPageBoxWidth = 'sm' | 'md' | 'lg';

export type OrderPageSectionKey =
  | 'freeShippingBar'
  | 'cartRewardBar'
  | 'cartItems'
  | 'couponBox'
  | 'loyaltyWallet'
  | 'b2bReferral'
  | 'deliveryAddress'
  | 'deliveryTimeSlot'
  | 'paymentModes'
  | 'orderSummary'
  | 'signInBanner';

export type OrderAddressFieldKey =
  | 'gpsButton'
  | 'savedAddresses'
  | 'customerName'
  | 'customerPhone'
  | 'address'
  | 'area'
  | 'city'
  | 'stateName'
  | 'pincode'
  | 'zoneCheckStatus'
  | 'saveAddressButton';

export interface OrderPageSectionConfig {
  key: OrderPageSectionKey;
  enabled: boolean;
  label: string;
}

export interface OrderAddressFieldConfig {
  key: OrderAddressFieldKey;
  enabled: boolean;
  required: boolean;
  label: string;
  placeholder: string;
  colSpan: 1 | 2;
}

export interface OrderPageConfig {
  layout: OrderPageLayout;
  boxWidth: OrderPageBoxWidth;
  headerTitle: string;
  placeOrderLabel: string;
  whatsappOrderEnabled: boolean;
  whatsappOrderLabel: string;
  sections: OrderPageSectionConfig[];
  addressFields: OrderAddressFieldConfig[];
}

export interface OrderSectionMeta {
  key: OrderPageSectionKey;
  titleEn: string;
  titleHi: string;
  hintEn: string;
  hintHi: string;
  defaultLabel: string;
}

export interface OrderAddressFieldMeta {
  key: OrderAddressFieldKey;
  titleEn: string;
  titleHi: string;
  defaultPlaceholder: string;
  defaultRequired: boolean;
  defaultColSpan: 1 | 2;
  isInput: boolean;
}

export const ORDER_SECTION_META: Record<OrderPageSectionKey, OrderSectionMeta> = {
  freeShippingBar: {
    key: 'freeShippingBar',
    titleEn: 'Free Shipping Progress Bar',
    titleHi: 'फ्री डिलीवरी प्रोग्रेस बार',
    hintEn: 'Shows how much more to add for free delivery',
    hintHi: 'फ्री डिलीवरी के लिए कितनी राशि बाकी है',
    defaultLabel: '',
  },
  cartRewardBar: {
    key: 'cartRewardBar',
    titleEn: 'Bonus Reward Milestone Bar',
    titleHi: 'बोनस रिवॉर्ड प्रोग्रेस बार',
    hintEn: 'Progress bar for cart bonus gifts or perks',
    hintHi: 'कार्ट रिवॉर्ड अनलॉक करने की पट्टी',
    defaultLabel: '',
  },
  cartItems: {
    key: 'cartItems',
    titleEn: 'Order Items List',
    titleHi: 'प्रोडक्ट / कार्ट आइटम लिस्ट',
    hintEn: 'Products with price and +/- quantity controls',
    hintHi: 'चुने हुए सामान और संख्या घटाने/बढ़ाने का विकल्प',
    defaultLabel: '',
  },
  couponBox: {
    key: 'couponBox',
    titleEn: 'Coupon / Offer Code Box',
    titleHi: 'कूपन / ऑफर कोड बॉक्स',
    hintEn: 'Discount coupon input and apply button',
    hintHi: 'डिस्काउंट कूपन कोड डालने का बॉक्स',
    defaultLabel: 'Coupon / Offer Code',
  },
  loyaltyWallet: {
    key: 'loyaltyWallet',
    titleEn: 'Loyalty Points & Store Wallet',
    titleHi: 'लॉयल्टी पॉइंट्स व स्टोर वॉलेट',
    hintEn: 'Redeem points and wallet credit during checkout',
    hintHi: 'रिवॉर्ड पॉइंट्स और वॉलेट बैलेंस इस्तेमाल करने का बॉक्स',
    defaultLabel: '',
  },
  b2bReferral: {
    key: 'b2bReferral',
    titleEn: 'B2B GST Invoice & Referral Code',
    titleHi: 'B2B GST बिल और रेफरल कोड',
    hintEn: 'Optional company GSTIN fields and referral input',
    hintHi: 'कंपनी नाम, GSTIN नंबर और रेफरल कोड',
    defaultLabel: 'Need GST Business Invoice (B2B)?',
  },
  deliveryAddress: {
    key: 'deliveryAddress',
    titleEn: 'Delivery Address & Contact Form',
    titleHi: 'डिलीवरी पता और संपर्क फ़ॉर्म',
    hintEn: 'Name, mobile, street, city, state, pincode & GPS',
    hintHi: 'नाम, मोबाइल, पता, शहर, राज्य, पिनकोड व GPS',
    defaultLabel: 'Delivery Location, Pincode & Contact',
  },
  deliveryTimeSlot: {
    key: 'deliveryTimeSlot',
    titleEn: 'Preferred Delivery Time Slot',
    titleHi: 'डिलीवरी समय स्लॉट चुनें',
    hintEn: 'Morning / afternoon / evening delivery slot chips',
    hintHi: 'सुबह / दोपहर / शाम डिलीवरी का समय चुनने का बटन',
    defaultLabel: 'Preferred Delivery Time Slot',
  },
  paymentModes: {
    key: 'paymentModes',
    titleEn: 'Payment Mode Selector',
    titleHi: 'भुगतान का तरीका (पेमेंट मोड)',
    hintEn: 'COD, Partial Advance, and Online payment choices',
    hintHi: 'COD, एडवांस या ऑनलाइन पेमेंट विकल्प',
    defaultLabel: 'Payment Mode',
  },
  orderSummary: {
    key: 'orderSummary',
    titleEn: 'GST & Totals Summary (+ Gift Card)',
    titleHi: 'बिल सारांश, GST व गिफ्ट कार्ड',
    hintEn: 'Subtotal, GST, discounts, shipping, and grand total',
    hintHi: 'कुल रकम, GST, छूट, डिलीवरी चार्ज और गिफ्ट कार्ड',
    defaultLabel: '',
  },
  signInBanner: {
    key: 'signInBanner',
    titleEn: 'Google Sign-In Prompt',
    titleHi: 'साइन-इन सूचना बॉक्स',
    hintEn: 'Shown to guests before placing an order',
    hintHi: 'लॉगिन न होने पर ग्राहक को दिखने वाला संदेश',
    defaultLabel: 'Sign in with Google to place your order and download GST invoices.',
  },
};

export const ORDER_ADDRESS_FIELD_META: Record<OrderAddressFieldKey, OrderAddressFieldMeta> = {
  gpsButton: {
    key: 'gpsButton',
    titleEn: 'Capture Exact GPS Button',
    titleHi: 'GPS लोकेशन बटन',
    defaultPlaceholder: 'Capture Exact GPS',
    defaultRequired: false,
    defaultColSpan: 2,
    isInput: false,
  },
  savedAddresses: {
    key: 'savedAddresses',
    titleEn: 'Saved Addresses Quick Picks',
    titleHi: 'सेव किए गए पते',
    defaultPlaceholder: 'Saved Addresses',
    defaultRequired: false,
    defaultColSpan: 2,
    isInput: false,
  },
  customerName: {
    key: 'customerName',
    titleEn: 'Full Name',
    titleHi: 'पूरा नाम',
    defaultPlaceholder: 'Full Name *',
    defaultRequired: true,
    defaultColSpan: 1,
    isInput: true,
  },
  customerPhone: {
    key: 'customerPhone',
    titleEn: 'Mobile / WhatsApp',
    titleHi: 'मोबाइल / व्हाट्सऐप नंबर',
    defaultPlaceholder: 'Mobile / WhatsApp *',
    defaultRequired: true,
    defaultColSpan: 1,
    isInput: true,
  },
  address: {
    key: 'address',
    titleEn: 'House / Street / Landmark',
    titleHi: 'मकान / गली / लैंडमार्क',
    defaultPlaceholder: 'House / Street / Landmark *',
    defaultRequired: true,
    defaultColSpan: 2,
    isInput: true,
  },
  area: {
    key: 'area',
    titleEn: 'Area / Locality',
    titleHi: 'एरिया / मोहल्ला',
    defaultPlaceholder: 'Area / Locality',
    defaultRequired: false,
    defaultColSpan: 1,
    isInput: true,
  },
  city: {
    key: 'city',
    titleEn: 'City',
    titleHi: 'शहर',
    defaultPlaceholder: 'City',
    defaultRequired: false,
    defaultColSpan: 1,
    isInput: true,
  },
  stateName: {
    key: 'stateName',
    titleEn: 'State Dropdown',
    titleHi: 'राज्य (State)',
    defaultPlaceholder: 'State',
    defaultRequired: true,
    defaultColSpan: 1,
    isInput: true,
  },
  pincode: {
    key: 'pincode',
    titleEn: '6-digit Pincode',
    titleHi: 'पिनकोड (6 अंक)',
    defaultPlaceholder: '6-digit Pincode *',
    defaultRequired: true,
    defaultColSpan: 1,
    isInput: true,
  },
  zoneCheckStatus: {
    key: 'zoneCheckStatus',
    titleEn: 'Delivery Zone & ETA Card',
    titleHi: 'डिलीवरी ज़ोन और ETA जानकारी',
    defaultPlaceholder: '',
    defaultRequired: false,
    defaultColSpan: 2,
    isInput: false,
  },
  saveAddressButton: {
    key: 'saveAddressButton',
    titleEn: 'Save Address for Next Time',
    titleHi: 'पता सेव करने का बटन',
    defaultPlaceholder: 'Save Address for Next Time',
    defaultRequired: false,
    defaultColSpan: 2,
    isInput: false,
  },
};

const DEFAULT_SECTION_ORDER: OrderPageSectionKey[] = [
  'freeShippingBar',
  'cartRewardBar',
  'cartItems',
  'couponBox',
  'loyaltyWallet',
  'b2bReferral',
  'deliveryAddress',
  'deliveryTimeSlot',
  'paymentModes',
  'orderSummary',
  'signInBanner',
];

const DEFAULT_ADDRESS_ORDER: OrderAddressFieldKey[] = [
  'gpsButton',
  'savedAddresses',
  'customerName',
  'customerPhone',
  'address',
  'area',
  'city',
  'stateName',
  'pincode',
  'zoneCheckStatus',
  'saveAddressButton',
];

export const ORDER_PAGE_STORAGE_KEY = 'vb_order_page_config_v1';

export function createDefaultOrderPageConfig(): OrderPageConfig {
  return {
    layout: 'centered_box',
    boxWidth: 'md',
    headerTitle: '',
    placeOrderLabel: '',
    whatsappOrderEnabled: true,
    whatsappOrderLabel: '',
    sections: DEFAULT_SECTION_ORDER.map((key) => ({
      key,
      enabled: true,
      label: ORDER_SECTION_META[key].defaultLabel,
    })),
    addressFields: DEFAULT_ADDRESS_ORDER.map((key) => {
      const meta = ORDER_ADDRESS_FIELD_META[key];
      return {
        key,
        enabled: true,
        required: meta.defaultRequired,
        label: meta.titleEn,
        placeholder: meta.defaultPlaceholder,
        colSpan: meta.defaultColSpan,
      };
    }),
  };
}

export function normalizeOrderPageConfig(raw?: Partial<OrderPageConfig> | null): OrderPageConfig {
  const defaults = createDefaultOrderPageConfig();
  if (!raw || typeof raw !== 'object') return defaults;

  const layout: OrderPageLayout = raw.layout === 'drawer' ? 'drawer' : 'centered_box';
  const boxWidth: OrderPageBoxWidth =
    raw.boxWidth === 'sm' || raw.boxWidth === 'lg' ? raw.boxWidth : 'md';

  // Sections: preserve valid order and append any missing keys at the end
  const seenSections = new Set<OrderPageSectionKey>();
  const sections: OrderPageSectionConfig[] = [];
  if (Array.isArray(raw.sections)) {
    for (const entry of raw.sections) {
      if (!entry || typeof entry !== 'object') continue;
      const key = entry.key as OrderPageSectionKey;
      if (!(key in ORDER_SECTION_META) || seenSections.has(key)) continue;
      seenSections.add(key);
      sections.push({
        key,
        enabled: entry.enabled !== false,
        label: String(entry.label ?? ORDER_SECTION_META[key].defaultLabel).trim().slice(0, 120),
      });
    }
  }
  for (const key of DEFAULT_SECTION_ORDER) {
    if (!seenSections.has(key)) {
      sections.push({
        key,
        enabled: true,
        label: ORDER_SECTION_META[key].defaultLabel,
      });
    }
  }

  // Address fields: preserve valid order and append any missing keys
  const seenFields = new Set<OrderAddressFieldKey>();
  const addressFields: OrderAddressFieldConfig[] = [];
  if (Array.isArray(raw.addressFields)) {
    for (const entry of raw.addressFields) {
      if (!entry || typeof entry !== 'object') continue;
      const key = entry.key as OrderAddressFieldKey;
      if (!(key in ORDER_ADDRESS_FIELD_META) || seenFields.has(key)) continue;
      seenFields.add(key);
      const meta = ORDER_ADDRESS_FIELD_META[key];
      addressFields.push({
        key,
        enabled: entry.enabled !== false,
        required: meta.isInput
          ? typeof entry.required === 'boolean'
            ? entry.required
            : meta.defaultRequired
          : false,
        label: String(entry.label ?? meta.titleEn).trim().slice(0, 80),
        placeholder: String(entry.placeholder ?? meta.defaultPlaceholder).trim().slice(0, 100),
        colSpan: entry.colSpan === 1 || entry.colSpan === 2 ? entry.colSpan : meta.defaultColSpan,
      });
    }
  }
  for (const key of DEFAULT_ADDRESS_ORDER) {
    if (!seenFields.has(key)) {
      const meta = ORDER_ADDRESS_FIELD_META[key];
      addressFields.push({
        key,
        enabled: true,
        required: meta.defaultRequired,
        label: meta.titleEn,
        placeholder: meta.defaultPlaceholder,
        colSpan: meta.defaultColSpan,
      });
    }
  }

  return {
    layout,
    boxWidth,
    headerTitle: String(raw.headerTitle || '').trim().slice(0, 80),
    placeOrderLabel: String(raw.placeOrderLabel || '').trim().slice(0, 60),
    whatsappOrderEnabled: raw.whatsappOrderEnabled !== false,
    whatsappOrderLabel: String(raw.whatsappOrderLabel || '').trim().slice(0, 60),
    sections,
    addressFields,
  };
}

export function loadOrderPageConfig(): OrderPageConfig {
  if (typeof window === 'undefined') return createDefaultOrderPageConfig();
  try {
    const raw = window.localStorage.getItem(ORDER_PAGE_STORAGE_KEY);
    if (!raw) return createDefaultOrderPageConfig();
    return normalizeOrderPageConfig(JSON.parse(raw) as Partial<OrderPageConfig>);
  } catch {
    return createDefaultOrderPageConfig();
  }
}

export function saveOrderPageConfigLocal(cfg: OrderPageConfig): OrderPageConfig {
  const clean = normalizeOrderPageConfig(cfg);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ORDER_PAGE_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

export function reorderArrayItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

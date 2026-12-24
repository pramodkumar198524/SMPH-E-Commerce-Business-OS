import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  ArrowUpDown,
  BellRing,
  Bike,
  BookmarkPlus,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Gift,
  Globe,
  Heart,
  ImagePlus,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  PackageCheck,
  Phone,
  Plus,
  QrCode,
  Receipt,
  RotateCcw,
  Scale,
  Share2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Tag,
  Trash2,
  Truck,
  Wallet,
  XCircle,
  X,
} from 'lucide-react';
import { HERO_BANNER_IMAGE, INDIAN_STATES } from '../data/starterData';
import {
  CartLine,
  Coupon,
  Customer,
  EmiPlan,
  GiftCard,
  GreetingCardItem,
  KhataEntry,
  Merchant,
  Order,
  OrderChannel,
  OrderItem,
  PaymentMethod,
  Product,
  ProductBundle,
  ProductQuestion,
  ProductReview,
  PublicStoreSettings,
  ReferralRecord,
  SavedAddress,
  ServiceAreaRuleType,
  ServiceBillingMode,
  ServiceBooking,
  ServiceOffering,
  ServicePaymentOption,
  SmartPopupItem,
  Subscription,
  SubscriptionFrequency,
  SubscriptionStatus,
  SupportTicket,
  SupportTicketCategory,
  WarrantyRecord,
  WholesaleTier,
  WishlistSavedItem,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  buildWhatsAppOrderText,
  calculateCartGst,
  checkDeliveryEligibility,
  DEFAULT_DELIVERY_TIME_SLOTS,
  estimateDeliveryDays,
  evaluatePaymentOptions,
  formatINR,
  getEffectiveUnitPrice,
  makeReferralCode,
} from '../utils/commerceCore';
import { STORE_COPY, useAppLang } from '../utils/i18n';
import { LanguageToggleButton } from './LanguageToggleButton';
import { StorefrontGreetingBannerStrip } from './StorefrontGreetingBannerStrip';
import { StorefrontCollectionsStrip } from './StorefrontCollectionsStrip';
import { normalizeHomeCollectionsConfig } from '../utils/homeCollections';
import { normalizeGreetingSliderConfig } from '../utils/greetingCards';
import { UpiCheckoutBox } from './UpiCheckoutBox';
import {
  formatUpiDeliveryNote,
  isUpiQrActive,
  isValidUtrNumber,
  normalizeUpiPaymentConfig,
} from '../utils/upiPayment';
import {
  buildServiceBookingWhatsAppText,
  calculateServiceBookingBreakdown,
  evaluateServiceArea,
  getServiceAllowedPaymentOptions,
  getServiceDisplayImage,
  resolveEffectiveServiceUpiConfig,
  resolveServiceDistanceKm,
  summarizeServiceAreaRules,
} from '../utils/servicePricing';
import { notifyError, notifySuccess, notifyWarning } from '../utils/feedbackToast';
import { PaymentReceiptModal } from './PaymentReceiptModal';
import { CustomerOrderSuccessModal } from './CustomerOrderSuccessModal';
import { AbandonedCartRecoveryPopup } from './AbandonedCartRecoveryPopup';
import { FloatingQuickActionBar } from './FloatingQuickActionBar';
import { normalizeOrderSuccessAutomationConfig } from '../utils/orderSuccessAutomation';
import { buildWhatsAppBillShareText } from '../utils/quickCommerceOps';
import {
  buildUnifiedItemFromBooking,
  buildUnifiedItemFromOrder,
  UnifiedPaymentItem,
} from '../utils/paymentVerification';
import { DirectBankCheckoutBox } from './DirectBankCheckoutBox';
import {
  formatBankTransferDeliveryNote,
  getActiveBankAccounts,
  isDirectBankActive,
  isValidBankTransferRef,
  maskBankAccountNumber,
  normalizeDirectBankConfig,
} from '../utils/directBankPayment';
import { StorefrontClosedModal } from './StorefrontClosedModal';
import { useStoreAvailability } from '../utils/storeAvailability';
import { SmartInterestPopup } from './SmartInterestPopup';
import { AnimatedAnnouncementBar } from './AnimatedAnnouncementBar';
import {
  normalizeOrderPageConfig,
  OrderAddressFieldKey,
  OrderPageSectionKey,
} from '../utils/orderPageFields';
import {
  clearSavedCheckoutProfile,
  loadLastOrderSnapshot,
  loadSavedCheckoutProfile,
  matchRepeatOrderProducts,
  saveCheckoutProfile,
  SavedCheckoutProfile,
  SavedLastOrderSnapshot,
  saveLastOrderSnapshot,
} from '../utils/repeatOrderStorage';
import { recordInterestDwell, recordInterestView } from '../utils/smartPopup';
import {
  computeWholesaleDiscount,
  loadWholesaleTiers,
  WHOLESALE_TIERS_EVENT,
} from '../utils/wholesaleTiers';
import {
  BrowserGeoPoint,
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
  captureBrowserLocation,
  isValidLatLng,
  lookupIndianPincode,
  normalizeIndianState,
  resolveOrderOrBookingLocation,
} from '../utils/locationHelpers';
import {
  AnimatedProductSearchBar,
  DEFAULT_PRICE_FILTER,
  getProductRating,
  ImageSearchState,
  matchesSearchFilters,
  matchProductsForSearch,
  PriceFilterState,
} from './AnimatedProductSearchBar';
import type { ManualBuyerPopupRequest } from './BuyerDeliveryModals';
import type { ExternalDeliveryOrderInput } from './ExternalWebsiteDeliveryModal';
import { FlashSaleStrip, isFlashSaleLive } from './FlashSaleStrip';
import { HeroBannerSlider } from './HeroBannerSlider';
import type { AndroidModalTab } from './AndroidAppPreview';
import type { SavedGstBranch } from './CustomerBranchesCard';
import { PageLoadingFallback } from './PageLoadingFallback';
import { ProductCompareBar } from './ProductCompareBar';
import { StorefrontInfoFooterSection } from './StorefrontInfoFooterSection';
import { CustomerOrderTimelineModal } from './CustomerOrderTimelineModal';
import { lazyWithRetry, prefetchSafely } from '../utils/lazyWithRetry';

const loadBuyerPassbookCard = () => import('./BuyerPassbookCard');
const loadBuyerReferralCard = () => import('./BuyerReferralCard');
const loadBuyerReorderListsCard = () => import('./BuyerReorderListsCard');
const loadBuyerSubscriptionsCard = () => import('./BuyerSubscriptionsCard');
const loadBuyerSupportTicketsCard = () => import('./BuyerSupportTicketsCard');
const loadCustomerBranchesCard = () => import('./CustomerBranchesCard');
const loadProductDetailModal = () => import('./ProductDetailModal');

const BuyerDeliveryModals = lazyWithRetry(() =>
  import('./BuyerDeliveryModals').then((m) => ({ default: m.BuyerDeliveryModals })),
);
const BuyerPassbookCard = lazyWithRetry(() =>
  loadBuyerPassbookCard().then((m) => ({ default: m.BuyerPassbookCard })),
);
const BuyerReferralCard = lazyWithRetry(() =>
  loadBuyerReferralCard().then((m) => ({ default: m.BuyerReferralCard })),
);
const BuyerReorderListsCard = lazyWithRetry(() =>
  loadBuyerReorderListsCard().then((m) => ({ default: m.BuyerReorderListsCard })),
);
const BuyerSubscriptionsCard = lazyWithRetry(() =>
  loadBuyerSubscriptionsCard().then((m) => ({ default: m.BuyerSubscriptionsCard })),
);
const BuyerSupportTicketsCard = lazyWithRetry(() =>
  loadBuyerSupportTicketsCard().then((m) => ({ default: m.BuyerSupportTicketsCard })),
);
const CustomerBranchesCard = lazyWithRetry(() =>
  loadCustomerBranchesCard().then((m) => ({ default: m.CustomerBranchesCard })),
);
const ExternalWebsiteDeliveryModal = lazyWithRetry(() =>
  import('./ExternalWebsiteDeliveryModal').then((m) => ({
    default: m.ExternalWebsiteDeliveryModal,
  })),
);
const BulkInquiryModal = lazyWithRetry(() =>
  import('./BulkInquiryModal').then((m) => ({ default: m.BulkInquiryModal })),
);
const LogoStudioModal = lazyWithRetry(() =>
  import('./LogoStudioModal').then((m) => ({ default: m.LogoStudioModal })),
);
const ProductDetailModal = lazyWithRetry(() =>
  loadProductDetailModal().then((m) => ({ default: m.ProductDetailModal })),
);
const WarrantyLookupModal = lazyWithRetry(() =>
  import('./WarrantyLookupModal').then((m) => ({ default: m.WarrantyLookupModal })),
);

function prefetchTrackSectionChunks() {
  prefetchSafely(loadBuyerPassbookCard);
  prefetchSafely(loadBuyerReorderListsCard);
  prefetchSafely(loadCustomerBranchesCard);
  prefetchSafely(loadBuyerSubscriptionsCard);
  prefetchSafely(loadBuyerReferralCard);
  prefetchSafely(loadBuyerSupportTicketsCard);
}
import { PromoCampaignBanner } from './PromoCampaignBanner';
import { ProductImage } from './ProductImage';
import {
  MobileOneClickInstallBar,
  PWAInstallButton,
  PWAShareButton,
} from './PWAInstallControls';
import { StoreBrandLogo } from './StoreBrandLogo';
import {
  evaluateCouponEligibility,
  isCouponExpired,
  summarizeCouponRules,
} from '../utils/couponRules';
import {
  BOGO_OFFERS_EVENT,
  BogoOffer,
  evaluateBestBogoOffer,
  loadBogoOffers,
  pickBestSingleDiscount,
} from '../utils/bogoOffers';
import {
  calculateDeliveryCharge,
  DELIVERY_RULES_EVENT,
  DeliveryChargeRules,
  loadDeliveryChargeRules,
} from '../utils/deliveryChargeRules';

export type StoreSection = 'shop' | 'services' | 'track';

export interface NavControlsState {
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  backLabel?: string;
  forwardLabel?: string;
}

interface StorefrontViewProps {
  user: User | null;
  isAdmin: boolean;
  partnerAccess?: Merchant | null;
  canSeeBusinessOs?: boolean;
  canOpenPosCrm?: boolean;
  canDeliverAnyWebsite?: boolean;
  settings: PublicStoreSettings;
  products: Product[];
  services: ServiceOffering[];
  coupons: Coupon[];
  orders: Order[];
  customers: Customer[];
  bookings: ServiceBooking[];
  productReviews?: ProductReview[];
  productQuestions?: ProductQuestion[];
  productBundles?: ProductBundle[];
  supportTickets?: SupportTicket[];
  subscriptions?: Subscription[];
  referrals?: ReferralRecord[];
  khataEntries?: KhataEntry[];
  emiPlans?: EmiPlan[];
  warrantyRecords?: WarrantyRecord[];
  giftCards?: GiftCard[];
  greetingCards?: GreetingCardItem[];
  smartPopups?: SmartPopupItem[];
  cart: CartLine[];
  onSubmitReview?: (payload: {
    productId: string;
    orderId: string;
    orderNumber: string;
    rating: number;
    title: string;
    comment: string;
  }) => Promise<boolean>;
  onJoinWaitlist?: (payload: {
    product: Product;
    customerName: string;
    customerPhone: string;
  }) => Promise<boolean>;
  onAskQuestion?: (payload: { product: Product; question: string }) => Promise<boolean>;
  onCreateTicket?: (payload: {
    orderId?: string;
    orderNumber?: string;
    category: SupportTicketCategory;
    subject: string;
    message: string;
  }) => Promise<boolean>;
  onCreateSubscription?: (payload: {
    product: Product;
    variantLabel?: string;
    unitPrice: number;
    qty: number;
    frequency: SubscriptionFrequency;
    startDate: string;
    address?: string;
    area?: string;
    city?: string;
    state?: string;
    pincode?: string;
    customerName?: string;
    customerPhone?: string;
  }) => Promise<boolean>;
  onUpdateSubscription?: (
    sub: Subscription,
    updates: { status?: SubscriptionStatus; frequency?: SubscriptionFrequency },
  ) => Promise<boolean>;
  onSyncSavedAddresses?: (addresses: SavedAddress[], gstin?: string, companyName?: string) => Promise<void>;
  onSyncWishlistItems?: (items: WishlistSavedItem[]) => Promise<void>;
  onAddToCart: (product: Product, variantLabel?: string, unitPriceOverride?: number) => void;
  onUpdateCartQty: (productId: string, delta: number, variantLabel?: string) => void;
  onClearCart: () => void;
  onPlaceOrder: (payload: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    address: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
    distanceKm: number;
    channel: OrderChannel;
    paymentMethod: PaymentMethod;
    couponCode?: string;
    discountTotal: number;
    shippingFee: number;
    items: OrderItem[];
    subtotal: number;
    gstTotal: number;
    grandTotal: number;
    amountPaid: number;
    balanceDue: number;
    dropLat?: number;
    dropLng?: number;
    dropFormattedAddress?: string;
    locationSource?: Order['locationSource'];
    deliveryNote?: string;
    deliveryTimeSlot?: string;
    loyaltyPointsRedeemed?: number;
    walletAmountUsed?: number;
    buyerGstin?: string;
    buyerCompanyName?: string;
    referralCodeUsed?: string;
    upiUtrNumber?: string;
    upiAutoAccept?: boolean;
    bankTransferRef?: string;
    bankTransferAccountLabel?: string;
    bankTransferAutoAccept?: boolean;
  }) => Promise<Order | null>;
  onRequestReturnOrder?: (
    order: Order,
    reason: string,
    note: string,
  ) => Promise<boolean>;
  onCancelOrder?: (order: Order, reason: string) => Promise<boolean>;
  onCreateExternalDeliveryOrder?: (
    payload: ExternalDeliveryOrderInput,
  ) => Promise<Order | null>;
  onSyncAbandonedCart: (details: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    pincode: string;
  }) => void;
  onBookService: (payload: {
    service: ServiceOffering;
    customerName: string;
    customerPhone: string;
    address: string;
    pincode: string;
    preferredDate: string;
    timeSlot: string;
    dropLat?: number;
    dropLng?: number;
    dropFormattedAddress?: string;
    locationSource?: ServiceBooking['locationSource'];
    billingMode?: ServiceBillingMode;
    distanceKm?: number;
    visitCharge?: number;
    timeHours?: number;
    timeCharge?: number;
    daysCount?: number;
    dayCharge?: number;
    baseServiceFee?: number;
    totalPrice?: number;
    paymentOption?: ServicePaymentOption;
    paidUpfrontAmount?: number;
    balanceDue?: number;
    upiUtr?: string;
    customerNote?: string;
    state?: string;
    city?: string;
    areaCharge?: number;
    matchedAreaLabel?: string;
    matchedAreaType?: ServiceAreaRuleType;
  }) => Promise<boolean>;
  liveTrackingConsent?: boolean;
  onToggleLiveTrackingConsent?: (enabled: boolean) => void;
  section?: StoreSection;
  onChangeSection?: (section: StoreSection) => void;
  activeOverlay?: string;
  onChangeOverlay?: (overlay: string, options?: { replace?: boolean }) => void;
  navControls?: NavControlsState;
  onOpenAdmin: () => void;
  onOpenPosCrm?: () => void;
  onOpenDeliveryApp?: () => void;
  onOpenAndroidApp: (tab?: AndroidModalTab) => void;
  onUpdateLogoSettings?: (
    patch: Pick<
      PublicStoreSettings,
      'storeLogoUrl' | 'storeLogoFit' | 'storeLogoShape' | 'storeLogoShowText'
    >,
  ) => Promise<void>;
  onSubmitBulkInquiry?: (payload: {
    customerName: string;
    customerPhone: string;
    companyName?: string;
    occasion: string;
    itemSummary: string;
    estimatedBudget: number;
    neededByDate: string;
    city?: string;
    note?: string;
  }) => Promise<boolean>;
  onRequestWarrantyClaim?: (record: WarrantyRecord, claimNote: string) => Promise<boolean>;
  onRedeemGiftCard?: (card: GiftCard, amountUsed: number) => Promise<void>;
  onSignIn: () => void;
  onSignOut?: () => void;
}

export function StorefrontView({
  user,
  isAdmin,
  partnerAccess,
  canSeeBusinessOs,
  canOpenPosCrm,
  canDeliverAnyWebsite,
  settings,
  products,
  services,
  coupons,
  orders,
  customers,
  bookings,
  productReviews = [],
  productQuestions = [],
  productBundles = [],
  supportTickets = [],
  subscriptions = [],
  referrals = [],
  khataEntries = [],
  emiPlans = [],
  warrantyRecords = [],
  giftCards = [],
  greetingCards = [],
  smartPopups = [],
  cart,
  onSubmitReview,
  onJoinWaitlist,
  onAskQuestion,
  onCreateTicket,
  onCreateSubscription,
  onUpdateSubscription,
  onSyncSavedAddresses,
  onSyncWishlistItems,
  onAddToCart,
  onUpdateCartQty,
  onClearCart,
  onPlaceOrder,
  onRequestReturnOrder,
  onCancelOrder,
  onCreateExternalDeliveryOrder,
  onSyncAbandonedCart,
  onBookService,
  liveTrackingConsent = true,
  onToggleLiveTrackingConsent,
  section: controlledSection,
  onChangeSection,
  activeOverlay = '',
  onChangeOverlay,
  navControls: _navControls,
  onOpenAdmin,
  onOpenPosCrm,
  onOpenDeliveryApp,
  onOpenAndroidApp,
  onUpdateLogoSettings,
  onSubmitBulkInquiry,
  onRequestWarrantyClaim,
  onRedeemGiftCard,
  onSignIn,
  onSignOut,
}: StorefrontViewProps) {
  const allowBusinessOs = Boolean(canSeeBusinessOs ?? isAdmin);
  const allowPosCrm = Boolean(canOpenPosCrm ?? isAdmin);
  const allowDeliverAnyWebsite = Boolean(canDeliverAnyWebsite ?? isAdmin);
  const hasFooterWorkspaceControls = allowDeliverAnyWebsite || allowPosCrm || allowBusinessOs;
  const [internalSection, setInternalSection] = useState<StoreSection>('shop');
  const section = controlledSection ?? internalSection;
  const setSection = (nextSection: StoreSection) => {
    if (onChangeSection) {
      onChangeSection(nextSection);
    } else {
      setInternalSection(nextSection);
    }
  };
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [priceFilter, setPriceFilter] = useState<PriceFilterState>(DEFAULT_PRICE_FILTER);
  const [minRating, setMinRating] = useState<number>(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [imageSearch, setImageSearch] = useState<ImageSearchState | null>(null);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'rating_desc' | 'discount_desc'>('featured');
  const [showWishlistOnly, _setShowWishlistOnly] = useState(false);
  const [detailProduct, _setDetailProduct] = useState<Product | null>(null);
  const [bulkModalOpen, _setBulkModalOpen] = useState(false);
  const [warrantyModalOpen, _setWarrantyModalOpen] = useState(false);
  const [giftCodeInput, setGiftCodeInput] = useState('');
  const [appliedGiftCard, setAppliedGiftCard] = useState<GiftCard | null>(null);
  const [giftCardError, setGiftCardError] = useState('');
  const [wholesaleTiers, setWholesaleTiers] = useState<WholesaleTier[]>(() => loadWholesaleTiers());
  useEffect(() => {
    const sync = () => setWholesaleTiers(loadWholesaleTiers());
    window.addEventListener(WHOLESALE_TIERS_EVENT, sync);
    return () => window.removeEventListener(WHOLESALE_TIERS_EVENT, sync);
  }, []);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const toggleCompare = (productId: string) => {
    setCompareIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : prev.length >= 3
          ? [...prev.slice(1), productId]
          : [...prev, productId],
    );
  };
  const [reorderNotice, setReorderNotice] = useState('');
  const [returnFormOrderId, setReturnFormOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('Damaged item');
  const [returnNote, setReturnNote] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<
    {
      id: string;
      label: string;
      customerName: string;
      customerPhone: string;
      address: string;
      area: string;
      city: string;
      state: string;
      pincode: string;
    }[]
  >(() => {
    try {
      const raw = window.localStorage.getItem('vyaparbazaar_saved_addresses_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      return [];
    }
  });
  const [addressLabel, setAddressLabel] = useState('Home');
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('vyaparbazaar_wishlist_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [wishlistMeta, setWishlistMeta] = useState<Record<string, WishlistSavedItem>>(() => {
    try {
      const raw = window.localStorage.getItem('vyaparbazaar_wishlist_meta_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, WishlistSavedItem>) : {};
    } catch {
      return {};
    }
  });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('vyaparbazaar_recently_viewed_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string').slice(0, 8) : [];
    } catch {
      return [];
    }
  });
  const [gridCols, setGridCols] = useState<3 | 4 | 5>(5);
  const [bagOpen, _setBagOpen] = useState(false);
  const [addedPopupProduct, setAddedPopupProduct] = useState<Product | null>(null);
  const [externalDeliveryOpen, _setExternalDeliveryOpen] = useState(false);
  const [logoStudioOpen, _setLogoStudioOpen] = useState(false);
  const [lang, setLang] = useAppLang();
  const storeStatus = useStoreAvailability(settings.storeAvailability);
  const orderPageCfg = useMemo(
    () => normalizeOrderPageConfig(settings.orderPageConfig),
    [settings.orderPageConfig],
  );
  const orderSectionEnabled = useCallback(
    (key: OrderPageSectionKey) =>
      orderPageCfg.sections.find((s) => s.key === key)?.enabled !== false,
    [orderPageCfg.sections],
  );
  const orderAddrFieldMap = useMemo(() => {
    const map = {} as Record<OrderAddressFieldKey, (typeof orderPageCfg.addressFields)[number]>;
    for (const f of orderPageCfg.addressFields) map[f.key] = f;
    return map;
  }, [orderPageCfg.addressFields]);
  const [closedPopup, setClosedPopup] = useState<{ open: boolean; context: 'order' | 'service' }>({
    open: false,
    context: 'order',
  });
  const [interestVersion, setInterestVersion] = useState(0);
  const [cardVariants, setCardVariants] = useState<Record<string, string>>({});
  const deliveryTimeSlots = useMemo(
    () =>
      settings.deliveryTimeSlots && settings.deliveryTimeSlots.length > 0
        ? settings.deliveryTimeSlots
        : DEFAULT_DELIVERY_TIME_SLOTS,
    [settings.deliveryTimeSlots],
  );
  const [deliveryTimeSlot, setDeliveryTimeSlot] = useState<string>('');
  const effectiveDeliveryTimeSlot = deliveryTimeSlots.includes(deliveryTimeSlot)
    ? deliveryTimeSlot
    : deliveryTimeSlots[0] || '';
  const t = STORE_COPY[lang];

  useEffect(() => {
    if (!user) return;
    const match = customers.find((c) => c.ownerUid === user.uid);
    if (!match?.wishlistItems || match.wishlistItems.length === 0) return;
    setWishlistIds((prev) => {
      const merged = Array.from(new Set([...match.wishlistItems!.map((i) => i.productId), ...prev])).slice(0, 50);
      try {
        window.localStorage.setItem('vyaparbazaar_wishlist_v1', JSON.stringify(merged));
      } catch {
        // ignore storage errors
      }
      return merged;
    });
    setWishlistMeta((prev) => {
      const next = { ...prev };
      match.wishlistItems!.forEach((item) => {
        if (!next[item.productId]) {
          next[item.productId] = item;
        }
      });
      try {
        window.localStorage.setItem('vyaparbazaar_wishlist_meta_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [user, customers]);

  const toggleWishlist = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    const removing = wishlistIds.includes(productId);
    const nextIds = removing
      ? wishlistIds.filter((id) => id !== productId)
      : [productId, ...wishlistIds].slice(0, 50);
    const nextMeta: Record<string, WishlistSavedItem> = { ...wishlistMeta };
    if (removing) {
      delete nextMeta[productId];
    } else if (prod) {
      nextMeta[productId] = {
        productId,
        savedPrice: Number(prod.price || 0),
        savedStock: Number(prod.stock || 0),
        savedAtIso: new Date().toISOString(),
      };
    }
    setWishlistIds(nextIds);
    setWishlistMeta(nextMeta);
    try {
      window.localStorage.setItem('vyaparbazaar_wishlist_v1', JSON.stringify(nextIds));
      window.localStorage.setItem('vyaparbazaar_wishlist_meta_v1', JSON.stringify(nextMeta));
    } catch {
      // Ignore storage errors
    }
    if (user && onSyncWishlistItems) {
      const syncedList = nextIds
        .map((id) => nextMeta[id])
        .filter((item): item is WishlistSavedItem => Boolean(item))
        .slice(0, 50);
      void onSyncWishlistItems(syncedList);
    }
  };

  const openProductDetail = (product: Product) => {
    setDetailProduct(product);
    recordInterestView('product', product.id);
    setInterestVersion((v) => v + 1);
    setRecentlyViewedIds((prev) => {
      const next = [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8);
      try {
        window.localStorage.setItem('vyaparbazaar_recently_viewed_v1', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!detailProduct?.id) return;
    const pid = detailProduct.id;
    const id = window.setInterval(() => {
      recordInterestDwell('product', pid, 10);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [detailProduct?.id]);

  // Deep-link support: clicking a shared greeting card image or WhatsApp link
  // (?product=<id> or ?service=<id>) opens the exact product or services tab.
  const deepLinkHandledRef = useRef<boolean>(false);
  useEffect(() => {
    if (deepLinkHandledRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const productParam = params.get('product');
    const serviceParam = params.get('service');
    if (productParam) {
      const target = products.find((p) => p.id === productParam);
      if (target) {
        deepLinkHandledRef.current = true;
        setSection('shop');
        openProductDetail(target);
        params.delete('product');
        const nextSearch = params.toString();
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`,
        );
      }
      return;
    }
    if (serviceParam) {
      deepLinkHandledRef.current = true;
      setSection('services');
      params.delete('service');
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`,
      );
    }
  }, [products]);

  const handleBuyNow = (
    product: Product,
    qty?: number,
    variantLabel?: string,
    unitPriceOverride?: number,
  ) => {
    if (product.stock <= 0) return;
    const chosenVariant =
      variantLabel || cardVariants[product.id] || product.variants?.[0]?.label || undefined;
    const resolvedPrice =
      typeof unitPriceOverride === 'number'
        ? unitPriceOverride
        : getEffectiveUnitPrice(product, qty || 1, chosenVariant).unitPrice;
    if (typeof qty === 'number' && qty > 0) {
      const capped = Math.min(qty, product.stock);
      for (let i = 0; i < capped; i += 1) {
        onAddToCart(product, chosenVariant, resolvedPrice);
      }
    } else {
      const alreadyInCart = cart.some(
        (item) =>
          item.product.id === product.id &&
          (item.variantLabel || undefined) === chosenVariant,
      );
      if (!alreadyInCart) {
        onAddToCart(product, chosenVariant, resolvedPrice);
      }
    }
    _setDetailProduct(null);
    setAddedPopupProduct(null);
    if (onChangeOverlay) {
      _setBagOpen(true);
      onChangeOverlay('bag', { replace: true });
    } else {
      _setBagOpen(true);
    }
  };

  const handleReorderOrder = (order: Order) => {
    let addedCount = 0;
    const skippedNames: string[] = [];

    order.items.forEach((item) => {
      const match = publishedProducts.find((p) => p.id === item.productId || p.sku === item.sku);
      if (!match || match.stock <= 0) {
        skippedNames.push(item.name);
        return;
      }
      const qtyToAdd = Math.max(1, Math.min(item.qty, match.stock));
      for (let i = 0; i < qtyToAdd; i += 1) {
        onAddToCart(match);
      }
      addedCount += qtyToAdd;
    });

    if (addedCount === 0) {
      setReorderNotice(`Items from ${order.orderNumber} are currently out of stock or unavailable.`);
      return;
    }

    if (skippedNames.length > 0) {
      setReorderNotice(
        `Added ${addedCount} available ${addedCount === 1 ? 'item' : 'items'} from ${order.orderNumber}. Unavailable: ${skippedNames.join(', ')}.`,
      );
    } else {
      setReorderNotice(`Added ${addedCount} ${addedCount === 1 ? 'item' : 'items'} from ${order.orderNumber} to your bag.`);
    }
    setConfirmedOrder(null);
    setBagOpen(true);
  };

  useEffect(() => {
    if (!addedPopupProduct) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddedPopupProduct(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addedPopupProduct]);

  // Quick pincode checker in hero
  const [quickPin, setQuickPin] = useState('110020');
  const [quickState, setQuickState] = useState(settings.storeState || 'Delhi');

  // Checkout state
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState(settings.storeCity || 'New Delhi');
  const [stateName, setStateName] = useState(settings.storeState || 'Delhi');
  const [pincode, setPincode] = useState('110020');
  const [pinLookupStatus, setPinLookupStatus] = useState<
    'idle' | 'loading' | 'found' | 'not_found'
  >('idle');
  const [pinLookupLabel, setPinLookupLabel] = useState('');
  const [pinAreas, setPinAreas] = useState<string[]>([]);
  const userEditedPinRef = useRef(false);
  const lastAutoFilledAreaRef = useRef('');
  const quickPinEditedRef = useRef(false);
  const [savedProfile, setSavedProfile] = useState<SavedCheckoutProfile | null>(() =>
    loadSavedCheckoutProfile(),
  );
  const [lastOrderSnap, setLastOrderSnap] = useState<SavedLastOrderSnapshot | null>(() =>
    loadLastOrderSnapshot(),
  );
  const [repeatMsg, setRepeatMsg] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [upiUtrNumber, setUpiUtrNumber] = useState('');
  const [upiPaymentConfirmed, setUpiPaymentConfirmed] = useState(false);
  const [onlineSubMethod, setOnlineSubMethod] = useState<'upi' | 'bank'>('bank');
  const [selectedBankAccountId, setSelectedBankAccountId] = useState('');
  const [bankTransferRef, setBankTransferRef] = useState('');
  const [bankPaymentConfirmed, setBankPaymentConfirmed] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [loyaltyPtsToRedeem, setLoyaltyPtsToRedeem] = useState<string>('');
  const [useWallet, setUseWallet] = useState(true);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [bogoOffers, setBogoOffers] = useState<BogoOffer[]>(() => loadBogoOffers());
  const [deliveryRules, setDeliveryRules] = useState<DeliveryChargeRules>(() =>
    loadDeliveryChargeRules(),
  );
  const [businessGstin, setBusinessGstin] = useState('');
  const [businessCompanyName, setBusinessCompanyName] = useState('');
  const [showB2bInvoice, setShowB2bInvoice] = useState(false);
  const [referralCodeInput, setReferralCodeInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [checkoutBrowserPoint, setCheckoutBrowserPoint] = useState<BrowserGeoPoint | null>(null);
  const [detectingCheckoutGps, setDetectingCheckoutGps] = useState(false);

  // Service booking state
  const [selectedService, _setSelectedService] = useState<ServiceOffering | null>(null);
  const activeServices = useMemo(
    () => services.filter((s) => s.isActive),
    [services],
  );

  useEffect(() => {
    if (!selectedService?.id) return;
    recordInterestView('service', selectedService.id);
    setInterestVersion((v) => v + 1);
  }, [selectedService?.id]);

  const lastDetailProductRef = useRef<Product | null>(null);
  const lastSelectedServiceRef = useRef<ServiceOffering | null>(null);

  // Sync storefront overlays with browser/device Back & Forward buttons
  useEffect(() => {
    if (!onChangeOverlay) return;
    _setBagOpen(activeOverlay === 'bag');
    _setShowWishlistOnly(activeOverlay === 'wishlist');
    _setBulkModalOpen(activeOverlay === 'bulk');
    _setWarrantyModalOpen(activeOverlay === 'warranty');
    _setLogoStudioOpen(activeOverlay === 'logo_studio');
    _setExternalDeliveryOpen(activeOverlay === 'external_delivery');

    if (activeOverlay.startsWith('product:')) {
      const targetId = activeOverlay.slice('product:'.length);
      const found =
        products.find((p) => p.id === targetId) ||
        (lastDetailProductRef.current?.id === targetId ? lastDetailProductRef.current : null);
      _setDetailProduct(found);
    } else {
      _setDetailProduct(null);
    }

    if (activeOverlay.startsWith('service:')) {
      const targetId = activeOverlay.slice('service:'.length);
      const found =
        services.find((s) => s.id === targetId) ||
        (lastSelectedServiceRef.current?.id === targetId ? lastSelectedServiceRef.current : null);
      _setSelectedService(found);
    } else {
      _setSelectedService(null);
    }
  }, [activeOverlay, products, services, onChangeOverlay]);

  const setBagOpen = useCallback(
    (open: boolean) => {
      _setBagOpen(open);
      onChangeOverlay?.(open ? 'bag' : '');
    },
    [onChangeOverlay],
  );
  const setDetailProduct = useCallback(
    (product: Product | null) => {
      if (product) lastDetailProductRef.current = product;
      _setDetailProduct(product);
      onChangeOverlay?.(product ? `product:${product.id}` : '');
    },
    [onChangeOverlay],
  );
  const showWishlistOnlyRef = useRef(showWishlistOnly);
  showWishlistOnlyRef.current = showWishlistOnly;

  const setShowWishlistOnly = useCallback(
    (val: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof val === 'function' ? val(showWishlistOnlyRef.current) : val;
      showWishlistOnlyRef.current = next;
      _setShowWishlistOnly(next);
      onChangeOverlay?.(next ? 'wishlist' : '');
    },
    [onChangeOverlay],
  );
  const setBulkModalOpen = useCallback(
    (open: boolean) => {
      _setBulkModalOpen(open);
      onChangeOverlay?.(open ? 'bulk' : '');
    },
    [onChangeOverlay],
  );
  const setWarrantyModalOpen = useCallback(
    (open: boolean) => {
      _setWarrantyModalOpen(open);
      onChangeOverlay?.(open ? 'warranty' : '');
    },
    [onChangeOverlay],
  );
  const setLogoStudioOpen = useCallback(
    (open: boolean) => {
      _setLogoStudioOpen(open);
      onChangeOverlay?.(open ? 'logo_studio' : '');
    },
    [onChangeOverlay],
  );
  const setExternalDeliveryOpen = useCallback(
    (open: boolean) => {
      _setExternalDeliveryOpen(open);
      onChangeOverlay?.(open ? 'external_delivery' : '');
    },
    [onChangeOverlay],
  );
  const setSelectedService = useCallback(
    (srv: ServiceOffering | null) => {
      if (srv) lastSelectedServiceRef.current = srv;
      _setSelectedService(srv);
      onChangeOverlay?.(srv ? `service:${srv.id}` : '');
    },
    [onChangeOverlay],
  );
  const [srvName, setSrvName] = useState(user?.displayName || '');
  const [srvPhone, setSrvPhone] = useState('');
  const [srvAddress, setSrvAddress] = useState('');
  const [srvPincode, setSrvPincode] = useState('110020');
  const [srvState, setSrvState] = useState(settings.storeState || 'Delhi');
  const [srvCity, setSrvCity] = useState(settings.storeCity || '');
  const [srvDate, setSrvDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [srvSlot, setSrvSlot] = useState('10:00 AM - 12:00 PM');
  const [srvMessage, setSrvMessage] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [srvBrowserPoint, setSrvBrowserPoint] = useState<BrowserGeoPoint | null>(null);
  const [detectingSrvGps, setDetectingSrvGps] = useState(false);
  const [srvBillingMode, setSrvBillingMode] = useState<ServiceBillingMode>('standard');
  const [srvManualDistanceKm, setSrvManualDistanceKm] = useState('');
  const [srvTimeHours, setSrvTimeHours] = useState(1);
  const [srvDaysCount, setSrvDaysCount] = useState(1);
  const [srvPaymentOption, setSrvPaymentOption] = useState<ServicePaymentOption>('cod');
  const [srvUpiUtr, setSrvUpiUtr] = useState('');
  const [srvUpiConfirmed, setSrvUpiConfirmed] = useState(false);
  const [srvCustomerNote, setSrvCustomerNote] = useState('');
  const [orderUpiModalOpen, setOrderUpiModalOpen] = useState(false);
  const [srvUpiModalOpen, setSrvUpiModalOpen] = useState(false);
  const [receiptModalItem, setReceiptModalItem] = useState<UnifiedPaymentItem | null>(null);
  const [areaCheckPincode, setAreaCheckPincode] = useState('');
  const [areaCheckState, setAreaCheckState] = useState('');
  const [areaCheckCity, setAreaCheckCity] = useState('');
  const [areaCheckShowExtra, setAreaCheckShowExtra] = useState(false);
  const [lastBookedPreview, setLastBookedPreview] = useState<ServiceBooking | null>(null);

  const srvAutoDistanceKm = useMemo(() => {
    if (!selectedService) return 0;
    const manual = Number(srvManualDistanceKm);
    return resolveServiceDistanceKm({
      storeLat: settings.storeLat,
      storeLng: settings.storeLng,
      storePincode: settings.storePincode,
      dropLat: srvBrowserPoint?.lat,
      dropLng: srvBrowserPoint?.lng,
      dropPincode: srvPincode,
      manualDistanceKm: Number.isFinite(manual) && manual > 0 ? manual : undefined,
    });
  }, [selectedService, settings.storeLat, settings.storeLng, settings.storePincode, srvBrowserPoint, srvPincode, srvManualDistanceKm]);

  const srvBreakdown = useMemo(() => {
    if (!selectedService) return null;
    return calculateServiceBookingBreakdown({
      service: selectedService,
      billingMode: srvBillingMode,
      distanceKm: srvAutoDistanceKm,
      timeHours: srvTimeHours,
      daysCount: srvDaysCount,
      pincode: srvPincode,
      state: srvState,
      city: srvCity,
    });
  }, [selectedService, srvBillingMode, srvAutoDistanceKm, srvTimeHours, srvDaysCount, srvPincode, srvState, srvCity]);

  const srvUpiConfig = useMemo(() => {
    if (!selectedService) return null;
    return resolveEffectiveServiceUpiConfig(
      selectedService,
      settings.upiPaymentConfig,
      settings.storeName,
    );
  }, [selectedService, settings.upiPaymentConfig, settings.storeName]);

  const srvAllowedPayments = useMemo(() => {
    if (!selectedService || !srvBreakdown) return ['cod'] as ServicePaymentOption[];
    const zoneAllowsCod = srvBreakdown.areaEvaluation.allowCod;
    return getServiceAllowedPaymentOptions(
      {
        ...selectedService,
        allowCodPayment: selectedService.allowCodPayment !== false && zoneAllowsCod,
      },
      Boolean(srvUpiConfig),
      srvBreakdown.hasVisitCharge && srvBreakdown.visitPayableNow > 0,
    );
  }, [selectedService, srvBreakdown, srvUpiConfig]);

  useEffect(() => {
    if (!selectedService) return;
    setSrvBillingMode('standard');
    setSrvManualDistanceKm('');
    setSrvTimeHours(Math.max(1, Math.round((selectedService.durationMins || 60) / 60)));
    setSrvDaysCount(1);
    setSrvUpiUtr('');
    setSrvUpiConfirmed(false);
    setSrvCustomerNote('');
    if (!srvState && settings.storeState) setSrvState(settings.storeState);
    if (!srvCity && settings.storeCity) setSrvCity(settings.storeCity);
  }, [selectedService?.id]);

  useEffect(() => {
    if (!srvAllowedPayments.includes(srvPaymentOption)) {
      setSrvPaymentOption(srvAllowedPayments[0] || 'cod');
    }
  }, [srvAllowedPayments, srvPaymentOption]);

  // Lock page scroll & allow Escape key to close the Service Booking popup modal
  useEffect(() => {
    if (!selectedService) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedService(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedService, setSelectedService]);

  // Track order filter & manual buyer modal trigger
  const [trackQuery, setTrackQuery] = useState('');
  const [manualBuyerModal, setManualBuyerModal] = useState<ManualBuyerPopupRequest | null>(null);
  const [timelineOrderId, setTimelineOrderId] = useState<string | null>(null);
  const [successModalOrder, setSuccessModalOrder] = useState<Order | null>(null);
  const [recoveryPopupOpen, setRecoveryPopupOpen] = useState(false);
  const recoveryShownRef = useRef(false);

  const handleCloseBag = useCallback(() => {
    setBagOpen(false);
    if (
      !confirmedOrder &&
      cart.length > 0 &&
      !recoveryShownRef.current
    ) {
      recoveryShownRef.current = true;
      window.setTimeout(() => {
        setRecoveryPopupOpen(true);
      }, 280);
    }
  }, [confirmedOrder, cart.length, setBagOpen]);

  // Support order tracking deep-links (?trackOrder=... or #track=...) and live popup jump events
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applyTrackFromLocation = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const queryOrder = params.get('trackOrder');
        const hashMatch = window.location.hash.match(/track=([^&]+)/i);
        const raw = queryOrder || (hashMatch ? decodeURIComponent(hashMatch[1]) : '');
        if (raw && raw.trim()) {
          setBagOpen(false);
          setTrackQuery(raw.trim());
          setSection('track');
        }
      } catch {
        // ignore malformed query strings
      }
    };
    applyTrackFromLocation();
    const handleCustomTrack = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (typeof detail === 'string' && detail.trim()) {
        setBagOpen(false);
        setTrackQuery(detail.trim());
        setSection('track');
      }
    };
    window.addEventListener('vyapar:track-order', handleCustomTrack);
    window.addEventListener('hashchange', applyTrackFromLocation);
    return () => {
      window.removeEventListener('vyapar:track-order', handleCustomTrack);
      window.removeEventListener('hashchange', applyTrackFromLocation);
    };
  }, [setSection]);

  // Automatically fetch exact browser GPS shortly after checkout bag opens so drawer opens instantaneously
  useEffect(() => {
    if (!bagOpen || checkoutBrowserPoint) return;
    let active = true;
    const deferTimer = window.setTimeout(() => {
      if (!active) return;
      setDetectingCheckoutGps(true);
      captureBrowserLocation(6500)
        .then((pt) => {
          if (active && pt) setCheckoutBrowserPoint(pt);
        })
        .finally(() => {
          if (active) setDetectingCheckoutGps(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(deferTimer);
    };
  }, [bagOpen, checkoutBrowserPoint]);

  // Warm secondary ProductDetail & Track Orders chunks while the user browses so taps feel instant
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const warm = () => {
      prefetchSafely(loadProductDetailModal);
      prefetchTrackSectionChunks();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 1800);
    return () => window.clearTimeout(timer);
  }, []);

  // Automatically fetch exact browser GPS when service booking modal opens
  useEffect(() => {
    if (!selectedService || srvBrowserPoint) return;
    let active = true;
    setDetectingSrvGps(true);
    captureBrowserLocation(6500)
      .then((pt) => {
        if (active && pt) setSrvBrowserPoint(pt);
      })
      .finally(() => {
        if (active) setDetectingSrvGps(false);
      });
    return () => {
      active = false;
    };
  }, [selectedService, srvBrowserPoint]);

  const publishedProducts = useMemo(
    () => products.filter((p) => p.isPublished),
    [products],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    publishedProducts.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [publishedProducts]);

  const productRatingsMap = useMemo(() => {
    const totals: Record<string, { sum: number; count: number }> = {};
    productReviews.forEach((r) => {
      if (!r.productId || r.rating < 1 || r.rating > 5) return;
      const prev = totals[r.productId] || { sum: 0, count: 0 };
      totals[r.productId] = { sum: prev.sum + r.rating, count: prev.count + 1 };
    });
    orders.forEach((o) => {
      if (
        o.status === 'delivered' &&
        typeof o.customerRating === 'number' &&
        o.customerRating >= 1 &&
        o.customerRating <= 5
      ) {
        o.items.forEach((item) => {
          if (!item.productId) return;
          const prev = totals[item.productId] || { sum: 0, count: 0 };
          totals[item.productId] = {
            sum: prev.sum + o.customerRating!,
            count: prev.count + 1,
          };
        });
      }
    });
    const map: Record<string, number> = {};
    Object.entries(totals).forEach(([productId, { sum, count }]) => {
      if (count > 0) {
        map[productId] = Number((sum / count).toFixed(1));
      }
    });
    return map;
  }, [orders, productReviews]);

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => publishedProducts.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 6),
    [recentlyViewedIds, publishedProducts],
  );

  const wishlistAlerts = useMemo(() => {
    const alerts: {
      product: Product;
      priceDrop: number;
      backInStock: boolean;
      savedPrice: number;
    }[] = [];
    for (const id of wishlistIds) {
      const prod = products.find((p) => p.id === id);
      const meta = wishlistMeta[id];
      if (!prod || !meta) continue;
      const priceDrop =
        meta.savedPrice > 0 && prod.price < meta.savedPrice
          ? Number((meta.savedPrice - prod.price).toFixed(2))
          : 0;
      const backInStock = meta.savedStock <= 0 && prod.stock > 0;
      if (priceDrop > 0 || backInStock) {
        alerts.push({ product: prod, priceDrop, backInStock, savedPrice: meta.savedPrice });
      }
    }
    return alerts;
  }, [wishlistIds, wishlistMeta, products]);

  const wishlistAlertMap = useMemo(() => {
    const map = new Map<string, { priceDrop: number; backInStock: boolean; savedPrice: number }>();
    wishlistAlerts.forEach((a) =>
      map.set(a.product.id, {
        priceDrop: a.priceDrop,
        backInStock: a.backInStock,
        savedPrice: a.savedPrice,
      }),
    );
    return map;
  }, [wishlistAlerts]);

  const filteredProducts = useMemo(() => {
    const wishlistSet = new Set(wishlistIds);
    const filterPool = publishedProducts.filter((p) => {
      if (showWishlistOnly && !wishlistSet.has(p.id)) return false;
      return matchesSearchFilters(
        p,
        { selectedCategory, priceFilter, minRating },
        productRatingsMap,
      );
    });

    const searched =
      !searchTerm.trim() && !imageSearch
        ? filterPool
        : matchProductsForSearch(filterPool, searchTerm, imageSearch).map((m) => m.product);

    if (sortBy === 'featured') return searched;

    const sorted = [...searched];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'rating_desc') {
      sorted.sort(
        (a, b) =>
          getProductRating(b, productRatingsMap) -
          getProductRating(a, productRatingsMap),
      );
    } else if (sortBy === 'discount_desc') {
      sorted.sort((a, b) => {
        const discA = a.mrp > a.price ? (a.mrp - a.price) / a.mrp : 0;
        const discB = b.mrp > b.price ? (b.mrp - b.price) / b.mrp : 0;
        return discB - discA;
      });
    }
    return sorted;
  }, [
    publishedProducts,
    selectedCategory,
    priceFilter,
    minRating,
    productRatingsMap,
    searchTerm,
    imageSearch,
    showWishlistOnly,
    wishlistIds,
    sortBy,
  ]);

  const cartCount = useMemo(() => cart.reduce((acc, l) => acc + l.qty, 0), [cart]);
  const prevCartCountRef = useRef(cartCount);
  const [cartBadgeBounceKey, setCartBadgeBounceKey] = useState(0);
  useEffect(() => {
    if (cartCount > prevCartCountRef.current) {
      setCartBadgeBounceKey((k) => k + 1);
    }
    prevCartCountRef.current = cartCount;
  }, [cartCount]);
  const cartGross = useMemo(
    () =>
      cart.reduce(
        (acc, l) => acc + getEffectiveUnitPrice(l.product, l.qty, l.variantLabel).unitPrice * l.qty,
        0,
      ),
    [cart],
  );

  const discountTotal = useMemo(() => {
    if (!appliedCoupon) return 0;
    const cleanPhone = customerPhone.replace(/\D/g, '').slice(-10);
    const cleanEmail = (customerEmail || user?.email || '').trim().toLowerCase();
    const buyerCustomer =
      (user && customers.find((c) => c.ownerUid && c.ownerUid === user.uid)) ||
      (cleanPhone.length === 10
        ? customers.find((c) => c.phone.replace(/\D/g, '').slice(-10) === cleanPhone)
        : undefined) ||
      (cleanEmail
        ? customers.find((c) => c.email && c.email.trim().toLowerCase() === cleanEmail)
        : undefined) ||
      null;
    const zone = checkDeliveryEligibility(settings, pincode, stateName, cartGross);
    const result = evaluateCouponEligibility(appliedCoupon, {
      cart,
      pincode,
      stateName,
      distanceKm: zone.distanceKm,
      userUid: user?.uid || null,
      customerPhone,
      matchedCustomer: buyerCustomer,
      allOrders: orders,
    });
    return result.valid ? result.discountAmount : 0;
  }, [
    appliedCoupon,
    cart,
    cartGross,
    settings,
    pincode,
    stateName,
    user,
    customers,
    customerPhone,
    customerEmail,
    orders,
  ]);

  const wholesaleMatch = useMemo(
    () => computeWholesaleDiscount(cartGross, cartCount, wholesaleTiers, 'auto'),
    [cartGross, cartCount, wholesaleTiers],
  );
  const bogoEval = useMemo(
    () =>
      evaluateBestBogoOffer(
        bogoOffers,
        cart.map((c) => ({
          product: c.product,
          qty: c.qty,
          unitPrice: getEffectiveUnitPrice(c.product, c.qty, c.variantLabel).unitPrice,
        })),
        products,
      ),
    [bogoOffers, cart, products],
  );
  const bestOffer = useMemo(
    () =>
      pickBestSingleDiscount({
        couponDiscount: discountTotal,
        couponLabel: appliedCoupon ? `Coupon ${appliedCoupon.code}` : 'Coupon',
        wholesaleDiscount: wholesaleMatch.discountAmount,
        wholesaleLabel: wholesaleMatch.tier
          ? `Wholesale (${wholesaleMatch.tier.name})`
          : 'Wholesale Slab',
        bogoDiscount: bogoEval.discountAmount,
        bogoLabel: bogoEval.offer
          ? `${bogoEval.offer.title} (${bogoEval.giftLabel})`
          : 'Buy X Get Y / Gift',
      }),
    [discountTotal, appliedCoupon, wholesaleMatch, bogoEval],
  );
  const effectiveDiscountTotal = useMemo(
    () => Math.min(cartGross, Math.round(bestOffer.amount * 100) / 100),
    [cartGross, bestOffer.amount],
  );

  useEffect(() => {
    const syncBogo = () => setBogoOffers(loadBogoOffers());
    const syncDeliveryRules = () => setDeliveryRules(loadDeliveryChargeRules());
    window.addEventListener(BOGO_OFFERS_EVENT, syncBogo);
    window.addEventListener(DELIVERY_RULES_EVENT, syncDeliveryRules);
    window.addEventListener('storage', syncBogo);
    window.addEventListener('storage', syncDeliveryRules);
    return () => {
      window.removeEventListener(BOGO_OFFERS_EVENT, syncBogo);
      window.removeEventListener(DELIVERY_RULES_EVENT, syncDeliveryRules);
      window.removeEventListener('storage', syncBogo);
      window.removeEventListener('storage', syncDeliveryRules);
    };
  }, []);

  const gstCalc = useMemo(
    () =>
      calculateCartGst(
        cart.map((c) => ({
          price: getEffectiveUnitPrice(c.product, c.qty, c.variantLabel).unitPrice,
          qty: c.qty,
          gstRate: c.product.gstRate,
        })),
        effectiveDiscountTotal,
      ),
    [cart, effectiveDiscountTotal],
  );

  const zoneCheck = useMemo(
    () => checkDeliveryEligibility(settings, pincode, stateName, cartGross),
    [settings, pincode, stateName, cartGross],
  );

  const deliveryCalc = useMemo(
    () =>
      calculateDeliveryCharge({
        settings,
        rules: deliveryRules,
        pincode,
        state: stateName,
        subtotal: cartGross,
        explicitDistanceKm: zoneCheck.distanceKm > 0 ? zoneCheck.distanceKm : undefined,
        items: cart.map((c) => ({
          productId: c.product.id,
          qty: c.qty,
          weightKg: c.product.weightKg,
          lengthCm: c.product.lengthCm,
          widthCm: c.product.widthCm,
          heightCm: c.product.heightCm,
        })),
        productsCatalog: products,
      }),
    [settings, deliveryRules, pincode, stateName, cartGross, zoneCheck.distanceKm, cart, products],
  );
  const effectiveShippingFee =
    cart.length > 0
      ? deliveryRules.enabled
        ? deliveryCalc.totalFee
        : zoneCheck.shippingFee
      : 0;

  const deliveryEta = useMemo(
    () => (zoneCheck.serviceable ? estimateDeliveryDays(zoneCheck.distanceKm) : null),
    [zoneCheck.serviceable, zoneCheck.distanceKm],
  );

  const persistSavedAddresses = (next: typeof savedAddresses) => {
    setSavedAddresses(next);
    try {
      window.localStorage.setItem('vyaparbazaar_saved_addresses_v1', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    if (user && onSyncSavedAddresses) {
      const cleanAddrs: SavedAddress[] = next.slice(0, 10).map((a) => ({
        id: a.id,
        label: a.label,
        address: a.address,
        area: a.area || '',
        city: a.city || '',
        state: a.state,
        pincode: a.pincode,
      }));
      void onSyncSavedAddresses(
        cleanAddrs,
        businessGstin.trim() || undefined,
        businessCompanyName.trim() || undefined,
      );
    }
  };

  const handleSaveCurrentAddress = () => {
    if (!address.trim() || !/^[0-9]{6}$/.test(pincode.trim())) return;
    const entry = {
      id: `addr_${Date.now()}`,
      label: addressLabel.trim() || 'Saved',
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      address: address.trim(),
      area: area.trim(),
      city: city.trim(),
      state: stateName,
      pincode: pincode.trim(),
    };
    const filtered = savedAddresses.filter(
      (a) =>
        !(
          a.address.toLowerCase() === entry.address.toLowerCase() &&
          a.pincode === entry.pincode
        ),
    );
    persistSavedAddresses([entry, ...filtered].slice(0, 5));
    setReorderNotice(`Saved address "${entry.label}" for faster checkout.`);
    setTimeout(() => setReorderNotice(''), 2400);
  };

  const handleApplySavedAddress = (a: (typeof savedAddresses)[number]) => {
    userEditedPinRef.current = false;
    setPinLookupStatus('idle');
    setPinLookupLabel('');
    setPinAreas([]);
    if (a.customerName) setCustomerName(a.customerName);
    if (a.customerPhone) setCustomerPhone(a.customerPhone);
    setAddress(a.address);
    setArea(a.area);
    setCity(a.city);
    setStateName(a.state);
    setPincode(a.pincode);
  };

  useEffect(() => {
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
    if (!userEditedPinRef.current) return;
    if (cleanPin.length !== 6) {
      setPinLookupStatus('idle');
      setPinLookupLabel('');
      setPinAreas([]);
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      setPinLookupStatus('not_found');
      setPinLookupLabel('सही 6 अंकों का पिनकोड दर्ज करें');
      setPinAreas([]);
      return;
    }

    const controller = new AbortController();
    setPinLookupStatus('loading');
    setPinLookupLabel('सिटी और स्टेट खोज रहे हैं...');

    const timer = window.setTimeout(() => {
      lookupIndianPincode(cleanPin, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          if (!res || !res.found) {
            setPinLookupStatus('not_found');
            setPinLookupLabel('इस पिनकोड के लिए सिटी/स्टेट नहीं मिला। कृपया मैनुअल चुनें।');
            setPinAreas([]);
            return;
          }

          const matchedState = normalizeIndianState(res.state, INDIAN_STATES);
          if (res.city) {
            setCity(res.city);
          }
          if (matchedState) {
            setStateName(matchedState);
          }
          const nextAreas = Array.isArray(res.areas) ? res.areas : [];
          setPinAreas(nextAreas);
          if (res.area) {
            setArea((cur) => {
              if (!cur.trim() || cur === lastAutoFilledAreaRef.current) {
                lastAutoFilledAreaRef.current = res.area;
                return res.area;
              }
              return cur;
            });
          }
          setPinLookupStatus('found');
          setPinLookupLabel(
            `${res.city}${matchedState || res.state ? `, ${matchedState || res.state}` : ''}`,
          );
        })
        .catch(() => {
          // Aborted or transient network issue
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pincode]);

  useEffect(() => {
    if (!quickPinEditedRef.current) return;
    const cleanPin = quickPin.replace(/\D/g, '').slice(0, 6);
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      lookupIndianPincode(cleanPin, controller.signal)
        .then((res) => {
          if (controller.signal.aborted || !res?.found) return;
          const matchedState = normalizeIndianState(res.state, INDIAN_STATES);
          if (matchedState) {
            setQuickState(matchedState);
          }
        })
        .catch(() => {
          // Aborted or transient error
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [quickPin]);

  const handleDeleteSavedAddress = (id: string) => {
    persistSavedAddresses(savedAddresses.filter((a) => a.id !== id));
  };

  const quickZoneCheck = useMemo(
    () => checkDeliveryEligibility(settings, quickPin, quickState, 2500),
    [settings, quickPin, quickState],
  );

  const matchedCustomer = useMemo(() => {
    const cleanPhone = customerPhone.replace(/\D/g, '').slice(-10);
    const cleanEmail = (customerEmail || user?.email || '').trim().toLowerCase();
    if (user) {
      const byUid = customers.find((c) => c.ownerUid && c.ownerUid === user.uid);
      if (byUid) return byUid;
    }
    if (cleanPhone.length === 10) {
      const byPhone = customers.find(
        (c) => c.phone.replace(/\D/g, '').slice(-10) === cleanPhone,
      );
      if (byPhone) return byPhone;
    }
    if (cleanEmail) {
      const byEmail = customers.find(
        (c) => c.email && c.email.trim().toLowerCase() === cleanEmail,
      );
      if (byEmail) return byEmail;
    }
    return null;
  }, [customers, user, customerPhone, customerEmail]);

  const buyerStats = useMemo(() => {
    const validUserOrders = user
      ? orders.filter((o) => o.customerId === user.uid && o.status !== 'cancelled')
      : [];
    const orderCount = Math.max(validUserOrders.length, matchedCustomer?.ordersCount || 0);
    const orderSpend = validUserOrders.reduce((sum, o) => sum + o.grandTotal, 0);
    const lifetimeSpend = Math.max(orderSpend, matchedCustomer?.totalSpent || 0);
    return { orderCount, lifetimeSpend };
  }, [user, orders, matchedCustomer]);

  const paymentEligibility = useMemo(
    () =>
      evaluatePaymentOptions(settings, {
        categories: cart.map((c) => c.product.category),
        pincode,
        distanceKm: zoneCheck.distanceKm,
        isSignedIn: Boolean(user),
        previousOrdersCount: buyerStats.orderCount,
        lifetimeSpend: buyerStats.lifetimeSpend,
        matchedCustomer,
      }),
    [settings, cart, pincode, zoneCheck.distanceKm, user, buyerStats, matchedCustomer],
  );

  const quickPaymentCheck = useMemo(
    () =>
      evaluatePaymentOptions(settings, {
        categories: [],
        pincode: quickPin,
        distanceKm: quickZoneCheck.distanceKm,
        isSignedIn: Boolean(user),
        previousOrdersCount: buyerStats.orderCount,
        lifetimeSpend: buyerStats.lifetimeSpend,
        matchedCustomer,
      }),
    [settings, quickPin, quickZoneCheck.distanceKm, user, buyerStats, matchedCustomer],
  );

  // Keep selected payment method synchronized with currently eligible options
  useEffect(() => {
    if (paymentMethod === 'cod' && !paymentEligibility.allowCod) {
      if (paymentEligibility.allowOnline) setPaymentMethod('online');
      else if (paymentEligibility.allowPartial) setPaymentMethod('partial');
    } else if (paymentMethod === 'online' && !paymentEligibility.allowOnline) {
      if (paymentEligibility.allowCod) setPaymentMethod('cod');
      else if (paymentEligibility.allowPartial) setPaymentMethod('partial');
    } else if (paymentMethod === 'partial' && !paymentEligibility.allowPartial) {
      if (paymentEligibility.allowOnline) setPaymentMethod('online');
      else if (paymentEligibility.allowCod) setPaymentMethod('cod');
    }
  }, [paymentMethod, paymentEligibility.allowCod, paymentEligibility.allowOnline, paymentEligibility.allowPartial]);

  const hasAnyPaymentMethod =
    paymentEligibility.allowCod || paymentEligibility.allowOnline || paymentEligibility.allowPartial;

  const loyaltyEnabled = settings.loyaltyEnabled !== false;
  const loyaltyPtsPer100 = Math.max(0, Number(settings.loyaltyPointsPer100 ?? 5));

  const availableLoyaltyPoints = useMemo(() => {
    if (!user || !loyaltyEnabled) return 0;
    const myOrders = orders.filter((o) => o.customerId === user.uid);
    const earned = myOrders
      .filter((o) => o.status === 'delivered')
      .reduce((sum, o) => sum + Math.floor((o.grandTotal || 0) / 100) * loyaltyPtsPer100, 0);
    const redeemed = myOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + Math.max(0, Number(o.loyaltyPointsRedeemed) || 0), 0);
    return Math.max(0, earned - redeemed);
  }, [orders, user, loyaltyEnabled, loyaltyPtsPer100]);

  const maxRedeemableHere = Math.min(
    availableLoyaltyPoints,
    Math.max(0, Math.floor(cartGross - effectiveDiscountTotal)),
  );
  const requestedPts = loyaltyPtsToRedeem
    ? Math.max(0, Math.floor(Number(loyaltyPtsToRedeem) || 0))
    : maxRedeemableHere;
  const loyaltyDiscount =
    loyaltyEnabled && useLoyaltyPoints && user && maxRedeemableHere > 0
      ? Math.min(requestedPts, maxRedeemableHere)
      : 0;

  const walletBalance = Math.max(0, Number(matchedCustomer?.walletBalance) || 0);
  const preWalletTotal = Math.max(
    0,
    cartGross - effectiveDiscountTotal - loyaltyDiscount + effectiveShippingFee,
  );
  const walletApplied =
    user && useWallet && walletBalance > 0 && cart.length > 0
      ? Math.round(Math.min(walletBalance, preWalletTotal) * 100) / 100
      : 0;
  const preGiftTotal = Math.max(0, Math.round((preWalletTotal - walletApplied) * 100) / 100);
  const giftCardApplied =
    user && appliedGiftCard && appliedGiftCard.active && cart.length > 0
      ? Math.round(Math.min(appliedGiftCard.balance, preGiftTotal) * 100) / 100
      : 0;
  const grandTotal = Math.max(0, Math.round((preGiftTotal - giftCardApplied) * 100) / 100);

  const partialAdvance = Math.round((grandTotal * (settings.partialPaymentPercent || 20)) / 100);
  const amountPaidNow =
    paymentMethod === 'online'
      ? grandTotal
      : paymentMethod === 'partial'
        ? partialAdvance
        : 0;
  const balanceDue = Math.max(0, Math.round((grandTotal - amountPaidNow) * 100) / 100);
  const upiCfg = useMemo(
    () => normalizeUpiPaymentConfig(settings.upiPaymentConfig, settings.storeName),
    [settings.upiPaymentConfig, settings.storeName],
  );
  const upiQrActive = useMemo(() => isUpiQrActive(upiCfg), [upiCfg]);
  const bankCfg = useMemo(
    () => normalizeDirectBankConfig(settings.directBankConfig),
    [settings.directBankConfig],
  );
  const activeBankAccounts = useMemo(() => getActiveBankAccounts(bankCfg), [bankCfg]);
  const directBankActive = useMemo(() => isDirectBankActive(bankCfg), [bankCfg]);
  const isOnlineOrPartial = paymentMethod === 'online' || paymentMethod === 'partial';
  const effectiveOnlineSubMethod: 'upi' | 'bank' =
    upiQrActive && directBankActive
      ? onlineSubMethod
      : directBankActive
        ? 'bank'
        : 'upi';
  const isUpiPaymentSelected =
    isOnlineOrPartial && upiQrActive && effectiveOnlineSubMethod === 'upi';
  const isBankPaymentSelected =
    isOnlineOrPartial && directBankActive && effectiveOnlineSubMethod === 'bank';
  const selectedBankAccount =
    activeBankAccounts.find((a) => a.id === selectedBankAccountId) || activeBankAccounts[0];
  const upiGateBlocked =
    (isUpiPaymentSelected &&
      upiCfg.requireUtrConfirmation &&
      (!isValidUtrNumber(upiUtrNumber) || !upiPaymentConfirmed)) ||
    (isBankPaymentSelected &&
      bankCfg.requireReferenceConfirmation &&
      (!isValidBankTransferRef(bankTransferRef) || !bankPaymentConfirmed));
  const loyaltyPointsToEarn =
    loyaltyEnabled && loyaltyPtsPer100 > 0
      ? Math.floor(grandTotal / 100) * loyaltyPtsPer100
      : 0;

  const couponEval = useMemo(() => {
    if (!appliedCoupon) return null;
    return evaluateCouponEligibility(appliedCoupon, {
      cart,
      pincode,
      stateName,
      distanceKm: zoneCheck.distanceKm,
      userUid: user?.uid || null,
      customerPhone,
      matchedCustomer,
      allOrders: orders,
    });
  }, [
    appliedCoupon,
    cart,
    pincode,
    stateName,
    zoneCheck.distanceKm,
    user?.uid,
    customerPhone,
    matchedCustomer,
    orders,
  ]);

  const handleApplyCoupon = () => {
    setCouponError('');
    const code = couponInput.trim().toUpperCase();
    const found = coupons.find((c) => c.code.toUpperCase() === code && c.isActive);
    if (!found) {
      setCouponError('Invalid or inactive coupon code.');
      setAppliedCoupon(null);
      return;
    }
    const result = evaluateCouponEligibility(found, {
      cart,
      pincode,
      stateName,
      distanceKm: zoneCheck.distanceKm,
      userUid: user?.uid || null,
      customerPhone,
      matchedCustomer,
      allOrders: orders,
    });
    if (!result.valid) {
      setCouponError(result.reason || 'Coupon is not eligible for this order.');
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon(found);
  };

  const handleFieldBlurForAbandonedCart = () => {
    if (cart.length > 0 && (customerPhone.trim().length >= 8 || customerName.trim().length >= 2)) {
      onSyncAbandonedCart({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        pincode: pincode.trim(),
      });
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent, channelOverride?: OrderChannel) => {
    e.preventDefault();
    setCheckoutError('');
    if (!storeStatus.isOnline) {
      setClosedPopup({ open: true, context: 'order' });
      return;
    }
    if (!user) {
      onSignIn();
      return;
    }
    if (cart.length === 0) {
      setCheckoutError('Your bag is empty.');
      return;
    }
    const needName =
      orderSectionEnabled('deliveryAddress') &&
      orderAddrFieldMap.customerName?.enabled !== false &&
      orderAddrFieldMap.customerName?.required !== false;
    const needPhone =
      orderSectionEnabled('deliveryAddress') &&
      orderAddrFieldMap.customerPhone?.enabled !== false &&
      orderAddrFieldMap.customerPhone?.required !== false;
    const needAddress =
      orderSectionEnabled('deliveryAddress') &&
      orderAddrFieldMap.address?.enabled !== false &&
      orderAddrFieldMap.address?.required !== false;
    if (
      (needName && customerName.trim().length < 2) ||
      (needPhone && customerPhone.trim().length < 10) ||
      (needAddress && address.trim().length < 4)
    ) {
      setCheckoutError('Please complete your name, 10-digit phone number, and delivery address.');
      return;
    }
    const resolvedCustomerName = customerName.trim() || user.displayName || 'Customer';
    const resolvedCustomerPhone = customerPhone.trim() || '0000000000';
    const resolvedAddress = address.trim() || `${settings.storeName || 'Store'} Pickup`;
    const resolvedState = stateName || settings.storeState || 'Delhi';
    const resolvedPincode = pincode.trim() || settings.storePincode || '110001';
    if (!zoneCheck.serviceable) {
      setCheckoutError(zoneCheck.reason);
      return;
    }
    if (!hasAnyPaymentMethod) {
      setCheckoutError('No payment mode is currently eligible for this combination of items, pincode, distance, and buyer rules.');
      return;
    }
    if (
      (paymentMethod === 'cod' && !paymentEligibility.allowCod) ||
      (paymentMethod === 'online' && !paymentEligibility.allowOnline) ||
      (paymentMethod === 'partial' && !paymentEligibility.allowPartial)
    ) {
      setCheckoutError('Please select an available payment method for your order.');
      return;
    }
    if (upiGateBlocked) {
      setCheckoutError(
        isBankPaymentSelected
          ? lang === 'hi'
            ? 'कृपया पहले बैंक खाते में ट्रांसफर पूरा करें, UTR / Ref नंबर दर्ज करें और पुष्टि चेकबॉक्स टिक करें।'
            : 'Please transfer to the bank account, enter the UTR / Ref number, and confirm payment before placing your order.'
          : lang === 'hi'
            ? 'कृपया पहले UPI QR पर पेमेंट पूरा करें, 12 अंकों का UTR / Ref नंबर दर्ज करें और पुष्टि चेकबॉक्स टिक करें।'
            : 'Please complete the UPI QR payment, enter the 12-digit UTR / Ref number, and confirm payment before placing your order.',
      );
      return;
    }

    const orderItems: OrderItem[] = cart.map((c) => {
      const eff = getEffectiveUnitPrice(c.product, c.qty, c.variantLabel);
      return {
        productId: c.product.id,
        sku: c.product.sku,
        name: c.variantLabel ? `${c.product.name} (${c.variantLabel})` : c.product.name,
        hsnCode: c.product.hsnCode,
        qty: c.qty,
        price: eff.unitPrice,
        gstRate: c.product.gstRate,
        lineTotal: Number((eff.unitPrice * c.qty).toFixed(2)),
      };
    });

    setSubmittingOrder(true);
    try {
      // Automatically capture exact browser GPS & reverse-geocode so mistyped manual addresses are corrected
      const resolvedDrop = await resolveOrderOrBookingLocation({
        addressText: address.trim(),
        area: area.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        knownBrowserCoords: checkoutBrowserPoint,
        preferBrowserGps: true,
        mode: 'drop',
      });

      const created = await onPlaceOrder({
        customerName: resolvedCustomerName,
        customerPhone: resolvedCustomerPhone,
        customerEmail: customerEmail.trim() || user.email || '',
        address: resolvedAddress,
        area: area.trim(),
        city: city.trim(),
        state: resolvedState,
        pincode: resolvedPincode,
        distanceKm: zoneCheck.distanceKm,
        channel: channelOverride || 'website',
        paymentMethod,
        couponCode:
          bestOffer.source === 'coupon' && appliedCoupon && couponEval?.valid
            ? appliedCoupon.code
            : '',
        discountTotal: effectiveDiscountTotal,
        shippingFee: effectiveShippingFee,
        items: orderItems,
        subtotal: gstCalc.taxableSubtotal,
        gstTotal: gstCalc.gstTotal,
        grandTotal,
        amountPaid: amountPaidNow,
        balanceDue,
        ...(resolvedDrop && isValidLatLng(resolvedDrop.lat, resolvedDrop.lng)
          ? { dropLat: resolvedDrop.lat, dropLng: resolvedDrop.lng }
          : {}),
        ...(resolvedDrop?.formattedAddress ? { dropFormattedAddress: resolvedDrop.formattedAddress } : {}),
        ...(resolvedDrop?.source ? { locationSource: resolvedDrop.source } : {}),
        ...(showB2bInvoice && businessGstin.trim()
          ? { buyerGstin: businessGstin.trim().toUpperCase().slice(0, 20) }
          : {}),
        ...(showB2bInvoice && businessCompanyName.trim()
          ? { buyerCompanyName: businessCompanyName.trim().slice(0, 120) }
          : {}),
        ...(referralCodeInput.trim()
          ? { referralCodeUsed: referralCodeInput.trim().toUpperCase().slice(0, 30) }
          : {}),
        ...(effectiveDeliveryTimeSlot ? { deliveryTimeSlot: effectiveDeliveryTimeSlot } : {}),
        ...(loyaltyDiscount > 0 ? { loyaltyPointsRedeemed: loyaltyDiscount } : {}),
        ...(walletApplied > 0 ? { walletAmountUsed: walletApplied } : {}),
        ...(isUpiPaymentSelected && isValidUtrNumber(upiUtrNumber)
          ? {
              upiUtrNumber,
              deliveryNote: formatUpiDeliveryNote(upiUtrNumber),
              upiAutoAccept: Boolean(upiCfg.autoAcceptOnPayment),
            }
          : {}),
        ...(isBankPaymentSelected && isValidBankTransferRef(bankTransferRef)
          ? {
              bankTransferRef,
              bankTransferAccountLabel: selectedBankAccount
                ? `${selectedBankAccount.bankName} ${maskBankAccountNumber(selectedBankAccount.accountNumber)}`.slice(0, 48)
                : '',
              deliveryNote: formatBankTransferDeliveryNote(
                bankTransferRef,
                selectedBankAccount
                  ? `${selectedBankAccount.bankName} ${maskBankAccountNumber(selectedBankAccount.accountNumber)}`
                  : '',
              ),
              bankTransferAutoAccept: Boolean(bankCfg.autoAcceptOnPayment),
            }
          : {}),
      });
      if (created) {
        if (appliedGiftCard && giftCardApplied > 0 && onRedeemGiftCard) {
          void onRedeemGiftCard(appliedGiftCard, giftCardApplied);
        }
        saveCheckoutProfile({
          customerName: resolvedCustomerName,
          customerPhone: resolvedCustomerPhone,
          customerEmail: customerEmail.trim() || user.email || '',
          address: resolvedAddress,
          area: area.trim(),
          city: city.trim(),
          state: resolvedState,
          pincode: resolvedPincode,
        });
        saveLastOrderSnapshot(created, orderItems);
        setSavedProfile(loadSavedCheckoutProfile());
        setLastOrderSnap(loadLastOrderSnapshot());
        setConfirmedOrder(created);
        if (normalizeOrderSuccessAutomationConfig(settings.orderSuccessAutomationConfig).enabled) {
          setSuccessModalOrder(created);
        }
        onClearCart();
        setAppliedCoupon(null);
        setCouponInput('');
        setAppliedGiftCard(null);
        setGiftCodeInput('');
        setGiftCardError('');
        setUseLoyaltyPoints(false);
        setLoyaltyPtsToRedeem('');
        setUseWallet(true);
        setBusinessGstin('');
        setBusinessCompanyName('');
        setShowB2bInvoice(false);
        setReferralCodeInput('');
        setUpiUtrNumber('');
        setUpiPaymentConfirmed(false);
        setBankTransferRef('');
        setBankPaymentConfirmed(false);
        if (channelOverride === 'whatsapp') {
          const msg = buildWhatsAppOrderText(
            settings.storeName,
            orderItems,
            grandTotal,
            customerName,
            `${resolvedDrop?.formattedAddress || `${address}, ${city}, ${stateName}`}`,
            pincode,
            paymentMethod,
          );
          window.location.assign(buildWhatsAppLink(settings.whatsappNumber, msg));
        }
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleBookServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || !srvBreakdown) return;
    if (!storeStatus.isOnline) {
      setClosedPopup({ open: true, context: 'service' });
      return;
    }
    if (!user) {
      onSignIn();
      return;
    }
    if (srvName.trim().length < 2 || srvPhone.trim().length < 10 || srvAddress.trim().length < 4 || !/^[0-9]{6}$/.test(srvPincode.trim())) {
      const msg =
        lang === 'hi'
          ? 'कृपया सही नाम, 10 अंकों का फोन नंबर, पता और 6 अंकों का पिनकोड भरें।'
          : 'Please fill in valid name, 10-digit phone, address, and 6-digit pincode.';
      setSrvMessage(msg);
      notifyError(msg, lang === 'hi' ? 'अधूरी जानकारी' : 'Missing Details');
      return;
    }

    const activePayOpt: ServicePaymentOption = srvAllowedPayments.includes(srvPaymentOption)
      ? srvPaymentOption
      : srvAllowedPayments[0] || 'cod';
    const isUpiPay = activePayOpt === 'upi_full' || activePayOpt === 'upi_visit_first';
    const payableNow =
      activePayOpt === 'upi_visit_first'
        ? srvBreakdown.visitPayableNow
        : activePayOpt === 'upi_full'
          ? srvBreakdown.totalEstimate
          : 0;

    if (isUpiPay && srvUpiConfig?.requireUtrConfirmation) {
      if (!isValidUtrNumber(srvUpiUtr) || !srvUpiConfirmed) {
        const msg =
          lang === 'hi'
            ? 'कृपया UPI QR पेमेंट पूरा करें, 12 अंकों का UTR नंबर दर्ज करें और पुष्टि बॉक्स टिक करें।'
            : 'Please complete the UPI QR payment, enter the 12-digit UTR number, and tick confirmation.';
        setSrvMessage(msg);
        notifyWarning(msg, lang === 'hi' ? 'UPI UTR आवश्यक' : 'UTR Confirmation Required');
        setSrvUpiModalOpen(true);
        return;
      }
    }

    setSubmittingBooking(true);
    setSrvMessage('');
    try {
      const resolvedSrvDrop = await resolveOrderOrBookingLocation({
        addressText: srvAddress.trim(),
        city: settings.storeCity,
        state: settings.storeState,
        pincode: srvPincode.trim(),
        knownBrowserCoords: srvBrowserPoint,
        preferBrowserGps: true,
        mode: 'drop',
      });
      const finalDistKm = resolveServiceDistanceKm({
        storeLat: settings.storeLat,
        storeLng: settings.storeLng,
        storePincode: settings.storePincode,
        dropLat: resolvedSrvDrop?.lat ?? srvBrowserPoint?.lat,
        dropLng: resolvedSrvDrop?.lng ?? srvBrowserPoint?.lng,
        dropPincode: srvPincode.trim(),
        manualDistanceKm:
          Number(srvManualDistanceKm) > 0 ? Number(srvManualDistanceKm) : undefined,
      });
      const finalBreakdown = calculateServiceBookingBreakdown({
        service: selectedService,
        billingMode: srvBreakdown.billingMode,
        distanceKm: finalDistKm,
        timeHours: srvTimeHours,
        daysCount: srvDaysCount,
        pincode: srvPincode.trim(),
        state: srvState.trim(),
        city: srvCity.trim(),
      });
      if (!finalBreakdown.areaEvaluation.serviceable) {
        const msg =
          lang === 'hi'
            ? finalBreakdown.areaEvaluation.reasonHi
            : finalBreakdown.areaEvaluation.reasonEn;
        setSrvMessage(msg);
        notifyWarning(msg, lang === 'hi' ? 'एरिया उपलब्ध नहीं' : 'Service Unavailable');
        return;
      }
      const finalPayableNow =
        activePayOpt === 'upi_visit_first'
          ? finalBreakdown.visitPayableNow
          : activePayOpt === 'upi_full'
            ? finalBreakdown.totalEstimate
            : 0;
      const finalBalanceDue = Math.max(0, finalBreakdown.totalEstimate - finalPayableNow);

      const ok = await onBookService({
        service: selectedService,
        customerName: srvName.trim(),
        customerPhone: srvPhone.trim(),
        address: srvAddress.trim(),
        pincode: srvPincode.trim(),
        preferredDate: srvDate,
        timeSlot: srvSlot,
        ...(resolvedSrvDrop && isValidLatLng(resolvedSrvDrop.lat, resolvedSrvDrop.lng)
          ? { dropLat: resolvedSrvDrop.lat, dropLng: resolvedSrvDrop.lng }
          : {}),
        ...(resolvedSrvDrop?.formattedAddress ? { dropFormattedAddress: resolvedSrvDrop.formattedAddress } : {}),
        ...(resolvedSrvDrop?.source ? { locationSource: resolvedSrvDrop.source } : {}),
        billingMode: finalBreakdown.billingMode,
        distanceKm: finalBreakdown.distanceKm,
        visitCharge: finalBreakdown.visitCharge,
        timeHours: finalBreakdown.billingMode === 'hourly' ? finalBreakdown.timeHours : 0,
        timeCharge: finalBreakdown.timeCharge,
        daysCount: finalBreakdown.billingMode === 'daily' ? finalBreakdown.daysCount : 0,
        dayCharge: finalBreakdown.dayCharge,
        baseServiceFee: finalBreakdown.baseServiceFee,
        totalPrice: finalBreakdown.totalEstimate,
        paymentOption: activePayOpt,
        paidUpfrontAmount: payableNow > 0 ? finalPayableNow : 0,
        balanceDue: finalBalanceDue,
        ...(isUpiPay && srvUpiUtr.trim() ? { upiUtr: srvUpiUtr.trim() } : {}),
        ...(srvCustomerNote.trim() ? { customerNote: srvCustomerNote.trim().slice(0, 300) } : {}),
        ...(srvState.trim() ? { state: srvState.trim().slice(0, 60) } : {}),
        ...(srvCity.trim() ? { city: srvCity.trim().slice(0, 80) } : {}),
        areaCharge: finalBreakdown.areaCharge,
        ...(finalBreakdown.areaEvaluation.matchedLabel
          ? { matchedAreaLabel: finalBreakdown.areaEvaluation.matchedLabel }
          : {}),
        ...(finalBreakdown.areaEvaluation.matchedType
          ? { matchedAreaType: finalBreakdown.areaEvaluation.matchedType }
          : {}),
      });
      if (ok) {
        const successMsg =
          lang === 'hi'
            ? `पुष्टि! आपकी ${selectedService.name} बुकिंग (${srvDate}, ${srvSlot}) शेड्यूल हो गई। कुल अनुमान: ${formatINR(finalBreakdown.totalEstimate)}${isUpiPay ? ' (UPI सत्यापन लंबित)' : ' (कैश ऑन सर्विस)'}`
            : `Confirmed! Your ${selectedService.name} booking for ${srvDate} (${srvSlot}) is scheduled. Total: ${formatINR(finalBreakdown.totalEstimate)}${isUpiPay ? ' (UPI verification pending)' : ' (Pay at service)'}.`;
        setLastBookedPreview({
          id: `local_${Date.now()}`,
          serviceId: selectedService.id,
          serviceName: selectedService.name,
          customerId: user.uid,
          customerName: srvName.trim(),
          customerPhone: srvPhone.trim(),
          address: srvAddress.trim(),
          pincode: srvPincode.trim(),
          state: srvState.trim() || undefined,
          city: srvCity.trim() || undefined,
          preferredDate: srvDate,
          timeSlot: srvSlot,
          price: finalBreakdown.totalEstimate,
          status: 'booked',
          billingMode: finalBreakdown.billingMode,
          distanceKm: finalBreakdown.distanceKm,
          visitCharge: finalBreakdown.visitCharge,
          timeHours: finalBreakdown.billingMode === 'hourly' ? finalBreakdown.timeHours : 0,
          timeCharge: finalBreakdown.timeCharge,
          daysCount: finalBreakdown.billingMode === 'daily' ? finalBreakdown.daysCount : 0,
          dayCharge: finalBreakdown.dayCharge,
          baseServiceFee: finalBreakdown.baseServiceFee,
          areaCharge: finalBreakdown.areaCharge,
          matchedAreaLabel: finalBreakdown.areaEvaluation.matchedLabel || undefined,
          paymentOption: activePayOpt,
          paymentStatus: 'pending',
          paidUpfrontAmount: payableNow > 0 ? finalPayableNow : 0,
          balanceDue: finalBalanceDue,
          upiUtr: isUpiPay && srvUpiUtr.trim() ? srvUpiUtr.trim() : undefined,
          customerNote: srvCustomerNote.trim() || undefined,
        });
        setSrvMessage(successMsg);
        notifySuccess(
          successMsg,
          lang === 'hi' ? 'बुकिंग कन्फर्म हुई' : 'Booking Confirmed',
        );
        setSelectedService(null);
      }
    } finally {
      setSubmittingBooking(false);
    }
  };

  const visibleOrders = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    if (!q) return orders.slice(0, 12);
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerPhone.includes(q) ||
        (o.awbNumber && o.awbNumber.toLowerCase().includes(q)),
    );
  }, [orders, trackQuery]);

  return (
    <div className="min-h-screen bg-[#F9F9F8] text-stone-900 flex flex-col">
      {/* Store Offline / Closed Top Banner (always visible when closed, browsing stays open) */}
      {!storeStatus.isOnline && (
        <div
          role="status"
          className="bg-gradient-to-r from-rose-900 via-rose-800 to-amber-800 text-white px-4 py-2.5 text-xs shadow-sm"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-300 text-rose-950 text-[10px] font-extrabold uppercase shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-700" />
                {lang === 'hi' ? 'स्टोर बंद है' : 'STORE CLOSED'}
              </span>
              <span className="font-semibold">
                {lang === 'hi' ? storeStatus.messageHi : storeStatus.messageEn}
              </span>
              {(storeStatus.reopenLabelEn || storeStatus.reopenLabelHi) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 border border-white/30 font-bold text-[11px] whitespace-nowrap">
                  <Clock className="w-3 h-3 text-amber-200" />
                  {lang === 'hi'
                    ? `खुलने का समय: ${storeStatus.reopenLabelHi}`
                    : `Reopens: ${storeStatus.reopenLabelEn}`}
                  {(storeStatus.countdownLabelEn || storeStatus.countdownLabelHi) && (
                    <span className="text-amber-200">
                      ({lang === 'hi' ? storeStatus.countdownLabelHi : storeStatus.countdownLabelEn})
                    </span>
                  )}
                </span>
              )}
            </div>
            {settings.whatsappNumber && (
              <a
                href={buildWhatsAppLink(
                  settings.whatsappNumber,
                  lang === 'hi'
                    ? `नमस्ते ${settings.storeName}, स्टोर कब तक खुलेगा?`
                    : `Hi ${settings.storeName}, when will the store reopen?`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-rose-950 font-bold text-[11px] hover:bg-amber-50 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3 h-3 text-emerald-700" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      )}

      {/* 1-Click Mobile Auto-Install & Share Bar */}
      <MobileOneClickInstallBar
        storeName={settings.storeName}
        onOpenInstallModal={() => onOpenAndroidApp('install')}
        onOpenShareModal={() => onOpenAndroidApp('share')}
      />

      {/* Slim Dismissible Android App Store Banner (<= 40px) */}
      {settings.showAppBanner && !bannerDismissed && (
        <div className="bg-stone-900 text-stone-100 h-10 px-4 flex items-center justify-between text-xs">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 truncate">
              <Smartphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{settings.appBannerText}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAndroidApp('install')}
                className="font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-2 whitespace-nowrap"
              >
                Install App
              </button>
              <button
                type="button"
                onClick={() => onOpenAndroidApp('apk')}
                className="hidden sm:inline font-medium text-stone-300 hover:text-white underline underline-offset-2 whitespace-nowrap"
              >
                APK Kit
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss app banner"
                className="text-stone-400 hover:text-white p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Animated Top Announcement Bar (admin ON/OFF, marquee/slide/pulse/static) */}
      <AnimatedAnnouncementBar config={settings.announcementBarConfig} />

      {/* Festival Offer Banner & Flash Sale Countdown Timer */}
      <PromoCampaignBanner campaign={settings.promoCampaign} />
      <FlashSaleStrip settings={settings} />
      {normalizeGreetingSliderConfig(settings.greetingSliderConfig).position === 'above_header' && (
        <StorefrontGreetingBannerStrip
          cards={greetingCards}
          settings={settings}
          products={products}
          onOpenProduct={(product) => {
            setSection('shop');
            openProductDetail(product);
          }}
          onOpenServices={() => setSection('services')}
        />
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F9F9F8]/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSection('shop')}
              className="flex items-center gap-2.5 min-w-0 text-left group"
            >
              <StoreBrandLogo
                storeName={settings.storeName}
                logoUrl={settings.storeLogoUrl}
                fit={settings.storeLogoFit}
                shape={settings.storeLogoShape}
                size="header"
              />
              {(settings.storeLogoShowText !== false || !settings.storeLogoUrl) && (
                <span className="text-base sm:text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap truncate group-hover:text-emerald-900 transition-colors">
                  {settings.storeName}
                </span>
              )}
            </button>
            {isAdmin && onUpdateLogoSettings && (
              <button
                type="button"
                onClick={() => setLogoStudioOpen(true)}
                title="Add, auto-generate, or fit top-left brand logo"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-3 h-3" />
                <span className="hidden sm:inline">
                  {settings.storeLogoUrl ? 'Logo' : '+ Logo'}
                </span>
              </button>
            )}
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            <button
              onClick={() => setSection('shop')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                section === 'shop'
                  ? 'text-stone-900 underline underline-offset-8 decoration-emerald-900 decoration-2'
                  : 'hover:text-stone-900'
              }`}
            >
              {t.navProducts}
            </button>
            <button
              onClick={() => setSection('services')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                section === 'services'
                  ? 'text-stone-900 underline underline-offset-8 decoration-emerald-900 decoration-2'
                  : 'hover:text-stone-900'
              }`}
            >
              {t.navServices}
            </button>
            <button
              onClick={() => setSection('track')}
              onMouseEnter={prefetchTrackSectionChunks}
              onFocus={prefetchTrackSectionChunks}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                section === 'track'
                  ? 'text-stone-900 underline underline-offset-8 decoration-emerald-900 decoration-2'
                  : 'hover:text-stone-900'
              }`}
            >
              {t.navTrack}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {onSubmitBulkInquiry && (
              <button
                type="button"
                onClick={() => setBulkModalOpen(true)}
                title="Request Bulk or Festival Order Quote"
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
              >
                <PackageCheck className="w-3.5 h-3.5 text-amber-700" />
                <span className="hidden sm:inline">Bulk Order</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setWarrantyModalOpen(true)}
              title="Check Warranty Serial / IMEI Coverage"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span className="hidden sm:inline">{lang === 'hi' ? 'वारंटी' : 'Warranty'}</span>
            </button>
            <PWAInstallButton
              onOpenDownloadCenter={() => onOpenAndroidApp('install')}
              label={lang === 'hi' ? 'ऐप इंस्टॉल करें' : 'Install App'}
            />
            <PWAShareButton
              storeName={settings.storeName}
              onOpenShareModal={() => onOpenAndroidApp('share')}
              compact
              className="inline-flex sm:hidden items-center justify-center p-2 text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors shrink-0"
            />
            <PWAShareButton
              storeName={settings.storeName}
              onOpenShareModal={() => onOpenAndroidApp('share')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
            />
            <button
              onClick={() => {
                setConfirmedOrder(null);
                setBagOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-950 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{t.navBag}</span>
              <span
                key={cartBadgeBounceKey}
                className={`inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full text-[11px] font-bold leading-none tabular-nums ${
                  cartCount > 0 ? 'bg-amber-400 text-stone-950' : 'bg-white/20 text-white'
                } ${cartBadgeBounceKey > 0 ? 'animate-cart-badge-bounce' : ''}`}
              >
                {cartCount}
              </span>
            </button>
            <LanguageToggleButton lang={lang} onChange={setLang} />
          </div>
        </div>
        {/* Mobile section switcher */}
        <div className="flex md:hidden items-center justify-around border-t border-stone-200 bg-white px-2 py-2 text-xs font-medium text-stone-600">
          <button onClick={() => setSection('shop')} className={section === 'shop' ? 'text-emerald-900 font-semibold' : ''}>{t.navProducts}</button>
          <button onClick={() => setSection('services')} className={section === 'services' ? 'text-emerald-900 font-semibold' : ''}>{t.navServices}</button>
          <button onClick={() => setSection('track')} className={section === 'track' ? 'text-emerald-900 font-semibold' : ''}>{t.navTrack}</button>
        </div>
      </header>

      {normalizeGreetingSliderConfig(settings.greetingSliderConfig).position === 'below_header' && (
        <StorefrontGreetingBannerStrip
          cards={greetingCards}
          settings={settings}
          products={products}
          onOpenProduct={(product) => {
            setSection('shop');
            openProductDetail(product);
          }}
          onOpenServices={() => setSection('services')}
        />
      )}

      {/* Main View Content */}
      <main className="flex-1">
        {section === 'shop' && (
          <>
            {/* Prominent Responsive Animated Search Bar (Auto-Fits Mobile, Tablet & Laptop) */}
            <section className="max-w-7xl mx-auto px-3 sm:px-6 pt-5 pb-1 relative z-20">
              <AnimatedProductSearchBar
                products={publishedProducts}
                categories={categories}
                productRatings={productRatingsMap}
                searchTerm={searchTerm}
                onSearchTermChange={setSearchTerm}
                selectedCategory={selectedCategory}
                onSelectCategory={(cat) => setSelectedCategory(cat)}
                priceFilter={priceFilter}
                onPriceFilterChange={setPriceFilter}
                minRating={minRating}
                onMinRatingChange={setMinRating}
                onAddToCart={(product) => {
                  onAddToCart(product);
                  setAddedPopupProduct(product);
                }}
                onSelectProduct={(product) => {
                  setSelectedCategory('All');
                  setPriceFilter(DEFAULT_PRICE_FILTER);
                  setMinRating(0);
                  setShowWishlistOnly(false);
                  openProductDetail(product);
                  setHighlightedProductId(product.id);
                  window.setTimeout(() => {
                    setHighlightedProductId((prev) => (prev === product.id ? null : prev));
                  }, 2800);
                }}
                imageSearch={imageSearch}
                onImageSearchChange={setImageSearch}
              />
            </section>

            {normalizeGreetingSliderConfig(settings.greetingSliderConfig).position === 'below_search' && (
              <StorefrontGreetingBannerStrip
                cards={greetingCards}
                settings={settings}
                products={products}
                onOpenProduct={(product) => {
                  setSection('shop');
                  openProductDetail(product);
                }}
                onOpenServices={() => setSection('services')}
              />
            )}

            {/* Editorial Flagship Hero */}
            <section className="max-w-7xl mx-auto px-6 pt-6 pb-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-stone-200 rounded-2xl p-8">
                  <div>
                    <p className="text-xs font-medium text-stone-500 mb-3">
                      Direct Retail &amp; GST Wholesale · {settings.storeCity}, {settings.storeState}
                    </p>
                    <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900 leading-[1.12] text-balance mb-4">
                      Modern Indian home essentials, billed &amp; delivered directly.
                    </h1>
                    <p className="text-sm text-stone-600 leading-relaxed mb-6">
                      Shop curated kitchen appliances, hammered Moradabad brassware, single-origin spices, and Ayurvedic wellness with instant GST invoices, COD, partial payment, and WhatsApp ordering.
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 mb-8">
                      <a
                        href="#catalog"
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-stone-900 text-white text-sm font-medium rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap"
                      >
                        Explore Collection
                        <ArrowRight className="w-4 h-4" />
                      </a>
                    </div>
                  </div>

                  {/* Live Pincode & Distance Zone Checker */}
                  <div className="pt-5 border-t border-stone-200">
                    <div className="flex items-center justify-between text-xs text-stone-500 mb-2">
                      <span className="font-medium text-stone-700">Check delivery by Pincode &amp; State</span>
                      <span className="tabular-nums">Max {settings.maxDeliveryRadiusKm} km</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={quickState}
                        onChange={(e) => setQuickState(e.target.value)}
                        aria-label="Select state"
                        className="px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-lg text-stone-800 focus:outline-none focus:border-emerald-900"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={6}
                        value={quickPin}
                        onChange={(e) => {
                          quickPinEditedRef.current = true;
                          setQuickPin(e.target.value.replace(/\D/g, ''));
                        }}
                        placeholder="6-digit Pincode"
                        className="flex-1 px-3 py-2 text-xs font-mono bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-900"
                      />
                    </div>
                    <p
                      className={`text-xs mt-2 ${
                        quickZoneCheck.serviceable ? 'text-emerald-800' : 'text-amber-700'
                      }`}
                    >
                      {quickZoneCheck.reason}
                    </p>
                    {quickZoneCheck.serviceable && (
                      <p className="text-[11px] text-stone-500 mt-1">
                        Payment modes here:{' '}
                        <span className="font-medium text-stone-800">
                          {quickPaymentCheck.allowCod && quickPaymentCheck.allowOnline
                            ? 'COD & Online Payment'
                            : quickPaymentCheck.allowOnline
                              ? 'Online Payment Only'
                              : quickPaymentCheck.allowCod
                                ? 'COD Only'
                                : 'Restricted by store rules'}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-stone-200 bg-stone-100 min-h-[340px]">
                  <HeroBannerSlider
                    slides={settings.heroBanners || []}
                    fallbackImage={HERO_BANNER_IMAGE}
                    storeName={settings.storeName}
                    onSelectCategory={(cat) => setSelectedCategory(cat)}
                  />
                  {(!settings.heroBanners || settings.heroBanners.length === 0) && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-6 flex items-end justify-between gap-4 text-white">
                      <div>
                        <p className="text-xs text-stone-200">
                          {settings.customDomain} · GSTIN {settings.gstin}
                        </p>
                        <p className="text-base font-semibold mt-0.5">
                          Free delivery above {formatINR(settings.freeShippingAbove)} · COD &amp; {settings.partialPaymentPercent}% Partial Pay
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenAndroidApp('install')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/95 text-stone-900 text-xs font-semibold rounded-lg hover:bg-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Install App / APK Kit
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAndroidApp('share')}
                          aria-label="Share website and mobile app"
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-stone-900/90 text-white border border-white/25 text-xs font-semibold rounded-lg hover:bg-stone-900 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {normalizeGreetingSliderConfig(settings.greetingSliderConfig).position === 'below_hero' && (
              <StorefrontGreetingBannerStrip
                cards={greetingCards}
                settings={settings}
                products={products}
                onOpenProduct={(product) => {
                  setSection('shop');
                  openProductDetail(product);
                }}
                onOpenServices={() => setSection('services')}
              />
            )}

            {normalizeHomeCollectionsConfig(settings.homeCollectionsConfig).position === 'below_hero' && (
              <StorefrontCollectionsStrip
                config={settings.homeCollectionsConfig}
                products={products}
                services={services}
                onOpenProduct={(product) => {
                  setSection('shop');
                  openProductDetail(product);
                }}
                onOpenService={() => setSection('services')}
                onSelectCategory={(cat) => {
                  setSection('shop');
                  setSelectedCategory(cat);
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            )}

            {/* Product Collection Section */}
            <section id="catalog" className="max-w-7xl mx-auto px-3 sm:px-6 pb-16">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-stone-900">
                    Featured Catalogue
                  </h2>
                  <p className="text-sm text-stone-500 mt-1">
                    {filteredProducts.length} items ready for dispatch · GST invoice included on every bill
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {(searchTerm.trim() ||
                    imageSearch ||
                    selectedCategory !== 'All' ||
                    priceFilter.preset !== 'all' ||
                    minRating > 0 ||
                    showWishlistOnly ||
                    sortBy !== 'featured') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setImageSearch(null);
                        setSelectedCategory('All');
                        setPriceFilter(DEFAULT_PRICE_FILTER);
                        setMinRating(0);
                        setShowWishlistOnly(false);
                        setSortBy('featured');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      Clear Filters
                    </button>
                  )}

                  {/* Wishlist Filter Toggle */}
                  <button
                    type="button"
                    aria-pressed={showWishlistOnly}
                    onClick={() => setShowWishlistOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap tabular-nums ${
                      showWishlistOnly
                        ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700'
                        : 'bg-white border-stone-200 text-stone-700 hover:border-rose-300 hover:text-rose-700'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${showWishlistOnly ? 'fill-white' : ''}`} />
                    <span>Saved ({wishlistIds.length})</span>
                    {wishlistAlerts.length > 0 && (
                      <span
                        className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none tabular-nums ${
                          showWishlistOnly
                            ? 'bg-amber-300 text-stone-900'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {wishlistAlerts.length}
                      </span>
                    )}
                  </button>

                  {/* Sort Dropdown */}
                  <div className="inline-flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg px-2.5 py-1">
                    <ArrowUpDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                    <label htmlFor="catalog-sort" className="sr-only">
                      Sort products
                    </label>
                    <select
                      id="catalog-sort"
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(
                          e.target.value as
                            | 'featured'
                            | 'price_asc'
                            | 'price_desc'
                            | 'rating_desc'
                            | 'discount_desc',
                        )
                      }
                      className="text-xs font-medium text-stone-800 bg-transparent focus:outline-none py-0.5 cursor-pointer"
                    >
                      <option value="featured">{t.sortFeatured}</option>
                      <option value="price_asc">{t.sortPriceAsc}</option>
                      <option value="price_desc">{t.sortPriceDesc}</option>
                      <option value="rating_desc">{t.sortRating}</option>
                      <option value="discount_desc">{t.sortDiscount}</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg overflow-x-auto">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          selectedCategory === cat
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('__COMBOS__')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategory === '__COMBOS__'
                          ? 'bg-emerald-900 text-white shadow-xs'
                          : 'text-emerald-900 hover:bg-emerald-50'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Combos{productBundles.filter((b) => b.isActive).length > 0 ? ` (${productBundles.filter((b) => b.isActive).length})` : ''}
                    </button>
                  </div>
                  <div className="hidden lg:flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg shrink-0">
                    <button
                      onClick={() => setGridCols(3)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        gridCols === 3
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      3 / Row
                    </button>
                    <button
                      onClick={() => setGridCols(4)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        gridCols === 4
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      4 / Row
                    </button>
                    <button
                      onClick={() => setGridCols(5)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        gridCols === 5
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      5 / Row
                    </button>
                  </div>
                </div>
              </div>

              {selectedCategory === '__COMBOS__' ? (
                (() => {
                  const activeBundles = productBundles.filter((b) => b.isActive);
                  if (activeBundles.length === 0) {
                    return (
                      <div className="bg-white border border-stone-200 rounded-xl p-12 text-center space-y-2">
                        <p className="text-sm text-stone-600">
                          No combo bundles are active right now. Check back soon for curated deals!
                        </p>
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('All')}
                          className="text-xs font-semibold text-emerald-900 underline"
                        >
                          Browse All Products
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {activeBundles.map((bundle) => {
                        const savings = Math.max(0, bundle.originalPrice - bundle.comboPrice);
                        const ratio =
                          bundle.originalPrice > 0 ? bundle.comboPrice / bundle.originalPrice : 1;
                        return (
                          <div
                            key={bundle.id}
                            className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between shadow-xs"
                          >
                            <div>
                              <div className="aspect-[16/10] bg-stone-100 overflow-hidden relative">
                                <ProductImage
                                  src={bundle.imageUrl}
                                  alt={bundle.name}
                                  category="Combo"
                                  className="w-full h-full object-cover"
                                />
                                {savings > 0 && (
                                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-emerald-900 text-white text-[11px] font-bold tabular-nums">
                                    Save {formatINR(savings)}
                                  </span>
                                )}
                              </div>
                              <div className="p-4 space-y-2">
                                <h3 className="text-sm font-bold text-stone-900">{bundle.name}</h3>
                                {bundle.description && (
                                  <p className="text-xs text-stone-600 line-clamp-2">
                                    {bundle.description}
                                  </p>
                                )}
                                <ul className="text-[11px] text-stone-700 space-y-1 pt-1 border-t border-stone-100">
                                  {bundle.items.map((it) => (
                                    <li key={it.productId} className="flex justify-between gap-2">
                                      <span className="truncate">{it.name}</span>
                                      <span className="font-mono shrink-0">×{it.qty}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                            <div className="px-4 pb-4 pt-2 border-t border-stone-100 flex items-center justify-between gap-3">
                              <div className="tabular-nums">
                                <p className="text-base font-bold text-emerald-900 font-mono">
                                  {formatINR(bundle.comboPrice)}
                                </p>
                                {bundle.originalPrice > bundle.comboPrice && (
                                  <p className="text-[11px] text-stone-400 line-through font-mono">
                                    {formatINR(bundle.originalPrice)}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  bundle.items.forEach((it) => {
                                    const prod = publishedProducts.find((p) => p.id === it.productId);
                                    if (!prod) return;
                                    const discountedUnit =
                                      Math.max(1, Math.round(it.unitPrice * ratio * 100) / 100);
                                    for (let q = 0; q < Math.max(1, it.qty); q += 1) {
                                      onAddToCart(
                                        prod,
                                        `Combo: ${bundle.name.slice(0, 20)}`,
                                        discountedUnit,
                                      );
                                    }
                                  });
                                  setBagOpen(true);
                                }}
                                className="px-3.5 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                              >
                                Add Combo to Bag
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-xl p-12 text-center space-y-2">
                  <p className="text-sm text-stone-600">
                    {showWishlistOnly
                      ? 'No saved wishlist items match your current filters.'
                      : 'No products match your search filter.'}
                  </p>
                  {showWishlistOnly && (
                    <button
                      type="button"
                      onClick={() => setShowWishlistOnly(false)}
                      className="text-xs font-semibold text-emerald-900 underline"
                    >
                      Browse All Products
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {showWishlistOnly && wishlistAlerts.length > 0 && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-emerald-950">
                        <BellRing className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="font-semibold">
                          {wishlistAlerts.length} saved{' '}
                          {wishlistAlerts.length === 1 ? 'item has' : 'items have'} a price drop or
                          restock alert!
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextMeta: Record<string, WishlistSavedItem> = { ...wishlistMeta };
                          wishlistAlerts.forEach((a) => {
                            nextMeta[a.product.id] = {
                              productId: a.product.id,
                              savedPrice: a.product.price,
                              savedStock: a.product.stock,
                              savedAtIso: new Date().toISOString(),
                            };
                          });
                          setWishlistMeta(nextMeta);
                          try {
                            window.localStorage.setItem(
                              'vyaparbazaar_wishlist_meta_v1',
                              JSON.stringify(nextMeta),
                            );
                          } catch {
                            // ignore storage errors
                          }
                          if (user && onSyncWishlistItems) {
                            const syncedList = wishlistIds
                              .map((id) => nextMeta[id])
                              .filter((item): item is WishlistSavedItem => Boolean(item))
                              .slice(0, 50);
                            void onSyncWishlistItems(syncedList);
                          }
                        }}
                        className="text-[11px] font-semibold text-emerald-900 hover:underline whitespace-nowrap"
                      >
                        Dismiss Alerts
                      </button>
                    </div>
                  )}
                  <div
                    className={`grid grid-cols-3 gap-2 sm:gap-4 md:grid-cols-4 ${
                      gridCols === 5
                        ? 'lg:grid-cols-5 lg:gap-4'
                        : gridCols === 4
                          ? 'lg:grid-cols-4 lg:gap-5'
                          : 'lg:grid-cols-3 lg:gap-6'
                    }`}
                  >
                  {filteredProducts.map((product, productIndex) => {
                    const hasVariants =
                      Array.isArray(product.variants) && product.variants.length > 0;
                    const activeVariantLabel = hasVariants
                      ? cardVariants[product.id] || product.variants![0].label
                      : undefined;
                    const priceInfo = getEffectiveUnitPrice(product, 1, activeVariantLabel);
                    const displayPrice = priceInfo.unitPrice;
                    const displayMrp = priceInfo.mrp;
                    const lowestSlab =
                      Array.isArray(product.wholesaleSlabs) && product.wholesaleSlabs.length > 0
                        ? [...product.wholesaleSlabs].sort((a, b) => a.minQty - b.minQty)[0]
                        : null;
                    const waQuickText = `Namaste ${settings.storeName}, I want to order ${product.name}${activeVariantLabel ? ` (${activeVariantLabel})` : ''} (${product.sku}) priced at Rs.${displayPrice}.`;
                    const isSaved = wishlistIds.includes(product.id);
                    return (
                      <article
                        key={product.id}
                        id={`catalog-product-${product.id}`}
                        className={`${productIndex >= 4 ? 'cv-auto ' : ''}group min-w-0 bg-white border rounded-lg sm:rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 ${
                          highlightedProductId === product.id
                            ? 'border-emerald-800 ring-4 ring-emerald-900/15'
                            : 'border-stone-200'
                        }`}
                      >
                        <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => openProductDetail(product)}
                            aria-label={`View details for ${product.name}`}
                            className="w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800"
                          >
                            <ProductImage
                              src={product.imageUrl}
                              alt={product.name}
                              category={product.category}
                              priority={productIndex < 4}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleWishlist(product.id);
                            }}
                            aria-pressed={isSaved}
                            aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
                            className={`absolute top-1.5 right-1.5 sm:top-2 sm:right-2 inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full border backdrop-blur-sm transition-colors ${
                              isSaved
                                ? 'bg-rose-50/95 border-rose-200 text-rose-600'
                                : 'bg-white/85 border-stone-200/80 text-stone-600 hover:text-rose-600 hover:bg-white'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-rose-500' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCompare(product.id);
                            }}
                            aria-pressed={compareIds.includes(product.id)}
                            aria-label={`Compare ${product.name}`}
                            title={compareIds.includes(product.id) ? 'Remove from compare' : 'Compare side-by-side'}
                            className={`absolute bottom-1.5 right-1.5 sm:bottom-2 sm:right-2 inline-flex items-center gap-1 px-1.5 py-1 rounded-md border backdrop-blur-sm text-[10px] font-semibold transition-colors ${
                              compareIds.includes(product.id)
                                ? 'bg-emerald-900 border-emerald-900 text-white'
                                : 'bg-white/85 border-stone-200/80 text-stone-700 hover:bg-white'
                            }`}
                          >
                            <Scale className="w-3 h-3" />
                            <span className="hidden sm:inline">
                              {compareIds.includes(product.id) ? 'Added' : 'Compare'}
                            </span>
                          </button>
                          {(isSaved && wishlistAlertMap.has(product.id)) || isFlashSaleLive(settings) ? (
                            <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 flex flex-col gap-1 pointer-events-none">
                              {isFlashSaleLive(settings) && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-stone-950 text-[9px] sm:text-[10px] font-bold tabular-nums shadow-xs">
                                  FLASH -{settings.flashSaleDiscountPercent}%
                                </span>
                              )}
                              {isSaved && wishlistAlertMap.get(product.id)?.priceDrop ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[9px] sm:text-[10px] font-bold tabular-nums shadow-xs">
                                  -{formatINR(wishlistAlertMap.get(product.id)!.priceDrop)}
                                </span>
                              ) : null}
                              {isSaved && wishlistAlertMap.get(product.id)?.backInStock ? (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-stone-950 text-[9px] sm:text-[10px] font-bold shadow-xs">
                                  Back in Stock
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                        <div
                          className={`p-2 ${
                            gridCols === 5 ? 'sm:p-3.5' : gridCols === 4 ? 'sm:p-4' : 'sm:p-5'
                          } flex-1 flex flex-col justify-between`}
                        >
                          <div>
                            <button
                              type="button"
                              onClick={() => openProductDetail(product)}
                              className="text-left w-full focus:outline-none group/title"
                            >
                              <h3 className="text-[11px] sm:text-sm font-semibold text-stone-900 leading-tight sm:leading-snug mb-1.5 line-clamp-2 group-hover/title:text-emerald-900 transition-colors">
                                {product.name}
                              </h3>
                            </button>
                            <div className="flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] text-stone-500 mb-2 sm:mb-3 truncate tabular-nums">
                              <span className="inline-flex items-center gap-0.5 font-medium text-stone-800 shrink-0">
                                {getProductRating(product, productRatingsMap).toFixed(1)}
                                <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-amber-400 text-amber-500" />
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono shrink-0">
                                {product.gstRate}% {t.gstInclusive}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">
                                {product.stock > 0
                                  ? `${product.stock} ${t.leftSuffix}`
                                  : t.outShort}
                              </span>
                            </div>
                            {hasVariants && (
                              <div className="flex flex-wrap gap-1 mb-2">
                                {product.variants!.map((v) => {
                                  const selected = v.label === activeVariantLabel;
                                  return (
                                    <button
                                      key={v.label}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCardVariants((prev) => ({
                                          ...prev,
                                          [product.id]: v.label,
                                        }));
                                      }}
                                      className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors whitespace-nowrap ${
                                        selected
                                          ? 'bg-emerald-900 text-white border-emerald-900'
                                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-emerald-700'
                                      }`}
                                    >
                                      {v.label}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div className="pt-2 sm:pt-3 border-t border-stone-100 space-y-1.5 sm:space-y-2">
                            <div className="min-w-0 flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
                              <span className="text-xs sm:text-sm font-semibold text-stone-900 tabular-nums">
                                {formatINR(displayPrice)}
                              </span>
                              {displayMrp > displayPrice && (
                                <span className="text-[10px] sm:text-[11px] text-stone-400 line-through tabular-nums">
                                  {formatINR(displayMrp)}
                                </span>
                              )}
                              {lowestSlab && (
                                <span className="text-[10px] font-semibold text-emerald-900 tabular-nums">
                                  · {lowestSlab.minQty}+ {formatINR(lowestSlab.price)}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1 sm:gap-1.5">
                              <button
                                type="button"
                                disabled={product.stock <= 0}
                                onClick={() =>
                                  handleBuyNow(product, undefined, activeVariantLabel, displayPrice)
                                }
                                className="w-full sm:flex-1 px-2 sm:px-2.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold bg-emerald-900 text-white rounded-md sm:rounded-lg hover:bg-emerald-950 disabled:opacity-40 transition-colors whitespace-nowrap"
                              >
                                {product.stock <= 0 ? t.outShort : t.buyNow}
                              </button>
                              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={product.stock <= 0}
                                  onClick={() => {
                                    onAddToCart(product, activeVariantLabel, displayPrice);
                                    setAddedPopupProduct(product);
                                  }}
                                  className="flex-1 sm:flex-none px-2 sm:px-2.5 py-1 sm:py-2 text-[10px] sm:text-xs font-semibold border border-stone-200 bg-white text-stone-800 rounded-md sm:rounded-lg hover:bg-stone-100 disabled:opacity-40 transition-colors whitespace-nowrap"
                                >
                                  {t.add}
                                </button>
                                <a
                                  href={buildWhatsAppLink(settings.whatsappNumber, waQuickText)}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Order on WhatsApp"
                                  aria-label={`Order ${product.name} on WhatsApp`}
                                  className="p-1 sm:p-2 border border-stone-200 text-emerald-800 rounded-md sm:rounded-lg hover:bg-emerald-50 transition-colors shrink-0 inline-flex items-center justify-center"
                                >
                                  <MessageCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                </a>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                  </div>
                </div>
              )}

              {/* Recently Viewed Shelf */}
              {recentlyViewedProducts.length > 0 && (
                <div className="mt-10 pt-8 border-t border-stone-200">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="text-base font-bold text-stone-900">{t.recentlyViewed}</h3>
                      <p className="text-xs text-stone-500">{t.recentlyViewedSub}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentlyViewedIds([]);
                        try {
                          window.localStorage.removeItem('vyaparbazaar_recently_viewed_v1');
                        } catch {
                          // Ignore
                        }
                      }}
                      className="text-xs font-medium text-stone-500 hover:text-stone-900 underline"
                    >
                      {t.clearHistory}
                    </button>
                  </div>
                  <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
                    {recentlyViewedProducts.map((item) => (
                      <div
                        key={item.id}
                        className="w-44 sm:w-48 shrink-0 bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-emerald-800/60 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => openProductDetail(item)}
                          className="text-left block w-full"
                        >
                          <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
                            <ProductImage
                              src={item.imageUrl}
                              alt={item.name}
                              category={item.category}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-2.5 pb-1.5">
                            <p className="text-xs font-semibold text-stone-900 line-clamp-1">
                              {item.name}
                            </p>
                            <p className="text-xs font-bold text-emerald-900 tabular-nums mt-0.5">
                              {formatINR(item.price)}
                            </p>
                          </div>
                        </button>
                        <div className="px-2.5 pb-2.5 pt-1">
                          <button
                            type="button"
                            disabled={item.stock <= 0}
                            onClick={() => handleBuyNow(item)}
                            className="w-full py-1.5 px-2 bg-emerald-900 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 transition-colors whitespace-nowrap"
                          >
                            {item.stock <= 0 ? t.outOfStock : t.buyNow}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Offers Strip */}
              {coupons.filter((c) => c.isActive && !isCouponExpired(c.validUntil)).length > 0 && (
                <div className="mt-10 pt-8 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-stone-800">
                    <Tag className="w-4 h-4 text-emerald-800" />
                    <span>Active Storefront Coupons</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-stone-600">
                    {coupons
                      .filter((c) => c.isActive && !isCouponExpired(c.validUntil))
                      .map((c) => {
                        const tags = summarizeCouponRules(c, products).slice(0, 2);
                        return (
                          <button
                            key={c.id}
                            onClick={() => {
                              setCouponInput(c.code);
                              setBagOpen(true);
                            }}
                            className="text-left hover:text-emerald-900 transition-colors"
                          >
                            <span className="font-mono font-semibold text-stone-900">{c.code}</span>
                            <span className="mx-1.5 text-stone-400">·</span>
                            <span>{c.title}</span>
                            {tags.length > 0 && (
                              <span className="ml-1.5 text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                {tags.join(' · ')}
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </section>
            {normalizeGreetingSliderConfig(settings.greetingSliderConfig).position === 'after_products' && (
              <StorefrontGreetingBannerStrip
                cards={greetingCards}
                settings={settings}
                products={products}
                onOpenProduct={(product) => {
                  setSection('shop');
                  openProductDetail(product);
                }}
                onOpenServices={() => setSection('services')}
              />
            )}

            {normalizeHomeCollectionsConfig(settings.homeCollectionsConfig).position === 'after_products' && (
              <StorefrontCollectionsStrip
                config={settings.homeCollectionsConfig}
                products={products}
                services={services}
                onOpenProduct={(product) => {
                  setSection('shop');
                  openProductDetail(product);
                }}
                onOpenService={() => setSection('services')}
                onSelectCategory={(cat) => {
                  setSection('shop');
                  setSelectedCategory(cat);
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            )}
          </>
        )}

        {/* Service Booking Section */}
        {section === 'services' && (
          <section className="max-w-7xl mx-auto px-6 py-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-stone-900">
                  Home &amp; Appliance Service Booking
                </h1>
                <p className="text-sm text-stone-600 mt-1">
                  Schedule doorstep installation, brass kalai restoration, or annual maintenance visits.
                </p>
              </div>
              {!user && (
                <button
                  onClick={onSignIn}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                >
                  Sign in with Google to Book
                </button>
              )}
            </div>

            {srvMessage && (
              <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-3">
                <span className="flex-1 min-w-[220px]">{srvMessage}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {lastBookedPreview && settings.whatsappNumber && (
                    <a
                      href={buildWhatsAppLink(
                        settings.whatsappNumber,
                        buildServiceBookingWhatsAppText({
                          booking: lastBookedPreview,
                          storeName: settings.storeName,
                          lang,
                        }),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'WhatsApp पुष्टि भेजें' : 'Send on WhatsApp'}
                    </a>
                  )}
                  <button
                    onClick={() => {
                      setSrvMessage('');
                      setLastBookedPreview(null);
                    }}
                    className="text-emerald-700 hover:text-emerald-950"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Inline Pincode Availability Check Bar */}
            <div className="mb-5 bg-white border border-stone-200 rounded-xl p-3.5 flex flex-col gap-2.5 shadow-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-800 shrink-0">
                  <MapPin className="w-4 h-4 text-violet-700" />
                  {lang === 'hi' ? 'अपने एरिया में सर्विस चेक करें:' : 'Check Service Availability:'}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={areaCheckPincode}
                  onChange={(e) => setAreaCheckPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={lang === 'hi' ? '6 अंकों का पिनकोड (जैसे 110020)' : 'Enter 6-digit pincode'}
                  className="w-44 sm:w-48 px-3 py-1.5 text-xs font-mono border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                />
                <button
                  type="button"
                  onClick={() => setAreaCheckShowExtra((v) => !v)}
                  className="text-[11px] font-semibold text-violet-800 hover:underline"
                >
                  {areaCheckShowExtra
                    ? lang === 'hi'
                      ? 'सिटी/स्टेट छुपाएं'
                      : 'Hide City/State'
                    : lang === 'hi'
                      ? '+ सिटी/स्टेट से चेक'
                      : '+ City/State'}
                </button>
                {(areaCheckPincode || areaCheckCity || areaCheckState) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAreaCheckPincode('');
                      setAreaCheckCity('');
                      setAreaCheckState('');
                    }}
                    className="ml-auto text-[11px] font-semibold text-stone-500 hover:text-stone-900"
                  >
                    {lang === 'hi' ? 'साफ करें' : 'Clear'}
                  </button>
                )}
              </div>
              {areaCheckShowExtra && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-stone-100">
                  <select
                    value={areaCheckState}
                    onChange={(e) => setAreaCheckState(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white"
                  >
                    <option value="">{lang === 'hi' ? 'राज्य चुनें (वैकल्पिक)' : 'Select State (optional)'}</option>
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <input
                    value={areaCheckCity}
                    onChange={(e) => setAreaCheckCity(e.target.value)}
                    placeholder={lang === 'hi' ? 'शहर लिखें (वैकल्पिक)' : 'City name (optional)'}
                    className="px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg"
                  />
                </div>
              )}
              {areaCheckPincode.length > 0 && areaCheckPincode.length < 6 && (
                <p className="text-[11px] text-amber-700">
                  {lang === 'hi'
                    ? 'सही जांच के लिए पूरे 6 अंकों का पिनकोड दर्ज करें।'
                    : 'Enter all 6 digits to check availability on every service card.'}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
              {services
                .filter((s) => s.isActive)
                .map((srv) => {
                  const cardImg = getServiceDisplayImage(srv);
                  const checkActive =
                    areaCheckPincode.length === 6 ||
                    Boolean(areaCheckState.trim()) ||
                    Boolean(areaCheckCity.trim());
                  const cardDistKm = checkActive
                    ? resolveServiceDistanceKm({
                        storeLat: settings.storeLat,
                        storeLng: settings.storeLng,
                        storePincode: settings.storePincode,
                        dropPincode: areaCheckPincode.length === 6 ? areaCheckPincode : undefined,
                      })
                    : 0;
                  const cardAreaEval = checkActive
                    ? evaluateServiceArea({
                        service: srv,
                        distanceKm: cardDistKm,
                        pincode: areaCheckPincode.length === 6 ? areaCheckPincode : undefined,
                        state: areaCheckState.trim() || undefined,
                        city: areaCheckCity.trim() || undefined,
                        baseAmountForPercent: Number(srv.price) || 0,
                      })
                    : null;
                  return (
                    <div
                      key={srv.id}
                      className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
                    >
                      <div>
                        <div className="relative aspect-[16/9] bg-stone-100 overflow-hidden">
                          <img
                            src={cardImg.src}
                            alt={srv.name}
                            className="w-full h-full object-cover"
                          />
                          {srv.visitChargeEnabled && (
                            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-semibold backdrop-blur-xs">
                              {lang === 'hi' ? 'विजिट' : 'Visit'}: {formatINR(srv.visitBaseFee || 0)}
                              {(srv.visitPerKmRate || 0) > 0 ? `+₹${srv.visitPerKmRate}/km` : ''}
                            </span>
                          )}
                        </div>
                        <div className="p-5">
                          <div className="text-xs text-stone-500 mb-1.5">
                            {srv.category} · {srv.durationMins} mins · {srv.gstRate}% GST
                          </div>
                          <h3 className="text-base font-bold text-stone-900 mb-1.5">{srv.name}</h3>
                          <p className="text-xs text-stone-600 leading-relaxed mb-3 line-clamp-3">
                            {srv.description}
                          </p>
                          <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                            {srv.timeChargeEnabled && (srv.timeRatePerHour || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200">
                                ₹{srv.timeRatePerHour}/hr
                              </span>
                            )}
                            {srv.dayChargeEnabled && (srv.dayRate || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                                {formatINR(srv.dayRate || 0)}/day
                              </span>
                            )}
                            {srv.allowUpiPayment !== false && (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                                UPI QR
                              </span>
                            )}
                            {srv.allowCodPayment !== false && (
                              <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                                COD
                              </span>
                            )}
                            {summarizeServiceAreaRules(srv, lang) && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-50 text-violet-900 border border-violet-200">
                                <MapPin className="w-2.5 h-2.5" />
                                {summarizeServiceAreaRules(srv, lang)}
                              </span>
                            )}
                          </div>

                          {cardAreaEval && (
                            <div
                              className={`mt-2.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${
                                cardAreaEval.serviceable
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : 'bg-rose-50 border-rose-200 text-rose-900'
                              }`}
                            >
                              {cardAreaEval.serviceable ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="truncate">
                                {cardAreaEval.serviceable
                                  ? lang === 'hi'
                                    ? `उपलब्ध${cardAreaEval.matchedLabel ? ` · ${cardAreaEval.matchedLabel}` : ''}${cardAreaEval.areaCharge > 0 ? ` · +${formatINR(cardAreaEval.areaCharge)}` : ''}`
                                    : `Available${cardAreaEval.matchedLabel ? ` · ${cardAreaEval.matchedLabel}` : ''}${cardAreaEval.areaCharge > 0 ? ` · +${formatINR(cardAreaEval.areaCharge)}` : ''}`
                                  : lang === 'hi'
                                    ? `${areaCheckPincode || areaCheckCity || areaCheckState} पर उपलब्ध नहीं`
                                    : `Not available at ${areaCheckPincode || areaCheckCity || areaCheckState}`}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="px-5 py-3.5 border-t border-stone-100 flex items-center justify-between bg-stone-50/40">
                        <div>
                          <span className="text-base font-bold tabular-nums text-stone-900">
                            {formatINR(srv.price)}
                          </span>
                          {srv.visitChargeEnabled && srv.allowUpfrontVisitPay !== false && (
                            <p className="text-[10px] text-emerald-800 font-medium">
                              {lang === 'hi' ? 'पहले विजिट चार्ज दें' : 'Pay visit fee first'}
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            if (areaCheckPincode.length === 6) setSrvPincode(areaCheckPincode);
                            if (areaCheckState.trim()) setSrvState(areaCheckState.trim());
                            if (areaCheckCity.trim()) setSrvCity(areaCheckCity.trim());
                            setSelectedService(srv);
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-emerald-900 transition-colors"
                        >
                          {lang === 'hi' ? 'स्लॉट बुक करें' : 'Book Slot'}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            {selectedService && srvBreakdown && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={
                  lang === 'hi'
                    ? `सर्विस बुकिंग: ${selectedService.name}`
                    : `Book Service: ${selectedService.name}`
                }
                onClick={() => setSelectedService(null)}
                className="fixed inset-0 z-[65] bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
              >
                <form
                  onSubmit={handleBookServiceSubmit}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white border border-stone-200 rounded-2xl w-full max-w-lg lg:max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden shadow-2xl my-auto"
                >
                  {/* Pinned Modal Header */}
                  <div className="shrink-0 flex items-center justify-between gap-3 px-3.5 py-3 sm:px-5 sm:py-3.5 bg-stone-900 text-white">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getServiceDisplayImage(selectedService).src}
                        alt={selectedService.name}
                        className="w-14 h-10 sm:w-16 sm:h-11 rounded-lg object-cover border border-white/20 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-emerald-300 font-semibold uppercase tracking-wider">
                          <span>{selectedService.category}</span>
                          <span className="text-stone-500">·</span>
                          <span className="text-stone-300 font-normal normal-case tracking-normal">
                            {selectedService.durationMins} mins · {selectedService.gstRate}% GST
                          </span>
                        </div>
                        <h2 className="text-sm sm:text-lg font-bold truncate leading-tight">
                          {lang === 'hi' ? 'बुक करें:' : 'Book:'} {selectedService.name}
                        </h2>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedService(null)}
                      aria-label={lang === 'hi' ? 'बंद करें' : 'Close'}
                      className="p-1.5 rounded-lg text-stone-300 hover:bg-stone-800 hover:text-white transition-colors shrink-0"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Scrollable Modal Body */}
                  <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                      {/* Left Column: Visual Preview, Billing Mode, Distance/Duration & Breakdown */}
                      <div className="lg:col-span-5 space-y-3.5">
                        {/* Visual Service Preview Card */}
                        <div className="rounded-xl border border-stone-200 overflow-hidden bg-stone-50">
                          <div className="relative aspect-[16/9] bg-stone-200 overflow-hidden">
                            <img
                              src={getServiceDisplayImage(selectedService).src}
                              alt={selectedService.name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-stone-950/15 to-transparent" />
                            <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2 text-white">
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-black/50 backdrop-blur-xs">
                                {selectedService.category}
                              </span>
                              <span className="text-sm font-bold font-mono px-2.5 py-0.5 rounded bg-emerald-700/95 shadow-xs">
                                {formatINR(selectedService.price)}
                              </span>
                            </div>
                          </div>
                          {selectedService.description && (
                            <p className="px-3 py-2.5 text-xs text-stone-600 leading-relaxed">
                              {selectedService.description}
                            </p>
                          )}
                        </div>

                        {/* Billing Mode Selector (Standard / Hourly / Per-Day) */}
                        {srvBreakdown.availableBillingModes.length > 1 && (
                          <div className="space-y-2">
                            <p className="text-xs font-bold text-stone-800">
                              {lang === 'hi' ? 'चार्ज मोड चुनें' : 'Choose Billing Mode'}
                            </p>
                            <div className="grid grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2">
                              {srvBreakdown.availableBillingModes.includes('standard') && (
                                <button
                                  type="button"
                                  onClick={() => setSrvBillingMode('standard')}
                                  className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                                    srvBreakdown.billingMode === 'standard'
                                      ? 'border-emerald-900 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-900/15'
                                      : 'border-stone-200 bg-white hover:bg-stone-50'
                                  }`}
                                >
                                  <p className="font-bold leading-snug">
                                    {lang === 'hi' ? 'स्टैंडर्ड' : 'Standard'}
                                  </p>
                                  <p className="text-[11px] font-mono text-stone-600 mt-0.5">
                                    {formatINR(selectedService.price)}
                                  </p>
                                </button>
                              )}
                              {srvBreakdown.availableBillingModes.includes('hourly') && (
                                <button
                                  type="button"
                                  onClick={() => setSrvBillingMode('hourly')}
                                  className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                                    srvBreakdown.billingMode === 'hourly'
                                      ? 'border-indigo-700 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-700/15'
                                      : 'border-stone-200 bg-white hover:bg-stone-50'
                                  }`}
                                >
                                  <p className="font-bold flex items-center gap-1 leading-snug">
                                    <Clock className="w-3 h-3 shrink-0" />
                                    {lang === 'hi' ? 'प्रति घंटा' : 'Hourly'}
                                  </p>
                                  <p className="text-[11px] font-mono text-stone-600 mt-0.5">
                                    ₹{selectedService.timeRatePerHour}/hr
                                  </p>
                                </button>
                              )}
                              {srvBreakdown.availableBillingModes.includes('daily') && (
                                <button
                                  type="button"
                                  onClick={() => setSrvBillingMode('daily')}
                                  className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                                    srvBreakdown.billingMode === 'daily'
                                      ? 'border-amber-700 bg-amber-50 text-amber-950 ring-1 ring-amber-700/15'
                                      : 'border-stone-200 bg-white hover:bg-stone-50'
                                  }`}
                                >
                                  <p className="font-bold flex items-center gap-1 leading-snug">
                                    <Calendar className="w-3 h-3 shrink-0" />
                                    {lang === 'hi' ? 'प्रति दिन' : 'Per Day'}
                                  </p>
                                  <p className="text-[11px] font-mono text-stone-600 mt-0.5">
                                    {formatINR(selectedService.dayRate || 0)}/day
                                  </p>
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Duration / Days / Distance Inputs */}
                        {(srvBreakdown.billingMode === 'hourly' ||
                          srvBreakdown.billingMode === 'daily' ||
                          srvBreakdown.hasVisitCharge ||
                          (selectedService.areaRules || []).some((r) => r.enabled && r.type === 'distance')) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs">
                            {srvBreakdown.billingMode === 'hourly' && (
                              <div>
                                <label className="block font-semibold text-stone-700 mb-1">
                                  {lang === 'hi' ? 'कितने घंटे?' : 'Duration (Hours)'}
                                </label>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSrvTimeHours((h) => Math.max(1, h - 1))}
                                    className="p-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <input
                                    type="number"
                                    min={0.5}
                                    max={720}
                                    step={0.5}
                                    value={srvTimeHours}
                                    onChange={(e) => setSrvTimeHours(Math.max(0.5, Number(e.target.value) || 1))}
                                    className="w-full px-3 py-1.5 text-center font-mono font-bold border border-stone-300 rounded-lg bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setSrvTimeHours((h) => Math.min(720, h + 1))}
                                    className="p-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {srvBreakdown.billingMode === 'daily' && (
                              <div>
                                <label className="block font-semibold text-stone-700 mb-1">
                                  {lang === 'hi' ? 'कितने दिन?' : 'Number of Days'}
                                </label>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSrvDaysCount((d) => Math.max(1, d - 1))}
                                    className="p-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <input
                                    type="number"
                                    min={1}
                                    max={365}
                                    value={srvDaysCount}
                                    onChange={(e) => setSrvDaysCount(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                                    className="w-full px-3 py-1.5 text-center font-mono font-bold border border-stone-300 rounded-lg bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setSrvDaysCount((d) => Math.min(365, d + 1))}
                                    className="p-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {(srvBreakdown.hasVisitCharge ||
                              (selectedService.areaRules || []).some((r) => r.enabled && r.type === 'distance')) && (
                              <div>
                                <label className="block font-semibold text-stone-700 mb-1">
                                  {lang === 'hi'
                                    ? `दूरी (km) · ऑटो अनुमान: ${srvAutoDistanceKm || 0} km`
                                    : `Distance (km) · Auto: ${srvAutoDistanceKm || 0} km`}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={2000}
                                  step={0.5}
                                  value={srvManualDistanceKm}
                                  onChange={(e) => setSrvManualDistanceKm(e.target.value)}
                                  placeholder={
                                    srvAutoDistanceKm > 0
                                      ? `${srvAutoDistanceKm} km (auto)`
                                      : lang === 'hi'
                                        ? 'अनुमानित km डालें'
                                        : 'Enter approx km'
                                  }
                                  className="w-full px-3 py-1.5 font-mono border border-stone-300 rounded-lg bg-white"
                                />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Live Itemized Breakdown */}
                        <div className="rounded-xl border border-stone-200 bg-emerald-50/40 p-3.5 space-y-1.5 text-xs tabular-nums">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
                            {lang === 'hi' ? 'अनुमानित बिल विवरण' : 'Estimate Breakdown'}
                          </p>
                          {srvBreakdown.hasVisitCharge && (
                            <div className="flex justify-between gap-2">
                              <span className="text-stone-600">
                                {lang === 'hi' ? 'विजिट चार्ज' : 'Visit Charge'} (
                                {srvBreakdown.distanceKm} km
                                {srvBreakdown.freeKm > 0 ? `, ${srvBreakdown.freeKm} km free` : ''})
                              </span>
                              <span className="font-semibold text-stone-900">
                                {formatINR(srvBreakdown.visitCharge)}
                              </span>
                            </div>
                          )}
                          {srvBreakdown.billingMode === 'hourly' && (
                            <div className="flex justify-between gap-2">
                              <span className="text-stone-600">
                                {lang === 'hi' ? 'टाइम चार्ज' : 'Time Charge'} ({srvBreakdown.timeHours} hr × ₹
                                {selectedService.timeRatePerHour})
                              </span>
                              <span className="font-semibold text-stone-900">
                                {formatINR(srvBreakdown.timeCharge)}
                              </span>
                            </div>
                          )}
                          {srvBreakdown.billingMode === 'daily' && (
                            <div className="flex justify-between gap-2">
                              <span className="text-stone-600">
                                {lang === 'hi' ? 'प्रतिदिन चार्ज' : 'Daily Charge'} ({srvBreakdown.daysCount} day ×{' '}
                                {formatINR(selectedService.dayRate || 0)})
                              </span>
                              <span className="font-semibold text-stone-900">
                                {formatINR(srvBreakdown.dayCharge)}
                              </span>
                            </div>
                          )}
                          {srvBreakdown.billingMode === 'standard' && (
                            <div className="flex justify-between gap-2">
                              <span className="text-stone-600">
                                {lang === 'hi' ? 'सर्विस फीस' : 'Service Fee'}
                              </span>
                              <span className="font-semibold text-stone-900">
                                {formatINR(srvBreakdown.baseServiceFee)}
                              </span>
                            </div>
                          )}
                          {srvBreakdown.areaCharge > 0 && (
                            <div className="flex justify-between gap-2">
                              <span className="text-violet-900">
                                {lang === 'hi' ? 'एरिया चार्ज' : 'Area Charge'}
                                {srvBreakdown.areaEvaluation.matchedLabel
                                  ? ` (${srvBreakdown.areaEvaluation.matchedLabel})`
                                  : ''}
                              </span>
                              <span className="font-semibold text-violet-950">
                                +{formatINR(srvBreakdown.areaCharge)}
                              </span>
                            </div>
                          )}
                          <div className="pt-1.5 border-t border-stone-200 flex justify-between gap-2 text-sm font-bold text-stone-900">
                            <span>{lang === 'hi' ? 'कुल अनुमानित शुल्क' : 'Total Estimate'}</span>
                            <span className="text-emerald-950">{formatINR(srvBreakdown.totalEstimate)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Customer Info, Schedule, Address & Payment */}
                      <div className="lg:col-span-7 space-y-4">
                        <div className="space-y-2.5">
                          <p className="text-xs font-bold text-stone-800">
                            {lang === 'hi' ? 'आपकी जानकारी और स्लॉट' : 'Your Details & Time Slot'}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              required
                              value={srvName}
                              onChange={(e) => setSrvName(e.target.value)}
                              placeholder={lang === 'hi' ? 'आपका पूरा नाम' : 'Your Full Name'}
                              className="px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            />
                            <input
                              required
                              value={srvPhone}
                              onChange={(e) => setSrvPhone(e.target.value)}
                              placeholder={lang === 'hi' ? '10 अंकों का मोबाइल नंबर' : '10-digit Mobile Number'}
                              className="px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            />
                            <input
                              required
                              type="date"
                              value={srvDate}
                              onChange={(e) => setSrvDate(e.target.value)}
                              className="px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            />
                            <select
                              value={srvSlot}
                              onChange={(e) => setSrvSlot(e.target.value)}
                              className="px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            >
                              <option>10:00 AM - 12:00 PM</option>
                              <option>12:00 PM - 02:00 PM</option>
                              <option>03:00 PM - 05:00 PM</option>
                              <option>05:00 PM - 07:00 PM</option>
                            </select>
                            <input
                              required
                              value={srvAddress}
                              onChange={(e) => setSrvAddress(e.target.value)}
                              placeholder={lang === 'hi' ? 'पूरा सर्विस पता' : 'Full Service Address'}
                              className="sm:col-span-2 px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            />
                            <input
                              required
                              maxLength={6}
                              value={srvPincode}
                              onChange={(e) => setSrvPincode(e.target.value.replace(/\D/g, ''))}
                              placeholder={lang === 'hi' ? '6 अंकों का पिनकोड' : '6-digit Pincode'}
                              className="px-3.5 py-2 text-sm font-mono border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            />
                            <select
                              value={srvState}
                              onChange={(e) => setSrvState(e.target.value)}
                              className="px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            >
                              <option value="">{lang === 'hi' ? 'राज्य चुनें' : 'Select State'}</option>
                              {INDIAN_STATES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            <input
                              value={srvCity}
                              onChange={(e) => setSrvCity(e.target.value)}
                              placeholder={lang === 'hi' ? 'शहर (City)' : 'City'}
                              className="px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            />
                            {/* Live Service Area Eligibility Status Banner */}
                            {(srvBreakdown.areaEvaluation.restricted ||
                              srvBreakdown.areaEvaluation.matchedRule) && (
                              <div
                                className={`sm:col-span-2 rounded-lg border px-3 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
                                  srvBreakdown.areaEvaluation.serviceable
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                    : 'bg-rose-50 border-rose-200 text-rose-900'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  {srvBreakdown.areaEvaluation.serviceable ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  {lang === 'hi'
                                    ? srvBreakdown.areaEvaluation.reasonHi
                                    : srvBreakdown.areaEvaluation.reasonEn}
                                </span>
                                {srvBreakdown.areaEvaluation.serviceable &&
                                  srvBreakdown.areaCharge > 0 && (
                                    <span className="font-mono font-bold">
                                      {lang === 'hi' ? 'एरिया चार्ज' : 'Area Charge'}: +
                                      {formatINR(srvBreakdown.areaCharge)}
                                    </span>
                                  )}
                              </div>
                            )}
                            <div className="sm:col-span-2 flex items-center justify-between gap-2 px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs">
                              <span className="text-emerald-900 truncate">
                                {srvBrowserPoint
                                  ? `GPS Verified (${srvBrowserPoint.lat.toFixed(4)}, ${srvBrowserPoint.lng.toFixed(4)})`
                                  : detectingSrvGps
                                    ? lang === 'hi'
                                      ? 'GPS लोकेशन मिल रही है...'
                                      : 'Fetching browser GPS...'
                                    : lang === 'hi'
                                      ? 'सटीक लोकेशन के लिए GPS'
                                      : 'Auto-resolves exact drop GPS'}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  setDetectingSrvGps(true);
                                  const pt = await captureBrowserLocation(7500);
                                  if (pt) setSrvBrowserPoint(pt);
                                  setDetectingSrvGps(false);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-800 text-white rounded text-[11px] font-semibold hover:bg-emerald-900 shrink-0"
                              >
                                <LocateFixed className="w-3 h-3" />
                                {srvBrowserPoint
                                  ? lang === 'hi'
                                    ? 'रीफ्रेश'
                                    : 'Refresh'
                                  : lang === 'hi'
                                    ? 'GPS लें'
                                    : 'Use GPS'}
                              </button>
                            </div>
                            <input
                              maxLength={300}
                              value={srvCustomerNote}
                              onChange={(e) => setSrvCustomerNote(e.target.value)}
                              placeholder={lang === 'hi' ? 'कोई विशेष नोट (वैकल्पिक)' : 'Optional note for technician'}
                              className="sm:col-span-2 px-3.5 py-2 text-xs border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-800/20 focus:border-emerald-800"
                            />
                          </div>
                        </div>

                        {/* Payment Options: Pay Visit Charge First / UPI QR Full / COD */}
                        <div className="space-y-2.5 pt-2 border-t border-stone-100">
                          <p className="text-xs font-bold text-stone-800">
                            {lang === 'hi' ? 'पेमेंट विकल्प चुनें' : 'Select Payment Option'}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {srvAllowedPayments.includes('upi_visit_first') && (
                              <button
                                type="button"
                                onClick={() => setSrvPaymentOption('upi_visit_first')}
                                className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                                  srvPaymentOption === 'upi_visit_first'
                                    ? 'border-emerald-900 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-900/20'
                                    : 'border-stone-200 bg-white hover:bg-stone-50'
                                }`}
                              >
                                <p className="font-bold flex items-center gap-1">
                                  <QrCode className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                                  {lang === 'hi' ? 'पहले विजिट चार्ज दें' : 'Pay Visit First'}
                                </p>
                                <p className="text-[11px] font-mono text-emerald-800 mt-0.5">
                                  {lang === 'hi' ? 'अभी:' : 'Now:'} {formatINR(srvBreakdown.visitPayableNow)}
                                </p>
                                <p className="text-[10px] text-stone-500">
                                  {lang === 'hi' ? 'बाकी सर्विस पर:' : 'Rest later:'}{' '}
                                  {formatINR(srvBreakdown.balanceAfterVisitPay)}
                                </p>
                              </button>
                            )}
                            {srvAllowedPayments.includes('upi_full') && (
                              <button
                                type="button"
                                onClick={() => setSrvPaymentOption('upi_full')}
                                className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                                  srvPaymentOption === 'upi_full'
                                    ? 'border-emerald-900 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-900/20'
                                    : 'border-stone-200 bg-white hover:bg-stone-50'
                                }`}
                              >
                                <p className="font-bold flex items-center gap-1">
                                  <QrCode className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                                  {lang === 'hi' ? 'पूरा ऑनलाइन (UPI QR)' : 'Full UPI QR'}
                                </p>
                                <p className="text-[11px] font-mono text-emerald-800 mt-0.5">
                                  {formatINR(srvBreakdown.totalEstimate)}
                                </p>
                                <p className="text-[10px] text-stone-500">
                                  {lang === 'hi' ? 'PhonePe / GPay / Paytm' : 'Scan QR & confirm'}
                                </p>
                              </button>
                            )}
                            {srvAllowedPayments.includes('cod') && (
                              <button
                                type="button"
                                onClick={() => setSrvPaymentOption('cod')}
                                className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                                  srvPaymentOption === 'cod'
                                    ? 'border-stone-900 bg-stone-100 text-stone-950 ring-1 ring-stone-900/15'
                                    : 'border-stone-200 bg-white hover:bg-stone-50'
                                }`}
                              >
                                <p className="font-bold flex items-center gap-1">
                                  <Wallet className="w-3.5 h-3.5 text-stone-700 shrink-0" />
                                  {lang === 'hi' ? 'कैश ऑन डिलीवरी' : 'Cash on Service'}
                                </p>
                                <p className="text-[11px] font-mono text-stone-700 mt-0.5">
                                  {formatINR(srvBreakdown.totalEstimate)}
                                </p>
                                <p className="text-[10px] text-stone-500">
                                  {lang === 'hi' ? 'विजिट / काम होने पर दें' : 'Pay on visit/delivery'}
                                </p>
                              </button>
                            )}
                          </div>

                          {/* UPI QR Checkout Box */}
                          {(srvPaymentOption === 'upi_full' || srvPaymentOption === 'upi_visit_first') &&
                            srvUpiConfig && (
                              <UpiCheckoutBox
                                config={srvUpiConfig}
                                storeName={selectedService.merchantName || settings.storeName}
                                amount={
                                  srvPaymentOption === 'upi_visit_first'
                                    ? srvBreakdown.visitPayableNow
                                    : srvBreakdown.totalEstimate
                                }
                                lang={lang}
                                contextLabel={
                                  srvPaymentOption === 'upi_visit_first'
                                    ? `${selectedService.name} — Visit Fee`
                                    : `${selectedService.name} — Service Booking`
                                }
                                utrNumber={srvUpiUtr}
                                onChangeUtrNumber={setSrvUpiUtr}
                                paymentConfirmed={srvUpiConfirmed}
                                onChangePaymentConfirmed={setSrvUpiConfirmed}
                                qrModalOpen={srvUpiModalOpen}
                                onQrModalOpenChange={setSrvUpiModalOpen}
                              />
                            )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Pinned Modal Footer */}
                  <div className="shrink-0 border-t border-stone-200 bg-stone-50 px-3.5 py-2.5 sm:px-5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="text-xs text-stone-700 tabular-nums">
                      <span className="font-medium">
                        {lang === 'hi' ? 'अभी देय:' : 'Payable Now:'}{' '}
                      </span>
                      <strong className="text-base text-emerald-950">
                        {srvPaymentOption === 'upi_visit_first'
                          ? formatINR(srvBreakdown.visitPayableNow)
                          : srvPaymentOption === 'upi_full'
                            ? formatINR(srvBreakdown.totalEstimate)
                            : formatINR(0) + (lang === 'hi' ? ' (COD)' : ' (COD)')}
                      </strong>
                      {srvPaymentOption === 'upi_visit_first' && (
                        <span className="block sm:inline sm:ml-2 text-[10px] text-stone-500">
                          {lang === 'hi'
                            ? `(बाकी ${formatINR(srvBreakdown.balanceAfterVisitPay)} बाद में)`
                            : `(${formatINR(srvBreakdown.balanceAfterVisitPay)} later)`}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setSrvUpiModalOpen(false);
                          setSelectedService(null);
                        }}
                        className="px-3.5 py-2 text-xs sm:text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 transition-colors"
                      >
                        {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                      </button>
                      {(srvPaymentOption === 'upi_full' || srvPaymentOption === 'upi_visit_first') &&
                      srvUpiConfig?.requireUtrConfirmation &&
                      (!isValidUtrNumber(srvUpiUtr) || !srvUpiConfirmed) &&
                      srvBreakdown.areaEvaluation.serviceable ? (
                        <button
                          type="button"
                          onClick={() => setSrvUpiModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 bg-emerald-900 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-emerald-950 transition-colors"
                        >
                          <QrCode className="w-4 h-4 shrink-0" />
                          {lang === 'hi' ? 'QR स्कैन व वेरीफाई करें' : 'Scan QR & Verify'}
                        </button>
                      ) : (
                        <button
                          disabled={submittingBooking || !srvBreakdown.areaEvaluation.serviceable}
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 bg-emerald-900 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          <Calendar className="w-4 h-4 shrink-0" />
                          {!srvBreakdown.areaEvaluation.serviceable
                            ? lang === 'hi'
                              ? 'एरिया में उपलब्ध नहीं'
                              : 'Area Unavailable'
                            : submittingBooking
                              ? lang === 'hi'
                                ? 'बुक हो रहा है...'
                                : 'Scheduling...'
                              : lang === 'hi'
                                ? 'बुकिंग कन्फर्म करें'
                                : 'Confirm Booking'}
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              </div>
            )}

            {bookings.length > 0 && (
              <div className="bg-white border border-stone-200 rounded-xl p-6">
                <h2 className="text-base font-semibold mb-4">Your Scheduled Services</h2>
                <div className="divide-y divide-stone-100">
                  {bookings.map((b) => (
                    <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium text-stone-900">{b.serviceName}</p>
                        <p className="text-xs text-stone-500">
                          {b.preferredDate} · {b.timeSlot} · Pincode {b.pincode}
                          {b.assignedTech ? ` · Technician: ${b.assignedTech}` : ''}
                        </p>
                        {(b.visitCharge || b.timeCharge || b.dayCharge || b.paymentOption) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                            {b.billingMode && (
                              <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 uppercase">
                                {b.billingMode}
                              </span>
                            )}
                            {(b.visitCharge || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-900">
                                Visit: {formatINR(b.visitCharge || 0)}
                                {b.distanceKm ? ` (${b.distanceKm} km)` : ''}
                              </span>
                            )}
                            {(b.timeCharge || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-900">
                                {b.timeHours || 1} hr: {formatINR(b.timeCharge || 0)}
                              </span>
                            )}
                            {(b.dayCharge || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900">
                                {b.daysCount || 1} day: {formatINR(b.dayCharge || 0)}
                              </span>
                            )}
                            {((b.areaCharge || 0) > 0 || b.matchedAreaLabel) && (
                              <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-900">
                                {b.matchedAreaLabel || (lang === 'hi' ? 'एरिया' : 'Area')}
                                {(b.areaCharge || 0) > 0 ? `: +${formatINR(b.areaCharge || 0)}` : ''}
                              </span>
                            )}
                            {b.paymentOption && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-900">
                                {b.paymentOption === 'upi_visit_first'
                                  ? `Visit Paid First (${formatINR(b.paidUpfrontAmount || 0)})`
                                  : b.paymentOption === 'upi_full'
                                    ? 'UPI Full'
                                    : 'COD'}
                              </span>
                            )}
                            {b.upiUtr && (
                              <span className="px-1.5 py-0.5 rounded bg-stone-100 font-mono text-stone-700">
                                UTR: {b.upiUtr}
                              </span>
                            )}
                          </div>
                        )}
                        {(b.dropFormattedAddress || isValidLatLng(b.dropLat, b.dropLng)) && (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-emerald-900">
                            <span className="truncate max-w-md">
                              Exact Drop: {b.dropFormattedAddress || b.address}
                            </span>
                            <a
                              href={buildGoogleMapsPinUrl({
                                lat: b.dropLat,
                                lng: b.dropLng,
                                address: b.dropFormattedAddress || `${b.address}, ${b.pincode}`,
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold underline hover:text-emerald-700"
                            >
                              <Navigation className="w-3 h-3" />
                              Google Maps
                            </a>
                          </div>
                        )}

                        {/* Inline Completion OTP, One-tap Technician Card & Proof Photos */}
                        {(b.serviceOtp || b.assignedTech || b.beforePhotoUrl || b.afterPhotoUrl) && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                            {b.serviceOtp && b.status !== 'completed' && b.status !== 'cancelled' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 font-semibold">
                                <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                                {lang === 'hi' ? 'पूर्णता OTP:' : 'Completion OTP:'}{' '}
                                <strong className="font-mono tracking-widest text-xs">
                                  {b.serviceOtp}
                                </strong>
                              </span>
                            )}
                            {b.status === 'completed' && b.serviceOtpVerified && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {lang === 'hi' ? 'OTP से सत्यापित पूर्ण' : 'Verified Complete'}
                              </span>
                            )}
                            {b.assignedTech && (
                              <span className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-950 font-medium">
                                <span>
                                  {lang === 'hi' ? 'टेक्नीशियन:' : 'Tech:'}{' '}
                                  <strong>{b.assignedTech}</strong>
                                </span>
                                {b.assignedTechPhone && (
                                  <>
                                    <a
                                      href={`tel:${b.assignedTechPhone}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold hover:bg-emerald-800"
                                    >
                                      <Phone className="w-2.5 h-2.5" />
                                      {lang === 'hi' ? 'कॉल' : 'Call'}
                                    </a>
                                    <a
                                      href={buildWhatsAppLink(
                                        b.assignedTechPhone,
                                        lang === 'hi'
                                          ? `नमस्ते ${b.assignedTech}, मेरी सर्विस बुकिंग (${b.serviceName}) के बारे में बात करनी है।`
                                          : `Hello ${b.assignedTech}, reaching out regarding my service booking (${b.serviceName}).`,
                                      )}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-emerald-300 text-emerald-800 text-[10px] font-bold hover:bg-emerald-50"
                                    >
                                      <MessageCircle className="w-2.5 h-2.5" />
                                      WA
                                    </a>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        )}

                        {(b.beforePhotoUrl || b.afterPhotoUrl) && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {b.beforePhotoUrl && (
                              <div className="space-y-0.5">
                                <span className="block text-[9px] font-bold uppercase text-stone-500">
                                  {lang === 'hi' ? 'पहले' : 'Before'}
                                </span>
                                <img
                                  src={b.beforePhotoUrl}
                                  alt="Before service"
                                  className="w-16 h-12 rounded-md object-cover border border-stone-200"
                                />
                              </div>
                            )}
                            {b.afterPhotoUrl && (
                              <div className="space-y-0.5">
                                <span className="block text-[9px] font-bold uppercase text-emerald-700">
                                  {lang === 'hi' ? 'बाद में' : 'After'}
                                </span>
                                <img
                                  src={b.afterPhotoUrl}
                                  alt="After service"
                                  className="w-16 h-12 rounded-md object-cover border border-emerald-200"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="text-right space-y-1">
                        <span className="font-semibold tabular-nums block">{formatINR(b.price)}</span>
                        {(b.balanceDue || 0) > 0 && b.paymentOption === 'upi_visit_first' && (
                          <span className="text-[10px] text-amber-700 block">
                            Due: {formatINR(b.balanceDue || 0)}
                          </span>
                        )}
                        <span className="text-xs font-medium uppercase text-emerald-800 block">
                          {b.status}
                        </span>
                        <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setReceiptModalItem(buildUnifiedItemFromBooking(b))}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold ${
                              b.paymentStatus === 'paid' || b.paymentStatus === 'visit_paid'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            <Receipt className="w-3 h-3" />
                            {lang === 'hi' ? 'रसीद' : 'Receipt'}
                          </button>
                          {settings.whatsappNumber && (
                            <a
                              href={buildWhatsAppLink(
                                settings.whatsappNumber,
                                buildServiceBookingWhatsAppText({
                                  booking: b,
                                  storeName: settings.storeName,
                                  lang,
                                }),
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold hover:bg-emerald-100"
                            >
                              <MessageCircle className="w-3 h-3" />
                              WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Track Order & GST Invoices Section */}
        {section === 'track' && (
          <section className="max-w-5xl mx-auto px-6 py-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-stone-900">
                  Live Order Tracking &amp; GST Bills
                </h1>
                <p className="text-sm text-stone-600 mt-1">
                  Track shipment status, courier AWB, assigned delivery partner, and download GST invoices.
                </p>
              </div>
              <input
                type="text"
                value={trackQuery}
                onChange={(e) => setTrackQuery(e.target.value)}
                placeholder="Search Order # or AWB..."
                className="px-3.5 py-2 text-sm bg-white border border-stone-200 rounded-lg w-64"
              />
            </div>

            {!user ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
                <p className="text-sm text-stone-600 mb-4">
                  Sign in with Google to view your live orders, delivery OTPs, and downloadable GST invoices.
                </p>
                <button
                  onClick={onSignIn}
                  className="px-5 py-2.5 bg-emerald-900 text-white text-sm font-medium rounded-lg hover:bg-emerald-950"
                >
                  Sign in with Google
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {onToggleLiveTrackingConsent && (orders.some((o) => o.status !== 'delivered' && o.status !== 'cancelled') || bookings.some((b) => b.status !== 'completed' && b.status !== 'cancelled')) && (
                  <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-800 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-emerald-950">
                          Live Customer Drop Location Sharing (Until Handover)
                        </p>
                        <p className="text-[11px] text-emerald-800">
                          Shares your live browser GPS with Admin, Merchant, Staff &amp; assigned Delivery Boy until your order is delivered, then automatically stops.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleLiveTrackingConsent(!liveTrackingConsent)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        liveTrackingConsent
                          ? 'bg-emerald-800 text-white hover:bg-emerald-900'
                          : 'bg-white border border-stone-300 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {liveTrackingConsent ? 'Live GPS Active · Pause' : 'Resume Live GPS'}
                    </button>
                  </div>
                )}

                {reorderNotice && (
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                    <span className="font-medium">{reorderNotice}</span>
                    <button
                      type="button"
                      onClick={() => setReorderNotice('')}
                      aria-label="Dismiss reorder notice"
                      className="text-emerald-800 hover:text-emerald-950 p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {visibleOrders.length > 0 && (() => {
                  const totalSpent = visibleOrders
                    .filter((o) => o.status !== 'cancelled' && o.status !== 'refunded')
                    .reduce((s, o) => s + (o.grandTotal || 0), 0);
                  const deliveredCount = visibleOrders.filter((o) => o.status === 'delivered').length;
                  const latestOrder = visibleOrders[0];
                  return (
                    <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 sm:gap-7 text-xs tabular-nums">
                        <div>
                          <p className="text-[11px] text-stone-500">Total Orders</p>
                          <p className="text-base font-bold text-stone-900 mt-0.5">{visibleOrders.length}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-stone-500">Total Spent</p>
                          <p className="text-base font-bold text-emerald-900 mt-0.5">{formatINR(totalSpent)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-stone-500">Delivered &amp; GST Ready</p>
                          <p className="text-base font-bold text-stone-900 mt-0.5">{deliveredCount}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-stone-500">Store Wallet Credit</p>
                          <p className="text-base font-bold text-emerald-900 mt-0.5 font-mono tabular-nums inline-flex items-center gap-1">
                            <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                            {formatINR(walletBalance)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReorderOrder(latestOrder)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reorder Latest ({latestOrder.orderNumber})
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const { downloadGstInvoicePdf } = await import('../utils/commerceHelpers');
                            downloadGstInvoicePdf(latestOrder, settings);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-50 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-800" />
                          Latest Invoice PDF
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {visibleOrders.length === 0 ? (
                  <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
                    <p className="text-sm text-stone-600">No orders found yet. Place your first order from the shop.</p>
                  </div>
                ) : (
                  visibleOrders.map((order) => (
                    <div key={order.id} className="cv-auto-row bg-white border border-stone-200 rounded-xl p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-stone-100">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                            <span className="font-mono font-semibold text-stone-900">{order.orderNumber}</span>
                            <span>·</span>
                            <span>{order.channel.toUpperCase()}</span>
                            <span>·</span>
                            <span>{order.paymentMethod.toUpperCase()}</span>
                            {order.riderArrivedAtDrop && order.status !== 'delivered' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                                <BellRing className="w-3 h-3 animate-bell-ring" />
                                Rider at Doorstep
                              </span>
                            )}
                            {!order.riderArrivedAtDrop &&
                              order.geofenceAlertSent &&
                              order.status !== 'delivered' &&
                              order.status !== 'cancelled' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold">
                                  <Navigation className="w-3 h-3" />
                                  Approaching · Within{' '}
                                  {typeof order.geofenceDistanceMeters === 'number'
                                    ? order.geofenceDistanceMeters < 1000
                                      ? `${Math.round(order.geofenceDistanceMeters)} m`
                                      : `${(order.geofenceDistanceMeters / 1000).toFixed(1)} km`
                                    : '500 m'}
                                </span>
                              )}
                          </div>
                          <p className="text-sm text-stone-700 mt-1">
                            {order.customerName} — {order.dropFormattedAddress || `${order.address}, ${order.state} (${order.pincode})`}
                          </p>
                          {(isValidLatLng(order.dropLat, order.dropLng) || order.dropFormattedAddress) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px]">
                              <a
                                href={buildGoogleMapsPinUrl({
                                  lat: order.dropLat,
                                  lng: order.dropLng,
                                  address: order.dropFormattedAddress || `${order.address}, ${order.city}, ${order.pincode}`,
                                })}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                              >
                                <MapPin className="w-3 h-3" />
                                Open Drop Pin in Google Maps
                              </a>
                              {isValidLatLng(order.riderLiveLat, order.riderLiveLng) && order.status !== 'delivered' && (
                                <a
                                  href={buildGoogleMapsDirectionsUrl({
                                    originLat: order.riderLiveLat,
                                    originLng: order.riderLiveLng,
                                    lat: order.dropLat,
                                    lng: order.dropLng,
                                    address: order.dropFormattedAddress || order.address,
                                  })}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                                >
                                  <Navigation className="w-3 h-3" />
                                  Track Rider Live on Maps
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                            {order.status.replace(/_/g, ' ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTimelineOrderId(order.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-50 text-sky-900 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {order.status === 'pending' || order.status === 'confirmed'
                              ? 'Timeline / Cancel'
                              : 'Timeline'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReceiptModalItem(buildUnifiedItemFromOrder(order))}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg whitespace-nowrap ${
                              order.paymentStatus === 'paid'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            {lang === 'hi' ? 'रसीद' : 'Receipt'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSuccessModalOrder(order)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            {lang === 'hi' ? 'PDF + QR' : 'PDF + QR'}
                          </button>
                          <a
                            href={buildWhatsAppLink(
                              order.customerPhone || settings.whatsappNumber,
                              buildWhatsAppBillShareText({
                                order,
                                storeName: settings.storeName,
                                lang,
                              }),
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {lang === 'hi' ? 'बिल शेयर' : 'Share Bill'}
                          </a>
                          {(order.deliveryBoyName || order.courierPartner) && order.status !== 'delivered' && order.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setManualBuyerModal({ orderId: order.id, mode: 'rider' })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              Rider Info &amp; Live GPS
                            </button>
                          )}
                          {order.deliveryOtp && order.status !== 'delivered' && order.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setManualBuyerModal({ orderId: order.id, mode: 'otp' })}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                                order.riderArrivedAtDrop
                                  ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
                                  : 'bg-stone-100 text-stone-800 border-stone-200 hover:bg-stone-200'
                              }`}
                            >
                              <BellRing className="w-3.5 h-3.5" />
                              Show Doorbell OTP
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleReorderOrder(order)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reorder
                          </button>
                          <button
                            onClick={async () => {
                              const { downloadGstInvoicePdf } = await import('../utils/commerceHelpers');
                              downloadGstInvoicePdf(order, settings);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-200 rounded-lg hover:bg-stone-50 whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            GST Bill PDF
                          </button>
                          {(order.status === 'return_requested' ||
                            order.status === 'returned' ||
                            order.status === 'refunded') && (
                            <button
                              type="button"
                              onClick={async () => {
                                const { downloadGstCreditNotePdf } = await import('../utils/commerceHelpers');
                                downloadGstCreditNotePdf(order, settings);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-rose-200 bg-rose-50 text-rose-900 rounded-lg hover:bg-rose-100 whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Credit Note PDF
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 text-xs">
                        <div>
                          <p className="text-stone-500 mb-1">Items ({order.items.length})</p>
                          {order.items.map((it, idx) => (
                            <p key={idx} className="text-stone-800">
                              {it.name} × {it.qty}
                            </p>
                          ))}
                        </div>
                        <div>
                          <p className="text-stone-500 mb-1">Dispatch &amp; Delivery</p>
                          <p className="text-stone-800 flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-stone-400" />
                            {order.courierPartner || order.deliveryBoyName || 'Preparing dispatch'}
                          </p>
                          {order.deliveryBoyPhone && (
                            <p className="text-stone-600 mt-0.5">
                              Rider Ph: <a href={`tel:${order.deliveryBoyPhone}`} className="font-mono underline">{order.deliveryBoyPhone}</a>
                            </p>
                          )}
                          {order.awbNumber && (
                            <p className="font-mono text-stone-600 mt-0.5">AWB: {order.awbNumber}</p>
                          )}
                          {order.deliveryTimeSlot && (
                            <p className="text-stone-700 mt-0.5 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-emerald-800" />
                              Slot: {order.deliveryTimeSlot}
                            </p>
                          )}
                          {order.deliveryOtp && order.status !== 'delivered' && (
                            <p className="font-mono text-emerald-800 font-semibold mt-0.5">
                              Delivery OTP: {order.deliveryOtp}
                            </p>
                          )}
                          {(order.warrantyMonths || order.warrantyExpiresAt || order.serialNumbers) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${
                                  order.warrantyExpiresAt &&
                                  order.warrantyExpiresAt < new Date().toISOString().slice(0, 10)
                                    ? 'bg-stone-100 text-stone-600 border-stone-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}
                              >
                                <ShieldCheck className="w-3 h-3" />
                                {order.warrantyMonths
                                  ? `${order.warrantyMonths} mo Warranty`
                                  : 'Warranty'}
                                {order.warrantyExpiresAt
                                  ? order.warrantyExpiresAt < new Date().toISOString().slice(0, 10)
                                    ? ` · Expired ${order.warrantyExpiresAt}`
                                    : ` · Till ${order.warrantyExpiresAt}`
                                  : ''}
                              </span>
                              {order.serialNumbers && (
                                <span className="font-mono text-[10px] text-stone-600 bg-stone-100 px-1.5 py-0.5 rounded">
                                  S/N: {order.serialNumbers}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="sm:text-right tabular-nums">
                          <p className="text-stone-500 mb-1">Payment Summary</p>
                          <p className="text-sm font-semibold text-stone-900">
                            Total: {formatINR(order.grandTotal)}
                          </p>
                          <p className="text-stone-600">
                            Paid: {formatINR(order.amountPaid)} · Due: {formatINR(order.balanceDue)}
                          </p>
                        </div>
                      </div>

                      {(order.podSignatureDataUrl || order.podPhotoDataUrl) && (
                        <div className="mt-4 pt-3 border-t border-stone-100">
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs">
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-semibold text-emerald-950 flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                Proof of Delivery Verified
                              </p>
                              <p className="text-[11px] text-emerald-800 truncate">
                                Received by {order.podRecipientName || order.customerName}
                                {order.podSignedAtIso &&
                                !Number.isNaN(new Date(order.podSignedAtIso).getTime())
                                  ? ` · ${new Date(order.podSignedAtIso).toLocaleString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {order.podPhotoDataUrl && (
                                <img
                                  src={order.podPhotoDataUrl}
                                  alt={`Delivery photo proof for ${order.orderNumber}`}
                                  className="h-12 w-16 bg-white rounded border border-emerald-200 object-cover shrink-0"
                                />
                              )}
                              {order.podSignatureDataUrl && (
                                <img
                                  src={order.podSignatureDataUrl}
                                  alt={`Delivery signature for ${order.orderNumber}`}
                                  className="h-12 w-32 bg-white rounded border border-emerald-200 object-contain p-1 shrink-0"
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Returns & Refunds Section */}
                      {order.status === 'delivered' && onRequestReturnOrder && (
                        <div className="mt-4 pt-3 border-t border-stone-100">
                          {returnFormOrderId === order.id ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                setSubmittingReturn(true);
                                try {
                                  const ok = await onRequestReturnOrder(
                                    order,
                                    returnReason,
                                    returnNote,
                                  );
                                  if (ok) {
                                    setReturnFormOrderId(null);
                                    setReturnNote('');
                                    setReorderNotice(
                                      `Return request submitted for ${order.orderNumber}.`,
                                    );
                                  }
                                } finally {
                                  setSubmittingReturn(false);
                                }
                              }}
                              className="bg-stone-50 border border-stone-200 rounded-lg p-3 space-y-2.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-stone-900">
                                  Request Return / Refund
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setReturnFormOrderId(null)}
                                  className="text-stone-500 hover:text-stone-800"
                                >
                                  Cancel
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <select
                                  value={returnReason}
                                  onChange={(e) => setReturnReason(e.target.value)}
                                  className="px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white"
                                >
                                  <option value="Damaged item">Damaged item</option>
                                  <option value="Wrong item received">Wrong item received</option>
                                  <option value="Quality issue">Quality issue</option>
                                  <option value="Missing parts">Missing parts</option>
                                  <option value="Size or fit mismatch">Size or fit mismatch</option>
                                </select>
                                <input
                                  value={returnNote}
                                  onChange={(e) => setReturnNote(e.target.value)}
                                  placeholder="Optional note for store team..."
                                  className="px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={submittingReturn}
                                className="px-3.5 py-1.5 bg-amber-700 text-white font-semibold rounded-lg hover:bg-amber-800 disabled:opacity-50"
                              >
                                {submittingReturn ? 'Submitting...' : 'Submit Return Request'}
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnFormOrderId(order.id);
                                setReturnReason('Damaged item');
                                setReturnNote('');
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 hover:text-amber-950"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Request Return / Refund
                            </button>
                          )}
                        </div>
                      )}

                      {(order.status === 'return_requested' ||
                        order.status === 'returned' ||
                        order.status === 'refunded') && (
                        <div className="mt-4 pt-3 border-t border-stone-100">
                          <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong>
                                {order.status === 'return_requested'
                                  ? 'Return Requested'
                                  : order.status === 'refunded'
                                    ? `Refund Processed (${formatINR(order.refundAmount ?? order.grandTotal)})`
                                    : 'Return Approved'}
                              </strong>
                              {order.returnReason ? ` · ${order.returnReason}` : ''}
                            </span>
                            {order.returnNote && (
                              <span className="text-[11px] text-amber-800">&ldquo;{order.returnNote}&rdquo;</span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
            {allowDeliverAnyWebsite && onCreateExternalDeliveryOrder && (
              <div className="mt-8 bg-white border border-stone-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-emerald-800" />
                    Deliver a Product from Any Other Website
                  </p>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Paste any Amazon, Flipkart, Meesho, or store link to book pickup &amp; doorstep delivery.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => (user ? setExternalDeliveryOpen(true) : onSignIn())}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Schedule Website Delivery
                </button>
              </div>
            )}

            {user && (
              <Suspense fallback={<PageLoadingFallback compact label="Loading account tools…" />}>
                <div className="mt-6 space-y-5">
                  <BuyerPassbookCard
                    customer={customers.find((c) => c.ownerUid === user.uid) || null}
                    khataEntries={khataEntries}
                    emiPlans={emiPlans}
                    settings={settings}
                  />
                  <BuyerReorderListsCard
                    products={products}
                    onAddToCart={(product) => onAddToCart(product)}
                  />
                  <CustomerBranchesCard
                    userKey={user.uid}
                    onUseBranchInCheckout={(br: SavedGstBranch) => {
                      setShowB2bInvoice(Boolean(br.gstin || br.companyName));
                      setBusinessCompanyName(br.companyName);
                      setBusinessGstin(br.gstin);
                      setAddress(br.address);
                      if (br.city) setCity(br.city);
                      if (br.state) setStateName(br.state);
                      if (br.pincode) setPincode(br.pincode);
                      setBagOpen(true);
                    }}
                  />
                  <BuyerSubscriptionsCard
                    subscriptions={subscriptions.filter((s) => s.customerUid === user.uid)}
                    onUpdateSubscription={onUpdateSubscription}
                  />
                  <BuyerReferralCard
                    referralCode={
                      customers.find((c) => c.ownerUid === user.uid)?.referralCode ||
                      makeReferralCode(user.uid)
                    }
                    referrals={referrals.filter((r) => r.referrerUid === user.uid)}
                    settings={settings}
                  />
                  {onCreateTicket && (
                    <BuyerSupportTicketsCard
                      orders={visibleOrders}
                      tickets={supportTickets.filter((t) => t.customerUid === user.uid)}
                      onCreateTicket={onCreateTicket}
                    />
                  )}
                </div>
              </Suspense>
            )}
          </section>
        )}
      </main>

      {normalizeGreetingSliderConfig(settings.greetingSliderConfig).position === 'before_footer' && (
        <StorefrontGreetingBannerStrip
          cards={greetingCards}
          settings={settings}
          products={products}
          onOpenProduct={(product) => {
            setSection('shop');
            openProductDetail(product);
          }}
          onOpenServices={() => setSection('services')}
        />
      )}

      {/* Quiet Footer */}
      <footer className="border-t border-stone-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-6 py-7 space-y-5 text-xs text-stone-500">
          <StorefrontInfoFooterSection settings={settings} />
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="font-semibold text-stone-800">{settings.storeName}</span>
              <span className="mx-2">·</span>
              <span>GSTIN {settings.gstin}</span>
              <span className="mx-2">·</span>
              <span>{settings.customDomain}</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              {onOpenDeliveryApp && (
                <button
                  type="button"
                  onClick={onOpenDeliveryApp}
                  className="inline-flex items-center gap-1.5 hover:text-stone-900 font-medium text-emerald-900"
                >
                  <Bike className="w-3.5 h-3.5" />
                  Delivery Boy App (Download &amp; Share)
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAndroidApp('apk')}
                className="hover:text-stone-900"
              >
                Mobile App &amp; APK Kit
              </button>
              <button
                type="button"
                onClick={() => onOpenAndroidApp('share')}
                className="inline-flex items-center gap-1 hover:text-stone-900"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share App
              </button>
              {!user ? (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 text-stone-700 font-medium hover:bg-stone-50 hover:text-stone-900"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Merchant / Staff / Admin Sign In
                </button>
              ) : (
                !hasFooterWorkspaceControls && (
                  <div className="inline-flex items-center gap-2 text-[11px] text-stone-500">
                    <span>Signed in: {user.email}</span>
                    {onSignOut && (
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="inline-flex items-center gap-1 px-2 py-1 border border-stone-200 rounded-md hover:bg-stone-50 text-stone-700"
                      >
                        <LogOut className="w-3 h-3" />
                        Sign Out
                      </button>
                    )}
                  </div>
                )
              )}
            </div>
          </div>

          {hasFooterWorkspaceControls && (
            <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-900 text-white font-semibold uppercase tracking-wide">
                  <Shield className="w-3 h-3" />
                  {isAdmin
                    ? 'Admin Workspace'
                    : partnerAccess?.role === 'staff'
                      ? 'Staff Access'
                      : 'Merchant Access'}
                </span>
                <span className="text-stone-500 truncate">
                  {user?.email || partnerAccess?.email}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {allowDeliverAnyWebsite && onCreateExternalDeliveryOrder && (
                  <button
                    type="button"
                    onClick={() => (user ? setExternalDeliveryOpen(true) : onSignIn())}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Deliver Any Website Product
                  </button>
                )}
                {allowPosCrm && (
                  <button
                    type="button"
                    onClick={() => (onOpenPosCrm ? onOpenPosCrm() : onOpenAdmin())}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-800" />
                    Open POS &amp; CRM
                  </button>
                )}
                {allowBusinessOs && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    Business OS
                  </button>
                )}
                {user && onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    title="Sign Out"
                    className="inline-flex items-center gap-1 px-2.5 py-2 border border-stone-200 rounded-lg text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </footer>

      {/* Slide-Over Cart & Checkout Drawer */}
      {bagOpen && (() => {
        const isCenteredBox = orderPageCfg.layout !== 'drawer';
        const boxWidthClass =
          orderPageCfg.boxWidth === 'sm'
            ? 'max-w-lg'
            : orderPageCfg.boxWidth === 'lg'
              ? 'max-w-4xl'
              : 'max-w-2xl';
        return (
        <div
          className={`fixed inset-0 z-50 flex bg-black/45 backdrop-blur-[1px] ${
            isCenteredBox ? 'items-center justify-center p-3 sm:p-6' : 'justify-end'
          }`}
          onClick={handleCloseBag}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full bg-white flex flex-col shadow-2xl overflow-hidden ${
              isCenteredBox
                ? `${boxWidthClass} max-h-[92vh] rounded-2xl border border-stone-200`
                : 'max-w-lg h-full'
            }`}
          >
            <div className="px-5 sm:px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/70">
              <h2 className="text-base font-bold text-stone-900">
                {confirmedOrder
                  ? lang === 'hi'
                    ? 'ऑर्डर कन्फर्म हो गया'
                    : 'Order Confirmed'
                  : orderPageCfg.headerTitle
                    ? `${orderPageCfg.headerTitle} (${cartCount})`
                    : `${lang === 'hi' ? 'शॉपिंग बैग' : 'Shopping Bag'} (${cartCount})`}
              </h2>
              <button
                onClick={handleCloseBag}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {confirmedOrder ? (
                <div className="space-y-5">
                  <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <div className="flex items-center gap-2 text-emerald-900 font-semibold mb-1">
                      <Check className="w-5 h-5" />
                      Order {confirmedOrder.orderNumber} Confirmed
                    </div>
                    <p className="text-xs text-emerald-800">
                      {confirmedOrder.status === 'confirmed'
                        ? lang === 'hi'
                          ? 'आपका ऑर्डर ऑटोमैटिक स्वीकार (Confirmed) हो गया है।'
                          : 'Your order has been auto-accepted (Confirmed).'
                        : 'Instant order alert sent to merchant desk.'}{' '}
                      Delivery OTP:{' '}
                      <span className="font-mono font-semibold">{confirmedOrder.deliveryOtp}</span>
                    </p>
                    {confirmedOrder.deliveryNote &&
                      (confirmedOrder.deliveryNote.includes('UPI UTR:') ||
                        confirmedOrder.deliveryNote.includes('BANK UTR:')) && (
                        <p className="text-[11px] font-mono text-emerald-900 bg-white/80 border border-emerald-200 rounded-md px-2.5 py-1 mt-2">
                          {confirmedOrder.deliveryNote}
                        </p>
                      )}
                  </div>

                  <div className="text-sm space-y-2 border-b border-stone-200 pb-4 tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-stone-500">Grand Total (Incl. GST)</span>
                      <span className="font-semibold">{formatINR(confirmedOrder.grandTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Amount Paid Now</span>
                      <span>{formatINR(confirmedOrder.amountPaid)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Balance Due (COD)</span>
                      <span>{formatINR(confirmedOrder.balanceDue)}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      onClick={async () => {
                        const { downloadGstInvoicePdf } = await import('../utils/commerceHelpers');
                        downloadGstInvoicePdf(confirmedOrder, settings);
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-stone-900 text-white text-sm font-medium rounded-lg hover:bg-stone-800"
                    >
                      <Download className="w-4 h-4" />
                      Download GST Tax Invoice (PDF)
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptModalItem(buildUnifiedItemFromOrder(confirmedOrder))}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-50 text-emerald-900 border border-emerald-200 text-sm font-semibold rounded-lg hover:bg-emerald-100"
                    >
                      <Receipt className="w-4 h-4" />
                      {lang === 'hi' ? 'पेमेंट रसीद देखें' : 'View Payment Receipt'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSuccessModalOrder(confirmedOrder)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-50 text-amber-900 border border-amber-200 text-sm font-semibold rounded-lg hover:bg-amber-100"
                    >
                      <FileText className="w-4 h-4" />
                      {lang === 'hi' ? 'ऑर्डर PDF + QR ट्रैक देखें' : 'Order PDF + QR Track'}
                    </button>
                    <a
                      href={buildWhatsAppLink(
                        settings.whatsappNumber,
                        buildWhatsAppBillShareText({
                          order: confirmedOrder,
                          storeName: settings.storeName,
                          lang,
                        }),
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-emerald-700 text-emerald-900 text-sm font-medium rounded-lg hover:bg-emerald-50"
                    >
                      <MessageCircle className="w-4 h-4" />
                      {lang === 'hi'
                        ? 'WhatsApp पर बिल व ट्रैकिंग लिंक भेजें'
                        : 'Send Bill & Tracking Link on WhatsApp'}
                    </a>
                    <button
                      onClick={() => {
                        setBagOpen(false);
                        setSection('track');
                      }}
                      className="w-full px-4 py-2 text-xs text-stone-600 hover:text-stone-900"
                    >
                      View in Track Orders
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-10 text-center space-y-5">
                  <p className="text-sm text-stone-500">
                    {lang === 'hi'
                      ? 'आपका शॉपिंग बैग अभी खाली है।'
                      : 'Your shopping bag is currently empty.'}
                  </p>
                  {lastOrderSnap && (() => {
                    const matched = matchRepeatOrderProducts(lastOrderSnap, products);
                    if (matched.length === 0) return null;
                    return (
                      <div className="max-w-sm mx-auto text-left p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-emerald-950">
                            {lang === 'hi' ? '1-टैप पिछला ऑर्डर दोहराएँ' : '1-Tap Repeat Last Order'}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-emerald-800">
                            {formatINR(lastOrderSnap.grandTotal)}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 line-clamp-2">
                          {matched.map((m) => `${m.qty}× ${m.product.name}`).join(', ')}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            matched.forEach((m) => {
                              for (let i = 0; i < m.qty; i += 1) {
                                onAddToCart(m.product, m.variantLabel);
                              }
                            });
                            if (savedProfile) {
                              if (savedProfile.customerName) setCustomerName(savedProfile.customerName);
                              if (savedProfile.customerPhone) setCustomerPhone(savedProfile.customerPhone);
                              if (savedProfile.customerEmail) setCustomerEmail(savedProfile.customerEmail);
                              if (savedProfile.address) setAddress(savedProfile.address);
                              if (savedProfile.area) setArea(savedProfile.area);
                              if (savedProfile.city) setCity(savedProfile.city);
                              if (savedProfile.state) setStateName(savedProfile.state);
                              if (savedProfile.pincode) setPincode(savedProfile.pincode);
                            }
                            setRepeatMsg(
                              lang === 'hi'
                                ? 'पिछला ऑर्डर और सेव जानकारी भर दी गई!'
                                : 'Last order items & saved details restored!',
                            );
                          }}
                          className="w-full py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold"
                        >
                          {lang === 'hi'
                            ? `सभी ${matched.length} आइटम दोबारा जोड़ें`
                            : `Reorder All ${matched.length} Item(s)`}
                        </button>
                      </div>
                    );
                  })()}
                  <button
                    onClick={() => setBagOpen(false)}
                    className="px-4 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg"
                  >
                    {lang === 'hi' ? 'खरीदारी जारी रखें' : 'Continue Shopping'}
                  </button>
                </div>
              ) : (
                <form id="checkout-form" onSubmit={(e) => handleCheckoutSubmit(e, 'website')} className="space-y-4">
                  {/* Fast 1-Screen Mobile Checkout Bar with Saved Address Chips */}
                  <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-stone-900 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        {lang === 'hi' ? 'फास्ट 1-स्क्रीन चेकआउट' : 'Fast 1-Screen Checkout'}
                      </span>
                      <span
                        className={`font-semibold px-2 py-0.5 rounded-md ${
                          zoneCheck.serviceable
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {zoneCheck.serviceable
                          ? lang === 'hi'
                            ? `डिलीवरी उपलब्ध (${pincode || 'OK'})`
                            : `Deliverable (${pincode || 'OK'})`
                          : lang === 'hi'
                            ? 'पिनकोड जाँचें'
                            : 'Check Pincode'}
                      </span>
                    </div>
                    {savedAddresses.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        <span className="text-[10px] font-semibold text-stone-500 whitespace-nowrap shrink-0">
                          {lang === 'hi' ? 'सेव पते:' : 'Saved:'}
                        </span>
                        {savedAddresses.map((addr) => {
                          const active =
                            addr.address === address && addr.pincode === pincode;
                          return (
                            <button
                              key={addr.id}
                              type="button"
                              onClick={() => handleApplySavedAddress(addr)}
                              className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition whitespace-nowrap ${
                                active
                                  ? 'bg-emerald-900 text-white border-emerald-900'
                                  : 'bg-white text-stone-800 border-stone-300 hover:border-emerald-600'
                              }`}
                            >
                              {addr.label || addr.city} · {addr.pincode}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {savedProfile && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-emerald-950 truncate">
                          {lang === 'hi'
                            ? 'सेव की गई जानकारी उपलब्ध है'
                            : 'Saved checkout details available'}
                        </p>
                        <p className="text-[11px] text-stone-600 truncate">
                          {[savedProfile.customerName, savedProfile.customerPhone, savedProfile.pincode]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (savedProfile.customerName) setCustomerName(savedProfile.customerName);
                            if (savedProfile.customerPhone) setCustomerPhone(savedProfile.customerPhone);
                            if (savedProfile.customerEmail) setCustomerEmail(savedProfile.customerEmail);
                            if (savedProfile.address) setAddress(savedProfile.address);
                            if (savedProfile.area) setArea(savedProfile.area);
                            if (savedProfile.city) setCity(savedProfile.city);
                            if (savedProfile.state) setStateName(savedProfile.state);
                            if (savedProfile.pincode) setPincode(savedProfile.pincode);
                            setRepeatMsg(
                              lang === 'hi' ? 'जानकारी ऑटो-भर दी गई!' : 'Saved details auto-filled!',
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold"
                        >
                          {lang === 'hi' ? '1-टैप भरें' : 'Auto-fill'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearSavedCheckoutProfile();
                            setSavedProfile(null);
                            setRepeatMsg('');
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold text-stone-500 hover:text-rose-700"
                        >
                          {lang === 'hi' ? 'हटाएँ' : 'Clear'}
                        </button>
                      </div>
                      {repeatMsg && (
                        <p className="w-full text-[11px] font-semibold text-emerald-800">{repeatMsg}</p>
                      )}
                    </div>
                  )}
                  {orderPageCfg.sections.map((sectionCfg) => {
                    if (!sectionCfg.enabled) return null;

                    switch (sectionCfg.key) {
                      case 'freeShippingBar':
                        if (!(settings.freeShippingAbove > 0)) return null;
                        return (() => {
                          const remaining = Math.max(0, settings.freeShippingAbove - cartGross);
                          const pct = Math.min(100, Math.round((cartGross / settings.freeShippingAbove) * 100));
                          return (
                            <div key="freeShippingBar" className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-950">
                                  <Truck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                                  {sectionCfg.label ? (
                                    <span>{sectionCfg.label}</span>
                                  ) : remaining > 0 ? (
                                    <>Add <span className="tabular-nums">{formatINR(remaining)}</span> more for FREE delivery</>
                                  ) : (
                                    <>FREE delivery unlocked!</>
                                  )}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                                  {pct}%
                                </span>
                              </div>
                              <div className="h-2 w-full bg-emerald-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-700 rounded-full transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })();

                      case 'cartRewardBar':
                        if (!(Number(settings.cartRewardThreshold || 0) > 0)) return null;
                        return (() => {
                          const target = Number(settings.cartRewardThreshold || 0);
                          const remaining = Math.max(0, target - cartGross);
                          const pct = Math.min(100, Math.round((cartGross / target) * 100));
                          const label = sectionCfg.label || settings.cartRewardLabel || 'Bonus Reward';
                          return (
                            <div key="cartRewardBar" className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-950">
                                  <Tag className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                  {remaining > 0 ? (
                                    <>
                                      Add <span className="tabular-nums">{formatINR(remaining)}</span> more for {label}
                                    </>
                                  ) : (
                                    <>{label} unlocked!</>
                                  )}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-amber-900 tabular-nums">
                                  {pct}%
                                </span>
                              </div>
                              <div className="h-2 w-full bg-amber-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-amber-500 rounded-full transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })();

                      case 'cartItems':
                        return (
                          <div key="cartItems" className="space-y-1">
                            {sectionCfg.label && (
                              <p className="text-xs font-semibold text-stone-800">{sectionCfg.label}</p>
                            )}
                            <div className="divide-y divide-stone-100">
                              {cart.map(({ product, qty, variantLabel }) => {
                                const eff = getEffectiveUnitPrice(product, qty, variantLabel);
                                const lineKey = `${product.id}__${variantLabel || 'base'}`;
                                return (
                                  <div key={lineKey} className="py-3 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium text-stone-900 truncate">
                                        {product.name}
                                        {variantLabel ? (
                                          <span className="ml-1.5 text-xs font-semibold text-emerald-900">
                                            ({variantLabel})
                                          </span>
                                        ) : null}
                                      </p>
                                      <p className="text-xs text-stone-500 tabular-nums">
                                        {formatINR(eff.unitPrice)} · {product.gstRate}% {t.gstInclusive}
                                        {eff.appliedSlabMinQty ? (
                                          <span className="ml-1.5 text-emerald-800 font-semibold">
                                            · {t.wholesaleBadge} ({eff.appliedSlabMinQty}+)
                                          </span>
                                        ) : null}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => onUpdateCartQty(product.id, -1, variantLabel)}
                                        className="p-1 border border-stone-200 rounded hover:bg-stone-50"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="w-6 text-center text-xs font-mono tabular-nums">{qty}</span>
                                      <button
                                        type="button"
                                        onClick={() => onUpdateCartQty(product.id, 1, variantLabel)}
                                        className="p-1 border border-stone-200 rounded hover:bg-stone-50"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );

                      case 'couponBox':
                        return (
                          <div key="couponBox">
                            <label className="block text-xs font-medium text-stone-700 mb-1.5">
                              {sectionCfg.label || 'Coupon / Offer Code'}
                            </label>
                            <div className="flex gap-2">
                              <input
                                value={couponInput}
                                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                                placeholder="e.g. WELCOME10"
                                className="flex-1 px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={handleApplyCoupon}
                                className="px-3.5 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-stone-800"
                              >
                                Apply
                              </button>
                            </div>
                            {couponError && <p className="text-xs text-red-600 mt-1">{couponError}</p>}
                            {appliedCoupon && couponEval && (
                              couponEval.valid ? (
                                <p className="text-xs text-emerald-800 mt-1">
                                  Applied {appliedCoupon.code} — Saving {formatINR(discountTotal)}
                                  {bestOffer.source !== 'coupon' && bestOffer.amount > 0 && (
                                    <span className="block text-[11px] text-amber-800 mt-0.5">
                                      Better offer auto-applied instead: {bestOffer.label} ({formatINR(bestOffer.amount)} off)
                                    </span>
                                  )}
                                </p>
                              ) : (
                                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 mt-1">
                                  {appliedCoupon.code} paused: {couponEval.reason}
                                </p>
                              )
                            )}
                            {bestOffer.amount > 0 && bestOffer.source === 'bogo' && (
                              <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5 mt-1.5 font-medium">
                                Auto Offer Applied: {bestOffer.label} — Saving {formatINR(bestOffer.amount)}
                              </p>
                            )}
                          </div>
                        );

                      case 'loyaltyWallet':
                        if (!(loyaltyEnabled && user) && !(user && walletBalance > 0)) return null;
                        return (
                          <div key="loyaltyWallet" className="space-y-2.5">
                            {loyaltyEnabled && user && (
                              <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-3 space-y-2 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <p className="font-semibold text-emerald-950">
                                      {sectionCfg.label || 'Loyalty Rewards Balance'}:{' '}
                                      <span className="font-mono tabular-nums">{availableLoyaltyPoints} pts</span>
                                    </p>
                                    <p className="text-[11px] text-emerald-800/80">
                                      Earn {loyaltyPtsPer100} pts per ₹100 on delivered orders · 1 pt = ₹1 off
                                    </p>
                                  </div>
                                  {availableLoyaltyPoints > 0 && (
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 font-semibold text-emerald-950">
                                      <input
                                        type="checkbox"
                                        checked={useLoyaltyPoints}
                                        onChange={(e) => {
                                          setUseLoyaltyPoints(e.target.checked);
                                          if (e.target.checked && !loyaltyPtsToRedeem) {
                                            setLoyaltyPtsToRedeem(String(maxRedeemableHere));
                                          }
                                        }}
                                        className="w-4 h-4 accent-emerald-900 rounded"
                                      />
                                      Redeem
                                    </label>
                                  )}
                                </div>
                                {useLoyaltyPoints && maxRedeemableHere > 0 && (
                                  <div className="flex items-center gap-2 pt-1">
                                    <input
                                      type="number"
                                      min={1}
                                      max={maxRedeemableHere}
                                      value={loyaltyPtsToRedeem}
                                      onChange={(e) => setLoyaltyPtsToRedeem(e.target.value)}
                                      aria-label="Loyalty points to redeem"
                                      className="w-24 px-2.5 py-1.5 font-mono text-xs border border-emerald-300 rounded-lg bg-white"
                                    />
                                    <span className="text-[11px] text-emerald-900 tabular-nums">
                                      Max {maxRedeemableHere} pts · Saving {formatINR(loyaltyDiscount)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}

                            {user && walletBalance > 0 && (
                              <div className="border border-emerald-300 bg-emerald-50/70 rounded-xl p-3 text-xs flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-emerald-950 flex items-center gap-1.5">
                                    <Wallet className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                                    Store Wallet Credit:{' '}
                                    <span className="font-mono tabular-nums">{formatINR(walletBalance)}</span>
                                  </p>
                                  <p className="text-[11px] text-emerald-900/80 tabular-nums mt-0.5">
                                    {useWallet
                                      ? `Auto-applying ${formatINR(walletApplied)} to this order`
                                      : 'Toggle on to deduct available wallet credit'}
                                  </p>
                                </div>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 font-semibold text-emerald-950 whitespace-nowrap">
                                  <input
                                    type="checkbox"
                                    checked={useWallet}
                                    onChange={(e) => setUseWallet(e.target.checked)}
                                    className="w-4 h-4 accent-emerald-900 rounded"
                                  />
                                  Auto-Apply
                                </label>
                              </div>
                            )}
                          </div>
                        );

                      case 'b2bReferral':
                        return (
                          <div key="b2bReferral" className="space-y-2.5 p-3 rounded-xl border border-stone-200 bg-stone-50/60">
                            <label className="flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={showB2bInvoice}
                                onChange={(e) => setShowB2bInvoice(e.target.checked)}
                                className="w-4 h-4 accent-emerald-900 rounded"
                              />
                              {sectionCfg.label || 'Need GST Business Invoice (B2B)?'}
                            </label>
                            {showB2bInvoice && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                <input
                                  value={businessCompanyName}
                                  onChange={(e) => setBusinessCompanyName(e.target.value.slice(0, 120))}
                                  placeholder="Company / Firm Name"
                                  className="w-full px-3 py-2 text-xs bg-white border border-stone-200 rounded-lg"
                                />
                                <input
                                  value={businessGstin}
                                  onChange={(e) =>
                                    setBusinessGstin(
                                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15),
                                    )
                                  }
                                  placeholder="GSTIN (e.g. 07ABCDE1234F1Z5)"
                                  maxLength={15}
                                  className="w-full px-3 py-2 text-xs font-mono uppercase bg-white border border-stone-200 rounded-lg"
                                />
                              </div>
                            )}
                            {settings.referralEnabled !== false && (
                              <div className="pt-2 border-t border-stone-200 flex items-center gap-2">
                                <label className="text-[11px] font-semibold text-stone-600 whitespace-nowrap">
                                  Referral Code
                                </label>
                                <input
                                  value={referralCodeInput}
                                  onChange={(e) =>
                                    setReferralCodeInput(
                                      e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30),
                                    )
                                  }
                                  placeholder="Optional (e.g. REF-AB12CD)"
                                  className="flex-1 px-2.5 py-1.5 text-xs font-mono uppercase bg-white border border-stone-200 rounded-lg"
                                />
                              </div>
                            )}
                          </div>
                        );

                      case 'deliveryAddress':
                        return (
                          <div key="deliveryAddress" className="space-y-3 pt-2 border-t border-stone-200">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                              <MapPin className="w-3.5 h-3.5 text-emerald-800" />
                              {sectionCfg.label || 'Delivery Location, Pincode & Contact'}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {orderPageCfg.addressFields.map((fieldCfg) => {
                                if (!fieldCfg.enabled) return null;
                                const spanCls = fieldCfg.colSpan === 2 ? 'sm:col-span-2' : 'sm:col-span-1';

                                switch (fieldCfg.key) {
                                  case 'gpsButton':
                                    return (
                                      <div key="gpsButton" className={`${spanCls} space-y-2`}>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            setDetectingCheckoutGps(true);
                                            const pt = await captureBrowserLocation(7500);
                                            if (pt) setCheckoutBrowserPoint(pt);
                                            setDetectingCheckoutGps(false);
                                          }}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-md hover:bg-emerald-100"
                                        >
                                          <LocateFixed className="w-3.5 h-3.5" />
                                          {detectingCheckoutGps
                                            ? 'Detecting GPS...'
                                            : checkoutBrowserPoint
                                              ? 'Exact GPS Locked'
                                              : fieldCfg.placeholder || 'Capture Exact GPS'}
                                        </button>
                                        {checkoutBrowserPoint && (
                                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-900">
                                            <span>
                                              Drop GPS: {checkoutBrowserPoint.lat.toFixed(5)}, {checkoutBrowserPoint.lng.toFixed(5)}
                                            </span>
                                            <a
                                              href={buildGoogleMapsPinUrl({
                                                lat: checkoutBrowserPoint.lat,
                                                lng: checkoutBrowserPoint.lng,
                                              })}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="font-semibold underline shrink-0"
                                            >
                                              Verify Pin
                                            </a>
                                          </div>
                                        )}
                                      </div>
                                    );

                                  case 'savedAddresses':
                                    if (savedAddresses.length === 0) return null;
                                    return (
                                      <div key="savedAddresses" className={`${spanCls} space-y-1.5`}>
                                        <p className="text-[11px] font-semibold text-stone-600">
                                          {fieldCfg.placeholder || 'Saved Addresses'}
                                        </p>
                                        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                                          {savedAddresses.map((addr) => (
                                            <div
                                              key={addr.id}
                                              className="shrink-0 flex items-center gap-1 border border-stone-200 bg-stone-50 rounded-lg px-2.5 py-1.5 text-[11px]"
                                            >
                                              <button
                                                type="button"
                                                onClick={() => handleApplySavedAddress(addr)}
                                                className="text-left hover:text-emerald-900"
                                              >
                                                <span className="font-semibold text-stone-900">{addr.label}</span>
                                                <span className="text-stone-500 ml-1 font-mono">{addr.pincode}</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteSavedAddress(addr.id)}
                                                aria-label={`Delete saved address ${addr.label}`}
                                                className="text-stone-400 hover:text-rose-600 pl-1"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    );

                                  case 'customerName':
                                    return (
                                      <input
                                        key="customerName"
                                        required={fieldCfg.required}
                                        value={customerName}
                                        onChange={(e) => setCustomerName(e.target.value)}
                                        onBlur={handleFieldBlurForAbandonedCart}
                                        placeholder={fieldCfg.placeholder || 'Full Name *'}
                                        className={`${spanCls} px-3 py-2 text-xs border border-stone-200 rounded-lg`}
                                      />
                                    );

                                  case 'customerPhone':
                                    return (
                                      <input
                                        key="customerPhone"
                                        required={fieldCfg.required}
                                        value={customerPhone}
                                        onChange={(e) => setCustomerPhone(e.target.value)}
                                        onBlur={handleFieldBlurForAbandonedCart}
                                        placeholder={fieldCfg.placeholder || 'Mobile / WhatsApp *'}
                                        className={`${spanCls} px-3 py-2 text-xs border border-stone-200 rounded-lg`}
                                      />
                                    );

                                  case 'address':
                                    return (
                                      <input
                                        key="address"
                                        required={fieldCfg.required}
                                        value={address}
                                        onChange={(e) => setAddress(e.target.value)}
                                        placeholder={fieldCfg.placeholder || 'House / Street / Landmark *'}
                                        className={`${spanCls} w-full px-3 py-2 text-xs border border-stone-200 rounded-lg`}
                                      />
                                    );

                                  case 'area':
                                    return (
                                      <React.Fragment key="area">
                                        <input
                                          required={fieldCfg.required}
                                          value={area}
                                          list={pinAreas.length > 0 ? 'checkout-pin-areas' : undefined}
                                          onChange={(e) => setArea(e.target.value)}
                                          placeholder={fieldCfg.placeholder || 'Area / Locality'}
                                          className={`${spanCls} px-3 py-2 text-xs border border-stone-200 rounded-lg`}
                                        />
                                        {pinAreas.length > 0 && (
                                          <datalist id="checkout-pin-areas">
                                            {pinAreas.map((locName) => (
                                              <option key={locName} value={locName} />
                                            ))}
                                          </datalist>
                                        )}
                                      </React.Fragment>
                                    );

                                  case 'city':
                                    return (
                                      <input
                                        key="city"
                                        required={fieldCfg.required}
                                        value={city}
                                        onChange={(e) => setCity(e.target.value)}
                                        placeholder={fieldCfg.placeholder || 'City'}
                                        className={`${spanCls} px-3 py-2 text-xs border border-stone-200 rounded-lg`}
                                      />
                                    );

                                  case 'stateName':
                                    return (
                                      <select
                                        key="stateName"
                                        required={fieldCfg.required}
                                        value={stateName}
                                        onChange={(e) => setStateName(e.target.value)}
                                        className={`${spanCls} px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white`}
                                      >
                                        {INDIAN_STATES.map((st) => (
                                          <option key={st} value={st}>
                                            {st}
                                          </option>
                                        ))}
                                      </select>
                                    );

                                  case 'pincode':
                                    return (
                                      <div key="pincode" className={`${spanCls} space-y-1.5`}>
                                        <div className="relative">
                                          <input
                                            required={fieldCfg.required}
                                            inputMode="numeric"
                                            maxLength={6}
                                            value={pincode}
                                            onChange={(e) => {
                                              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                                              userEditedPinRef.current = true;
                                              setPincode(digits);
                                            }}
                                            onBlur={handleFieldBlurForAbandonedCart}
                                            placeholder={fieldCfg.placeholder || '6-digit Pincode *'}
                                            className="w-full px-3 py-2 pr-8 text-xs font-mono border border-stone-200 rounded-lg bg-white focus:outline-none focus:border-emerald-800"
                                          />
                                          {pinLookupStatus === 'loading' && (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                          )}
                                          {pinLookupStatus === 'found' && (
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                          )}
                                        </div>
                                        {pinLookupStatus !== 'idle' && pinLookupLabel && (
                                          <p
                                            className={`text-[11px] leading-snug ${
                                              pinLookupStatus === 'found'
                                                ? 'text-emerald-800 font-medium'
                                                : pinLookupStatus === 'loading'
                                                  ? 'text-stone-500'
                                                  : 'text-amber-700'
                                            }`}
                                          >
                                            {pinLookupStatus === 'found'
                                              ? `ऑटो-भरा गया: ${pinLookupLabel}`
                                              : pinLookupLabel}
                                          </p>
                                        )}
                                        {pinLookupStatus === 'found' && pinAreas.length > 1 && (
                                          <div className="flex flex-wrap gap-1 pt-0.5">
                                            {pinAreas.slice(0, 6).map((locName) => {
                                              const active = area.trim().toLowerCase() === locName.toLowerCase();
                                              return (
                                                <button
                                                  key={locName}
                                                  type="button"
                                                  onClick={() => {
                                                    lastAutoFilledAreaRef.current = locName;
                                                    setArea(locName);
                                                  }}
                                                  className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
                                                    active
                                                      ? 'bg-emerald-800 text-white border-emerald-800'
                                                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-emerald-50 hover:border-emerald-300'
                                                  }`}
                                                >
                                                  {locName}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    );

                                  case 'zoneCheckStatus':
                                    return (
                                      <div
                                        key="zoneCheckStatus"
                                        className={`${spanCls} text-xs px-3 py-2 rounded-lg border space-y-1 ${
                                          zoneCheck.serviceable
                                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                            : 'bg-amber-50 border-amber-200 text-amber-900'
                                        }`}
                                      >
                                        <p className="font-medium">{zoneCheck.reason}</p>
                                        {deliveryEta && (
                                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5 text-emerald-950/90">
                                            <span className="inline-flex items-center gap-1 font-semibold">
                                              <Clock className="w-3.5 h-3.5 shrink-0" />
                                              Est. delivery: {deliveryEta.dateRangeText} ({deliveryEta.label})
                                            </span>
                                            <span className="font-medium">
                                              {paymentEligibility.allowCod && paymentEligibility.allowOnline
                                                ? 'COD + Online available'
                                                : paymentEligibility.allowOnline
                                                  ? 'Online only'
                                                  : paymentEligibility.allowCod
                                                    ? 'COD only'
                                                    : 'Check payment rules'}
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    );

                                  case 'saveAddressButton':
                                    return (
                                      <div key="saveAddressButton" className={`${spanCls} flex items-center gap-2 pt-0.5`}>
                                        <select
                                          value={addressLabel}
                                          onChange={(e) => setAddressLabel(e.target.value)}
                                          aria-label="Address label"
                                          className="px-2 py-1.5 text-[11px] border border-stone-200 rounded-lg bg-white text-stone-700"
                                        >
                                          <option value="Home">Home</option>
                                          <option value="Office">Office</option>
                                          <option value="Shop">Shop</option>
                                          <option value="Other">Other</option>
                                        </select>
                                        <button
                                          type="button"
                                          disabled={!address.trim() || !/^[0-9]{6}$/.test(pincode.trim())}
                                          onClick={handleSaveCurrentAddress}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
                                        >
                                          <BookmarkPlus className="w-3.5 h-3.5 text-emerald-800" />
                                          {fieldCfg.placeholder || 'Save Address for Next Time'}
                                        </button>
                                      </div>
                                    );

                                  default:
                                    return null;
                                }
                              })}
                            </div>
                          </div>
                        );

                      case 'deliveryTimeSlot':
                        if (deliveryTimeSlots.length === 0) return null;
                        return (
                          <div key="deliveryTimeSlot" className="space-y-2 pt-2 border-t border-stone-200">
                            <p className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-emerald-800" />
                              {sectionCfg.label || 'Preferred Delivery Time Slot'}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {deliveryTimeSlots.map((slot) => {
                                const selected = effectiveDeliveryTimeSlot === slot;
                                return (
                                  <button
                                    key={slot}
                                    type="button"
                                    onClick={() => setDeliveryTimeSlot(slot)}
                                    className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                      selected
                                        ? 'bg-emerald-900 text-white border-emerald-900'
                                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                                    }`}
                                  >
                                    {slot}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );

                      case 'paymentModes':
                        return (
                          <div key="paymentModes" className="space-y-2.5 pt-2 border-t border-stone-200">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-stone-800">
                                {sectionCfg.label ||
                                  (lang === 'hi' ? 'भुगतान का तरीका (पेमेंट मोड)' : 'Payment Mode')}
                              </p>
                              <span className="text-[11px] text-stone-500">
                                {paymentEligibility.buyerTierLabel}
                              </span>
                            </div>

                            {!hasAnyPaymentMethod ? (
                              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                                <p className="font-semibold">
                                  {lang === 'hi'
                                    ? 'इस ऑर्डर के लिए कोई भुगतान विकल्प उपलब्ध नहीं है'
                                    : 'No payment option is available for this order'}
                                </p>
                                <p className="text-[11px]">
                                  {lang === 'hi'
                                    ? 'आपके कार्ट के सामान, डिलीवरी पिनकोड/दूरी और भुगतान नियमों में मेल नहीं है। कृपया व्हाट्सऐप पर स्टोर से संपर्क करें।'
                                    : 'Your cart items, delivery pincode/distance, and payment rules do not match. Please contact the store on WhatsApp.'}
                                </p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 gap-2">
                                {paymentEligibility.allowCod && (
                                  <label
                                    className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer text-xs active:scale-[0.99] transition-transform ${
                                      paymentMethod === 'cod'
                                        ? 'border-emerald-900 bg-emerald-50/40'
                                        : 'border-stone-200'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <input
                                        type="radio"
                                        name="payMode"
                                        checked={paymentMethod === 'cod'}
                                        onChange={() => {
                                          setPaymentMethod('cod');
                                          setUpiPaymentConfirmed(false);
                                          setBankPaymentConfirmed(false);
                                        }}
                                      />
                                      <div>
                                        <p className="font-semibold text-stone-900">
                                          {lang === 'hi' ? 'कैश ऑन डिलीवरी (COD)' : 'Cash on Delivery (COD)'}
                                        </p>
                                        <p className="text-stone-500">
                                          {lang === 'hi'
                                            ? 'सामान मिलने पर पूरी राशि नकद दें'
                                            : 'Pay full amount in cash on delivery'}
                                        </p>
                                      </div>
                                    </div>
                                    <span className="font-mono font-medium tabular-nums">{formatINR(grandTotal)}</span>
                                  </label>
                                )}

                                {paymentEligibility.allowPartial && (
                                  <label
                                    className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer text-xs active:scale-[0.99] transition-transform ${
                                      paymentMethod === 'partial'
                                        ? 'border-emerald-900 bg-emerald-50/40'
                                        : 'border-stone-200'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <input
                                        type="radio"
                                        name="payMode"
                                        checked={paymentMethod === 'partial'}
                                        onChange={() => setPaymentMethod('partial')}
                                      />
                                      <div>
                                        <p className="font-semibold text-stone-900">
                                          {lang === 'hi'
                                            ? `आंशिक भुगतान (${settings.partialPaymentPercent}% एडवांस)`
                                            : `Partial Payment (${settings.partialPaymentPercent}% Advance)`}
                                        </p>
                                        <p className="text-stone-500">
                                          {lang === 'hi'
                                            ? `अभी ${formatINR(partialAdvance)} UPI से · बाकी ${formatINR(grandTotal - partialAdvance)} डिलीवरी पर`
                                            : `Pay ${formatINR(partialAdvance)} via UPI now · ${formatINR(grandTotal - partialAdvance)} on delivery`}
                                        </p>
                                      </div>
                                    </div>
                                    <span className="font-mono font-medium text-emerald-900 tabular-nums">
                                      {formatINR(partialAdvance)}
                                    </span>
                                  </label>
                                )}

                                {paymentEligibility.allowOnline && (
                                  <label
                                    className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer text-xs active:scale-[0.99] transition-transform ${
                                      paymentMethod === 'online'
                                        ? 'border-emerald-900 bg-emerald-50/40'
                                        : 'border-stone-200'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <input
                                        type="radio"
                                        name="payMode"
                                        checked={paymentMethod === 'online'}
                                        onChange={() => setPaymentMethod('online')}
                                      />
                                      <div>
                                        <p className="font-semibold text-stone-900">
                                          {lang === 'hi'
                                            ? 'ऑनलाइन भुगतान (UPI / कार्ड / नेटबैंकिंग)'
                                            : 'Online Payment (UPI / Card / Netbanking)'}
                                        </p>
                                        <p className="text-stone-500">
                                          {lang === 'hi' ? 'तेज़ और सुरक्षित प्रीपेड ऑर्डर' : 'Fast and secure prepaid order'}
                                        </p>
                                      </div>
                                    </div>
                                    <span className="font-mono font-medium tabular-nums">{formatINR(grandTotal)}</span>
                                  </label>
                                )}
                              </div>
                            )}

                            {isOnlineOrPartial && upiQrActive && directBankActive && (
                              <div className="grid grid-cols-2 gap-1.5 mt-2 bg-stone-100 p-1 rounded-lg text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => setOnlineSubMethod('bank')}
                                  className={`py-1.5 px-2 rounded-md font-semibold transition-colors ${
                                    effectiveOnlineSubMethod === 'bank'
                                      ? 'bg-white text-stone-900 shadow-xs'
                                      : 'text-stone-600 hover:text-stone-900'
                                  }`}
                                >
                                  {lang === 'hi' ? 'डायरेक्ट बैंक ट्रांसफर' : 'Direct Bank Transfer'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setOnlineSubMethod('upi')}
                                  className={`py-1.5 px-2 rounded-md font-semibold transition-colors ${
                                    effectiveOnlineSubMethod === 'upi'
                                      ? 'bg-white text-stone-900 shadow-xs'
                                      : 'text-stone-600 hover:text-stone-900'
                                  }`}
                                >
                                  {lang === 'hi' ? 'UPI QR कोड' : 'UPI QR Code'}
                                </button>
                              </div>
                            )}

                            {isBankPaymentSelected && (
                              <DirectBankCheckoutBox
                                config={bankCfg}
                                storeName={settings.storeName}
                                amount={paymentMethod === 'partial' ? partialAdvance : grandTotal}
                                lang={lang}
                                selectedAccountId={selectedBankAccount?.id || ''}
                                onSelectAccountId={setSelectedBankAccountId}
                                transferRef={bankTransferRef}
                                onChangeTransferRef={(val) => {
                                  setBankTransferRef(val);
                                  if (checkoutError) setCheckoutError('');
                                }}
                                paymentConfirmed={bankPaymentConfirmed}
                                onChangePaymentConfirmed={(checked) => {
                                  setBankPaymentConfirmed(checked);
                                  if (checkoutError) setCheckoutError('');
                                }}
                              />
                            )}

                            {isUpiPaymentSelected && (
                              <UpiCheckoutBox
                                config={upiCfg}
                                storeName={settings.storeName}
                                amount={paymentMethod === 'partial' ? partialAdvance : grandTotal}
                                lang={lang}
                                contextLabel={
                                  paymentMethod === 'partial'
                                    ? `${settings.storeName} — Order Advance`
                                    : `${settings.storeName} — Order Checkout`
                                }
                                utrNumber={upiUtrNumber}
                                onChangeUtrNumber={(val) => {
                                  setUpiUtrNumber(val);
                                  if (checkoutError) setCheckoutError('');
                                }}
                                paymentConfirmed={upiPaymentConfirmed}
                                onChangePaymentConfirmed={(checked) => {
                                  setUpiPaymentConfirmed(checked);
                                  if (checkoutError) setCheckoutError('');
                                }}
                                qrModalOpen={orderUpiModalOpen}
                                onQrModalOpenChange={setOrderUpiModalOpen}
                              />
                            )}

                            {paymentEligibility.reasons.length > 0 && (
                              <div className="p-2.5 bg-stone-50 border border-stone-200 rounded-lg text-[11px] text-stone-600 space-y-0.5">
                                {paymentEligibility.reasons.map((reason, idx) => (
                                  <p key={idx}>• {reason}</p>
                                ))}
                              </div>
                            )}
                          </div>
                        );

                      case 'orderSummary':
                        return (
                          <div key="orderSummary" className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-1.5 text-xs tabular-nums">
                            {sectionCfg.label && (
                              <p className="text-xs font-bold text-stone-800 pb-1">{sectionCfg.label}</p>
                            )}
                            {user && (availableLoyaltyPoints > 0 || walletBalance > 0) && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-1.5 border-b border-stone-200">
                                <span className="text-[11px] font-semibold text-emerald-900">
                                  Available Rewards
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {availableLoyaltyPoints > 0 && loyaltyEnabled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = !useLoyaltyPoints;
                                        setUseLoyaltyPoints(next);
                                        if (next && !loyaltyPtsToRedeem) {
                                          setLoyaltyPtsToRedeem(String(maxRedeemableHere));
                                        }
                                      }}
                                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${
                                        useLoyaltyPoints
                                          ? 'bg-emerald-900 text-white border-emerald-900'
                                          : 'bg-white text-emerald-900 border-emerald-300'
                                      }`}
                                    >
                                      {useLoyaltyPoints ? '✓ ' : '+ '}{availableLoyaltyPoints} pts
                                    </button>
                                  )}
                                  {walletBalance > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setUseWallet((w) => !w)}
                                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${
                                        useWallet
                                          ? 'bg-emerald-900 text-white border-emerald-900'
                                          : 'bg-white text-emerald-900 border-emerald-300'
                                      }`}
                                    >
                                      {useWallet ? '✓ ' : '+ '}Wallet {formatINR(walletBalance)}
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                            {user && (
                              <div className="rounded-lg border border-pink-200 bg-pink-50/70 px-2.5 py-2 space-y-1.5">
                                <div className="flex items-center gap-1.5 text-pink-900 font-medium">
                                  <Gift className="w-3.5 h-3.5 shrink-0" />
                                  <span>Gift Card / Festival E-Voucher</span>
                                </div>
                                {appliedGiftCard ? (
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="font-mono font-semibold text-emerald-800">
                                      {appliedGiftCard.code} (Bal {formatINR(appliedGiftCard.balance)})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAppliedGiftCard(null);
                                        setGiftCodeInput('');
                                        setGiftCardError('');
                                      }}
                                      className="text-rose-700 font-semibold hover:underline whitespace-nowrap"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex gap-1.5">
                                    <input
                                      type="text"
                                      value={giftCodeInput}
                                      onChange={(e) => {
                                        setGiftCodeInput(e.target.value.toUpperCase());
                                        setGiftCardError('');
                                      }}
                                      placeholder="Enter e.g. GIFT-XXXXXX"
                                      className="flex-1 min-w-0 rounded border border-pink-200 bg-white px-2 py-1 text-[11px] font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const code = giftCodeInput.trim().toUpperCase();
                                        if (!code) return;
                                        const todayIso = new Date().toISOString().slice(0, 10);
                                        const found = giftCards.find((g) => g.code.toUpperCase() === code);
                                        if (!found) {
                                          setGiftCardError('Gift card code not found.');
                                        } else if (!found.active) {
                                          setGiftCardError('This gift card is inactive.');
                                        } else if (found.expiryDate && found.expiryDate < todayIso) {
                                          setGiftCardError('This gift card has expired.');
                                        } else if (found.balance <= 0) {
                                          setGiftCardError('This gift card has zero balance.');
                                        } else {
                                          setAppliedGiftCard(found);
                                          setGiftCardError('');
                                        }
                                      }}
                                      className="rounded bg-pink-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-pink-800 whitespace-nowrap"
                                    >
                                      Apply
                                    </button>
                                  </div>
                                )}
                                {giftCardError && (
                                  <p className="text-[10px] text-rose-700 font-medium">{giftCardError}</p>
                                )}
                              </div>
                            )}
                            <div className="flex justify-between text-stone-600">
                              <span>{t.subtotal}</span>
                              <span>{formatINR(gstCalc.taxableSubtotal)}</span>
                            </div>
                            <div className="flex justify-between text-stone-600">
                              <span>
                                GST ({stateName === settings.storeState ? 'CGST + SGST' : 'IGST'})
                              </span>
                              <span>{formatINR(gstCalc.gstTotal)}</span>
                            </div>
                            {discountTotal > 0 && (
                              <div className="flex justify-between text-emerald-800">
                                <span>{lang === 'hi' ? 'कूपन छूट' : 'Coupon Discount'}</span>
                                <span>-{formatINR(discountTotal)}</span>
                              </div>
                            )}
                            {wholesaleMatch.discountAmount > 0 && wholesaleMatch.tier && (
                              <div className="flex justify-between text-emerald-800 font-medium">
                                <span>
                                  {lang === 'hi'
                                    ? `थोक छूट (${wholesaleMatch.tier.name})`
                                    : `Wholesale Discount (${wholesaleMatch.tier.name})`}
                                </span>
                                <span className="font-mono tabular-nums">-{formatINR(wholesaleMatch.discountAmount)}</span>
                              </div>
                            )}
                            {loyaltyDiscount > 0 && (
                              <div className="flex justify-between text-emerald-800">
                                <span>
                                  {lang === 'hi'
                                    ? `लॉयल्टी पॉइंट्स (${loyaltyDiscount} pts)`
                                    : `Loyalty Points (${loyaltyDiscount} pts)`}
                                </span>
                                <span>-{formatINR(loyaltyDiscount)}</span>
                              </div>
                            )}
                            {walletApplied > 0 && (
                              <div className="flex justify-between text-emerald-800 font-medium">
                                <span>{lang === 'hi' ? 'स्टोर वॉलेट बैलेंस' : 'Store Wallet Balance'}</span>
                                <span className="font-mono tabular-nums">-{formatINR(walletApplied)}</span>
                              </div>
                            )}
                            {giftCardApplied > 0 && appliedGiftCard && (
                              <div className="flex justify-between text-pink-800 font-medium">
                                <span>
                                  {lang === 'hi'
                                    ? `गिफ्ट कार्ड (${appliedGiftCard.code})`
                                    : `Gift Card (${appliedGiftCard.code})`}
                                </span>
                                <span className="font-mono tabular-nums">-{formatINR(giftCardApplied)}</span>
                              </div>
                            )}
                            <div className="space-y-0.5 text-stone-600">
                              <div className="flex justify-between">
                                <span>
                                  {lang === 'hi' ? 'डिलीवरी चार्ज' : t.shipping} ({deliveryCalc.distanceKm || zoneCheck.distanceKm} km · {deliveryCalc.chargeableWeightKg} kg)
                                </span>
                                <span>
                                  {effectiveShippingFee === 0 ? t.free : formatINR(effectiveShippingFee)}
                                </span>
                              </div>
                              {deliveryRules.enabled && deliveryCalc.breakdownLines.length > 0 && (
                                <p className="text-[10px] text-stone-500">
                                  {deliveryCalc.breakdownLines.join(' + ')}
                                </p>
                              )}
                            </div>
                            <div className="flex justify-between text-sm font-bold text-stone-900 pt-2 border-t border-stone-200">
                              <span>{t.grandTotal}</span>
                              <span>{formatINR(grandTotal)}</span>
                            </div>
                            {paymentMethod === 'partial' && (
                              <div className="flex justify-between text-emerald-900 font-medium pt-1">
                                <span>{lang === 'hi' ? 'अभी भुगतान / बाकी COD' : 'Pay Now / Balance COD'}</span>
                                <span>
                                  {formatINR(amountPaidNow)} / {formatINR(balanceDue)}
                                </span>
                              </div>
                            )}
                            {loyaltyPointsToEarn > 0 && (
                              <p className="text-[11px] font-medium text-emerald-800 pt-1">
                                {lang === 'hi' ? (
                                  <>इस ऑर्डर पर कमाएँ <span className="font-bold">{loyaltyPointsToEarn}</span> लॉयल्टी पॉइंट्स</>
                                ) : (
                                  <>Earn <span className="font-bold">{loyaltyPointsToEarn}</span> loyalty points on this order</>
                                )}
                              </p>
                            )}
                          </div>
                        );

                      case 'signInBanner':
                        if (user) return null;
                        return (
                          <div key="signInBanner" className="p-3 bg-stone-100 rounded-lg text-xs text-stone-700 flex items-center justify-between gap-3">
                            <span>
                              {sectionCfg.label ||
                                (lang === 'hi'
                                  ? 'ऑर्डर करने और GST बिल डाउनलोड करने के लिए Google से साइन इन करें।'
                                  : 'Sign in with Google to place your order and download GST invoices.')}
                            </span>
                            <button
                              type="button"
                              onClick={onSignIn}
                              className="px-3 py-1.5 bg-stone-900 text-white rounded-md font-medium whitespace-nowrap"
                            >
                              {lang === 'hi' ? 'साइन इन' : 'Sign In'}
                            </button>
                          </div>
                        );

                      default:
                        return null;
                    }
                  })}

                  {checkoutError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                      {checkoutError}
                    </p>
                  )}
                </form>
              )}
            </div>

            {!confirmedOrder && cart.length > 0 && (
              <div className="sticky bottom-0 z-10 p-3 sm:p-4 border-t border-stone-200 bg-white/95 backdrop-blur-sm space-y-2 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
                <div className="flex items-center gap-2.5">
                  <div className="sm:hidden shrink-0">
                    <p className="text-[10px] font-medium text-stone-500">
                      {lang === 'hi' ? 'कुल देय' : 'Total Due'}
                    </p>
                    <p className="text-base font-bold text-stone-900 font-mono tabular-nums leading-tight">
                      {formatINR(paymentMethod === 'partial' ? amountPaidNow : grandTotal)}
                    </p>
                  </div>
                  {isUpiPaymentSelected &&
                  upiCfg.requireUtrConfirmation &&
                  (!isValidUtrNumber(upiUtrNumber) || !upiPaymentConfirmed) &&
                  zoneCheck.serviceable &&
                  hasAnyPaymentMethod ? (
                    <button
                      type="button"
                      onClick={() => setOrderUpiModalOpen(true)}
                      className="flex-1 py-2.5 px-4 bg-emerald-900 text-white text-sm font-semibold rounded-lg hover:bg-emerald-950 transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <QrCode className="w-4 h-4 shrink-0" />
                      {lang === 'hi'
                        ? `UPI QR स्कैन व वेरीफाई · ${formatINR(paymentMethod === 'partial' ? amountPaidNow : grandTotal)}`
                        : `Scan QR & Verify · ${formatINR(paymentMethod === 'partial' ? amountPaidNow : grandTotal)}`}
                    </button>
                  ) : (
                    <button
                      form="checkout-form"
                      type="submit"
                      disabled={
                        submittingOrder ||
                        !zoneCheck.serviceable ||
                        !hasAnyPaymentMethod ||
                        upiGateBlocked
                      }
                      className="flex-1 py-2.5 px-4 bg-emerald-900 text-white text-sm font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 transition-colors"
                    >
                      {submittingOrder
                        ? lang === 'hi'
                          ? 'ऑर्डर कन्फर्म हो रहा है...'
                          : 'Confirming Order...'
                        : user
                          ? `${orderPageCfg.placeOrderLabel || t.placeOrder} · ${formatINR(paymentMethod === 'partial' ? amountPaidNow : grandTotal)}`
                          : lang === 'hi'
                            ? `Google साइन-इन और ${orderPageCfg.placeOrderLabel || t.placeOrder}`
                            : `Sign in with Google & ${orderPageCfg.placeOrderLabel || t.placeOrder}`}
                    </button>
                  )}
                </div>
                {orderPageCfg.whatsappOrderEnabled && (
                  <button
                    type="button"
                    onClick={(e) => handleCheckoutSubmit(e, 'whatsapp')}
                    disabled={submittingOrder || !zoneCheck.serviceable || !hasAnyPaymentMethod}
                    className="w-full py-2 px-4 border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 inline-flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-700" />
                    {orderPageCfg.whatsappOrderLabel ||
                      (lang === 'hi' ? 'व्हाट्सऐप से ऑर्डर करें' : 'Order via WhatsApp')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Added to Bag Popup Box */}
      {addedPopupProduct && (() => {
        const activeLine = cart.find((c) => c.product.id === addedPopupProduct.id);
        const currentQty = activeLine ? activeLine.qty : 0;
        const remainingForFreeShipping = Math.max(0, settings.freeShippingAbove - cartGross);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="added-to-bag-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setAddedPopupProduct(null)}
          >
            <div
              className="w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Popup Header */}
              <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3 bg-emerald-50/70">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-emerald-900 text-white flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 id="added-to-bag-title" className="text-sm font-semibold text-stone-900">
                      Added to Bag
                    </h3>
                    <p className="text-[11px] text-emerald-900">
                      Item saved in your shopping bag
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAddedPopupProduct(null)}
                  aria-label="Close popup"
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-white/80 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Product Details & Quantity */}
              <div className="p-5 space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-stone-100 border border-stone-200 shrink-0">
                    <ProductImage
                      src={addedPopupProduct.imageUrl}
                      alt={addedPopupProduct.name}
                      category={addedPopupProduct.category}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-stone-500 truncate">
                      {addedPopupProduct.category} · {addedPopupProduct.gstRate}% GST
                    </p>
                    <h4 className="text-sm font-semibold text-stone-900 leading-snug line-clamp-2 mt-0.5">
                      {addedPopupProduct.name}
                    </h4>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-sm font-bold text-stone-900">
                          {formatINR(addedPopupProduct.price)}
                        </span>
                        {addedPopupProduct.mrp > addedPopupProduct.price && (
                          <span className="text-xs text-stone-400 line-through">
                            {formatINR(addedPopupProduct.mrp)}
                          </span>
                        )}
                      </div>

                      {currentQty > 0 && (
                        <div className="inline-flex items-center border border-stone-200 rounded-lg bg-stone-50">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateCartQty(addedPopupProduct.id, -1);
                              if (currentQty <= 1) {
                                setAddedPopupProduct(null);
                              }
                            }}
                            aria-label="Decrease quantity"
                            className="p-1.5 text-stone-700 hover:bg-stone-200/70 rounded-l-lg transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold text-stone-900 tabular-nums">
                            {currentQty}
                          </span>
                          <button
                            type="button"
                            disabled={currentQty >= addedPopupProduct.stock}
                            onClick={() => onUpdateCartQty(addedPopupProduct.id, 1)}
                            aria-label="Increase quantity"
                            className="p-1.5 text-stone-700 hover:bg-stone-200/70 rounded-r-lg disabled:opacity-40 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Bag Summary */}
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600">
                      Bag Subtotal ({cartCount} {cartCount === 1 ? 'item' : 'items'})
                    </span>
                    <span className="font-semibold text-stone-900 tabular-nums">
                      {formatINR(cartGross)}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    {remainingForFreeShipping === 0
                      ? 'Free delivery unlocked on your current bag!'
                      : `Add ${formatINR(remainingForFreeShipping)} more for free delivery.`}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddedPopupProduct(null)}
                    className="w-full py-2.5 px-4 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap"
                  >
                    Continue Shopping
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddedPopupProduct(null);
                      setConfirmedOrder(null);
                      setBagOpen(true);
                    }}
                    className="w-full py-2.5 px-4 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    View Bag ({cartCount})
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {externalDeliveryOpen && onCreateExternalDeliveryOrder && (
        <Suspense fallback={null}>
        <ExternalWebsiteDeliveryModal
          isAdmin={isAdmin}
          defaultPickupAddress={[
            settings.storeAddress,
            settings.storeCity,
            settings.storeState,
            settings.storePincode,
          ]
            .filter(Boolean)
            .join(', ')}
          defaultCity={settings.storeCity}
          defaultState={settings.storeState}
          defaultCustomerName={user?.displayName || ''}
          deliveryBoys={[]}
          activeCouriers={[]}
          onCreateExternalDeliveryOrder={onCreateExternalDeliveryOrder}
          onClose={() => setExternalDeliveryOpen(false)}
        />
        </Suspense>
      )}

      {isAdmin && onUpdateLogoSettings && logoStudioOpen && (
        <Suspense fallback={null}>
        <LogoStudioModal
          isOpen={logoStudioOpen}
          settings={settings}
          onClose={() => setLogoStudioOpen(false)}
          onSaveLogo={onUpdateLogoSettings}
        />
        </Suspense>
      )}

      {detailProduct && (
        <Suspense fallback={null}>
        <ProductDetailModal
          product={detailProduct}
          allProducts={publishedProducts}
          orders={orders}
          settings={settings}
          productRatings={productRatingsMap}
          lang={lang}
          initialVariantLabel={detailProduct ? cardVariants[detailProduct.id] : undefined}
          cartQty={
            detailProduct
              ? cart
                  .filter((c) => c.product.id === detailProduct.id)
                  .reduce((s, c) => s + c.qty, 0)
              : 0
          }
          isWishlisted={detailProduct ? wishlistIds.includes(detailProduct.id) : false}
          onClose={() => setDetailProduct(null)}
          onAddToCart={(product, qty, variantLabel, unitPriceOverride) => {
            for (let i = 0; i < qty; i += 1) {
              onAddToCart(product, variantLabel, unitPriceOverride);
            }
          }}
          onBuyNow={(product, qty, variantLabel, unitPriceOverride) =>
            handleBuyNow(product, qty, variantLabel, unitPriceOverride)
          }
          onToggleWishlist={toggleWishlist}
          onSelectProduct={openProductDetail}
          currentUserUid={user?.uid || null}
          currentUserName={customerName || user?.displayName || ''}
          currentUserPhone={customerPhone || ''}
          productReviews={productReviews}
          onSubmitReview={onSubmitReview}
          onJoinWaitlist={onJoinWaitlist}
          productQuestions={productQuestions}
          onAskQuestion={onAskQuestion}
          onCreateSubscription={
            onCreateSubscription
              ? (subPayload) =>
                  onCreateSubscription({
                    ...subPayload,
                    address: address || savedAddresses[0]?.address || '',
                    area: area || savedAddresses[0]?.area || '',
                    city: city || savedAddresses[0]?.city || settings.storeCity,
                    state: stateName || savedAddresses[0]?.state || settings.storeState,
                    pincode: pincode || savedAddresses[0]?.pincode || settings.storePincode,
                    customerName: customerName || user?.displayName || '',
                    customerPhone: customerPhone || '',
                  })
              : undefined
          }
          onSignIn={onSignIn}
        />
        </Suspense>
      )}

      {(user || manualBuyerModal) && (
        <Suspense fallback={null}>
        <BuyerDeliveryModals
          buyerOrders={user ? orders.filter((o) => o.customerId === user.uid) : []}
          settings={settings}
          manualRequest={manualBuyerModal}
          onClearManualRequest={() => setManualBuyerModal(null)}
          liveTrackingConsent={Boolean(liveTrackingConsent ?? true)}
          onToggleLiveTrackingConsent={(next) => onToggleLiveTrackingConsent?.(next)}
        />
        </Suspense>
      )}

      {onSubmitBulkInquiry && bulkModalOpen && (
        <Suspense fallback={null}>
        <BulkInquiryModal
          open={bulkModalOpen}
          user={user}
          storeName={settings.storeName}
          onClose={() => setBulkModalOpen(false)}
          onSignIn={onSignIn}
          onSubmit={onSubmitBulkInquiry}
        />
        </Suspense>
      )}

      {warrantyModalOpen && (
        <Suspense fallback={null}>
        <WarrantyLookupModal
          open={warrantyModalOpen}
          onClose={() => setWarrantyModalOpen(false)}
          warrantyRecords={warrantyRecords}
          orders={visibleOrders}
          signedInUid={user?.uid || null}
          onRequestClaim={onRequestWarrantyClaim}
        />
        </Suspense>
      )}

      <ProductCompareBar
        products={compareIds
          .map((id) => products.find((p) => p.id === id))
          .filter((p): p is Product => Boolean(p))}
        onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onClear={() => setCompareIds([])}
        onAddToCart={(product) => onAddToCart(product)}
      />

      <StorefrontClosedModal
        open={closedPopup.open}
        context={closedPopup.context}
        status={storeStatus}
        settings={settings}
        onClose={() => setClosedPopup((prev) => ({ ...prev, open: false }))}
      />

      <SmartInterestPopup
        config={settings.smartPopupConfig}
        customPopups={smartPopups}
        products={publishedProducts}
        services={activeServices}
        excludeProductId={detailProduct?.id}
        interestVersion={interestVersion}
        onOpenProduct={(product) => {
          setSection('shop');
          openProductDetail(product);
        }}
        onAddProduct={(product) => {
          onAddToCart(product);
          setAddedPopupProduct(product);
        }}
        onOpenService={(service) => {
          setSection('services');
          setSelectedService(service);
        }}
      />

      {timelineOrderId && (() => {
        const activeTimelineOrder = orders.find((o) => o.id === timelineOrderId);
        if (!activeTimelineOrder) return null;
        return (
          <CustomerOrderTimelineModal
            order={activeTimelineOrder}
            onClose={() => setTimelineOrderId(null)}
            onCancelOrder={onCancelOrder}
          />
        );
      })()}

      <PaymentReceiptModal
        open={Boolean(receiptModalItem)}
        item={receiptModalItem}
        storeName={settings.storeName}
        whatsappTargetPhone={settings.whatsappNumber}
        lang={lang}
        onClose={() => setReceiptModalItem(null)}
      />

      <CustomerOrderSuccessModal
        open={Boolean(successModalOrder)}
        order={successModalOrder}
        products={products}
        settings={settings}
        lang={lang}
        onCheckOrder={(orderNum) => {
          setSuccessModalOrder(null);
          setBagOpen(false);
          setTrackQuery(orderNum);
          setSection('track');
        }}
        onClose={() => setSuccessModalOrder(null)}
      />

      <AbandonedCartRecoveryPopup
        open={recoveryPopupOpen && !bagOpen && cart.length > 0}
        cart={cart}
        products={products}
        estimatedTotal={grandTotal}
        storeName={settings.storeName}
        whatsappNumber={settings.whatsappNumber}
        customerName={customerName}
        lang={lang}
        onContinueCheckout={() => {
          setRecoveryPopupOpen(false);
          setBagOpen(true);
        }}
        onDismiss={() => setRecoveryPopupOpen(false)}
      />

      <FloatingQuickActionBar
        mode="storefront"
        lang={lang}
        cartCount={cartCount}
        hidden={bagOpen || Boolean(selectedService)}
        whatsappHref={buildWhatsAppLink(
          settings.whatsappNumber,
          lang === 'hi'
            ? `नमस्ते ${settings.storeName}, मुझे ऑर्डर करने में सहायता चाहिए।`
            : `Hello ${settings.storeName}, I need quick help with my order.`,
        )}
        onOpenBag={() => {
          setRecoveryPopupOpen(false);
          setBagOpen(true);
        }}
        onOpenTrack={() => setSection('track')}
        onOpenRecovery={
          cart.length > 0
            ? () => {
                setRecoveryPopupOpen(true);
              }
            : undefined
        }
      />
    </div>
  );
}

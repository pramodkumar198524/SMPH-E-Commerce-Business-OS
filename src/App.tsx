import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, onIdTokenChanged, User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteDoc, setDoc, updateDoc } from './utils/trackedFirestore';
import { Bell, Bike, LogOut, Sparkles, X } from 'lucide-react';
import type { AdminTab } from './components/AdminDashboard';
import type { AndroidModalTab } from './components/AndroidAppPreview';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { CatalogSubTab } from './components/ExcelPdfToolsModule';
import type { ExternalDeliveryOrderInput } from './components/ExternalWebsiteDeliveryModal';
import { PageLoadingFallback } from './components/PageLoadingFallback';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallControls';
import { GlobalFeedbackHost } from './components/GlobalFeedbackHost';
import { NavControlsState, StorefrontView, StoreSection } from './components/StorefrontView';
import { readFastCatalogCache, writeFastCatalogCache } from './utils/fastCatalogCache';
import {
  buildInitialNavSnapshot,
  isSameNavSnapshot,
  NavSnapshot,
  parseNavFromHash,
  sanitizeNavSnapshot,
  sanitizeOverlayKey,
  serializeNavToHash,
} from './utils/historyNav';
import { lazyWithRetry } from './utils/lazyWithRetry';

const AdminDashboard = lazyWithRetry(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const DeliveryBoyApp = lazyWithRetry(() =>
  import('./components/DeliveryBoyApp').then((m) => ({ default: m.DeliveryBoyApp })),
);
const DeliveryAppDownloadModal = lazyWithRetry(() =>
  import('./components/DeliveryAppDownloadModal').then((m) => ({
    default: m.DeliveryAppDownloadModal,
  })),
);
const AndroidAppPreview = lazyWithRetry(() =>
  import('./components/AndroidAppPreview').then((m) => ({ default: m.AndroidAppPreview })),
);
const VyaparAiHubModal = lazyWithRetry(() =>
  import('./components/VyaparAiHubModal').then((m) => ({ default: m.VyaparAiHubModal })),
);
import { getFirstEnabledAiTab, resolveAiHubConfig } from './utils/aiHubConfig';
import {
  DEFAULT_PRIVATE_INTEGRATIONS,
  DEFAULT_PUBLIC_SETTINGS,
  STARTER_COUPONS,
  STARTER_CUSTOMERS,
  STARTER_DELIVERY_BOYS,
  STARTER_PRODUCTS,
  STARTER_SERVICES,
} from './data/starterData';
import {
  auth,
  db,
  ensureFirestoreReachable,
  handleFirestoreError,
  isFirestoreOnline,
  isOfflineFirestoreError,
  markFirestoreOnline,
  OperationType,
  OWNER_EMAIL,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  AbandonedCart,
  AiHubConfig,
  AiHubTab,
  AmcContract,
  AmcContractStatus,
  BankReconciliationEntry,
  BulkInquiry,
  BulkInquiryStatus,
  CartLine,
  CashRegisterShift,
  ChequeDirection,
  ChequeRecord,
  ChequeStatus,
  Coupon,
  CrmFollowUp,
  CrmFollowUpOutcome,
  Customer,
  CustomerPaymentOverride,
  DebitNote,
  DebitNoteReason,
  DebitNoteStatus,
  DeliveryBoy,
  DeliveryGpsMarkerIcon,
  EmiInstallment,
  EmiPlan,
  ExpenseCategory,
  ExpenseEntry,
  GiftCard,
  GreetingCardItem,
  GreetingSliderConfig,
  KhataEntry,
  Merchant,
  MerchantPermissions,
  Order,
  OrderAutoAlertConfig,
  UpiPaymentConfig,
  DirectBankConfig,
  HomeCollectionsConfig,
  OrderChannel,
  OrderItem,
  PaymentMethod,
  PettyCashDirection,
  PettyCashVoucher,
  PrivateIntegrationSettings,
  Product,
  PublicStoreSettings,
  PurchaseOrder,
  PurchaseOrderStatus,
  Quotation,
  QuotationStatus,
  ReconMode,
  ReconStatus,
  RiderLedgerEntry,
  RiderLedgerEntryType,
  RiderOrderAcceptPopupConfig,
  RiderPopupConfig,
  AttendanceStatus,
  ProductBundle,
  ProductQuestion,
  ProductReview,
  ReferralRecord,
  SavedAddress,
  ServiceAreaRuleType,
  ServiceBillingMode,
  ServiceBooking,
  ServiceOffering,
  ServicePaymentOption,
  ShopTask,
  ShopTaskShift,
  SmartPopupConfig,
  SmartPopupItem,
  StoreAvailabilityConfig,
  StoreLocationItem,
  StaffAdvance,
  StaffAdvanceType,
  StaffAttendance,
  StaffMember,
  StaffSalesTarget,
  StockAdjustment,
  StockAdjustmentReason,
  StockInGrn,
  StockInGrnItem,
  StockLocation,
  StockTransfer,
  StockWaitlistEntry,
  Subscription,
  SubscriptionFrequency,
  SubscriptionStatus,
  Supplier,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  WalletTransaction,
  WarrantyClaimStatus,
  WarrantyRecord,
  WishlistSavedItem,
} from './types/commerce';
import {
  computeNextDeliveryDate,
  formatINR,
  generateAwbNumber,
  generateOrderNumber,
  getEffectiveUnitPrice,
  getProductSplitStock,
  makeReferralCode,
  playOrderAlertSound,
  sanitizeId,
} from './utils/commerceCore';
import {
  calcDistanceMeters,
  isValidLatLng,
  resolveOrderOrBookingLocation,
  sanitizeStoreLocations,
} from './utils/locationHelpers';
import {
  normalizeOrderSoundConfig,
  OrderSoundConfig,
  OrderSoundPlaybackState,
  saveLocalOrderSoundConfig,
  stopOrderAlertPlayback,
  subscribeOrderSoundPlayback,
} from './utils/orderSoundConfig';
import { normalizeRiderAcceptPopupConfig } from './utils/riderAcceptPopup';
import {
  dispatchOrderAlertNotifications,
  normalizeOrderAutoAlertConfig,
} from './utils/orderAutoAlert';
import {
  normalizeOrderSuccessAutomationConfig,
  type OrderStatusPopupStage,
  type OrderSuccessAutomationConfig,
} from './utils/orderSuccessAutomation';
import { CustomerOrderStatusPopup } from './components/CustomerOrderStatusPopup';
import {
  formatUpiDeliveryNote,
  isValidUtrNumber,
  normalizeUpiPaymentConfig,
} from './utils/upiPayment';
import {
  formatBankTransferDeliveryNote,
  isValidBankTransferRef,
  normalizeDirectBankConfig,
} from './utils/directBankPayment';
import { normalizeHomeCollectionsConfig } from './utils/homeCollections';
import {
  generateServiceCompletionOtp,
  normalizeServiceAreaMode,
  sanitizeServiceAreaRules,
  sanitizeServiceImageUrl,
} from './utils/servicePricing';
import { isSafePodPhotoDataUrl } from './utils/podPhoto';
import {
  dispatchGeofenceCustomerSms,
  formatGeofenceAlertMessage,
  GEOFENCE_ALERT_RADIUS_METERS,
} from './utils/geofenceAlerts';
import { sanitizeStoreAvailability } from './utils/storeAvailability';
import {
  IncomingAlertDetails,
  IncomingOrderModal,
} from './components/IncomingOrderModal';
import { IncomingServiceBookingPopup } from './components/IncomingServiceBookingPopup';
import { dispatchServiceBookingMobileAlert } from './utils/serviceBookingAlert';
import { stripUndefinedFields } from './utils/couponRules';
import {
  normalizeGreetingSliderConfig,
  sanitizeGreetingCardPayload,
} from './utils/greetingCards';
import {
  sanitizeSmartPopupConfig,
  sanitizeSmartPopupPayload,
} from './utils/smartPopup';
import {
  DeliveryChargeRules,
  hydrateDeliveryChargeRules,
} from './utils/deliveryChargeRules';
import {
  hydrateProductPageConfig,
  ProductPageConfig,
} from './utils/productPageFields';
import { LinkSyncActivityPopup } from './components/LinkSyncActivityPopup';
import {
  computeAdjustedPrice,
  DEFAULT_LINK_SYNC_POPUP_CONFIG,
  ExtractedLinkItem,
  findExistingProductForExtractedItem,
  LinkExtractionResponse,
  LinkSyncActivityLog,
  LinkSyncChangeItem,
  LinkSyncPopupConfig,
  LinkWatcherRule,
  makeProductIdFromExtracted,
  makeSkuFromExtracted,
  matchProductsForRule,
  ProductMatchCandidate,
  sanitizeLinkWatcher,
} from './utils/linkSync';

// IncomingAlertDetails imported from ./components/IncomingOrderModal

const ADMIN_TAB_LABELS: Record<AdminTab, string> = {
  overview: 'Overview',
  orders: 'Orders & Couriers',
  pos: 'POS Billing & Khata',
  catalog: 'Products, Excel & PDF',
  merchants: 'Merchants & Access',
  crm: 'CRM & Abandoned Carts',
  services: 'Service Bookings',
  coupons: 'Coupons & Offers',
  delivery: 'Delivery Boy App',
  rider_ledger: 'Rider Ledger',
  staff: 'Staff & Payroll',
  subscriptions: 'Subscriptions',
  support: 'Support Tickets',
  quick_tools: 'Quick Tools',
  greeting_studio: 'Greeting Cards & Banners',
  collections_studio: 'Collections Studio',
  smart_popups: 'Smart Popups',
  link_sync: 'Link Auto-Update',
  alerts: 'Alerts & Logs',
  settings: 'Payment Rules & Zones',
};

function formatNavSnapshotLabel(snap: NavSnapshot): string {
  if (snap.viewMode === 'delivery') {
    return 'Delivery Boy App';
  }
  if (snap.viewMode === 'storefront') {
    const secLabel =
      snap.storeSection === 'services'
        ? 'Services'
        : snap.storeSection === 'track'
          ? 'Track Order'
          : 'Shop';
    return `Storefront · ${secLabel}`;
  }
  if (snap.adminTab === 'catalog') {
    const subLabel =
      snap.catalogSubTab === 'excel'
        ? 'Excel Editor'
        : snap.catalogSubTab === 'pdf'
          ? 'PDF Catalogue'
          : 'Catalog';
    return `Business OS · ${subLabel}`;
  }
  return `Business OS · ${ADMIN_TAB_LABELS[snap.adminTab]}`;
}

function getInitialViewMode(): 'storefront' | 'admin' | 'delivery' {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const appParam = params.get('app') || params.get('mode');
    if (appParam === 'delivery-boy' || appParam === 'delivery') {
      return 'delivery';
    }
  }
  return 'storefront';
}

function emailToPartnerKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

function CommerceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [currentNav, setCurrentNav] = useState<NavSnapshot>(() =>
    buildInitialNavSnapshot(getInitialViewMode()),
  );
  const currentNavRef = useRef<NavSnapshot>(currentNav);
  currentNavRef.current = currentNav;
  const pushedOverlayDepthRef = useRef<number>(0);

  const [androidModalTab, setAndroidModalTab] = useState<AndroidModalTab>('install');

  const viewMode = currentNav.viewMode;
  const storeSection = currentNav.storeSection;
  const adminTab = currentNav.adminTab;
  const catalogSubTab = currentNav.catalogSubTab;
  const activeOverlay = currentNav.overlay || '';

  const androidModalOpen = activeOverlay === 'android_modal';
  const deliveryInstallModalOpen = activeOverlay === 'delivery_install';
  const aiHubOpen = activeOverlay === 'ai_hub';

  // Seed initial browser history entry so Back/Forward stays consistent inside the app
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const init = currentNavRef.current;
    try {
      window.history.replaceState({ __vbNav: true, nav: init }, '', serializeNavToHash(init));
    } catch {
      // Ignore restricted history environments
    }

    const handlePopState = (event: PopStateEvent) => {
      const fromState = sanitizeNavSnapshot(
        (event.state as { nav?: unknown } | null)?.nav,
        getInitialViewMode(),
      );
      const fromHash = parseNavFromHash(window.location.hash, getInitialViewMode());
      const resolved = fromState || fromHash || {
        viewMode: getInitialViewMode(),
        storeSection: 'shop' as StoreSection,
        adminTab: 'overview' as AdminTab,
        catalogSubTab: 'catalog' as CatalogSubTab,
      };
      const prev = currentNavRef.current;
      if (prev.overlay && !resolved.overlay && pushedOverlayDepthRef.current > 0) {
        pushedOverlayDepthRef.current = Math.max(0, pushedOverlayDepthRef.current - 1);
      }
      setCurrentNav(resolved);
      if (
        prev.viewMode !== resolved.viewMode ||
        prev.storeSection !== resolved.storeSection ||
        prev.adminTab !== resolved.adminTab
      ) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback(
    (patch: Partial<NavSnapshot>, options?: { replace?: boolean }) => {
      const current = currentNavRef.current;
      const cleanOverlay =
        patch.overlay !== undefined ? sanitizeOverlayKey(patch.overlay) : '';
      const next: NavSnapshot = {
        viewMode: patch.viewMode ?? current.viewMode,
        storeSection: patch.storeSection ?? current.storeSection,
        adminTab: patch.adminTab ?? current.adminTab,
        catalogSubTab: patch.catalogSubTab ?? current.catalogSubTab,
        ...(cleanOverlay ? { overlay: cleanOverlay } : {}),
      };
      if (isSameNavSnapshot(current, next)) return;

      const isMajorChange =
        next.viewMode !== current.viewMode ||
        next.storeSection !== current.storeSection ||
        next.adminTab !== current.adminTab;

      if (typeof window !== 'undefined') {
        try {
          const urlHash = serializeNavToHash(next);
          if (options?.replace) {
            window.history.replaceState({ __vbNav: true, nav: next }, '', urlHash);
          } else {
            window.history.pushState({ __vbNav: true, nav: next }, '', urlHash);
          }
        } catch {
          // Ignore restricted history environments
        }
      }
      if (!next.overlay) {
        pushedOverlayDepthRef.current = 0;
      }
      setCurrentNav(next);
      if (isMajorChange && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [],
  );

  const handleChangeOverlay = useCallback(
    (nextOverlayRaw: string, options?: { replace?: boolean }) => {
      const nextOverlay = sanitizeOverlayKey(nextOverlayRaw);
      const current = currentNavRef.current;
      const currOverlay = current.overlay || '';
      if (nextOverlay === currOverlay) return;

      if (!nextOverlay) {
        if (!options?.replace && pushedOverlayDepthRef.current > 0 && typeof window !== 'undefined') {
          window.history.back();
          return;
        }
        const cleared: NavSnapshot = {
          viewMode: current.viewMode,
          storeSection: current.storeSection,
          adminTab: current.adminTab,
          catalogSubTab: current.catalogSubTab,
        };
        if (typeof window !== 'undefined') {
          try {
            window.history.replaceState({ __vbNav: true, nav: cleared }, '', serializeNavToHash(cleared));
          } catch {
            // Ignore restricted history environments
          }
        }
        setCurrentNav(cleared);
        return;
      }

      const next: NavSnapshot = {
        ...current,
        overlay: nextOverlay,
      };
      if (typeof window !== 'undefined') {
        try {
          if (options?.replace) {
            window.history.replaceState({ __vbNav: true, nav: next }, '', serializeNavToHash(next));
          } else {
            window.history.pushState({ __vbNav: true, nav: next }, '', serializeNavToHash(next));
            pushedOverlayDepthRef.current += 1;
          }
        } catch {
          // Ignore restricted history environments
        }
      }
      setCurrentNav(next);
    },
    [],
  );

  const setAndroidModalOpen = useCallback(
    (open: boolean) => handleChangeOverlay(open ? 'android_modal' : ''),
    [handleChangeOverlay],
  );
  const setDeliveryInstallModalOpen = useCallback(
    (open: boolean) => handleChangeOverlay(open ? 'delivery_install' : ''),
    [handleChangeOverlay],
  );
  const setAiHubOpen = useCallback(
    (open: boolean) => handleChangeOverlay(open ? 'ai_hub' : ''),
    [handleChangeOverlay],
  );

  const handleGoBack = useCallback(() => {
    if (typeof window !== 'undefined') window.history.back();
  }, []);

  const handleGoForward = useCallback(() => {
    if (typeof window !== 'undefined') window.history.forward();
  }, []);

  const navControls = useMemo<NavControlsState>(
    () => ({
      canGoBack: true,
      canGoForward: true,
      onGoBack: handleGoBack,
      onGoForward: handleGoForward,
      backLabel: formatNavSnapshotLabel(currentNav),
    }),
    [handleGoBack, handleGoForward, currentNav],
  );

  // Storefront & Business State (hydrate immediately from cached snapshot for instant first paint)
  const cachedCatalogRef = useRef(readFastCatalogCache());
  const cachedCatalog = cachedCatalogRef.current;
  const [settings, setSettings] = useState<PublicStoreSettings>(() =>
    cachedCatalog?.publicSettings
      ? { ...DEFAULT_PUBLIC_SETTINGS, ...cachedCatalog.publicSettings }
      : DEFAULT_PUBLIC_SETTINGS,
  );
  const [privateSettings, setPrivateSettings] = useState<PrivateIntegrationSettings>(
    DEFAULT_PRIVATE_INTEGRATIONS,
  );
  const [cloudProducts, setCloudProducts] = useState<Product[]>(
    () => cachedCatalog?.products || [],
  );
  const [cloudServices, setCloudServices] = useState<ServiceOffering[]>(
    () => cachedCatalog?.services || [],
  );
  const [cloudCoupons, setCloudCoupons] = useState<Coupon[]>(
    () => cachedCatalog?.coupons || [],
  );
  const [greetingCards, setGreetingCards] = useState<GreetingCardItem[]>([]);
  const [smartPopups, setSmartPopups] = useState<SmartPopupItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [khataEntries, setKhataEntries] = useState<KhataEntry[]>([]);
  const [riderLedgerEntries, setRiderLedgerEntries] = useState<RiderLedgerEntry[]>([]);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [cashShifts, setCashShifts] = useState<CashRegisterShift[]>([]);
  const [productReviews, setProductReviews] = useState<ProductReview[]>(
    () => cachedCatalog?.productReviews || [],
  );
  const [productQuestions, setProductQuestions] = useState<ProductQuestion[]>(
    () => cachedCatalog?.productQuestions || [],
  );
  const [productBundles, setProductBundles] = useState<ProductBundle[]>(
    () => cachedCatalog?.productBundles || [],
  );
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>([]);
  const [stockTransfers, setStockTransfers] = useState<StockTransfer[]>([]);
  const [emiPlans, setEmiPlans] = useState<EmiPlan[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [debitNotes, setDebitNotes] = useState<DebitNote[]>([]);
  const [cheques, setCheques] = useState<ChequeRecord[]>([]);
  const [bulkInquiries, setBulkInquiries] = useState<BulkInquiry[]>([]);
  const [bankReconciliations, setBankReconciliations] = useState<BankReconciliationEntry[]>([]);
  const [crmFollowUps, setCrmFollowUps] = useState<CrmFollowUp[]>([]);
  const [warrantyRecords, setWarrantyRecords] = useState<WarrantyRecord[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [shopTasks, setShopTasks] = useState<ShopTask[]>([]);
  const [amcContracts, setAmcContracts] = useState<AmcContract[]>([]);
  const [staffTargets, setStaffTargets] = useState<StaffSalesTarget[]>([]);
  const [pettyCashVouchers, setPettyCashVouchers] = useState<PettyCashVoucher[]>([]);
  const [aiHubTab, setAiHubTab] = useState<'voice' | 'translate' | 'maps'>('voice');
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [stockWaitlist, setStockWaitlist] = useState<StockWaitlistEntry[]>([]);
  const [stockInGrns, setStockInGrns] = useState<StockInGrn[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendance[]>([]);
  const [staffAdvances, setStaffAdvances] = useState<StaffAdvance[]>([]);
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCart[]>([]);
  const [deliveryBoys, setDeliveryBoys] = useState<DeliveryBoy[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [partnerAccess, setPartnerAccess] = useState<Merchant | null>(null);
  const [hasCloudData, setHasCloudData] = useState(
    () => Boolean(cachedCatalog && cachedCatalog.products.length > 0),
  );
  const [seeding, setSeeding] = useState(false);

  // Cart & Live Alert State
  const [cart, setCart] = useState<CartLine[]>([]);
  const [soundMuted, setSoundMuted] = useState(false);
  const [liveAlert, setLiveAlert] = useState<IncomingAlertDetails | null>(null);
  const [servicePopupMinimized, setServicePopupMinimized] = useState(false);
  const [activeServicePopupId, setActiveServicePopupId] = useState<string | null>(null);
  const [activeAssignedPopupIds, setActiveAssignedPopupIds] = useState<string[]>([]);
  const [hiddenAssignedBookingIds, setHiddenAssignedBookingIds] = useState<string[]>([]);
  const [serviceAlertDeliveryHint, setServiceAlertDeliveryHint] = useState('');
  const [demoServiceBooking, setDemoServiceBooking] = useState<ServiceBooking | null>(null);
  const [orderSoundPlayback, setOrderSoundPlayback] = useState<OrderSoundPlaybackState>({
    isPlaying: false,
    toneId: null,
    toneName: '',
    totalSeconds: 0,
    remainingSeconds: 0,
    isPreview: false,
  });

  useEffect(() => subscribeOrderSoundPlayback(setOrderSoundPlayback), []);

  useEffect(() => {
    if (settings.orderSoundConfig) {
      saveLocalOrderSoundConfig(settings.orderSoundConfig);
    }
  }, [settings.orderSoundConfig]);

  useEffect(() => {
    if (soundMuted) {
      stopOrderAlertPlayback();
    }
  }, [soundMuted]);

  const orderSoundPrefsRef = useRef({
    muted: soundMuted,
    enabled: settings.orderSoundEnabled,
    config: settings.orderSoundConfig,
  });

  useEffect(() => {
    orderSoundPrefsRef.current = {
      muted: soundMuted,
      enabled: settings.orderSoundEnabled,
      config: settings.orderSoundConfig,
    };
  }, [soundMuted, settings.orderSoundEnabled, settings.orderSoundConfig]);

  const [alertDeliveryHint, setAlertDeliveryHint] = useState('');
  const activeOrderAutoAlertConfig = useMemo(
    () => normalizeOrderAutoAlertConfig(settings.orderAutoAlertConfig),
    [settings.orderAutoAlertConfig],
  );
  const orderAutoAlertConfigRef = useRef<OrderAutoAlertConfig>(activeOrderAutoAlertConfig);
  const activeOrderSuccessCfg = useMemo(
    () => normalizeOrderSuccessAutomationConfig(settings.orderSuccessAutomationConfig),
    [settings.orderSuccessAutomationConfig],
  );
  const orderSuccessCfgRef = useRef<OrderSuccessAutomationConfig>(activeOrderSuccessCfg);
  const [customerStatusPopup, setCustomerStatusPopup] = useState<{
    order: Order;
    stage: OrderStatusPopupStage;
  } | null>(null);
  const customerOrderStatusMapRef = useRef<Map<string, string>>(new Map());
  const customerStatusesInitializedRef = useRef(false);
  const seenCustomerStagePopupsRef = useRef<Set<string>>(new Set());
  const storeNameRef = useRef(settings.storeName);
  const ownerWhatsappRef = useRef(settings.whatsappNumber);

  useEffect(() => {
    orderAutoAlertConfigRef.current = activeOrderAutoAlertConfig;
    orderSuccessCfgRef.current = activeOrderSuccessCfg;
    storeNameRef.current = settings.storeName;
    ownerWhatsappRef.current = settings.whatsappNumber;
  }, [
    activeOrderAutoAlertConfig,
    activeOrderSuccessCfg,
    settings.storeName,
    settings.whatsappNumber,
  ]);
  const [signingIn, setSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [reconnectTick, setReconnectTick] = useState(0);
  const [linkWatchers, setLinkWatchers] = useState<LinkWatcherRule[]>([]);
  const [linkSyncLogs, setLinkSyncLogs] = useState<LinkSyncActivityLog[]>([]);
  const [linkSyncPopupConfig, setLinkSyncPopupConfig] = useState<LinkSyncPopupConfig>(
    DEFAULT_LINK_SYNC_POPUP_CONFIG,
  );
  const linkSyncRunningRef = useRef(false);
  const [liveTrackingConsent, setLiveTrackingConsent] = useState(true);
  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const ordersInitializedRef = useRef(false);
  const seenBookingIdsRef = useRef<Set<string>>(new Set());
  const bookingsInitializedRef = useRef(false);
  const needsReconnectRef = useRef(false);
  const catalogAutoRetriedRef = useRef(false);
  const adminDirectoryInFlightRef = useRef(false);
  const storePickupCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const lastCustomerPingRef = useRef<{ at: number; lat: number; lng: number }>({
    at: 0,
    lat: 0,
    lng: 0,
  });

  const isAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase(),
  );

  const hasPartnerAccess = Boolean(
    !isAdmin &&
      user &&
      user.emailVerified &&
      partnerAccess &&
      partnerAccess.accessEnabled &&
      partnerAccess.status === 'active',
  );

  const activePartnerHas = useCallback(
    (perm: keyof MerchantPermissions): boolean =>
      Boolean(hasPartnerAccess && partnerAccess?.permissions?.[perm]),
    [hasPartnerAccess, partnerAccess],
  );

  const canSeeBusinessOs = isAdmin || activePartnerHas('canSeeBusinessOs');
  const canOpenPosCrm = isAdmin || activePartnerHas('canOpenPosCrm');
  const canDeliverAnyWebsite = isAdmin || activePartnerHas('canDeliverAnyWebsite');

  // Effective public catalog falls back smoothly to starter items until cloud DB is seeded
  const products = cloudProducts.length > 0 ? cloudProducts : STARTER_PRODUCTS;
  const services = cloudServices.length > 0 ? cloudServices : STARTER_SERVICES;
  const coupons = cloudCoupons.length > 0 ? cloudCoupons : STARTER_COUPONS;

  // 1. Auth readiness gate + ID token recovery listener
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        setPartnerAccess(null);
      }
      setAuthReady(true);
    });
    const unsubToken = onIdTokenChanged(auth, (u) => {
      if (u && needsReconnectRef.current) {
        needsReconnectRef.current = false;
        setReconnectTick((n) => n + 1);
      }
    });
    return () => {
      unsubAuth();
      unsubToken();
    };
  }, []);

  // Listen for Google Maps Platform quota alerts
  useEffect(() => {
    const handleMapsQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleMapsQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleMapsQuota);
  }, []);

  // 2. Load public non-PII storefront catalog once auth state & token check have settled
  const loadPublicCatalog = useCallback(async () => {
    if (!authReady) return;
    const reachable = await ensureFirestoreReachable();
    if (!reachable) {
      needsReconnectRef.current = true;
      return;
    }

    try {
      const [prodSnap, srvSnap, cpnSnap, pubSetSnap, revSnap, qaSnap, bundleSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), where('isPublished', '==', true), limit(60))),
        getDocs(query(collection(db, 'services'), where('isActive', '==', true), limit(30))),
        getDocs(query(collection(db, 'coupons'), where('isActive', '==', true), limit(30))),
        getDoc(doc(db, 'storeSettings', 'public')),
        getDocs(query(collection(db, 'productReviews'), limit(150))).catch(() => null),
        getDocs(query(collection(db, 'productQuestions'), limit(150))).catch(() => null),
        getDocs(query(collection(db, 'productBundles'), where('isActive', '==', true), limit(60))).catch(() => null),
      ]);

      const fetchedProds = prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
      const fetchedSrvs = srvSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ServiceOffering, 'id'>),
      }));
      const fetchedCpns = cpnSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) }));

      const fetchedReviews = revSnap
        ? revSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductReview, 'id'>) }))
        : undefined;
      const fetchedQuestions = qaSnap
        ? qaSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductQuestion, 'id'>) }))
        : undefined;
      const fetchedBundles = bundleSnap
        ? bundleSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductBundle, 'id'>) }))
        : undefined;
      const fetchedPublicSettings = pubSetSnap.exists()
        ? (pubSetSnap.data() as Partial<PublicStoreSettings>)
        : undefined;

      setCloudProducts(fetchedProds);
      setCloudServices(fetchedSrvs);
      setCloudCoupons(fetchedCpns);
      if (fetchedReviews) setProductReviews(fetchedReviews);
      if (fetchedQuestions) setProductQuestions(fetchedQuestions);
      if (fetchedBundles) setProductBundles(fetchedBundles);
      if (fetchedProds.length > 0) setHasCloudData(true);

      if (fetchedPublicSettings) {
        setSettings((prev) => ({ ...prev, ...fetchedPublicSettings }));
      }

      markFirestoreOnline();
      catalogAutoRetriedRef.current = false;
      if (fetchedProds.length > 0 || fetchedSrvs.length > 0 || fetchedPublicSettings) {
        writeFastCatalogCache({
          products: fetchedProds,
          services: fetchedSrvs,
          coupons: fetchedCpns,
          publicSettings: fetchedPublicSettings,
          productReviews: fetchedReviews,
          productQuestions: fetchedQuestions,
          productBundles: fetchedBundles,
        });
      }
    } catch (error) {
      if (isOfflineFirestoreError(error)) {
        needsReconnectRef.current = true;
        if (
          !catalogAutoRetriedRef.current &&
          typeof window !== 'undefined' &&
          navigator.onLine
        ) {
          catalogAutoRetriedRef.current = true;
          window.setTimeout(() => {
            if (needsReconnectRef.current && navigator.onLine) {
              setReconnectTick((n) => n + 1);
            }
          }, 3000);
        }
      } else {
        console.warn('Public catalog load fallback active:', error);
      }
    }
  }, [authReady]);

  useEffect(() => {
    loadPublicCatalog();
  }, [loadPublicCatalog, reconnectTick]);

  // Keep fast local caches in sync whenever cloud store settings update
  useEffect(() => {
    if (settings.deliveryChargeRules) {
      hydrateDeliveryChargeRules(settings.deliveryChargeRules);
    }
    if (settings.productPageConfig) {
      hydrateProductPageConfig(settings.productPageConfig);
    }
  }, [settings.deliveryChargeRules, settings.productPageConfig]);

  // 3. Load Admin / Authenticated Collections (gated strictly on authReady && verified user)
  const loadAdminDirectory = useCallback(async () => {
    if (!authReady || !user || !user.emailVerified) return;
    if (adminDirectoryInFlightRef.current) return;
    adminDirectoryInFlightRef.current = true;
    const reachable = await ensureFirestoreReachable();
    if (!reachable) {
      adminDirectoryInFlightRef.current = false;
      needsReconnectRef.current = true;
      return;
    }
    const uid = user.uid;

    try {
      if (isAdmin) {
        setPartnerAccess(null);
        // Batch 1: Core catalog, customers, riders, merchants & settings
        const [
          allProds,
          allSrvs,
          allCpns,
          custSnap,
          khataSnap,
          bookSnap,
          boySnap,
          merchSnap,
          privSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'products'), limit(100))),
          getDocs(query(collection(db, 'services'), limit(50))),
          getDocs(query(collection(db, 'coupons'), limit(50))),
          getDocs(query(collection(db, 'customers'), limit(100))),
          getDocs(query(collection(db, 'khataEntries'), limit(100))),
          getDocs(query(collection(db, 'serviceBookings'), limit(100))),
          getDocs(query(collection(db, 'deliveryBoys'), limit(50))),
          getDocs(query(collection(db, 'merchants'), limit(100))),
          getDoc(doc(db, 'privateIntegrations', 'config')),
        ]);
        markFirestoreOnline();

        // Batch 2: Operations, staff, inventory & support
        const [
          riderLedgerSnap,
          expensesSnap,
          suppliersSnap,
          cashShiftsSnap,
          grnsSnap,
          waitlistSnap,
          staffSnap,
          staffAttSnap,
          staffAdvSnap,
          walletTxSnap,
          bundlesSnap,
          ticketsSnap,
          subsSnap,
          stockAdjSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'riderLedgerEntries'), limit(200))),
          getDocs(query(collection(db, 'expenses'), limit(200))),
          getDocs(query(collection(db, 'suppliers'), limit(200))),
          getDocs(query(collection(db, 'cashRegisterShifts'), limit(100))),
          getDocs(query(collection(db, 'stockInGrns'), limit(100))),
          getDocs(query(collection(db, 'stockWaitlist'), limit(200))),
          getDocs(query(collection(db, 'staffMembers'), limit(100))),
          getDocs(query(collection(db, 'staffAttendance'), limit(400))),
          getDocs(query(collection(db, 'staffAdvances'), limit(200))),
          getDocs(query(collection(db, 'walletTransactions'), limit(200))),
          getDocs(query(collection(db, 'productBundles'), limit(60))),
          getDocs(query(collection(db, 'supportTickets'), limit(200))),
          getDocs(query(collection(db, 'subscriptions'), limit(200))),
          getDocs(query(collection(db, 'stockAdjustments'), limit(200))),
        ]);

        // Batch 3: Extended finance, CRM & contracts
        const [
          referralsSnap,
          emiPlansSnap,
          stockTransfersSnap,
          quotationsSnap,
          purchaseOrdersSnap,
          debitNotesSnap,
          chequesSnap,
          bulkInquiriesSnap,
          bankReconSnap,
          crmFollowUpsSnap,
          warrantyRecordsSnap,
          giftCardsSnap,
          shopTasksSnap,
          amcContractsSnap,
          staffTargetsSnap,
          pettyCashSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'referrals'), limit(200))),
          getDocs(query(collection(db, 'emiPlans'), limit(200))),
          getDocs(query(collection(db, 'stockTransfers'), limit(200))),
          getDocs(query(collection(db, 'quotations'), limit(200))),
          getDocs(query(collection(db, 'purchaseOrders'), limit(200))),
          getDocs(query(collection(db, 'debitNotes'), limit(200))),
          getDocs(query(collection(db, 'cheques'), limit(200))),
          getDocs(query(collection(db, 'bulkInquiries'), limit(200))),
          getDocs(query(collection(db, 'bankReconciliations'), limit(200))),
          getDocs(query(collection(db, 'crmFollowups'), limit(200))),
          getDocs(query(collection(db, 'warrantyRecords'), limit(200))),
          getDocs(query(collection(db, 'giftCards'), limit(200))),
          getDocs(query(collection(db, 'shopTasks'), limit(200))),
          getDocs(query(collection(db, 'amcContracts'), limit(200))),
          getDocs(query(collection(db, 'staffTargets'), limit(200))),
          getDocs(query(collection(db, 'pettyCashVouchers'), limit(200))),
        ]);

        const prods = allProds.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
        setCloudProducts(prods);
        setHasCloudData(prods.length > 0);
        setCloudServices(allSrvs.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceOffering, 'id'>) })));
        setCloudCoupons(allCpns.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) })));
        setCustomers(custSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })));
        setKhataEntries(khataSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KhataEntry, 'id'>) })));
        setRiderLedgerEntries(
          riderLedgerSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RiderLedgerEntry, 'id'>),
          })),
        );
        setExpenses(
          expensesSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ExpenseEntry, 'id'>),
          })),
        );
        setSuppliers(
          suppliersSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Supplier, 'id'>),
          })),
        );
        setCashShifts(
          cashShiftsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CashRegisterShift, 'id'>),
          })),
        );
        setStockInGrns(
          grnsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StockInGrn, 'id'>),
          })),
        );
        setStockWaitlist(
          waitlistSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StockWaitlistEntry, 'id'>),
          })),
        );
        setStaffMembers(
          staffSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StaffMember, 'id'>),
          })),
        );
        setStaffAttendance(
          staffAttSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StaffAttendance, 'id'>),
          })),
        );
        setStaffAdvances(
          staffAdvSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StaffAdvance, 'id'>),
          })),
        );
        setWalletTransactions(
          walletTxSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WalletTransaction, 'id'>),
          })),
        );
        setProductBundles(
          bundlesSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProductBundle, 'id'>),
          })),
        );
        setSupportTickets(
          ticketsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          })),
        );
        setSubscriptions(
          subsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Subscription, 'id'>),
          })),
        );
        setStockAdjustments(
          stockAdjSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StockAdjustment, 'id'>),
          })),
        );
        setReferrals(
          referralsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReferralRecord, 'id'>),
          })),
        );
        setEmiPlans(
          emiPlansSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<EmiPlan, 'id'>),
          })),
        );
        setStockTransfers(
          stockTransfersSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StockTransfer, 'id'>),
          })),
        );
        setQuotations(
          quotationsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Quotation, 'id'>),
          })),
        );
        setPurchaseOrders(
          purchaseOrdersSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PurchaseOrder, 'id'>),
          })),
        );
        setDebitNotes(
          debitNotesSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DebitNote, 'id'>),
          })),
        );
        setCheques(
          chequesSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChequeRecord, 'id'>),
          })),
        );
        setBulkInquiries(
          bulkInquiriesSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BulkInquiry, 'id'>),
          })),
        );
        setBankReconciliations(
          bankReconSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BankReconciliationEntry, 'id'>),
          })),
        );
        setCrmFollowUps(
          crmFollowUpsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CrmFollowUp, 'id'>),
          })),
        );
        setWarrantyRecords(
          warrantyRecordsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WarrantyRecord, 'id'>),
          })),
        );
        setGiftCards(
          giftCardsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GiftCard, 'id'>),
          })),
        );
        setShopTasks(
          shopTasksSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ShopTask, 'id'>),
          })),
        );
        setAmcContracts(
          amcContractsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AmcContract, 'id'>),
          })),
        );
        setStaffTargets(
          staffTargetsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StaffSalesTarget, 'id'>),
          })),
        );
        setPettyCashVouchers(
          pettyCashSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PettyCashVoucher, 'id'>),
          })),
        );
        setBookings(bookSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceBooking, 'id'>) })));
        setDeliveryBoys(boySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeliveryBoy, 'id'>) })));
        setMerchants(merchSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Merchant, 'id'>) })));

        if (privSnap.exists()) {
          setPrivateSettings((prev) => ({
            ...prev,
            ...(privSnap.data() as Partial<PrivateIntegrationSettings>),
          }));
        }
      } else {
        const cleanEmail = (user.email || '').trim().toLowerCase();
        const partnerSnap = cleanEmail
          ? await getDoc(doc(db, 'partnerAccess', emailToPartnerKey(cleanEmail))).catch(() => null)
          : null;

        let resolvedPartner: Merchant | null = null;
        if (partnerSnap && partnerSnap.exists()) {
          const data = partnerSnap.data() as {
            merchantId?: string;
            email?: string;
            role?: 'merchant' | 'staff';
            businessName?: string;
            ownerName?: string;
            status?: Merchant['status'];
            accessEnabled?: boolean;
            permissions?: MerchantPermissions;
          };
          resolvedPartner = {
            id: data.merchantId || partnerSnap.id,
            role: data.role === 'staff' ? 'staff' : 'merchant',
            businessName: data.businessName || 'Partner Account',
            ownerName: data.ownerName || user.displayName || cleanEmail,
            phone: '',
            email: data.email || cleanEmail,
            commissionPercent: 0,
            status: data.status || 'pending',
            accessEnabled: Boolean(data.accessEnabled),
            permissions: {
              canManageProducts: Boolean(data.permissions?.canManageProducts),
              canManageServices: Boolean(data.permissions?.canManageServices),
              canViewOrders: Boolean(data.permissions?.canViewOrders),
              canManageCoupons: Boolean(data.permissions?.canManageCoupons),
              canEditProfile: Boolean(data.permissions?.canEditProfile),
              canSeeBusinessOs: Boolean(data.permissions?.canSeeBusinessOs),
              canOpenPosCrm: Boolean(data.permissions?.canOpenPosCrm),
              canDeliverAnyWebsite: Boolean(data.permissions?.canDeliverAnyWebsite),
            },
          };
        }
        setPartnerAccess(resolvedPartner);

        const isActivePartner = Boolean(
          resolvedPartner && resolvedPartner.accessEnabled && resolvedPartner.status === 'active',
        );
        const perms = isActivePartner ? resolvedPartner?.permissions : undefined;

        const [
          ownBookSnap,
          ownCustSnap,
          allProdsSnap,
          allSrvsSnap,
          allCpnsSnap,
          allCustSnap,
          allKhataSnap,
          allBookSnap,
          allBoysSnap,
          ownTicketsSnap,
          allTicketsSnap,
          ownSubsSnap,
          allSubsSnap,
          ownRefsSnap,
          allRefsSnap,
          stockAdjSnap,
          emiPlansPartnerSnap,
          stockTransfersPartnerSnap,
          quotationsPartnerSnap,
          purchaseOrdersPartnerSnap,
          debitNotesPartnerSnap,
          chequesPartnerSnap,
          bulkInquiriesPartnerSnap,
          crmFollowUpsPartnerSnap,
          warrantyPartnerSnap,
          giftCardsPartnerSnap,
          shopTasksPartnerSnap,
          amcContractsPartnerSnap,
          staffTargetsPartnerSnap,
          pettyCashPartnerSnap,
        ] = await Promise.all([
          perms?.canManageServices
            ? Promise.resolve(null)
            : getDocs(query(collection(db, 'serviceBookings'), where('customerId', '==', uid), limit(30))),
          perms?.canOpenPosCrm
            ? Promise.resolve(null)
            : getDocs(query(collection(db, 'customers'), where('ownerUid', '==', uid), limit(5))),
          perms?.canManageProducts || perms?.canOpenPosCrm || perms?.canSeeBusinessOs
            ? getDocs(query(collection(db, 'products'), limit(100)))
            : Promise.resolve(null),
          perms?.canManageServices || perms?.canSeeBusinessOs
            ? getDocs(query(collection(db, 'services'), limit(50)))
            : Promise.resolve(null),
          perms?.canManageCoupons || perms?.canSeeBusinessOs
            ? getDocs(query(collection(db, 'coupons'), limit(50)))
            : Promise.resolve(null),
          perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'customers'), limit(100)))
            : Promise.resolve(null),
          perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'khataEntries'), limit(100)))
            : Promise.resolve(null),
          perms?.canManageServices
            ? getDocs(query(collection(db, 'serviceBookings'), limit(100)))
            : Promise.resolve(null),
          perms?.canViewOrders
            ? getDocs(query(collection(db, 'deliveryBoys'), limit(50)))
            : Promise.resolve(null),
          perms?.canViewOrders
            ? Promise.resolve(null)
            : getDocs(query(collection(db, 'supportTickets'), where('customerUid', '==', uid), limit(30))),
          perms?.canViewOrders
            ? getDocs(query(collection(db, 'supportTickets'), limit(100)))
            : Promise.resolve(null),
          perms?.canViewOrders
            ? Promise.resolve(null)
            : getDocs(query(collection(db, 'subscriptions'), where('customerUid', '==', uid), limit(30))).catch(() => null),
          perms?.canViewOrders
            ? getDocs(query(collection(db, 'subscriptions'), limit(100))).catch(() => null)
            : Promise.resolve(null),
          perms?.canManageCoupons || perms?.canViewOrders
            ? Promise.resolve(null)
            : getDocs(query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(30))).catch(() => null),
          perms?.canManageCoupons || perms?.canViewOrders
            ? getDocs(query(collection(db, 'referrals'), limit(100))).catch(() => null)
            : Promise.resolve(null),
          perms?.canManageProducts
            ? getDocs(query(collection(db, 'stockAdjustments'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canOpenPosCrm || perms?.canViewOrders
            ? getDocs(query(collection(db, 'emiPlans'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canManageProducts
            ? getDocs(query(collection(db, 'stockTransfers'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canViewOrders || perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'quotations'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canManageProducts
            ? getDocs(query(collection(db, 'purchaseOrders'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canManageProducts
            ? getDocs(query(collection(db, 'debitNotes'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'cheques'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canViewOrders || perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'bulkInquiries'), limit(150))).catch(() => null)
            : Promise.resolve(null),
          perms?.canViewOrders || perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'crmFollowups'), limit(200))).catch(() => null)
            : Promise.resolve(null),
          perms?.canViewOrders || perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'warrantyRecords'), limit(200))).catch(() => null)
            : getDocs(query(collection(db, 'warrantyRecords'), where('ownerUid', '==', uid), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'giftCards'), limit(200))).catch(() => null),
          perms?.canSeeBusinessOs || perms?.canOpenPosCrm || perms?.canViewOrders
            ? getDocs(query(collection(db, 'shopTasks'), limit(200))).catch(() => null)
            : Promise.resolve(null),
          perms?.canSeeBusinessOs || perms?.canOpenPosCrm || perms?.canViewOrders
            ? getDocs(query(collection(db, 'amcContracts'), limit(200))).catch(() => null)
            : Promise.resolve(null),
          perms?.canSeeBusinessOs || perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'staffTargets'), limit(200))).catch(() => null)
            : Promise.resolve(null),
          perms?.canSeeBusinessOs || perms?.canOpenPosCrm
            ? getDocs(query(collection(db, 'pettyCashVouchers'), limit(200))).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (allProdsSnap) {
          const prods = allProdsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
          setCloudProducts(prods);
          setHasCloudData(prods.length > 0);
        }
        if (allSrvsSnap) {
          setCloudServices(allSrvsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceOffering, 'id'>) })));
        }
        if (allCpnsSnap) {
          setCloudCoupons(allCpnsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) })));
        }
        if (allKhataSnap) {
          setKhataEntries(allKhataSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KhataEntry, 'id'>) })));
        } else {
          setKhataEntries([]);
        }
        if (allBoysSnap) {
          setDeliveryBoys(allBoysSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeliveryBoy, 'id'>) })));
        }

        const effectiveBookSnap = allBookSnap || ownBookSnap;
        if (effectiveBookSnap) {
          setBookings(effectiveBookSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceBooking, 'id'>) })));
        }
        const effectiveCustSnap = allCustSnap || ownCustSnap;
        if (effectiveCustSnap) {
          const loadedCusts = effectiveCustSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Customer, 'id'>),
          }));
          setCustomers(loadedCusts);
          const ownCust = loadedCusts.find((c) => c.ownerUid === uid);
          if (ownCust && !perms?.canOpenPosCrm) {
            getDocs(
              query(collection(db, 'khataEntries'), where('customerId', '==', ownCust.id), limit(50)),
            )
              .then((snap) => {
                setKhataEntries(
                  snap.docs.map((d) => ({
                    id: d.id,
                    ...(d.data() as Omit<KhataEntry, 'id'>),
                  })),
                );
              })
              .catch(() => null);
            if (!perms?.canViewOrders) {
              getDocs(
                query(collection(db, 'emiPlans'), where('customerId', '==', ownCust.id), limit(25)),
              )
                .then((snap) => {
                  setEmiPlans(
                    snap.docs.map((d) => ({
                      id: d.id,
                      ...(d.data() as Omit<EmiPlan, 'id'>),
                    })),
                  );
                })
                .catch(() => null);
            }
          }
        }
        const effectiveTicketSnap = allTicketsSnap || ownTicketsSnap;
        if (effectiveTicketSnap) {
          setSupportTickets(
            effectiveTicketSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SupportTicket, 'id'>),
            })),
          );
        }
        const effectiveSubsSnap = allSubsSnap || ownSubsSnap;
        if (effectiveSubsSnap) {
          setSubscriptions(
            effectiveSubsSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Subscription, 'id'>),
            })),
          );
        }
        const effectiveRefsSnap = allRefsSnap || ownRefsSnap;
        if (effectiveRefsSnap) {
          setReferrals(
            effectiveRefsSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ReferralRecord, 'id'>),
            })),
          );
        }
        if (stockAdjSnap) {
          setStockAdjustments(
            stockAdjSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<StockAdjustment, 'id'>),
            })),
          );
        }
        if (emiPlansPartnerSnap) {
          setEmiPlans(
            emiPlansPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<EmiPlan, 'id'>),
            })),
          );
        }
        if (stockTransfersPartnerSnap) {
          setStockTransfers(
            stockTransfersPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<StockTransfer, 'id'>),
            })),
          );
        }
        if (quotationsPartnerSnap) {
          setQuotations(
            quotationsPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Quotation, 'id'>),
            })),
          );
        }
        if (purchaseOrdersPartnerSnap) {
          setPurchaseOrders(
            purchaseOrdersPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<PurchaseOrder, 'id'>),
            })),
          );
        }
        if (debitNotesPartnerSnap) {
          setDebitNotes(
            debitNotesPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<DebitNote, 'id'>),
            })),
          );
        }
        if (chequesPartnerSnap) {
          setCheques(
            chequesPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ChequeRecord, 'id'>),
            })),
          );
        }
        if (bulkInquiriesPartnerSnap) {
          setBulkInquiries(
            bulkInquiriesPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<BulkInquiry, 'id'>),
            })),
          );
        }
        if (crmFollowUpsPartnerSnap) {
          setCrmFollowUps(
            crmFollowUpsPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CrmFollowUp, 'id'>),
            })),
          );
        }
        if (warrantyPartnerSnap) {
          setWarrantyRecords(
            warrantyPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<WarrantyRecord, 'id'>),
            })),
          );
        }
        if (giftCardsPartnerSnap) {
          setGiftCards(
            giftCardsPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<GiftCard, 'id'>),
            })),
          );
        }
        if (shopTasksPartnerSnap) {
          setShopTasks(
            shopTasksPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ShopTask, 'id'>),
            })),
          );
        }
        if (amcContractsPartnerSnap) {
          setAmcContracts(
            amcContractsPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AmcContract, 'id'>),
            })),
          );
        }
        if (staffTargetsPartnerSnap) {
          setStaffTargets(
            staffTargetsPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<StaffSalesTarget, 'id'>),
            })),
          );
        }
        if (pettyCashPartnerSnap) {
          setPettyCashVouchers(
            pettyCashPartnerSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<PettyCashVoucher, 'id'>),
            })),
          );
        }
      }
    } catch (error) {
      if (isOfflineFirestoreError(error)) {
        needsReconnectRef.current = true;
        return;
      }
      handleFirestoreError(error, OperationType.LIST, 'admin_directory');
    } finally {
      adminDirectoryInFlightRef.current = false;
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    loadAdminDirectory();
  }, [loadAdminDirectory, reconnectTick]);

  // Auto-refresh catalog, directory, and live listeners when browser network reconnects or tab wakes up
  useEffect(() => {
    let lastAttemptAt = Date.now();
    const triggerReconnect = () => {
      if (Date.now() - lastAttemptAt < 15000) return;
      if (needsReconnectRef.current && (typeof navigator === 'undefined' || navigator.onLine)) {
        lastAttemptAt = Date.now();
        needsReconnectRef.current = false;
        if (!isFirestoreOnline()) {
          setReconnectTick((n) => n + 1);
        } else {
          void loadPublicCatalog();
          void loadAdminDirectory();
        }
      }
    };
    const handleOnline = () => {
      lastAttemptAt = Date.now();
      needsReconnectRef.current = false;
      catalogAutoRetriedRef.current = false;
      setReconnectTick((n) => n + 1);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', triggerReconnect);
    const timer = window.setInterval(triggerReconnect, 30000);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', triggerReconnect);
      window.clearInterval(timer);
    };
  }, [loadPublicCatalog, loadAdminDirectory]);

  // 4. Real-time onSnapshot for Orders (with live incoming sound + toast alert) & Abandoned Carts
  const uid = user?.uid || null;
  const emailVerified = Boolean(user?.emailVerified);

  const canListAllOrders =
    isAdmin || activePartnerHas('canViewOrders') || activePartnerHas('canOpenPosCrm');
  const canListAllCarts = isAdmin || activePartnerHas('canOpenPosCrm');
  const canManageAllBookings = isAdmin || activePartnerHas('canManageServices');

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setOrders([]);
      setAbandonedCarts([]);
      ordersInitializedRef.current = false;
      seenOrderIdsRef.current.clear();
      bookingsInitializedRef.current = false;
      seenBookingIdsRef.current.clear();
      customerOrderStatusMapRef.current.clear();
      customerStatusesInitializedRef.current = false;
      seenCustomerStagePopupsRef.current.clear();
      setCustomerStatusPopup(null);
      return;
    }

    let cancelled = false;
    let unsubOrders: (() => void) | undefined;
    let unsubRiderOrders: (() => void) | undefined;
    let unsubCarts: (() => void) | undefined;
    let unsubBookings: (() => void) | undefined;

    const applyOrdersList = (rawList: Order[]) => {
      const list = [...rawList].sort((a, b) => {
        const ta =
          a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
            ? a.createdAt.toMillis()
            : 0;
        const tb =
          b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
            ? b.createdAt.toMillis()
            : 0;
        return tb - ta;
      });

      if (ordersInitializedRef.current) {
        list.forEach((ord) => {
          if (!seenOrderIdsRef.current.has(ord.id)) {
            seenOrderIdsRef.current.add(ord.id);
            if (!canListAllOrders || ord.status !== 'pending') return;
            const prefs = orderSoundPrefsRef.current;
            if (!prefs.muted && prefs.enabled && prefs.config?.enabled !== false) {
              playOrderAlertSound(prefs.config);
            }
            setLiveAlert({
              id: ord.id,
              orderNumber: ord.orderNumber,
              customerName: ord.customerName,
              customerPhone: ord.customerPhone,
              address: [ord.address, ord.area, ord.city, ord.state].filter(Boolean).join(', '),
              pincode: ord.pincode,
              paymentMethod: ord.paymentMethod,
              grandTotal: ord.grandTotal,
              channel: ord.channel,
              items: ord.items,
              isDemo: false,
            });
            const alertCfg = orderAutoAlertConfigRef.current;
            const hasActiveRecipient = alertCfg.recipients.some(
              (r) =>
                r.enabled &&
                ((r.channel === 'email' && alertCfg.emailAlertsEnabled) ||
                  (r.channel === 'sms' && alertCfg.smsAlertsEnabled)),
            );
            if (alertCfg.sendOnNewOrder && hasActiveRecipient) {
              setAlertDeliveryHint('रजिस्टर्ड ईमेल / मोबाइल पर ऑर्डर अलर्ट भेजा जा रहा है…');
              void auth.currentUser
                ?.getIdToken()
                .catch(() => undefined)
                .then((authToken) =>
                  dispatchOrderAlertNotifications({
                    config: alertCfg,
                    authToken,
                    order: {
                      orderNumber: ord.orderNumber,
                      customerName: ord.customerName,
                      customerPhone: ord.customerPhone,
                      address: [ord.address, ord.area, ord.city, ord.state]
                        .filter(Boolean)
                        .join(', '),
                      pincode: ord.pincode,
                      paymentMethod: ord.paymentMethod,
                      grandTotal: ord.grandTotal,
                      items: ord.items,
                      storeName: storeNameRef.current,
                      trigger: 'new_order',
                    },
                  }),
                )
                .then((res) => {
                  const totalSent = res.email.sentCount + res.sms.sentCount;
                  if (totalSent > 0) {
                    setAlertDeliveryHint(
                      `टेक्स्ट अलर्ट भेजा गया (${res.email.sentCount} Email, ${res.sms.sentCount} SMS)।`,
                    );
                  } else if (!res.email.configured && !res.sms.configured) {
                    setAlertDeliveryHint(
                      'ऑटो ईमेल/SMS गेटवे सेट नहीं है — सेटिंग्स में जाकर मैन्युअल Email/SMS/WhatsApp भेजें या प्रदाता जोड़ें।',
                    );
                  } else {
                    setAlertDeliveryHint(
                      `अलर्ट डिलीवरी स्टेटस: ${res.email.details || res.sms.details}`,
                    );
                  }
                });
            } else {
              setAlertDeliveryHint('');
            }
          }
        });
      } else {
        list.forEach((ord) => seenOrderIdsRef.current.add(ord.id));
        ordersInitializedRef.current = true;
      }

      // Detect live customer order status updates (Accepted / Dispatched / Delivered)
      const custCfg = orderSuccessCfgRef.current;
      if (customerStatusesInitializedRef.current) {
        list.forEach((ord) => {
          const prevStatus = customerOrderStatusMapRef.current.get(ord.id);
          if (ord.customerId === uid && prevStatus && prevStatus !== ord.status && custCfg.statusPopupsEnabled) {
            let stage: OrderStatusPopupStage | null = null;
            if (ord.status === 'confirmed' && custCfg.acceptedPopup.enabled) {
              stage = 'confirmed';
            } else if (
              (ord.status === 'shipped' || ord.status === 'out_for_delivery') &&
              custCfg.shippedPopup.enabled
            ) {
              stage = 'shipped';
            } else if (ord.status === 'delivered' && custCfg.deliveredPopup.enabled) {
              stage = 'delivered';
            }
            if (stage) {
              const dedupKey = `${ord.id}:${stage}`;
              if (!seenCustomerStagePopupsRef.current.has(dedupKey)) {
                seenCustomerStagePopupsRef.current.add(dedupKey);
                setCustomerStatusPopup({ order: ord, stage });
              }
            }
          }
        });
      }
      list.forEach((ord) => {
        customerOrderStatusMapRef.current.set(ord.id, ord.status);
      });
      customerStatusesInitializedRef.current = true;

      setOrders(list);
    };

    const attachListeners = async () => {
      const reachable = await ensureFirestoreReachable();
      if (cancelled) return;
      if (!reachable) {
        needsReconnectRef.current = true;
        return;
      }

      if (canListAllOrders) {
        const ordersQuery = query(collection(db, 'orders'), limit(80));
        unsubOrders = onSnapshot(
          ordersQuery,
          (snapshot) => {
            markFirestoreOnline();
            const list = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Order, 'id'>),
            }));
            applyOrdersList(list);
          },
          (error) => {
            if (isOfflineFirestoreError(error)) {
              needsReconnectRef.current = true;
              return;
            }
            handleFirestoreError(error, OperationType.LIST, 'orders');
          },
        );
      } else {
        const ownMap = new Map<string, Order>();
        const riderMap = new Map<string, Order>();
        const mergeAndApply = () => {
          const combined = new Map<string, Order>([...ownMap, ...riderMap]);
          applyOrdersList(Array.from(combined.values()));
        };

        unsubOrders = onSnapshot(
          query(collection(db, 'orders'), where('customerId', '==', uid), limit(40)),
          (snapshot) => {
            ownMap.clear();
            snapshot.docs.forEach((d) =>
              ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<Order, 'id'>) }),
            );
            mergeAndApply();
          },
          (error) => {
            if (isOfflineFirestoreError(error)) {
              needsReconnectRef.current = true;
              return;
            }
            handleFirestoreError(error, OperationType.LIST, 'orders');
          },
        );

        unsubRiderOrders = onSnapshot(
          query(collection(db, 'orders'), where('deliveryBoyUid', '==', uid), limit(40)),
          (snapshot) => {
            riderMap.clear();
            snapshot.docs.forEach((d) =>
              riderMap.set(d.id, { id: d.id, ...(d.data() as Omit<Order, 'id'>) }),
            );
            mergeAndApply();
          },
          () => {
            // Secondary rider query optional when user is purely a storefront customer
          },
        );
      }

      const cartsQuery = canListAllCarts
        ? query(collection(db, 'abandonedCarts'), limit(50))
        : query(collection(db, 'abandonedCarts'), where('customerId', '==', uid), limit(10));

      unsubCarts = onSnapshot(
        cartsQuery,
        (snapshot) => {
          markFirestoreOnline();
          setAbandonedCarts(
            snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AbandonedCart, 'id'>),
            })),
          );
        },
        (error) => {
          if (isOfflineFirestoreError(error)) {
            needsReconnectRef.current = true;
            return;
          }
          handleFirestoreError(error, OperationType.LIST, 'abandonedCarts');
        },
      );

      const bookingsQuery = canManageAllBookings
        ? query(collection(db, 'serviceBookings'), limit(100))
        : query(collection(db, 'serviceBookings'), where('customerId', '==', uid), limit(30));

      unsubBookings = onSnapshot(
        bookingsQuery,
        (snapshot) => {
          markFirestoreOnline();
          const list = snapshot.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ServiceBooking, 'id'>),
            }))
            .sort((a, b) => {
              const ta =
                a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
                  ? a.createdAt.toMillis()
                  : 0;
              const tb =
                b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
                  ? b.createdAt.toMillis()
                  : 0;
              return tb - ta;
            });

          if (bookingsInitializedRef.current) {
            list.forEach((bk) => {
              if (!seenBookingIdsRef.current.has(bk.id)) {
                seenBookingIdsRef.current.add(bk.id);
                if (!canManageAllBookings || bk.status !== 'booked') return;

                const prefs = orderSoundPrefsRef.current;
                if (!prefs.muted && prefs.enabled && prefs.config?.enabled !== false) {
                  playOrderAlertSound(prefs.config);
                }

                setActiveServicePopupId(bk.id);
                setServicePopupMinimized(false);

                const alertCfg = orderAutoAlertConfigRef.current;
                const ownerPhone = ownerWhatsappRef.current;
                const hasMobileOrRecipient =
                  Boolean(ownerPhone && ownerPhone.replace(/\D/g, '').length >= 10) ||
                  alertCfg.recipients.some(
                    (r) =>
                      r.enabled &&
                      ((r.channel === 'email' && alertCfg.emailAlertsEnabled) ||
                        (r.channel === 'sms' && alertCfg.smsAlertsEnabled)),
                  );

                if (hasMobileOrRecipient) {
                  setServiceAlertDeliveryHint(
                    'आपके मोबाइल नंबर पर सर्विस बुकिंग अलर्ट भेजा जा रहा है…',
                  );
                  void auth.currentUser
                    ?.getIdToken()
                    .catch(() => undefined)
                    .then((authToken) =>
                      dispatchServiceBookingMobileAlert({
                        booking: bk,
                        storeName: storeNameRef.current,
                        baseConfig: alertCfg,
                        ownerPhone,
                        authToken,
                      }),
                    )
                    .then((res) => {
                      const totalSent = res.email.sentCount + res.sms.sentCount;
                      if (totalSent > 0) {
                        setServiceAlertDeliveryHint(
                          `मोबाइल अलर्ट भेजा गया (${res.sms.sentCount} SMS, ${res.email.sentCount} Email)।`,
                        );
                      } else if (!res.sms.configured && !res.email.configured) {
                        setServiceAlertDeliveryHint(
                          'ऑटो SMS गेटवे सेट नहीं है — नीचे दिए गए "अपने मोबाइल पर SMS" या "WhatsApp" बटन से तुरंत संदेश भेजें।',
                        );
                      } else {
                        setServiceAlertDeliveryHint(
                          `अलर्ट स्थिति: ${res.sms.details || res.email.details}`,
                        );
                      }
                    });
                } else {
                  setServiceAlertDeliveryHint('');
                }
              }
            });
          } else {
            list.forEach((bk) => seenBookingIdsRef.current.add(bk.id));
            bookingsInitializedRef.current = true;
          }

          setBookings(list);
        },
        (error) => {
          if (isOfflineFirestoreError(error)) {
            needsReconnectRef.current = true;
            return;
          }
          handleFirestoreError(error, OperationType.LIST, 'serviceBookings');
        },
      );
    };

    void attachListeners();

    return () => {
      cancelled = true;
      unsubOrders?.();
      unsubRiderOrders?.();
      unsubCarts?.();
      unsubBookings?.();
    };
  }, [
    authReady,
    uid,
    emailVerified,
    canListAllOrders,
    canListAllCarts,
    canManageAllBookings,
    reconnectTick,
  ]);

  // Helper to resolve pickup hub address + coordinates automatically
  const getDefaultStorePickup = useCallback(async () => {
    const pickupAddress = [
      settings.storeAddress,
      settings.storeCity,
      settings.storeState,
      settings.storePincode,
      'India',
    ]
      .filter(Boolean)
      .join(', ');

    if (isValidLatLng(settings.storeLat, settings.storeLng)) {
      return {
        pickupAddress,
        pickupLat: settings.storeLat!,
        pickupLng: settings.storeLng!,
      };
    }

    if (storePickupCoordsRef.current) {
      return {
        pickupAddress,
        pickupLat: storePickupCoordsRef.current.lat,
        pickupLng: storePickupCoordsRef.current.lng,
      };
    }

    const resolved = await resolveOrderOrBookingLocation({
      addressText: settings.storeAddress,
      city: settings.storeCity,
      state: settings.storeState,
      pincode: settings.storePincode,
      preferBrowserGps: false,
      mode: 'pickup',
    });

    if (resolved && isValidLatLng(resolved.lat, resolved.lng)) {
      storePickupCoordsRef.current = { lat: resolved.lat, lng: resolved.lng };
      return {
        pickupAddress: resolved.formattedAddress || pickupAddress,
        pickupLat: resolved.lat,
        pickupLng: resolved.lng,
      };
    }

    return { pickupAddress, pickupLat: undefined, pickupLng: undefined };
  }, [
    settings.storeAddress,
    settings.storeCity,
    settings.storeState,
    settings.storePincode,
    settings.storeLat,
    settings.storeLng,
  ]);

  // 5. Live Customer Location Sharing until active order / booking handover (revocable & throttled)
  const activeBuyerOrderIdsKey = useMemo(() => {
    if (!uid || !emailVerified) return '';
    return orders
      .filter(
        (o) =>
          o.customerId === uid &&
          o.status !== 'delivered' &&
          o.status !== 'cancelled',
      )
      .map((o) => o.id)
      .join(',');
  }, [orders, uid, emailVerified]);

  const activeBuyerBookingIdsKey = useMemo(() => {
    if (!uid || !emailVerified) return '';
    return bookings
      .filter(
        (b) =>
          b.customerId === uid &&
          b.status !== 'completed' &&
          b.status !== 'cancelled',
      )
      .map((b) => b.id)
      .join(',');
  }, [bookings, uid, emailVerified]);

  useEffect(() => {
    if (
      !liveTrackingConsent ||
      !uid ||
      !emailVerified ||
      (!activeBuyerOrderIdsKey && !activeBuyerBookingIdsKey) ||
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      return;
    }

    const orderIds = activeBuyerOrderIdsKey ? activeBuyerOrderIdsKey.split(',') : [];
    const bookingIds = activeBuyerBookingIdsKey ? activeBuyerBookingIdsKey.split(',') : [];

    const syncCoords = (lat: number, lng: number) => {
      const now = Date.now();
      const prev = lastCustomerPingRef.current;
      const movedM =
        prev.lat !== 0 && prev.lng !== 0
          ? calcDistanceMeters({ lat: prev.lat, lng: prev.lng }, { lat, lng })
          : 9999;

      if (now - prev.at < 20000 && movedM < 30) {
        return;
      }

      lastCustomerPingRef.current = { at: now, lat, lng };
      const updatedIso = new Date(now).toISOString();

      orderIds.slice(0, 5).forEach((oid) => {
        updateDoc(doc(db, 'orders', oid), {
          customerLiveLat: lat,
          customerLiveLng: lng,
          customerLiveUpdatedAt: updatedIso,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      });

      bookingIds.slice(0, 5).forEach((bid) => {
        updateDoc(doc(db, 'serviceBookings', bid), {
          customerLiveLat: lat,
          customerLiveLng: lng,
          customerLiveUpdatedAt: updatedIso,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      });
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (isValidLatLng(lat, lng)) {
          syncCoords(lat, lng);
        }
      },
      () => {
        // Ignore watch errors if browser denies continuous GPS
      },
      {
        enableHighAccuracy: true,
        maximumAge: 25000,
        timeout: 10000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [
    liveTrackingConsent,
    uid,
    emailVerified,
    activeBuyerOrderIdsKey,
    activeBuyerBookingIdsKey,
  ]);

  // Explicit User Action: Seed Starter Data to Firestore (guarded, <= 10 docs core batch)
  const handleSeedCloudData = async () => {
    if (!isAdmin || seeding) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      STARTER_PRODUCTS.forEach((p) => {
        const { id, ...rest } = p;
        batch.set(doc(db, 'products', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      STARTER_SERVICES.forEach((s) => {
        const { id, ...rest } = s;
        batch.set(doc(db, 'services', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      STARTER_COUPONS.forEach((c) => {
        const { id, ...rest } = c;
        batch.set(doc(db, 'coupons', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();

      const batch2 = writeBatch(db);
      STARTER_CUSTOMERS.forEach((c) => {
        const { id, ...rest } = c;
        batch2.set(doc(db, 'customers', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      STARTER_DELIVERY_BOYS.forEach((b) => {
        const { id, ...rest } = b;
        batch2.set(doc(db, 'deliveryBoys', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch2.set(doc(db, 'storeSettings', 'public'), {
        ...DEFAULT_PUBLIC_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      batch2.set(doc(db, 'privateIntegrations', 'config'), {
        ...DEFAULT_PRIVATE_INTEGRATIONS,
        updatedAt: serverTimestamp(),
      });
      await batch2.commit();

      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seed_starter_data');
    } finally {
      setSeeding(false);
    }
  };

  // Cart helpers
  const handleAddToCart = (
    product: Product,
    variantLabel?: string,
    unitPriceOverride?: number,
  ) => {
    const cleanVariant = (variantLabel || '').trim() || undefined;
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => c.product.id === product.id && (c.variantLabel || undefined) === cleanVariant,
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          qty: copy[idx].qty + 1,
          ...(typeof unitPriceOverride === 'number' ? { unitPriceOverride } : {}),
        };
        return copy;
      }
      return [
        ...prev,
        {
          product,
          qty: 1,
          ...(cleanVariant ? { variantLabel: cleanVariant } : {}),
          ...(typeof unitPriceOverride === 'number' ? { unitPriceOverride } : {}),
        },
      ];
    });
  };

  const handleUpdateCartQty = (productId: string, delta: number, variantLabel?: string) => {
    const cleanVariant = (variantLabel || '').trim() || undefined;
    setCart((prev) =>
      prev
        .map((c) => {
          const sameLine =
            c.product.id === productId &&
            (cleanVariant === undefined ? true : (c.variantLabel || undefined) === cleanVariant);
          return sameLine ? { ...c, qty: c.qty + delta } : c;
        })
        .filter((c) => c.qty > 0),
    );
  };

  const handleSyncAbandonedCart = async (details: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    pincode: string;
  }) => {
    if (!user || !user.emailVerified || cart.length === 0) return;
    const cartId = sanitizeId(`cart_${user.uid}`);
    const items = cart.map((c) => {
      const eff = getEffectiveUnitPrice(c.product, c.qty, c.variantLabel);
      return {
        productId: c.product.id,
        name: c.variantLabel ? `${c.product.name} (${c.variantLabel})` : c.product.name,
        qty: c.qty,
        price: eff.unitPrice,
      };
    });
    const cartValue = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const existing = abandonedCarts.find((a) => a.id === cartId);
    try {
      if (existing) {
        await updateDoc(doc(db, 'abandonedCarts', cartId), {
          customerName: details.customerName.slice(0, 100),
          customerPhone: details.customerPhone.slice(0, 20),
          customerEmail: details.customerEmail.slice(0, 120),
          pincode: details.pincode.slice(0, 10),
          items,
          cartValue,
          status: 'abandoned',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'abandonedCarts', cartId), {
          customerId: user.uid,
          customerName: details.customerName.slice(0, 100),
          customerPhone: details.customerPhone.slice(0, 20),
          customerEmail: details.customerEmail.slice(0, 120),
          pincode: details.pincode.slice(0, 10),
          items,
          cartValue,
          status: 'abandoned',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `abandonedCarts/${cartId}`);
    }
  };

  const handlePlaceOrder = async (payload: {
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
  }): Promise<Order | null> => {
    if (!user || !user.emailVerified) return null;
    const orderNumber = generateOrderNumber();
    const orderId = sanitizeId(`ord_${orderNumber.toLowerCase()}`);
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    const paymentStatus: Order['paymentStatus'] = 'pending';
    const safeAmountPaid = 0;
    const safeBalanceDue = payload.grandTotal;

    const storePickup = await getDefaultStorePickup();
    let finalDropLat = payload.dropLat;
    let finalDropLng = payload.dropLng;
    let finalDropFormatted = payload.dropFormattedAddress;
    let finalSource = payload.locationSource;

    if (!isValidLatLng(finalDropLat, finalDropLng)) {
      const resolvedDrop = await resolveOrderOrBookingLocation({
        addressText: payload.address,
        area: payload.area,
        city: payload.city,
        state: payload.state,
        pincode: payload.pincode,
        preferBrowserGps: true,
        mode: 'drop',
      });
      if (resolvedDrop && isValidLatLng(resolvedDrop.lat, resolvedDrop.lng)) {
        finalDropLat = resolvedDrop.lat;
        finalDropLng = resolvedDrop.lng;
        finalDropFormatted = resolvedDrop.formattedAddress;
        finalSource = resolvedDrop.source;
      }
    }

    const nowIso = new Date().toISOString();
    const optionalLocationFields: Partial<Order> = {};
    if (storePickup.pickupAddress) {
      optionalLocationFields.pickupAddress = storePickup.pickupAddress.slice(0, 300);
    }
    if (isValidLatLng(storePickup.pickupLat, storePickup.pickupLng)) {
      optionalLocationFields.pickupLat = storePickup.pickupLat;
      optionalLocationFields.pickupLng = storePickup.pickupLng;
    }
    if (isValidLatLng(finalDropLat, finalDropLng)) {
      optionalLocationFields.dropLat = finalDropLat;
      optionalLocationFields.dropLng = finalDropLng;
      if (liveTrackingConsent && finalSource === 'browser_gps') {
        optionalLocationFields.customerLiveLat = finalDropLat;
        optionalLocationFields.customerLiveLng = finalDropLng;
        optionalLocationFields.customerLiveUpdatedAt = nowIso;
      }
    }
    if (finalDropFormatted) {
      optionalLocationFields.dropFormattedAddress = finalDropFormatted.slice(0, 320);
    }
    if (finalSource) {
      optionalLocationFields.locationSource = finalSource;
    }

    const docData = {
      orderNumber,
      customerId: user.uid,
      customerName: payload.customerName.slice(0, 100),
      customerPhone: payload.customerPhone.slice(0, 20),
      customerEmail: payload.customerEmail.slice(0, 120),
      address: payload.address.slice(0, 300),
      area: payload.area.slice(0, 100),
      city: payload.city.slice(0, 80),
      state: payload.state.slice(0, 60),
      pincode: payload.pincode.slice(0, 10),
      distanceKm: payload.distanceKm,
      channel: payload.channel,
      paymentMethod: payload.paymentMethod,
      paymentStatus,
      subtotal: payload.subtotal,
      gstTotal: payload.gstTotal,
      discountTotal: payload.discountTotal,
      shippingFee: payload.shippingFee,
      grandTotal: payload.grandTotal,
      amountPaid: safeAmountPaid,
      balanceDue: safeBalanceDue,
      couponCode: (payload.couponCode || '').slice(0, 30),
      status: (
        (() => {
          const isOnlineLike =
            payload.paymentMethod === 'online' || payload.paymentMethod === 'partial';
          const activeUpiCfg = normalizeUpiPaymentConfig(
            settings.upiPaymentConfig,
            settings.storeName,
          );
          const hasValidUtr = isOnlineLike && isValidUtrNumber(payload.upiUtrNumber);
          if (
            payload.upiAutoAccept &&
            activeUpiCfg.enabled &&
            activeUpiCfg.autoAcceptOnPayment &&
            hasValidUtr
          ) {
            return 'confirmed';
          }
          const activeBankCfg = normalizeDirectBankConfig(settings.directBankConfig);
          const hasValidBankRef = isOnlineLike && isValidBankTransferRef(payload.bankTransferRef);
          if (
            payload.bankTransferAutoAccept &&
            activeBankCfg.enabled &&
            activeBankCfg.autoAcceptOnPayment &&
            hasValidBankRef
          ) {
            return 'confirmed';
          }
          return 'pending';
        })()
      ) as Order['status'],
      courierPartner: '',
      awbNumber: '',
      deliveryBoyId: '',
      deliveryBoyName: '',
      deliveryBoyUid: '',
      deliveryOtp: otp,
      deliveryNote:
        (payload.paymentMethod === 'online' || payload.paymentMethod === 'partial') &&
        isValidBankTransferRef(payload.bankTransferRef)
          ? formatBankTransferDeliveryNote(
              payload.bankTransferRef || '',
              payload.bankTransferAccountLabel,
              payload.deliveryNote,
            )
          : (payload.paymentMethod === 'online' || payload.paymentMethod === 'partial') &&
              isValidUtrNumber(payload.upiUtrNumber)
            ? formatUpiDeliveryNote(payload.upiUtrNumber || '', payload.deliveryNote)
            : (payload.deliveryNote || '').trim().slice(0, 240),
      ...(payload.deliveryTimeSlot && payload.deliveryTimeSlot.trim()
        ? { deliveryTimeSlot: payload.deliveryTimeSlot.trim().slice(0, 80) }
        : {}),
      ...(payload.loyaltyPointsRedeemed && payload.loyaltyPointsRedeemed > 0
        ? { loyaltyPointsRedeemed: Math.min(100000, Math.round(payload.loyaltyPointsRedeemed)) }
        : {}),
      ...(payload.walletAmountUsed && payload.walletAmountUsed > 0
        ? { walletAmountUsed: Math.min(10000000, Math.round(payload.walletAmountUsed * 100) / 100) }
        : {}),
      ...(payload.buyerGstin && payload.buyerGstin.trim()
        ? { buyerGstin: payload.buyerGstin.trim().toUpperCase().slice(0, 20) }
        : {}),
      ...(payload.buyerCompanyName && payload.buyerCompanyName.trim()
        ? { buyerCompanyName: payload.buyerCompanyName.trim().slice(0, 120) }
        : {}),
      ...(payload.referralCodeUsed && payload.referralCodeUsed.trim()
        ? { referralCodeUsed: payload.referralCodeUsed.trim().toUpperCase().slice(0, 30) }
        : {}),
      ...optionalLocationFields,
      items: payload.items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'orders', orderId), docData);

      // Clear abandoned cart if present
      const cartId = sanitizeId(`cart_${user.uid}`);
      if (abandonedCarts.some((c) => c.id === cartId)) {
        await deleteDoc(doc(db, 'abandonedCarts', cartId)).catch(() => {});
      }

      return { id: orderId, ...docData, createdAt: new Date(), updatedAt: new Date() };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleCreateExternalDeliveryOrder = async (
    payload: ExternalDeliveryOrderInput,
  ): Promise<Order | null> => {
    const activeUser = auth.currentUser || user;
    if (!activeUser || !activeUser.emailVerified) {
      throw new Error('Please sign in with Google first to create a website delivery order.');
    }

    const orderNumber = generateOrderNumber();
    const orderId = sanitizeId(`ext_${orderNumber.toLowerCase()}`);
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    const subtotal = Math.round(payload.qty * payload.unitPrice * 100) / 100;
    const grandTotal = Math.round((subtotal + payload.shippingFee) * 100) / 100;
    const canMarkPaid = isAdmin || activePartnerHas('canOpenPosCrm');
    const amountPaid = canMarkPaid && payload.paymentMethod === 'online' ? grandTotal : 0;
    const balanceDue = canMarkPaid && payload.paymentMethod === 'online' ? 0 : grandTotal;
    const paymentStatus: Order['paymentStatus'] = canMarkPaid
      ? payload.paymentMethod === 'online'
        ? 'paid'
        : payload.paymentMethod === 'partial'
          ? 'partial_paid'
          : 'pending'
      : 'pending';

    const canAssignDispatch = isAdmin || activePartnerHas('canViewOrders');
    const matchedBoy =
      canAssignDispatch && payload.deliveryBoyId
        ? deliveryBoys.find((b) => b.id === payload.deliveryBoyId)
        : undefined;
    const assignedCourier =
      canAssignDispatch && payload.courierPartner
        ? payload.courierPartner
        : matchedBoy
          ? 'In-House Rider'
          : '';
    const awb =
      canAssignDispatch && assignedCourier && assignedCourier !== 'In-House Rider'
        ? generateAwbNumber(assignedCourier)
        : '';

    const storePickup = await getDefaultStorePickup();
    const pickupLatVal = isValidLatLng(payload.pickupLat, payload.pickupLng)
      ? payload.pickupLat
      : storePickup.pickupLat;
    const pickupLngVal = isValidLatLng(payload.pickupLat, payload.pickupLng)
      ? payload.pickupLng
      : storePickup.pickupLng;

    const optionalExtLocationFields: Partial<Order> = {};
    if (isValidLatLng(pickupLatVal, pickupLngVal)) {
      optionalExtLocationFields.pickupLat = pickupLatVal;
      optionalExtLocationFields.pickupLng = pickupLngVal;
    }
    if (isValidLatLng(payload.dropLat, payload.dropLng)) {
      optionalExtLocationFields.dropLat = payload.dropLat;
      optionalExtLocationFields.dropLng = payload.dropLng;
      if (liveTrackingConsent && payload.locationSource === 'browser_gps') {
        optionalExtLocationFields.customerLiveLat = payload.dropLat;
        optionalExtLocationFields.customerLiveLng = payload.dropLng;
        optionalExtLocationFields.customerLiveUpdatedAt = new Date().toISOString();
      }
    }
    if (payload.dropFormattedAddress) {
      optionalExtLocationFields.dropFormattedAddress = payload.dropFormattedAddress.slice(0, 320);
    }
    if (payload.locationSource) {
      optionalExtLocationFields.locationSource = payload.locationSource;
    }
    if (matchedBoy?.phone) {
      optionalExtLocationFields.deliveryBoyPhone = matchedBoy.phone.slice(0, 20);
    }
    if (matchedBoy?.vehicleNo) {
      optionalExtLocationFields.deliveryBoyVehicle = matchedBoy.vehicleNo.slice(0, 40);
    }

    const docData = {
      orderNumber,
      customerId: activeUser.uid,
      customerName: payload.customerName.slice(0, 100),
      customerPhone: payload.customerPhone.slice(0, 20),
      customerEmail: (activeUser.email || '').slice(0, 120),
      address: payload.address.slice(0, 300),
      area: payload.area.slice(0, 100),
      city: payload.city.slice(0, 80),
      state: payload.state.slice(0, 60),
      pincode: payload.pincode.slice(0, 10),
      distanceKm: 0,
      channel: 'website' as const,
      paymentMethod: payload.paymentMethod === 'khata' ? ('cod' as const) : payload.paymentMethod,
      paymentStatus,
      subtotal,
      gstTotal: 0,
      discountTotal: 0,
      shippingFee: payload.shippingFee,
      grandTotal,
      amountPaid,
      balanceDue,
      couponCode: '',
      status:
        canAssignDispatch && (matchedBoy || assignedCourier)
          ? ('confirmed' as const)
          : ('pending' as const),
      courierPartner: assignedCourier.slice(0, 60),
      awbNumber: awb.slice(0, 60),
      deliveryBoyId: matchedBoy ? matchedBoy.id : '',
      deliveryBoyName: matchedBoy ? matchedBoy.name.slice(0, 100) : '',
      deliveryBoyUid: matchedBoy?.userUid || '',
      deliveryOtp: otp,
      deliveryNote: (
        payload.deliveryNote ||
        `Pickup from ${payload.pickupSourceName || 'External Website'}`
      ).slice(0, 300),
      externalProductUrl: payload.externalProductUrl.slice(0, 500),
      pickupAddress: (payload.pickupAddress || storePickup.pickupAddress).slice(0, 300),
      pickupSourceName: payload.pickupSourceName.slice(0, 100),
      ...optionalExtLocationFields,
      items: [
        {
          productId: sanitizeId(`ext_${payload.sku.toLowerCase()}`),
          sku: payload.sku.slice(0, 40) || 'EXT-ITEM',
          name: payload.productName.slice(0, 140),
          hsnCode: payload.hsnCode.slice(0, 20) || '999999',
          qty: payload.qty,
          price: payload.unitPrice,
          gstRate: payload.gstRate,
          lineTotal: subtotal,
        },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'orders', orderId), docData);
      return { id: orderId, ...docData, createdAt: new Date(), updatedAt: new Date() };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleCreatePosOrder = async (payload: {
    customer?: Customer;
    walkInName: string;
    walkInPhone: string;
    paymentMethod: PaymentMethod;
    amountPaid: number;
    discountTotal: number;
    items: OrderItem[];
    subtotal: number;
    gstTotal: number;
    grandTotal: number;
    couponCode?: string;
  }): Promise<Order | null> => {
    if (!user || (!isAdmin && !activePartnerHas('canOpenPosCrm'))) return null;
    const orderNumber = generateOrderNumber();
    const orderId = sanitizeId(`pos_${orderNumber.toLowerCase()}`);
    const balanceDue = Math.max(0, Math.round((payload.grandTotal - payload.amountPaid) * 100) / 100);
    const paymentStatus =
      balanceDue === 0
        ? 'paid'
        : payload.paymentMethod === 'khata'
          ? 'khata_due'
          : 'partial_paid';

    const docData = {
      orderNumber,
      customerId: user.uid,
      customerName: (payload.customer?.name || payload.walkInName).slice(0, 100),
      customerPhone: (payload.customer?.phone || payload.walkInPhone).slice(0, 20),
      customerEmail: (payload.customer?.email || '').slice(0, 120),
      address: payload.customer?.city
        ? `${payload.customer.city} (POS Counter)`
        : `${settings.storeCity} Counter Sale`,
      area: 'POS Counter',
      city: payload.customer?.city || settings.storeCity,
      state: payload.customer?.state || settings.storeState,
      pincode: payload.customer?.pincode || settings.storePincode,
      distanceKm: 0,
      channel: 'pos' as const,
      paymentMethod: payload.paymentMethod,
      paymentStatus: paymentStatus as Order['paymentStatus'],
      subtotal: payload.subtotal,
      gstTotal: payload.gstTotal,
      discountTotal: payload.discountTotal,
      shippingFee: 0,
      grandTotal: payload.grandTotal,
      amountPaid: payload.amountPaid,
      balanceDue,
      couponCode: (payload.couponCode || '').trim().toUpperCase().slice(0, 30),
      status: 'delivered' as const,
      courierPartner: 'Counter Handover',
      awbNumber: '',
      deliveryBoyId: '',
      deliveryBoyName: '',
      deliveryBoyUid: '',
      deliveryOtp: '',
      deliveryNote: 'POS Counter Bill',
      items: payload.items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'orders', orderId), docData);

      // Deduct stock for cloud products if caller has product management permission
      if (isAdmin || activePartnerHas('canManageProducts')) {
        for (const item of payload.items) {
          const found = cloudProducts.find((p) => p.id === item.productId);
          if (found) {
            await updateDoc(doc(db, 'products', found.id), {
              stock: Math.max(0, found.stock - item.qty),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      // If CRM customer selected, update lifetime spend and post Khata debit if balanceDue > 0
      if (payload.customer) {
        await updateDoc(doc(db, 'customers', payload.customer.id), {
          totalSpent: increment(payload.grandTotal),
          ordersCount: increment(1),
          khataBalance: increment(balanceDue),
          updatedAt: serverTimestamp(),
        });

        if (balanceDue > 0) {
          const entryId = sanitizeId(`khata_${Date.now()}`);
          await setDoc(doc(db, 'khataEntries', entryId), {
            customerId: payload.customer.id,
            customerName: payload.customer.name,
            entryType: 'debit',
            amount: balanceDue,
            mode: 'pos_bill',
            note: `POS GST Bill ${orderNumber}`,
            referenceOrder: orderNumber,
            createdAt: serverTimestamp(),
          });
        }
      }

      await loadAdminDirectory();
      return { id: orderId, ...docData, createdAt: new Date(), updatedAt: new Date() };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleBookService = async (payload: {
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
  }): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    const bookingId = sanitizeId(`bk_${Date.now()}`);
    try {
      // Ensure service doc exists in Firestore if admin is booking before seeding
      if (isAdmin && !cloudServices.some((s) => s.id === payload.service.id)) {
        const { id, ...rest } = payload.service;
        await setDoc(doc(db, 'services', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const storePickup = await getDefaultStorePickup();
      let finalDropLat = payload.dropLat;
      let finalDropLng = payload.dropLng;
      let finalDropFormatted = payload.dropFormattedAddress;
      let finalSource = payload.locationSource;

      if (!isValidLatLng(finalDropLat, finalDropLng)) {
        const resolvedDrop = await resolveOrderOrBookingLocation({
          addressText: payload.address,
          pincode: payload.pincode,
          preferBrowserGps: true,
          mode: 'drop',
        });
        if (resolvedDrop && isValidLatLng(resolvedDrop.lat, resolvedDrop.lng)) {
          finalDropLat = resolvedDrop.lat;
          finalDropLng = resolvedDrop.lng;
          finalDropFormatted = resolvedDrop.formattedAddress;
          finalSource = resolvedDrop.source;
        }
      }

      const optionalBookingLoc: Partial<ServiceBooking> = {};
      if (storePickup.pickupAddress) {
        optionalBookingLoc.pickupAddress = storePickup.pickupAddress.slice(0, 300);
      }
      if (isValidLatLng(storePickup.pickupLat, storePickup.pickupLng)) {
        optionalBookingLoc.pickupLat = storePickup.pickupLat;
        optionalBookingLoc.pickupLng = storePickup.pickupLng;
      }
      if (isValidLatLng(finalDropLat, finalDropLng)) {
        optionalBookingLoc.dropLat = finalDropLat;
        optionalBookingLoc.dropLng = finalDropLng;
        if (liveTrackingConsent && finalSource === 'browser_gps') {
          optionalBookingLoc.customerLiveLat = finalDropLat;
          optionalBookingLoc.customerLiveLng = finalDropLng;
          optionalBookingLoc.customerLiveUpdatedAt = new Date().toISOString();
        }
      }
      if (finalDropFormatted) {
        optionalBookingLoc.dropFormattedAddress = finalDropFormatted.slice(0, 320);
      }
      if (finalSource) {
        optionalBookingLoc.locationSource = finalSource;
      }

      const finalPrice = Math.max(
        0,
        Math.min(10000000, Math.round(Number(payload.totalPrice ?? payload.service.price) || 0)),
      );
      const safeUtr = String(payload.upiUtr || '').replace(/\D/g, '').slice(0, 20);
      const safeNote = String(payload.customerNote || '').trim().slice(0, 300);
      const optBookingExtras: Partial<ServiceBooking> = {};
      if (payload.billingMode === 'hourly' || payload.billingMode === 'daily' || payload.billingMode === 'standard') {
        optBookingExtras.billingMode = payload.billingMode;
      }
      if (typeof payload.distanceKm === 'number' && payload.distanceKm >= 0) {
        optBookingExtras.distanceKm = Math.min(5000, Math.round(payload.distanceKm * 10) / 10);
      }
      if (typeof payload.visitCharge === 'number' && payload.visitCharge >= 0) {
        optBookingExtras.visitCharge = Math.min(500000, Math.round(payload.visitCharge));
      }
      if (typeof payload.timeHours === 'number' && payload.timeHours > 0) {
        optBookingExtras.timeHours = Math.min(720, Math.round(payload.timeHours * 10) / 10);
      }
      if (typeof payload.timeCharge === 'number' && payload.timeCharge >= 0) {
        optBookingExtras.timeCharge = Math.min(1000000, Math.round(payload.timeCharge));
      }
      if (typeof payload.daysCount === 'number' && payload.daysCount > 0) {
        optBookingExtras.daysCount = Math.min(365, Math.round(payload.daysCount));
      }
      if (typeof payload.dayCharge === 'number' && payload.dayCharge >= 0) {
        optBookingExtras.dayCharge = Math.min(5000000, Math.round(payload.dayCharge));
      }
      if (typeof payload.baseServiceFee === 'number' && payload.baseServiceFee >= 0) {
        optBookingExtras.baseServiceFee = Math.min(10000000, Math.round(payload.baseServiceFee));
      }
      if (payload.paymentOption === 'cod' || payload.paymentOption === 'upi_full' || payload.paymentOption === 'upi_visit_first') {
        optBookingExtras.paymentOption = payload.paymentOption;
        optBookingExtras.paymentStatus = 'pending';
      }
      if (typeof payload.paidUpfrontAmount === 'number' && payload.paidUpfrontAmount >= 0) {
        optBookingExtras.paidUpfrontAmount = Math.min(10000000, Math.round(payload.paidUpfrontAmount));
      }
      if (typeof payload.balanceDue === 'number' && payload.balanceDue >= 0) {
        optBookingExtras.balanceDue = Math.min(10000000, Math.round(payload.balanceDue));
      }
      if (safeUtr) optBookingExtras.upiUtr = safeUtr;
      if (safeNote) optBookingExtras.customerNote = safeNote;
      const safeState = String(payload.state || '').trim().slice(0, 60);
      const safeCity = String(payload.city || '').trim().slice(0, 80);
      const safeAreaLabel = String(payload.matchedAreaLabel || '').trim().slice(0, 100);
      if (safeState) optBookingExtras.state = safeState;
      if (safeCity) optBookingExtras.city = safeCity;
      if (typeof payload.areaCharge === 'number' && payload.areaCharge >= 0) {
        optBookingExtras.areaCharge = Math.min(500000, Math.round(payload.areaCharge));
      }
      if (safeAreaLabel) optBookingExtras.matchedAreaLabel = safeAreaLabel;
      if (
        payload.matchedAreaType === 'distance' ||
        payload.matchedAreaType === 'pincode' ||
        payload.matchedAreaType === 'state_city'
      ) {
        optBookingExtras.matchedAreaType = payload.matchedAreaType;
      }

      await setDoc(doc(db, 'serviceBookings', bookingId), {
        serviceId: payload.service.id,
        serviceName: payload.service.name.slice(0, 120),
        customerId: user.uid,
        customerName: payload.customerName.slice(0, 100),
        customerPhone: payload.customerPhone.slice(0, 20),
        address: payload.address.slice(0, 300),
        pincode: payload.pincode.slice(0, 10),
        preferredDate: payload.preferredDate,
        timeSlot: payload.timeSlot,
        price: finalPrice,
        status: 'booked',
        assignedTech: '',
        serviceOtp: generateServiceCompletionOtp(),
        serviceOtpVerified: false,
        ...optionalBookingLoc,
        ...optBookingExtras,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `serviceBookings/${bookingId}`);
    }
  };

  const handleSaveSettings = async (
    pub: PublicStoreSettings,
    priv: PrivateIntegrationSettings,
  ) => {
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    try {
      const cleanPub = JSON.parse(JSON.stringify(pub)) as PublicStoreSettings;
      const cleanPriv = JSON.parse(JSON.stringify(priv)) as PrivateIntegrationSettings;
      setSettings(cleanPub);
      setPrivateSettings(cleanPriv);
      writeFastCatalogCache({
        products: cloudProducts,
        services: cloudServices,
        coupons: cloudCoupons,
        publicSettings: cleanPub,
        productReviews,
        productQuestions,
        productBundles,
      });
      await Promise.all([
        setDoc(
          doc(db, 'storeSettings', 'public'),
          {
            ...cleanPub,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
        setDoc(
          doc(db, 'privateIntegrations', 'config'),
          {
            ...cleanPriv,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
      ]);
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveStoreAvailability = async (
    nextAvailability: StoreAvailabilityConfig,
  ) => {
    const sanitized = sanitizeStoreAvailability(nextAvailability);
    const cleanAvailability: StoreAvailabilityConfig =
      sanitized.mode === 'online'
        ? { ...sanitized, autoScheduleEnabled: false, reopenAtIso: '' }
        : sanitized;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      storeAvailability: cleanAvailability,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          storeAvailability: cleanAvailability,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveOrderSoundConfig = async (
    nextSoundCfg: OrderSoundConfig,
  ) => {
    const normalized = normalizeOrderSoundConfig(nextSoundCfg);
    const cleanSound = JSON.parse(JSON.stringify(normalized)) as OrderSoundConfig;
    saveLocalOrderSoundConfig(cleanSound);
    const nextSettings: PublicStoreSettings = {
      ...settings,
      orderSoundEnabled: cleanSound.enabled,
      orderSoundConfig: cleanSound,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          orderSoundEnabled: cleanSound.enabled,
          orderSoundConfig: cleanSound,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveGreetingSliderConfig = async (
    nextSliderCfg: GreetingSliderConfig,
  ) => {
    const normalized = normalizeGreetingSliderConfig(nextSliderCfg);
    const cleanCfg = JSON.parse(JSON.stringify(normalized)) as GreetingSliderConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      greetingSliderConfig: cleanCfg,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          greetingSliderConfig: cleanCfg,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveStoreLocations = async (nextLocations: StoreLocationItem[]) => {
    const cleanLocations = JSON.parse(
      JSON.stringify(sanitizeStoreLocations(nextLocations)),
    ) as StoreLocationItem[];

    const primaryLoc =
      cleanLocations.find((l) => l.isPrimary && l.isActive) ||
      cleanLocations.find((l) => l.isActive) ||
      cleanLocations.find((l) => l.isPrimary);

    const syncedFields: Partial<PublicStoreSettings> = {};
    if (primaryLoc) {
      if (primaryLoc.address) syncedFields.storeAddress = primaryLoc.address;
      if (primaryLoc.city) syncedFields.storeCity = primaryLoc.city;
      if (primaryLoc.state) syncedFields.storeState = primaryLoc.state;
      if (primaryLoc.pincode) syncedFields.storePincode = primaryLoc.pincode;
      if (isValidLatLng(primaryLoc.lat, primaryLoc.lng)) {
        syncedFields.storeLat = primaryLoc.lat;
        syncedFields.storeLng = primaryLoc.lng;
      }
    }

    const nextSettings: PublicStoreSettings = {
      ...settings,
      ...syncedFields,
      storeLocations: cleanLocations,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          storeLocations: cleanLocations,
          ...syncedFields,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveRiderOrderAcceptConfig = async (
    nextCfg: RiderOrderAcceptPopupConfig | null,
  ) => {
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    if (nextCfg === null) {
      const nextSettings: PublicStoreSettings = { ...settings };
      delete nextSettings.riderOrderAcceptConfig;
      setSettings(nextSettings);
      writeFastCatalogCache({
        products: cloudProducts,
        services: cloudServices,
        coupons: cloudCoupons,
        publicSettings: nextSettings,
        productReviews,
        productQuestions,
        productBundles,
      });
      try {
        await setDoc(
          doc(db, 'storeSettings', 'public'),
          {
            riderOrderAcceptConfig: deleteField(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        markFirestoreOnline();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      }
      return;
    }

    const cleanCfg = JSON.parse(
      JSON.stringify(normalizeRiderAcceptPopupConfig(nextCfg)),
    ) as RiderOrderAcceptPopupConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      riderOrderAcceptConfig: cleanCfg,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          riderOrderAcceptConfig: cleanCfg,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveOrderAutoAlertConfig = async (
    nextCfg: OrderAutoAlertConfig | null,
  ) => {
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    if (nextCfg === null) {
      const nextSettings: PublicStoreSettings = { ...settings };
      delete nextSettings.orderAutoAlertConfig;
      setSettings(nextSettings);
      writeFastCatalogCache({
        products: cloudProducts,
        services: cloudServices,
        coupons: cloudCoupons,
        publicSettings: nextSettings,
        productReviews,
        productQuestions,
        productBundles,
      });
      try {
        await setDoc(
          doc(db, 'storeSettings', 'public'),
          {
            orderAutoAlertConfig: deleteField(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        markFirestoreOnline();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      }
      return;
    }

    const cleanCfg = JSON.parse(
      JSON.stringify(normalizeOrderAutoAlertConfig(nextCfg)),
    ) as OrderAutoAlertConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      orderAutoAlertConfig: cleanCfg,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          orderAutoAlertConfig: cleanCfg,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveOrderSuccessAutomationConfig = async (
    nextCfg: OrderSuccessAutomationConfig | null,
  ) => {
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    if (nextCfg === null) {
      const nextSettings: PublicStoreSettings = { ...settings };
      delete nextSettings.orderSuccessAutomationConfig;
      setSettings(nextSettings);
      writeFastCatalogCache({
        products: cloudProducts,
        services: cloudServices,
        coupons: cloudCoupons,
        publicSettings: nextSettings,
        productReviews,
        productQuestions,
        productBundles,
      });
      try {
        await setDoc(
          doc(db, 'storeSettings', 'public'),
          {
            orderSuccessAutomationConfig: deleteField(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        markFirestoreOnline();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      }
      return;
    }

    const cleanCfg = JSON.parse(
      JSON.stringify(normalizeOrderSuccessAutomationConfig(nextCfg)),
    ) as OrderSuccessAutomationConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      orderSuccessAutomationConfig: cleanCfg,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          orderSuccessAutomationConfig: cleanCfg,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveUpiPaymentConfig = async (nextCfg: UpiPaymentConfig | null) => {
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    if (nextCfg === null) {
      const nextSettings: PublicStoreSettings = { ...settings };
      delete nextSettings.upiPaymentConfig;
      setSettings(nextSettings);
      writeFastCatalogCache({
        products: cloudProducts,
        services: cloudServices,
        coupons: cloudCoupons,
        publicSettings: nextSettings,
        productReviews,
        productQuestions,
        productBundles,
      });
      try {
        await setDoc(
          doc(db, 'storeSettings', 'public'),
          {
            upiPaymentConfig: deleteField(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        markFirestoreOnline();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      }
      return;
    }

    const cleanCfg = JSON.parse(
      JSON.stringify(normalizeUpiPaymentConfig(nextCfg, settings.storeName)),
    ) as UpiPaymentConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      upiPaymentConfig: cleanCfg,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          upiPaymentConfig: cleanCfg,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveDirectBankConfig = async (nextCfg: DirectBankConfig | null) => {
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    if (nextCfg === null) {
      const nextSettings: PublicStoreSettings = { ...settings };
      delete nextSettings.directBankConfig;
      setSettings(nextSettings);
      writeFastCatalogCache({
        products: cloudProducts,
        services: cloudServices,
        coupons: cloudCoupons,
        publicSettings: nextSettings,
        productReviews,
        productQuestions,
        productBundles,
      });
      try {
        await setDoc(
          doc(db, 'storeSettings', 'public'),
          {
            directBankConfig: deleteField(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        markFirestoreOnline();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      }
      return;
    }

    const cleanCfg = JSON.parse(
      JSON.stringify(normalizeDirectBankConfig(nextCfg)),
    ) as DirectBankConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      directBankConfig: cleanCfg,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          directBankConfig: cleanCfg,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveHomeCollectionsConfig = async (nextCfg: HomeCollectionsConfig | null) => {
    if (!isAdmin) {
      throw new Error('Permission denied: Admin login required.');
    }
    if (nextCfg === null) {
      const nextSettings: PublicStoreSettings = { ...settings };
      delete nextSettings.homeCollectionsConfig;
      setSettings(nextSettings);
      writeFastCatalogCache({
        products: cloudProducts,
        services: cloudServices,
        coupons: cloudCoupons,
        publicSettings: nextSettings,
        productReviews,
        productQuestions,
        productBundles,
      });
      try {
        await setDoc(
          doc(db, 'storeSettings', 'public'),
          {
            homeCollectionsConfig: deleteField(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        markFirestoreOnline();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      }
      return;
    }

    const cleanCfg = JSON.parse(
      JSON.stringify(normalizeHomeCollectionsConfig(nextCfg)),
    ) as HomeCollectionsConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      homeCollectionsConfig: cleanCfg,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          homeCollectionsConfig: cleanCfg,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      markFirestoreOnline();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleAcceptOrderBroadcast = async (order: Order, rider: DeliveryBoy) => {
    const orderRef = doc(db, 'orders', order.id);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('यह ऑर्डर अब उपलब्ध नहीं है।');
      }
      const data = snap.data() as Partial<Order>;
      if (data.status === 'cancelled' || data.status === 'delivered') {
        throw new Error('यह ऑर्डर पहले ही बंद हो चुका है।');
      }
      if (
        (data.deliveryBoyId && String(data.deliveryBoyId).trim()) ||
        (data.deliveryBoyName && String(data.deliveryBoyName).trim())
      ) {
        throw new Error(
          `यह ऑर्डर पहले ही ${data.deliveryBoyName || 'किसी अन्य राइडर'} ने स्वीकार कर लिया है।`,
        );
      }
      const nextStatus: Order['status'] =
        data.status === 'pending' ? 'confirmed' : (data.status as Order['status']) || 'confirmed';
      tx.update(orderRef, {
        deliveryBoyId: rider.id,
        deliveryBoyName: rider.name.slice(0, 100),
        deliveryBoyPhone: (rider.phone || '').slice(0, 20),
        deliveryBoyVehicle: (rider.vehicleNo || '').slice(0, 40),
        ...(rider.userUid ? { deliveryBoyUid: rider.userUid } : {}),
        status: nextStatus,
        deliveryNote: `Accepted by ${rider.name}`.slice(0, 200),
        updatedAt: serverTimestamp(),
      });
    });
  };

  const handleRejectOrderBroadcast = async (order: Order, rider: DeliveryBoy | null) => {
    if (!rider?.id) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        rejectedRiderIds: arrayUnion(rider.id),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal; popup is already dismissed locally for this rider
    }
  };

  const handleSaveDeliveryChargeRules = async (deliveryChargeRules: DeliveryChargeRules) => {
    const cleanRules = hydrateDeliveryChargeRules(deliveryChargeRules) ?? deliveryChargeRules;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      deliveryChargeRules: cleanRules,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          ...stripUndefinedFields(nextSettings as unknown as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      throw error;
    }
  };

  const handleSaveProductPageConfig = async (productPageConfig: ProductPageConfig) => {
    const cleanConfig = hydrateProductPageConfig(productPageConfig) ?? productPageConfig;
    const nextSettings: PublicStoreSettings = {
      ...settings,
      productPageConfig: cleanConfig,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          ...stripUndefinedFields(nextSettings as unknown as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      throw error;
    }
  };

  const handleSaveLoyaltySettings = async (patch: {
    loyaltyEnabled: boolean;
    loyaltyPointsPer100: number;
  }) => {
    const cleanRate = Math.min(50, Math.max(0, Math.round(Number(patch.loyaltyPointsPer100) || 0)));
    const nextSettings: PublicStoreSettings = {
      ...settings,
      loyaltyEnabled: patch.loyaltyEnabled,
      loyaltyPointsPer100: cleanRate,
    };
    setSettings(nextSettings);
    writeFastCatalogCache({
      products: cloudProducts,
      services: cloudServices,
      coupons: cloudCoupons,
      publicSettings: nextSettings,
      productReviews,
      productQuestions,
      productBundles,
    });
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          ...stripUndefinedFields(nextSettings as unknown as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      throw error;
    }
  };

  // Load admin-only Link Watchers, Sync Logs & Activity Popup Settings
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !isAdmin) return;
    let cancelled = false;
    const loadLinkSyncData = async () => {
      const reachable = await ensureFirestoreReachable();
      if (!reachable || cancelled) return;
      try {
        const [watchSnap, logSnap, cfgSnap] = await Promise.all([
          getDocs(query(collection(db, 'linkWatchers'), limit(100))).catch(() => null),
          getDocs(query(collection(db, 'linkSyncLogs'), limit(80))).catch(() => null),
          getDoc(doc(db, 'linkSyncSettings', 'config')).catch(() => null),
        ]);
        if (cancelled) return;
        if (watchSnap) {
          setLinkWatchers(
            watchSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LinkWatcherRule, 'id'>) })),
          );
        }
        if (logSnap) {
          const parsedLogs = logSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<LinkSyncActivityLog, 'id'>) }))
            .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
          setLinkSyncLogs(parsedLogs);
        }
        if (cfgSnap && cfgSnap.exists()) {
          setLinkSyncPopupConfig((prev) => ({
            ...prev,
            ...(cfgSnap.data() as Partial<LinkSyncPopupConfig>),
          }));
        }
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Link sync load warning:', err);
        }
      }
    };
    void loadLinkSyncData();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, isAdmin, reconnectTick]);

  const handleSaveLinkWatcher = async (watcher: LinkWatcherRule) => {
    if (!isAdmin) return;
    const safeId = sanitizeId(watcher.id || `link_${Date.now().toString(36)}`);
    const nextWatcher: LinkWatcherRule = { ...watcher, id: safeId };
    setLinkWatchers((prev) => {
      const exists = prev.some((w) => w.id === safeId);
      return exists ? prev.map((w) => (w.id === safeId ? nextWatcher : w)) : [nextWatcher, ...prev];
    });
    try {
      await setDoc(
        doc(db, 'linkWatchers', safeId),
        {
          ...sanitizeLinkWatcher(nextWatcher),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `linkWatchers/${safeId}`);
      throw error;
    }
  };

  const handleDeleteLinkWatcher = async (watcherId: string) => {
    if (!isAdmin) return;
    setLinkWatchers((prev) => prev.filter((w) => w.id !== watcherId));
    try {
      await deleteDoc(doc(db, 'linkWatchers', watcherId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `linkWatchers/${watcherId}`);
    }
  };

  const handleToggleLinkWatcherEnabled = async (watcher: LinkWatcherRule, enabled: boolean) => {
    await handleSaveLinkWatcher({ ...watcher, enabled });
  };

  const handleSaveLinkSyncPopupConfig = async (next: LinkSyncPopupConfig) => {
    if (!isAdmin) return;
    setLinkSyncPopupConfig(next);
    try {
      await setDoc(
        doc(db, 'linkSyncSettings', 'config'),
        {
          enabled: Boolean(next.enabled),
          title: next.title.slice(0, 140),
          showOldVsNewPrice: Boolean(next.showOldVsNewPrice),
          showStockChanges: Boolean(next.showStockChanges),
          showMatchReason: Boolean(next.showMatchReason),
          showSourceLink: Boolean(next.showSourceLink),
          showTimestamp: Boolean(next.showTimestamp),
          autoSound: Boolean(next.autoSound),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'linkSyncSettings/config');
      throw error;
    }
  };

  const handleMarkLinkSyncLogsRead = async (logIds: string[]) => {
    if (!isAdmin || logIds.length === 0) return;
    const idSet = new Set(logIds);
    setLinkSyncLogs((prev) => prev.map((l) => (idSet.has(l.id) ? { ...l, isRead: true } : l)));
    try {
      await Promise.all(
        logIds.map((id) =>
          updateDoc(doc(db, 'linkSyncLogs', id), { isRead: true }).catch(() => null),
        ),
      );
    } catch (error) {
      if (!isOfflineFirestoreError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, 'linkSyncLogs');
      }
    }
  };

  const handleDeleteLinkSyncLog = async (logId: string) => {
    if (!isAdmin) return;
    setLinkSyncLogs((prev) => prev.filter((l) => l.id !== logId));
    try {
      await deleteDoc(doc(db, 'linkSyncLogs', logId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `linkSyncLogs/${logId}`);
    }
  };

  const commitProductChangesAndLog = useCallback(
    async (params: {
      watcher: LinkWatcherRule;
      sourceUrl: string;
      mode: 'auto' | 'manual';
      selected: ProductMatchCandidate[];
    }): Promise<number> => {
      const changed = params.selected.filter((c) => c.hasChange);
      if (changed.length === 0) return 0;

      const changeRecords: LinkSyncChangeItem[] = [];
      for (const item of changed.slice(0, 60)) {
        const p = item.product;
        const inCloud = cloudProducts.some((cp) => cp.id === p.id);
        if (inCloud) {
          await updateDoc(doc(db, 'products', p.id), {
            price: item.proposedPrice,
            mrp: Math.max(item.proposedMrp, item.proposedPrice),
            stock: item.proposedStock,
            updatedAt: serverTimestamp(),
          });
        }
        changeRecords.push({
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          category: p.category,
          matchReason: item.matchReason,
          oldPrice: Math.round(p.price),
          newPrice: item.proposedPrice,
          oldMrp: Math.round(p.mrp),
          newMrp: Math.max(item.proposedMrp, item.proposedPrice),
          oldStock: Math.round(p.stock),
          newStock: item.proposedStock,
          sourceLabel: params.watcher.label,
          sourceUrl: params.sourceUrl,
        });
      }

      if (changeRecords.length === 0) return 0;
      setCloudProducts((prev) =>
        prev.map((p) => {
          const hit = changeRecords.find((r) => r.productId === p.id);
          return hit
            ? { ...p, price: hit.newPrice, mrp: hit.newMrp, stock: hit.newStock }
            : p;
        }),
      );

      const nowIso = new Date().toISOString();
      const logId = `lslog_${Date.now().toString(36)}`;
      const logDoc: LinkSyncActivityLog = {
        id: logId,
        watcherId: params.watcher.id,
        watcherLabel: params.watcher.label,
        sourceUrl: params.sourceUrl,
        mode: params.mode,
        changes: changeRecords,
        summary: `${changeRecords.length} प्रोडक्ट के प्राइस/स्टॉक में बदलाव अपडेट किया गया।`.slice(0, 320),
        isRead: false,
        createdAtIso: nowIso,
      };
      setLinkSyncLogs((prev) => [logDoc, ...prev].slice(0, 80));

      await setDoc(doc(db, 'linkSyncLogs', logId), {
        ...logDoc,
        createdAt: serverTimestamp(),
      });

      if (linkSyncPopupConfig.autoSound && !soundMuted) {
        playOrderAlertSound();
      }
      return changeRecords.length;
    },
    [cloudProducts, linkSyncPopupConfig.autoSound, soundMuted],
  );

  const handleImportExtractedItemsLive = useCallback(
    async (params: {
      watcher: LinkWatcherRule;
      sourceUrl: string;
      items: ExtractedLinkItem[];
      categoryOverride?: string;
      mode?: 'auto' | 'manual';
    }): Promise<{ importedCount: number; updatedCount: number; addedProductIds: string[] }> => {
      const mode = params.mode || 'manual';
      const batch = params.items.slice(0, 40);
      if (batch.length === 0) return { importedCount: 0, updatedCount: 0, addedProductIds: [] };

      const workingProducts: Product[] = [...products];
      const newCloudProducts: Product[] = [];
      const updatedMap = new Map<string, { price: number; mrp: number; stock: number; sourceUrl?: string }>();
      const changeRecords: LinkSyncChangeItem[] = [];
      const addedProductIds: string[] = [];

      const safeSourceUrl = /^https?:\/\//i.test(params.sourceUrl) ? params.sourceUrl.slice(0, 500) : '';

      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        if (!item || !item.title) continue;
        const itemSafeUrl = /^https?:\/\//i.test(item.itemUrl || '')
          ? item.itemUrl.slice(0, 500)
          : safeSourceUrl;
        const itemSafeImg = /^https?:\/\//i.test(item.imageUrl || '')
          ? item.imageUrl.slice(0, 500)
          : '/src/assets/images/product_smart_kettle_1797095573705.jpg';

        const existing = findExistingProductForExtractedItem(item, workingProducts);
        const computedPrice =
          item.price !== null && item.price > 0
            ? computeAdjustedPrice(
                item.price,
                params.watcher.priceAdjustmentType,
                params.watcher.priceAdjustmentValue,
              )
            : 0;
        const computedMrpRaw =
          item.mrp !== null && item.mrp > 0
            ? computeAdjustedPrice(
                item.mrp,
                params.watcher.priceAdjustmentType,
                params.watcher.priceAdjustmentValue,
              )
            : 0;

        if (existing) {
          const nextPrice =
            params.watcher.updatePrice && computedPrice > 0 ? computedPrice : Math.round(existing.price);
          const nextMrp =
            params.watcher.updateMrp && computedMrpRaw > 0
              ? Math.max(computedMrpRaw, nextPrice)
              : Math.max(Math.round(existing.mrp), nextPrice);
          let nextStock = Math.round(existing.stock);
          if (params.watcher.updateStock) {
            if (item.stock !== null && item.stock >= 0) {
              nextStock = Math.round(item.stock);
            } else if (item.inStock === false) {
              nextStock = 0;
            } else if (item.inStock === true && existing.stock === 0) {
              nextStock = 10;
            }
          }
          const needsUrlAttach = Boolean(!existing.sourceUrl && itemSafeUrl);
          const changed =
            nextPrice !== Math.round(existing.price) ||
            nextMrp !== Math.round(existing.mrp) ||
            nextStock !== Math.round(existing.stock) ||
            needsUrlAttach;

          if (!changed) continue;
          const inCloud = cloudProducts.some((cp) => cp.id === existing.id);
          if (inCloud) {
            await updateDoc(doc(db, 'products', existing.id), {
              price: nextPrice,
              mrp: nextMrp,
              stock: nextStock,
              ...(needsUrlAttach ? { sourceUrl: itemSafeUrl } : {}),
              updatedAt: serverTimestamp(),
            });
          }
          updatedMap.set(existing.id, {
            price: nextPrice,
            mrp: nextMrp,
            stock: nextStock,
            ...(needsUrlAttach ? { sourceUrl: itemSafeUrl } : {}),
          });
          addedProductIds.push(existing.id);
          if (
            nextPrice !== Math.round(existing.price) ||
            nextMrp !== Math.round(existing.mrp) ||
            nextStock !== Math.round(existing.stock)
          ) {
            changeRecords.push({
              productId: existing.id,
              productName: existing.name,
              sku: existing.sku,
              category: existing.category,
              matchReason: 'लिंक्ड पेज अपडेट',
              oldPrice: Math.round(existing.price),
              newPrice: nextPrice,
              oldMrp: Math.round(existing.mrp),
              newMrp: nextMrp,
              oldStock: Math.round(existing.stock),
              newStock: nextStock,
              sourceLabel: params.watcher.label,
              sourceUrl: itemSafeUrl,
              changeType: 'updated',
            });
          }
          continue;
        }

        // Brand-new product — require positive price before publishing live
        if (computedPrice <= 0) continue;
        const newId = sanitizeId(makeProductIdFromExtracted(item, safeSourceUrl));
        const newSku = makeSkuFromExtracted(item, i);
        const newMrp = computedMrpRaw > 0 ? Math.max(computedMrpRaw, computedPrice) : computedPrice;
        const newStock =
          item.stock !== null && item.stock >= 0
            ? Math.round(item.stock)
            : item.inStock === false
              ? 0
              : 10;
        const newCategory = (
          params.categoryOverride ||
          item.category ||
          params.watcher.targetCategories[0] ||
          'General'
        )
          .trim()
          .slice(0, 60);

        const rawNewProduct: Omit<Product, 'createdAt' | 'updatedAt'> = {
          id: newId,
          sku: newSku,
          name: item.title.trim().slice(0, 140),
          category: newCategory,
          description: item.availabilityText
            ? `${item.title} (${item.availabilityText})`
            : item.title,
          price: computedPrice,
          mrp: newMrp,
          gstRate: 18,
          hsnCode: '999999',
          stock: newStock,
          unit: 'Piece',
          imageUrl: itemSafeImg,
          sourceUrl: itemSafeUrl,
          isPublished: true,
        };
        const payload = sanitizeProductFields(rawNewProduct);
        await setDoc(doc(db, 'products', newId), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const fullProd: Product = { ...rawNewProduct, ...payload };
        workingProducts.push(fullProd);
        newCloudProducts.push(fullProd);
        addedProductIds.push(newId);
        changeRecords.push({
          productId: newId,
          productName: payload.name,
          sku: payload.sku,
          category: payload.category,
          matchReason: mode === 'auto' ? 'ऑटो-इंपोर्ट (नया लाइव)' : '1-क्लिक लाइव इंपोर्ट',
          oldPrice: 0,
          newPrice: payload.price,
          oldMrp: 0,
          newMrp: payload.mrp,
          oldStock: 0,
          newStock: payload.stock,
          sourceLabel: params.watcher.label,
          sourceUrl: itemSafeUrl,
          changeType: 'imported',
        });
      }

      if (newCloudProducts.length > 0 || updatedMap.size > 0) {
        setCloudProducts((prev) => {
          const updated = prev.map((p) => {
            const hit = updatedMap.get(p.id);
            return hit
              ? {
                  ...p,
                  price: hit.price,
                  mrp: hit.mrp,
                  stock: hit.stock,
                  ...(hit.sourceUrl ? { sourceUrl: hit.sourceUrl } : {}),
                }
              : p;
          });
          const existingIds = new Set(updated.map((p) => p.id));
          const toAdd = newCloudProducts.filter((np) => !existingIds.has(np.id));
          return [...toAdd, ...updated];
        });
      }

      const importedCount = changeRecords.filter((c) => c.changeType === 'imported').length;
      const updatedCount = changeRecords.filter((c) => c.changeType === 'updated').length;

      if (changeRecords.length > 0) {
        const nowIso = new Date().toISOString();
        const logId = `lslog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        const summaryParts: string[] = [];
        if (importedCount > 0) summaryParts.push(`${importedCount} नए प्रोडक्ट वेबसाइट पर लाइव जोड़े गए`);
        if (updatedCount > 0) summaryParts.push(`${updatedCount} प्रोडक्ट अपडेट किए गए`);
        const logDoc: LinkSyncActivityLog = {
          id: logId,
          watcherId: params.watcher.id,
          watcherLabel: params.watcher.label,
          sourceUrl: safeSourceUrl,
          mode,
          changes: changeRecords.slice(0, 60),
          summary: `${summaryParts.join(' · ')}।`.slice(0, 320),
          isRead: false,
          createdAtIso: nowIso,
        };
        setLinkSyncLogs((prev) => [logDoc, ...prev].slice(0, 80));
        await setDoc(doc(db, 'linkSyncLogs', logId), {
          ...logDoc,
          createdAt: serverTimestamp(),
        });
        if (linkSyncPopupConfig.autoSound && !soundMuted) {
          playOrderAlertSound();
        }
      }

      if (addedProductIds.length > 0) {
        const nowIso = new Date().toISOString();
        const mergedTargetIds = Array.from(
          new Set([...(params.watcher.targetProductIds || []), ...addedProductIds]),
        ).slice(0, 120);
        const nextWatcher: LinkWatcherRule = {
          ...params.watcher,
          targetProductIds: mergedTargetIds,
          lastCheckedAt: nowIso,
          ...(changeRecords.length > 0 ? { lastChangedAt: nowIso, lastStatus: 'changed' as const } : {}),
          lastError: '',
        };
        setLinkWatchers((prev) => prev.map((w) => (w.id === params.watcher.id ? nextWatcher : w)));
        await setDoc(
          doc(db, 'linkWatchers', params.watcher.id),
          { ...sanitizeLinkWatcher(nextWatcher), updatedAt: serverTimestamp() },
          { merge: true },
        );
      }

      return { importedCount, updatedCount, addedProductIds };
    },
    [products, cloudProducts, linkSyncPopupConfig.autoSound, soundMuted],
  );

  const handleRunLinkSyncWatcher = useCallback(
    async (
      watcher: LinkWatcherRule,
      options?: {
        mode?: 'auto' | 'manual';
        manualProductIds?: string[];
        extractedOverride?: LinkExtractionResponse;
      },
    ): Promise<{ extraction: LinkExtractionResponse; updatedCount: number }> => {
      const mode = options?.mode || 'manual';
      const nowIso = new Date().toISOString();
      try {
        let extraction = options?.extractedOverride;
        if (!extraction) {
          const res = await fetch('/api/inventory/extract-link', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: watcher.url,
              categoryHint: watcher.targetCategories[0] || '',
              keywords: watcher.keywords,
            }),
          });
          const json = (await res.json()) as LinkExtractionResponse & { error?: string };
          if (!res.ok) throw new Error(json.error || 'लिंक से डेटा निकालना विफल रहा।');
          extraction = json;
        }

        const matched = matchProductsForRule(
          watcher,
          extraction.items,
          products,
          options?.manualProductIds,
        );
        let updatedCount = await commitProductChangesAndLog({
          watcher,
          sourceUrl: extraction.sourceUrl,
          mode,
          selected: matched,
        });

        let mergedTargetIds = watcher.targetProductIds || [];
        if (watcher.autoImportNewProducts && extraction.items.length > 0) {
          const newItems = extraction.items.filter(
            (it) =>
              it.price !== null &&
              it.price > 0 &&
              !findExistingProductForExtractedItem(it, products),
          );
          if (newItems.length > 0) {
            const importRes = await handleImportExtractedItemsLive({
              watcher,
              sourceUrl: extraction.sourceUrl,
              items: newItems,
              mode,
            });
            updatedCount += importRes.importedCount + importRes.updatedCount;
            if (importRes.addedProductIds.length > 0) {
              mergedTargetIds = Array.from(
                new Set([...mergedTargetIds, ...importRes.addedProductIds]),
              ).slice(0, 120);
            }
          }
        }

        const firstPriced = extraction.items.find((i) => i.price !== null) || extraction.items[0];
        const nextWatcher: LinkWatcherRule = {
          ...watcher,
          targetProductIds: mergedTargetIds,
          lastCheckedAt: nowIso,
          lastChangedAt: updatedCount > 0 ? nowIso : watcher.lastChangedAt || '',
          lastExtractedPrice:
            firstPriced?.price !== null && firstPriced?.price !== undefined
              ? firstPriced.price
              : watcher.lastExtractedPrice,
          lastExtractedStock:
            firstPriced?.stock !== null && firstPriced?.stock !== undefined
              ? firstPriced.stock
              : watcher.lastExtractedStock,
          lastExtractedTitle: firstPriced?.title || extraction.pageTitle,
          lastExtractedSummary: extraction.summary,
          lastMatchedCount: matched.length,
          lastStatus: updatedCount > 0 ? 'changed' : 'ok',
          lastError: '',
        };
        setLinkWatchers((prev) => prev.map((w) => (w.id === watcher.id ? nextWatcher : w)));
        await setDoc(
          doc(db, 'linkWatchers', watcher.id),
          { ...sanitizeLinkWatcher(nextWatcher), updatedAt: serverTimestamp() },
          { merge: true },
        );

        return { extraction, updatedCount };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'अज्ञात त्रुटि';
        const errWatcher: LinkWatcherRule = {
          ...watcher,
          lastCheckedAt: nowIso,
          lastStatus: 'error',
          lastError: msg.slice(0, 240),
        };
        setLinkWatchers((prev) => prev.map((w) => (w.id === watcher.id ? errWatcher : w)));
        await setDoc(
          doc(db, 'linkWatchers', watcher.id),
          { ...sanitizeLinkWatcher(errWatcher), updatedAt: serverTimestamp() },
          { merge: true },
        ).catch(() => null);
        throw err;
      }
    },
    [products, commitProductChangesAndLog, handleImportExtractedItemsLive],
  );

  const handleApplyLinkManualUpdates = async (params: {
    watcher: LinkWatcherRule;
    sourceUrl: string;
    selected: ProductMatchCandidate[];
  }) => {
    const count = await commitProductChangesAndLog({
      watcher: params.watcher,
      sourceUrl: params.sourceUrl,
      mode: 'manual',
      selected: params.selected,
    });
    if (count > 0) {
      const nowIso = new Date().toISOString();
      const nextWatcher: LinkWatcherRule = {
        ...params.watcher,
        lastCheckedAt: nowIso,
        lastChangedAt: nowIso,
        lastStatus: 'changed',
        lastError: '',
      };
      setLinkWatchers((prev) => prev.map((w) => (w.id === params.watcher.id ? nextWatcher : w)));
      await setDoc(
        doc(db, 'linkWatchers', params.watcher.id),
        { ...sanitizeLinkWatcher(nextWatcher), updatedAt: serverTimestamp() },
        { merge: true },
      );
    }
  };

  // Gentle background auto-sync scheduler for enabled admin link watchers
  useEffect(() => {
    if (!authReady || !isAdmin || !user?.emailVerified) return;
    const runDueWatchers = async () => {
      if (linkSyncRunningRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      const due = linkWatchers.filter((w) => {
        if (!w.enabled || !w.autoSyncEnabled) return false;
        const intervalMs = Math.max(5, Number(w.autoSyncMinutes) || 60) * 60_000;
        const lastMs = w.lastCheckedAt ? Date.parse(w.lastCheckedAt) : 0;
        return !Number.isFinite(lastMs) || now - lastMs >= intervalMs;
      });
      if (due.length === 0) return;
      linkSyncRunningRef.current = true;
      try {
        for (const w of due.slice(0, 3)) {
          try {
            await handleRunLinkSyncWatcher(w, { mode: 'auto' });
          } catch {
            // error recorded on watcher
          }
        }
      } finally {
        linkSyncRunningRef.current = false;
      }
    };
    const timer = window.setInterval(() => {
      void runDueWatchers();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [authReady, isAdmin, user?.emailVerified, linkWatchers, handleRunLinkSyncWatcher]);

  // Load Greeting Cards & Banners (enabled cards publicly, full list for admin/coupon managers)
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    const canManageGreetingCards = Boolean(
      user?.emailVerified && (isAdmin || partnerAccess?.permissions?.canManageCoupons),
    );
    const loadGreetingCards = async () => {
      const reachable = await ensureFirestoreReachable();
      if (!reachable || cancelled) return;
      try {
        const q = canManageGreetingCards
          ? query(collection(db, 'greetingCards'), limit(60))
          : query(collection(db, 'greetingCards'), where('enabled', '==', true), limit(20));
        const snap = await getDocs(q).catch(() => null);
        if (!snap || cancelled) return;
        const parsed = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GreetingCardItem, 'id'>) }))
          .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
        setGreetingCards(parsed);
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Greeting cards load warning:', err);
        }
      }
    };
    void loadGreetingCards();
    return () => {
      cancelled = true;
    };
  }, [authReady, isAdmin, user?.emailVerified, partnerAccess?.permissions?.canManageCoupons]);

  const handleSaveGreetingCard = async (card: GreetingCardItem) => {
    const clean = sanitizeGreetingCardPayload(card);
    setGreetingCards((prev) => {
      const others = prev.filter((c) => c.id !== clean.id);
      return [clean, ...others];
    });
    try {
      await setDoc(
        doc(db, 'greetingCards', clean.id),
        stripUndefinedFields({
          ...clean,
          updatedAt: serverTimestamp(),
        }),
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `greetingCards/${clean.id}`);
    }
  };

  const handleToggleGreetingCardEnabled = async (card: GreetingCardItem, nextEnabled: boolean) => {
    const nowIso = new Date().toISOString();
    const updated: GreetingCardItem = { ...card, enabled: nextEnabled, updatedAtIso: nowIso };
    setGreetingCards((prev) => prev.map((c) => (c.id === card.id ? updated : c)));
    try {
      await updateDoc(doc(db, 'greetingCards', card.id), {
        enabled: nextEnabled,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `greetingCards/${card.id}`);
    }
  };

  const handleDeleteGreetingCard = async (cardId: string) => {
    setGreetingCards((prev) => prev.filter((c) => c.id !== cardId));
    try {
      await deleteDoc(doc(db, 'greetingCards', cardId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `greetingCards/${cardId}`);
    }
  };

  const handleGenerateGreetingPack = async (items: GreetingCardItem[]) => {
    const cleaned = items.map((item) => sanitizeGreetingCardPayload(item));
    setGreetingCards((prev) => {
      const map = new Map<string, GreetingCardItem>();
      cleaned.forEach((c) => map.set(c.id, c));
      prev.forEach((c) => {
        if (!map.has(c.id)) map.set(c.id, c);
      });
      return Array.from(map.values());
    });
    try {
      const batch = writeBatch(db);
      cleaned.forEach((clean) => {
        batch.set(
          doc(db, 'greetingCards', clean.id),
          stripUndefinedFields({
            ...clean,
            updatedAt: serverTimestamp(),
          }),
          { merge: true },
        );
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'greetingCards');
    }
  };

  // Load Smart Popups (enabled popups publicly, full list for admin/coupon managers)
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    const canManageSmartPopups = Boolean(
      user?.emailVerified && (isAdmin || partnerAccess?.permissions?.canManageCoupons),
    );
    const loadSmartPopups = async () => {
      const reachable = await ensureFirestoreReachable();
      if (!reachable || cancelled) return;
      try {
        const q = canManageSmartPopups
          ? query(collection(db, 'smartPopups'), limit(60))
          : query(collection(db, 'smartPopups'), where('enabled', '==', true), limit(20));
        const snap = await getDocs(q).catch(() => null);
        if (!snap || cancelled) return;
        const parsed = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SmartPopupItem, 'id'>) }))
          .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
        setSmartPopups(parsed);
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Smart popups load warning:', err);
        }
      }
    };
    void loadSmartPopups();
    return () => {
      cancelled = true;
    };
  }, [authReady, isAdmin, user?.emailVerified, partnerAccess?.permissions?.canManageCoupons]);

  const handleSaveSmartPopupConfig = async (next: SmartPopupConfig) => {
    const clean = sanitizeSmartPopupConfig(next);
    setSettings((prev) => ({ ...prev, smartPopupConfig: clean }));
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        stripUndefinedFields({
          ...settings,
          smartPopupConfig: clean,
          updatedAt: serverTimestamp(),
        }),
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleSaveSmartPopupItem = async (item: SmartPopupItem) => {
    const clean = sanitizeSmartPopupPayload(item);
    setSmartPopups((prev) => {
      const others = prev.filter((p) => p.id !== clean.id);
      return [clean, ...others];
    });
    try {
      await setDoc(
        doc(db, 'smartPopups', clean.id),
        stripUndefinedFields({
          ...clean,
          updatedAt: serverTimestamp(),
        }),
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `smartPopups/${clean.id}`);
    }
  };

  const handleToggleSmartPopupItem = async (item: SmartPopupItem, nextEnabled: boolean) => {
    const nowIso = new Date().toISOString();
    const updated: SmartPopupItem = { ...item, enabled: nextEnabled, updatedAtIso: nowIso };
    setSmartPopups((prev) => prev.map((p) => (p.id === item.id ? updated : p)));
    try {
      await updateDoc(doc(db, 'smartPopups', item.id), {
        enabled: nextEnabled,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `smartPopups/${item.id}`);
    }
  };

  const handleDeleteSmartPopupItem = async (itemId: string) => {
    setSmartPopups((prev) => prev.filter((p) => p.id !== itemId));
    try {
      await deleteDoc(doc(db, 'smartPopups', itemId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `smartPopups/${itemId}`);
    }
  };

  const handleUpdateGpsMarkerIcon = async (icon: DeliveryGpsMarkerIcon) => {
    setSettings((prev) => ({ ...prev, deliveryGpsMarkerIcon: icon }));
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          ...settings,
          deliveryGpsMarkerIcon: icon,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleUpdateRiderPopupConfig = async (riderPopupConfig: RiderPopupConfig) => {
    const nextSettings: PublicStoreSettings = {
      ...settings,
      riderPopupConfig,
    };
    setSettings(nextSettings);
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          ...nextSettings,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleUpdateAiHubConfig = async (aiHubConfig: AiHubConfig) => {
    const cleaned = resolveAiHubConfig(aiHubConfig);
    const nextSettings: PublicStoreSettings = {
      ...settings,
      aiHubConfig: cleaned,
    };
    setSettings(nextSettings);
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          ...nextSettings,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
      throw error;
    }
  };

  const handleUpdateLogoSettings = async (
    patch: Pick<
      PublicStoreSettings,
      'storeLogoUrl' | 'storeLogoFit' | 'storeLogoShape' | 'storeLogoShowText'
    >,
  ) => {
    const nextSettings: PublicStoreSettings = {
      ...settings,
      ...patch,
    };
    setSettings(nextSettings);
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'storeSettings', 'public'),
        {
          ...nextSettings,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/public');
    }
  };

  const handleUpdateOrder = async (order: Order, updates: Partial<Order>) => {
    try {
      const cleanUpdates = Object.fromEntries(
        Object.entries(updates).filter(([, v]) => v !== undefined),
      );
      await updateDoc(doc(db, 'orders', order.id), {
        ...cleanUpdates,
        updatedAt: serverTimestamp(),
      });

      // Auto-issue one-time referral reward coupon on first delivered order with referralCodeUsed
      if (
        updates.status === 'delivered' &&
        order.status !== 'delivered' &&
        order.referralCodeUsed &&
        settings.referralEnabled !== false &&
        (isAdmin || activePartnerHas('canManageCoupons'))
      ) {
        const refCode = order.referralCodeUsed.trim().toUpperCase();
        const alreadyRewarded = referrals.some(
          (r) => r.orderId === order.id || (r.refereeUid === order.customerId && r.status === 'rewarded'),
        );
        if (!alreadyRewarded) {
          const referrer = customers.find((c) => {
            const candidate = (c.referralCode || (c.ownerUid ? makeReferralCode(c.ownerUid) : '')).toUpperCase();
            return candidate === refCode && c.ownerUid !== order.customerId;
          });
          if (referrer && referrer.ownerUid) {
            const rewardAmount = Math.max(10, Math.min(5000, Number(settings.referralRewardAmount ?? 100)));
            const minOrder = Math.max(0, Number(settings.referralMinOrderAmount ?? 499));
            const rand4 = String(Math.floor(1000 + Math.random() * 9000));
            const rewardCouponCode = `REW-${rand4}`;
            const validDate = new Date();
            validDate.setDate(validDate.getDate() + 45);
            const couponId = sanitizeId(`cpn_${rewardCouponCode.toLowerCase()}`);
            const refDocId = sanitizeId(`ref_${order.id}`);

            const batch = writeBatch(db);
            batch.set(doc(db, 'coupons', couponId), {
              code: rewardCouponCode,
              title: `Referral Reward (${referrer.name.slice(0, 20)})`,
              discountType: 'flat',
              discountValue: rewardAmount,
              minOrderAmount: minOrder,
              maxDiscount: rewardAmount,
              validUntil: validDate.toISOString().slice(0, 10),
              isActive: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, 'referrals', refDocId), {
              referralCode: refCode,
              referrerUid: referrer.ownerUid,
              referrerName: referrer.name.slice(0, 100),
              refereeUid: order.customerId,
              refereeName: order.customerName.slice(0, 100),
              ...(order.customerPhone ? { refereePhone: order.customerPhone.slice(0, 20) } : {}),
              orderId: order.id,
              orderNumber: order.orderNumber.slice(0, 40),
              status: 'rewarded',
              rewardCouponCode,
              rewardAmount,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();

            setReferrals((prev) => [
              {
                id: refDocId,
                referralCode: refCode,
                referrerUid: referrer.ownerUid!,
                referrerName: referrer.name,
                refereeUid: order.customerId,
                refereeName: order.customerName,
                refereePhone: order.customerPhone,
                orderId: order.id,
                orderNumber: order.orderNumber,
                status: 'rewarded',
                rewardCouponCode,
                rewardAmount,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]);
          }
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleRequestReturnOrder = async (
    order: Order,
    reason: string,
    note: string,
  ): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'return_requested',
        returnReason: reason.trim().slice(0, 120),
        returnNote: note.trim().slice(0, 400),
        returnRequestedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
      return false;
    }
  };

  const handleCancelOrder = async (order: Order, reason: string): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    if (order.customerId !== user.uid) return false;
    if (order.status !== 'pending' && order.status !== 'confirmed') return false;
    try {
      const noteText = `Cancelled by customer: ${reason.trim().slice(0, 180)}`.slice(0, 240);
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        deliveryNote: noteText,
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
      return false;
    }
  };

  const handleProcessReturnOrder = async (
    order: Order,
    nextStatus: 'returned' | 'refunded' | 'delivered',
    restockItems: boolean,
    refundAmount?: number,
    qcMeta?: {
      returnQcStatus: 'restock' | 'damaged_writeoff' | 'rejected';
      returnQcChecks: string[];
      returnQcNote?: string;
      returnQcByName: string;
      returnQcAtIso: string;
    },
  ): Promise<void> => {
    if (!isAdmin && !activePartnerHas('canViewOrders')) return;
    try {
      const batch = writeBatch(db);
      const shouldRestock = restockItems && !order.restockedAt && nextStatus !== 'delivered';
      if (shouldRestock && (isAdmin || activePartnerHas('canManageProducts'))) {
        const knownProductIds = new Set(products.map((p) => p.id));
        order.items.forEach((it) => {
          if (it.productId && knownProductIds.has(it.productId) && it.qty > 0) {
            batch.update(doc(db, 'products', it.productId), {
              stock: increment(it.qty),
              updatedAt: serverTimestamp(),
            });
          }
        });
      }
      const patch: Record<string, unknown> = {
        status: nextStatus,
        refundAmount:
          typeof refundAmount === 'number' && Number.isFinite(refundAmount) && refundAmount >= 0
            ? Number(refundAmount.toFixed(2))
            : nextStatus === 'delivered'
              ? 0
              : Number(order.grandTotal.toFixed(2)),
        updatedAt: serverTimestamp(),
      };
      if (shouldRestock) {
        patch.restockedAt = new Date().toISOString();
      }
      if (qcMeta) {
        patch.returnQcStatus = qcMeta.returnQcStatus;
        patch.returnQcChecks = qcMeta.returnQcChecks.slice(0, 10);
        if (qcMeta.returnQcNote?.trim()) {
          patch.returnQcNote = qcMeta.returnQcNote.trim().slice(0, 300);
        }
        patch.returnQcByName = qcMeta.returnQcByName.slice(0, 100);
        patch.returnQcAtIso = qcMeta.returnQcAtIso;
      }
      batch.update(doc(db, 'orders', order.id), patch);
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleSyncRiderLiveLocation = useCallback(
    async (order: Order, pos: { lat: number; lng: number }) => {
      if (!user || !user.emailVerified || !isValidLatLng(pos.lat, pos.lng)) return;
      if (!isAdmin && !activePartnerHas('canViewOrders') && order.deliveryBoyUid !== user.uid) {
        return;
      }
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          riderLiveLat: Number(pos.lat.toFixed(6)),
          riderLiveLng: Number(pos.lng.toFixed(6)),
          riderLiveUpdatedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore transient GPS ping errors gracefully
      }
    },
    [user, isAdmin, activePartnerHas],
  );

  const handleTriggerRiderArrival = useCallback(
    async (order: Order, pos?: { lat: number; lng: number } | null) => {
      if (!user || !user.emailVerified) return;
      if (!isAdmin && !activePartnerHas('canViewOrders') && order.deliveryBoyUid !== user.uid) {
        return;
      }
      const patch: Record<string, unknown> = {
        riderArrivedAtDrop: true,
        riderArrivedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      };
      if (pos && isValidLatLng(pos.lat, pos.lng)) {
        patch.riderLiveLat = Number(pos.lat.toFixed(6));
        patch.riderLiveLng = Number(pos.lng.toFixed(6));
        patch.riderLiveUpdatedAt = new Date().toISOString();
      }
      try {
        await updateDoc(doc(db, 'orders', order.id), patch);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
      }
    },
    [user, isAdmin, activePartnerHas],
  );

  const handleTriggerGeofenceAlert = useCallback(
    async (
      order: Order,
      distanceMeters: number,
      pos?: { lat: number; lng: number } | null,
    ) => {
      if (!user || !user.emailVerified) return;
      if (!isAdmin && !activePartnerHas('canViewOrders') && order.deliveryBoyUid !== user.uid) {
        return;
      }
      if (order.geofenceAlertSent) return;
      const safeDist = Math.max(0, Math.min(50000, Math.round(distanceMeters)));
      const patch: Record<string, unknown> = {
        geofenceAlertSent: true,
        geofenceAlertSentAt: new Date().toISOString(),
        geofenceDistanceMeters: safeDist,
        geofenceRadiusMeters: GEOFENCE_ALERT_RADIUS_METERS,
        updatedAt: serverTimestamp(),
      };
      if (pos && isValidLatLng(pos.lat, pos.lng)) {
        patch.riderLiveLat = Number(pos.lat.toFixed(6));
        patch.riderLiveLng = Number(pos.lng.toFixed(6));
        patch.riderLiveUpdatedAt = new Date().toISOString();
      }
      try {
        await updateDoc(doc(db, 'orders', order.id), patch);
      } catch {
        // Non-fatal: avoid blocking live GPS loop if network flickers
        return;
      }

      const alertText = formatGeofenceAlertMessage({
        order,
        distanceMeters: safeDist,
        storeName: storeNameRef.current,
      });
      const authToken = await user.getIdToken().catch(() => undefined);
      void dispatchGeofenceCustomerSms({
        orderNumber: order.orderNumber,
        customerPhone: order.customerPhone,
        messageText: alertText,
        authToken,
      });
    },
    [user, isAdmin, activePartnerHas],
  );

  const handleAddCustomer = async (payload: {
    name: string;
    phone: string;
    city: string;
    state: string;
    gstin: string;
  }) => {
    if (!isAdmin && !activePartnerHas('canOpenPosCrm')) return;
    const custId = sanitizeId(`cust_${Date.now()}`);
    try {
      await setDoc(doc(db, 'customers', custId), {
        name: payload.name.slice(0, 100),
        phone: payload.phone.slice(0, 20),
        email: '',
        city: payload.city.slice(0, 80),
        state: payload.state.slice(0, 60),
        pincode: settings.storePincode,
        gstin: payload.gstin.slice(0, 20),
        khataBalance: 0,
        totalSpent: 0,
        ordersCount: 0,
        paymentPolicy: 'default',
        notes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `customers/${custId}`);
    }
  };

  const handleUpdateCustomerPaymentPolicy = async (
    customer: Customer,
    paymentPolicy: CustomerPaymentOverride,
  ) => {
    if (!isAdmin && !activePartnerHas('canOpenPosCrm')) return;
    try {
      await updateDoc(doc(db, 'customers', customer.id), {
        paymentPolicy,
        updatedAt: serverTimestamp(),
      });
      setCustomers((prev) =>
        prev.map((c) => (c.id === customer.id ? { ...c, paymentPolicy } : c)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `customers/${customer.id}`);
    }
  };

  const handleRecordKhata = async (payload: {
    customer: Customer;
    entryType: 'debit' | 'credit';
    amount: number;
    mode: 'cash' | 'upi' | 'bank' | 'pos_bill';
    note: string;
  }) => {
    if (!isAdmin && !activePartnerHas('canOpenPosCrm')) return;
    const entryId = sanitizeId(`khata_${Date.now()}`);
    const delta = payload.entryType === 'debit' ? payload.amount : -payload.amount;
    try {
      await setDoc(doc(db, 'khataEntries', entryId), {
        customerId: payload.customer.id,
        customerName: payload.customer.name,
        entryType: payload.entryType,
        amount: payload.amount,
        mode: payload.mode,
        note: payload.note.slice(0, 240),
        referenceOrder: '',
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'customers', payload.customer.id), {
        khataBalance: increment(delta),
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `khataEntries/${entryId}`);
    }
  };

  const handleAddRiderLedgerEntry = async (payload: {
    rider: DeliveryBoy;
    entryType: RiderLedgerEntryType;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }): Promise<boolean> => {
    if (!isAdmin || !user) return false;
    const entryId = sanitizeId(`rled_${Date.now()}`);
    const data: Record<string, unknown> = {
      riderId: payload.rider.id,
      riderName: payload.rider.name.slice(0, 100),
      entryType: payload.entryType,
      amount: Number(payload.amount.toFixed(2)),
      mode: payload.mode,
      dateStr: payload.dateStr,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (payload.note.trim()) {
      data.note = payload.note.trim().slice(0, 240);
    }
    try {
      await setDoc(doc(db, 'riderLedgerEntries', entryId), data);
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `riderLedgerEntries/${entryId}`);
      return false;
    }
  };

  const handleDeleteRiderLedgerEntry = async (entryId: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'riderLedgerEntries', entryId));
      setRiderLedgerEntries((prev) => prev.filter((e) => e.id !== entryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `riderLedgerEntries/${entryId}`);
    }
  };

  const handleAddExpense = async (payload: {
    category: ExpenseCategory;
    title: string;
    vendorName: string;
    billNumber: string;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }): Promise<boolean> => {
    if (!isAdmin || !user) return false;
    const expenseId = sanitizeId(`exp_${Date.now()}`);
    const data: Record<string, unknown> = {
      category: payload.category,
      title: payload.title.trim().slice(0, 120),
      amount: Number(payload.amount.toFixed(2)),
      mode: payload.mode,
      dateStr: payload.dateStr,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (payload.vendorName.trim()) data.vendorName = payload.vendorName.trim().slice(0, 100);
    if (payload.billNumber.trim()) data.billNumber = payload.billNumber.trim().slice(0, 60);
    if (payload.note.trim()) data.note = payload.note.trim().slice(0, 240);
    try {
      await setDoc(doc(db, 'expenses', expenseId), data);
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `expenses/${expenseId}`);
      return false;
    }
  };

  const handleDeleteExpense = async (expenseId: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'expenses', expenseId));
      setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `expenses/${expenseId}`);
    }
  };

  const handleSaveSupplier = async (payload: {
    id?: string;
    name: string;
    contactName: string;
    phone: string;
    gstin: string;
    city: string;
    category: string;
    openingBalance: number;
    notes: string;
  }): Promise<boolean> => {
    if (!isAdmin) return false;
    const isEdit = Boolean(payload.id && suppliers.some((s) => s.id === payload.id));
    const supId = sanitizeId(payload.id || `sup_${payload.name.toLowerCase()}_${Date.now().toString().slice(-4)}`);
    const baseData: Record<string, unknown> = {
      name: payload.name.trim().slice(0, 120),
      phone: payload.phone.trim().slice(0, 20),
      openingBalance: Math.max(0, Number(payload.openingBalance) || 0),
      updatedAt: serverTimestamp(),
    };
    if (payload.contactName.trim()) baseData.contactName = payload.contactName.trim().slice(0, 80);
    if (payload.gstin.trim()) baseData.gstin = payload.gstin.trim().toUpperCase().slice(0, 20);
    if (payload.city.trim()) baseData.city = payload.city.trim().slice(0, 60);
    if (payload.category.trim()) baseData.category = payload.category.trim().slice(0, 60);
    if (payload.notes.trim()) baseData.notes = payload.notes.trim().slice(0, 240);

    try {
      if (isEdit) {
        await updateDoc(doc(db, 'suppliers', supId), baseData);
      } else {
        await setDoc(doc(db, 'suppliers', supId), {
          ...baseData,
          totalPaid: 0,
          createdAt: serverTimestamp(),
        });
      }
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, `suppliers/${supId}`);
      return false;
    }
  };

  const handleRecordSupplierPayment = async (supplier: Supplier, amount: number): Promise<boolean> => {
    if (!isAdmin || !Number.isFinite(amount) || amount <= 0) return false;
    try {
      await updateDoc(doc(db, 'suppliers', supplier.id), {
        totalPaid: increment(Number(amount.toFixed(2))),
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `suppliers/${supplier.id}`);
      return false;
    }
  };

  const handleDeleteSupplier = async (supplierId: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'suppliers', supplierId));
      setSuppliers((prev) => prev.filter((s) => s.id !== supplierId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `suppliers/${supplierId}`);
    }
  };

  const handleSaveCashShift = async (payload: {
    id?: string;
    dateStr: string;
    openingFloat: number;
    expectedCash: number;
    countedCash?: number;
    variance?: number;
    status: 'open' | 'closed';
    note?: string;
    openedAtIso: string;
    closedAtIso?: string;
  }): Promise<boolean> => {
    if (!isAdmin || !user) return false;
    const shiftId = sanitizeId(payload.id || `shift_${payload.dateStr}`);
    const isEdit = cashShifts.some((s) => s.id === shiftId);
    const data: Record<string, unknown> = {
      dateStr: payload.dateStr.slice(0, 10),
      openingFloat: Math.max(0, Number(payload.openingFloat.toFixed(2))),
      expectedCash: Number(payload.expectedCash.toFixed(2)),
      status: payload.status,
      openedAtIso: payload.openedAtIso.slice(0, 40),
      updatedAt: serverTimestamp(),
    };
    if (typeof payload.countedCash === 'number' && Number.isFinite(payload.countedCash)) {
      data.countedCash = Math.max(0, Number(payload.countedCash.toFixed(2)));
    }
    if (typeof payload.variance === 'number' && Number.isFinite(payload.variance)) {
      data.variance = Number(payload.variance.toFixed(2));
    }
    if (payload.note && payload.note.trim()) {
      data.note = payload.note.trim().slice(0, 240);
    }
    if (payload.closedAtIso && payload.closedAtIso.trim()) {
      data.closedAtIso = payload.closedAtIso.trim().slice(0, 40);
    }
    try {
      if (isEdit) {
        await updateDoc(doc(db, 'cashRegisterShifts', shiftId), data);
      } else {
        await setDoc(doc(db, 'cashRegisterShifts', shiftId), {
          ...data,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(
        error,
        isEdit ? OperationType.UPDATE : OperationType.CREATE,
        `cashRegisterShifts/${shiftId}`,
      );
      return false;
    }
  };

  const handleSubmitReview = async (payload: {
    productId: string;
    orderId: string;
    orderNumber: string;
    rating: number;
    title: string;
    comment: string;
  }): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    const revId = sanitizeId(`rev_${payload.productId}_${payload.orderId}`);
    const exists = productReviews.some((r) => r.id === revId);
    const data: Record<string, unknown> = {
      productId: sanitizeId(payload.productId),
      orderId: sanitizeId(payload.orderId),
      orderNumber: payload.orderNumber.slice(0, 40),
      reviewerUid: user.uid,
      reviewerName: (user.displayName || 'Verified Buyer').slice(0, 80),
      rating: Math.min(5, Math.max(1, Math.round(payload.rating))),
      comment: payload.comment.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    };
    if (payload.title.trim()) {
      data.title = payload.title.trim().slice(0, 100);
    }
    try {
      if (exists) {
        await updateDoc(doc(db, 'productReviews', revId), data);
      } else {
        await setDoc(doc(db, 'productReviews', revId), {
          ...data,
          createdAt: serverTimestamp(),
        });
      }
      setProductReviews((prev) => {
        const nextRec: ProductReview = {
          id: revId,
          productId: data.productId as string,
          orderId: data.orderId as string,
          orderNumber: data.orderNumber as string,
          reviewerUid: user.uid,
          reviewerName: data.reviewerName as string,
          rating: data.rating as number,
          title: payload.title.trim() || undefined,
          comment: data.comment as string,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        return exists ? prev.map((r) => (r.id === revId ? nextRec : r)) : [nextRec, ...prev];
      });
      return true;
    } catch (error) {
      handleFirestoreError(
        error,
        exists ? OperationType.UPDATE : OperationType.CREATE,
        `productReviews/${revId}`,
      );
      return false;
    }
  };

  const handleJoinWaitlist = async (payload: {
    product: Product;
    customerName: string;
    customerPhone: string;
  }): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    const waitId = sanitizeId(`wait_${payload.product.id}_${user.uid}`);
    const data: Record<string, unknown> = {
      productId: sanitizeId(payload.product.id),
      productName: payload.product.name.slice(0, 140),
      productSku: (payload.product.sku || '').slice(0, 40),
      customerUid: user.uid,
      customerName: payload.customerName.trim().slice(0, 100),
      customerPhone: payload.customerPhone.trim().slice(0, 20),
      status: 'waiting',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'stockWaitlist', waitId), data);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `stockWaitlist/${waitId}`);
      return false;
    }
  };

  const handleMarkWaitlistNotified = async (entry: StockWaitlistEntry): Promise<void> => {
    if (!isAdmin && !partnerAccess?.permissions?.canManageProducts) return;
    try {
      const notifiedAtIso = new Date().toISOString();
      await updateDoc(doc(db, 'stockWaitlist', entry.id), {
        status: 'notified',
        notifiedAtIso,
        updatedAt: serverTimestamp(),
      });
      setStockWaitlist((prev) =>
        prev.map((w) => (w.id === entry.id ? { ...w, status: 'notified', notifiedAtIso } : w)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stockWaitlist/${entry.id}`);
    }
  };

  const handleDeleteWaitlistEntry = async (entryId: string): Promise<void> => {
    if (!isAdmin && !partnerAccess?.permissions?.canManageProducts) return;
    try {
      await deleteDoc(doc(db, 'stockWaitlist', entryId));
      setStockWaitlist((prev) => prev.filter((w) => w.id !== entryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stockWaitlist/${entryId}`);
    }
  };

  const handleCreateGrn = async (payload: {
    supplierId?: string;
    supplierName: string;
    billNumber: string;
    dateStr: string;
    note: string;
    logAsExpense: boolean;
    items: StockInGrnItem[];
  }): Promise<boolean> => {
    if (!user || (!isAdmin && !partnerAccess?.permissions?.canManageProducts)) return false;
    if (!payload.items.length) return false;
    const grnNumber = `GRN-${Date.now().toString().slice(-6)}`;
    const grnId = sanitizeId(`grn_${Date.now()}`);
    const totalAmount = Number(
      payload.items.reduce((s, it) => s + it.lineTotal, 0).toFixed(2),
    );
    const grnDoc: Record<string, unknown> = {
      grnNumber,
      supplierName: payload.supplierName.trim().slice(0, 120),
      dateStr: payload.dateStr.slice(0, 10),
      totalAmount,
      loggedAsExpense: Boolean(payload.logAsExpense && isAdmin),
      items: payload.items.slice(0, 50),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (payload.supplierId) grnDoc.supplierId = sanitizeId(payload.supplierId);
    if (payload.billNumber.trim()) grnDoc.billNumber = payload.billNumber.trim().slice(0, 60);
    if (payload.note.trim()) grnDoc.note = payload.note.trim().slice(0, 240);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'stockInGrns', grnId), grnDoc);
      payload.items.forEach((it) => {
        batch.update(doc(db, 'products', it.productId), {
          stock: increment(Math.max(1, Math.round(it.qty))),
          updatedAt: serverTimestamp(),
        });
      });
      if (payload.logAsExpense && isAdmin && totalAmount > 0) {
        const expId = sanitizeId(`exp_grn_${Date.now()}`);
        batch.set(doc(db, 'expenses', expId), {
          category: 'purchase_bill',
          title: `Stock-In ${grnNumber} (${payload.supplierName.trim()})`.slice(0, 120),
          vendorName: payload.supplierName.trim().slice(0, 100),
          billNumber: (payload.billNumber.trim() || grnNumber).slice(0, 60),
          amount: totalAmount,
          mode: 'bank',
          dateStr: payload.dateStr.slice(0, 10),
          note: payload.note.trim().slice(0, 240),
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stockInGrns/${grnId}`);
      return false;
    }
  };

  const handleSaveStaff = async (payload: {
    id?: string;
    name: string;
    role: string;
    phone: string;
    monthlySalary: number;
    joiningDate: string;
    status: 'active' | 'inactive';
    upiId: string;
    notes: string;
  }): Promise<boolean> => {
    if (!isAdmin) return false;
    const isEdit = Boolean(payload.id && staffMembers.some((s) => s.id === payload.id));
    const staffId = sanitizeId(payload.id || `stf_${Date.now()}`);
    const data: Record<string, unknown> = {
      name: payload.name.trim().slice(0, 100),
      role: payload.role.trim().slice(0, 60),
      phone: payload.phone.trim().slice(0, 20),
      monthlySalary: Math.max(0, Number(payload.monthlySalary.toFixed(2))),
      joiningDate: payload.joiningDate.slice(0, 10),
      status: payload.status,
      updatedAt: serverTimestamp(),
    };
    if (payload.upiId.trim()) data.upiId = payload.upiId.trim().slice(0, 80);
    else if (isEdit) data.upiId = '';
    if (payload.notes.trim()) data.notes = payload.notes.trim().slice(0, 240);
    else if (isEdit) data.notes = '';
    try {
      if (isEdit) {
        await updateDoc(doc(db, 'staffMembers', staffId), data);
      } else {
        await setDoc(doc(db, 'staffMembers', staffId), {
          ...data,
          createdAt: serverTimestamp(),
        });
      }
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(
        error,
        isEdit ? OperationType.UPDATE : OperationType.CREATE,
        `staffMembers/${staffId}`,
      );
      return false;
    }
  };

  const handleDeleteStaff = async (staffId: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'staffMembers', staffId));
      setStaffMembers((prev) => prev.filter((s) => s.id !== staffId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `staffMembers/${staffId}`);
    }
  };

  const handleMarkAttendance = async (payload: {
    staffId: string;
    staffName: string;
    dateStr: string;
    status: AttendanceStatus;
  }): Promise<boolean> => {
    if (!isAdmin || !user) return false;
    const attId = sanitizeId(`att_${payload.staffId}_${payload.dateStr}`);
    const exists = staffAttendance.some((a) => a.id === attId);
    const data = {
      staffId: sanitizeId(payload.staffId),
      staffName: payload.staffName.slice(0, 100),
      dateStr: payload.dateStr.slice(0, 10),
      status: payload.status,
      updatedAt: serverTimestamp(),
    };
    try {
      if (exists) {
        await updateDoc(doc(db, 'staffAttendance', attId), data);
      } else {
        await setDoc(doc(db, 'staffAttendance', attId), {
          ...data,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(
        error,
        exists ? OperationType.UPDATE : OperationType.CREATE,
        `staffAttendance/${attId}`,
      );
      return false;
    }
  };

  const handleAddStaffAdvance = async (payload: {
    staffId: string;
    staffName: string;
    entryType: StaffAdvanceType;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }): Promise<boolean> => {
    if (!isAdmin || !user) return false;
    const advId = sanitizeId(`sadv_${Date.now()}`);
    const data: Record<string, unknown> = {
      staffId: sanitizeId(payload.staffId),
      staffName: payload.staffName.slice(0, 100),
      entryType: payload.entryType,
      amount: Math.max(0.01, Number(payload.amount.toFixed(2))),
      mode: payload.mode,
      dateStr: payload.dateStr.slice(0, 10),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (payload.note.trim()) data.note = payload.note.trim().slice(0, 240);
    try {
      await setDoc(doc(db, 'staffAdvances', advId), data);
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `staffAdvances/${advId}`);
      return false;
    }
  };

  const handleDeleteStaffAdvance = async (advanceId: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'staffAdvances', advanceId));
      setStaffAdvances((prev) => prev.filter((a) => a.id !== advanceId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `staffAdvances/${advanceId}`);
    }
  };

  const handleAskQuestion = async (payload: {
    product: Product;
    question: string;
  }): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    const cleanQ = payload.question.trim().slice(0, 320);
    if (cleanQ.length < 3) return false;
    const qId = sanitizeId(`qa_${payload.product.id}_${Date.now()}`);
    const askerName = (user.displayName || user.email?.split('@')[0] || 'Buyer').slice(0, 80);
    const data = {
      productId: payload.product.id,
      productName: payload.product.name.slice(0, 140),
      askerUid: user.uid,
      askerName,
      question: cleanQ,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'productQuestions', qId), data);
      setProductQuestions((prev) => [
        {
          id: qId,
          productId: data.productId,
          productName: data.productName,
          askerUid: data.askerUid,
          askerName: data.askerName,
          question: data.question,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        ...prev,
      ]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `productQuestions/${qId}`);
      return false;
    }
  };

  const handleAnswerQuestion = async (
    questionId: string,
    answer: string,
  ): Promise<boolean> => {
    if (!user || (!isAdmin && !partnerAccess?.permissions.canManageProducts)) return false;
    const cleanAns = answer.trim().slice(0, 500);
    if (cleanAns.length < 2) return false;
    const answeredByName = (settings.storeName || user.displayName || 'Seller').slice(0, 80);
    const answeredAtIso = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'productQuestions', questionId), {
        answer: cleanAns,
        answeredByName,
        answeredAtIso,
        updatedAt: serverTimestamp(),
      });
      setProductQuestions((prev) =>
        prev.map((q) =>
          q.id === questionId
            ? { ...q, answer: cleanAns, answeredByName, answeredAtIso }
            : q,
        ),
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `productQuestions/${questionId}`);
      return false;
    }
  };

  const handleDeleteQuestion = async (questionId: string): Promise<void> => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'productQuestions', questionId));
      setProductQuestions((prev) => prev.filter((q) => q.id !== questionId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `productQuestions/${questionId}`);
    }
  };

  const handleAdjustWallet = async (payload: {
    customer: Customer;
    entryType: 'credit' | 'debit';
    amount: number;
    reason: string;
    referenceOrder?: string;
  }): Promise<boolean> => {
    if (!user || (!isAdmin && !partnerAccess?.permissions.canOpenPosCrm)) return false;
    const amt = Math.round(Number(payload.amount) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) return false;
    const currentBal = Math.max(0, Number(payload.customer.walletBalance) || 0);
    const delta = payload.entryType === 'credit' ? amt : -Math.min(currentBal, amt);
    const effectiveAmt = Math.abs(delta);
    if (effectiveAmt <= 0) return false;

    const txId = sanitizeId(`wt_${payload.customer.id}_${Date.now()}`);
    const dateStr = new Date().toISOString().slice(0, 10);
    const txData: Record<string, unknown> = {
      customerId: payload.customer.id,
      customerName: payload.customer.name.slice(0, 100),
      entryType: payload.entryType,
      amount: effectiveAmt,
      reason: (payload.reason || (payload.entryType === 'credit' ? 'Store credit' : 'Wallet debit')).trim().slice(0, 180),
      dateStr,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (payload.customer.ownerUid) {
      txData.customerUid = payload.customer.ownerUid.slice(0, 128);
    }
    if (payload.referenceOrder) {
      txData.referenceOrder = payload.referenceOrder.slice(0, 60);
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'walletTransactions', txId), txData);
      batch.update(doc(db, 'customers', payload.customer.id), {
        walletBalance: Math.max(0, Math.round((currentBal + delta) * 100) / 100),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `walletTransactions/${txId}`);
      return false;
    }
  };

  const handleSaveBundle = async (
    bundle: Omit<ProductBundle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  ): Promise<boolean> => {
    if (!user || (!isAdmin && !partnerAccess?.permissions.canManageProducts)) return false;
    const name = bundle.name.trim().slice(0, 140);
    const comboPrice = Math.round(Number(bundle.comboPrice) * 100) / 100;
    const originalPrice = Math.max(0, Math.round(Number(bundle.originalPrice) * 100) / 100);
    const items = (bundle.items || []).slice(0, 20);
    if (name.length < 2 || !Number.isFinite(comboPrice) || comboPrice <= 0 || items.length === 0) {
      return false;
    }
    const id = bundle.id ? sanitizeId(bundle.id) : sanitizeId(`bnd_${name}_${Date.now()}`);
    const payload: Record<string, unknown> = {
      name,
      comboPrice,
      originalPrice,
      items,
      isActive: Boolean(bundle.isActive),
      updatedAt: serverTimestamp(),
    };
    const desc = (bundle.description || '').trim().slice(0, 500);
    if (desc) payload.description = desc;
    const img = (bundle.imageUrl || '').trim().slice(0, 500);
    if (img && !img.startsWith('data:')) payload.imageUrl = img;

    try {
      if (bundle.id && productBundles.some((b) => b.id === id)) {
        await updateDoc(doc(db, 'productBundles', id), payload);
        setProductBundles((prev) =>
          prev.map((b) =>
            b.id === id
              ? {
                  ...b,
                  name,
                  description: desc || undefined,
                  imageUrl: img && !img.startsWith('data:') ? img : undefined,
                  comboPrice,
                  originalPrice,
                  items,
                  isActive: Boolean(bundle.isActive),
                }
              : b,
          ),
        );
      } else {
        await setDoc(doc(db, 'productBundles', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setProductBundles((prev) => [
          {
            id,
            name,
            description: desc || undefined,
            imageUrl: img && !img.startsWith('data:') ? img : undefined,
            comboPrice,
            originalPrice,
            items,
            isActive: Boolean(bundle.isActive),
          },
          ...prev.filter((b) => b.id !== id),
        ]);
      }
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `productBundles/${id}`);
      return false;
    }
  };

  const handleToggleBundle = async (bundle: ProductBundle): Promise<void> => {
    if (!user || (!isAdmin && !partnerAccess?.permissions.canManageProducts)) return;
    const nextActive = !bundle.isActive;
    try {
      await updateDoc(doc(db, 'productBundles', bundle.id), {
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      });
      setProductBundles((prev) =>
        prev.map((b) => (b.id === bundle.id ? { ...b, isActive: nextActive } : b)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `productBundles/${bundle.id}`);
    }
  };

  const handleDeleteBundle = async (bundleId: string): Promise<void> => {
    if (!user || (!isAdmin && !partnerAccess?.permissions.canManageProducts)) return;
    try {
      await deleteDoc(doc(db, 'productBundles', bundleId));
      setProductBundles((prev) => prev.filter((b) => b.id !== bundleId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `productBundles/${bundleId}`);
    }
  };

  const handleCreateTicket = async (payload: {
    orderId?: string;
    orderNumber?: string;
    category: SupportTicketCategory;
    subject: string;
    message: string;
  }): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    const subject = payload.subject.trim().slice(0, 140);
    const message = payload.message.trim().slice(0, 800);
    if (subject.length < 3 || message.length < 4) return false;

    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const rand4 = String(Math.floor(1000 + Math.random() * 9000));
    const ticketNumber = `TKT-${yy}${mm}${dd}-${rand4}`;
    const id = sanitizeId(`tkt_${Date.now()}_${rand4}`);

    const matchedOrder = payload.orderId
      ? orders.find((o) => o.id === payload.orderId)
      : undefined;
    const matchedCust = customers.find((c) => c.ownerUid === user.uid);
    const customerName = (
      matchedOrder?.customerName ||
      matchedCust?.name ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'Customer'
    )
      .trim()
      .slice(0, 100);
    const customerPhone = (
      matchedOrder?.customerPhone ||
      matchedCust?.phone ||
      user.phoneNumber ||
      ''
    )
      .trim()
      .slice(0, 20);

    const docData: Record<string, unknown> = {
      ticketNumber,
      customerUid: user.uid,
      customerName: customerName || 'Customer',
      customerPhone,
      category: payload.category,
      subject,
      message,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.orderId) docData.orderId = payload.orderId.slice(0, 128);
    if (payload.orderNumber) docData.orderNumber = payload.orderNumber.slice(0, 40);

    try {
      await setDoc(doc(db, 'supportTickets', id), docData);
      setSupportTickets((prev) => [
        {
          id,
          ticketNumber,
          orderId: payload.orderId,
          orderNumber: payload.orderNumber,
          customerUid: user.uid,
          customerName: customerName || 'Customer',
          customerPhone,
          category: payload.category,
          subject,
          message,
          status: 'open',
          createdAt: now.toISOString(),
        },
        ...prev,
      ]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `supportTickets/${id}`);
      return false;
    }
  };

  const handleUpdateTicket = async (
    ticket: SupportTicket,
    updates: { status: SupportTicketStatus; adminReply?: string },
  ): Promise<boolean> => {
    if (!user || (!isAdmin && !partnerAccess?.permissions.canViewOrders)) return false;
    const cleanReply = updates.adminReply !== undefined ? updates.adminReply.trim().slice(0, 800) : undefined;
    const repliedAtIso = cleanReply ? new Date().toISOString() : ticket.repliedAtIso;
    const patch: Record<string, unknown> = {
      status: updates.status,
      updatedAt: serverTimestamp(),
    };
    if (cleanReply !== undefined && cleanReply.length > 0) {
      patch.adminReply = cleanReply;
      patch.repliedAtIso = repliedAtIso;
    }
    try {
      await updateDoc(doc(db, 'supportTickets', ticket.id), patch);
      setSupportTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                status: updates.status,
                ...(cleanReply ? { adminReply: cleanReply, repliedAtIso } : {}),
              }
            : t,
        ),
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticket.id}`);
      return false;
    }
  };

  const handleDeleteTicket = async (ticketId: string): Promise<void> => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'supportTickets', ticketId));
      setSupportTickets((prev) => prev.filter((t) => t.id !== ticketId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `supportTickets/${ticketId}`);
    }
  };

  const handleCreateSubscription = async (payload: {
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
  }): Promise<boolean> => {
    if (!user || !user.emailVerified) return false;
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const rand4 = String(Math.floor(1000 + Math.random() * 9000));
    const subscriptionNumber = `SUB-${yy}${mm}-${rand4}`;
    const id = sanitizeId(`sub_${Date.now()}_${rand4}`);
    const matchedCust = customers.find((c) => c.ownerUid === user.uid);
    const docData: Record<string, unknown> = {
      subscriptionNumber,
      customerUid: user.uid,
      ...(matchedCust ? { customerId: matchedCust.id } : {}),
      customerName: (payload.customerName || matchedCust?.name || user.displayName || 'Customer')
        .trim()
        .slice(0, 100),
      customerPhone: (payload.customerPhone || matchedCust?.phone || user.phoneNumber || '')
        .trim()
        .slice(0, 20),
      address: (payload.address || 'Standard store delivery address').trim().slice(0, 300),
      area: (payload.area || '').trim().slice(0, 100),
      city: (payload.city || settings.storeCity || '').trim().slice(0, 80),
      state: (payload.state || settings.storeState || '').trim().slice(0, 60),
      pincode: (payload.pincode || settings.storePincode || '').trim().slice(0, 12),
      productId: payload.product.id,
      productName: payload.product.name.slice(0, 160),
      productSku: payload.product.sku.slice(0, 60),
      ...(payload.product.imageUrl && !payload.product.imageUrl.startsWith('data:')
        ? { productImageUrl: payload.product.imageUrl.slice(0, 500) }
        : {}),
      ...(payload.variantLabel ? { variantLabel: payload.variantLabel.slice(0, 60) } : {}),
      qty: Math.max(1, Math.min(100, Math.round(payload.qty))),
      unitPrice: Math.max(1, Math.round(payload.unitPrice * 100) / 100),
      frequency: payload.frequency,
      nextDeliveryDate: /^\d{4}-\d{2}-\d{2}$/.test(payload.startDate)
        ? payload.startDate
        : computeNextDeliveryDate(now.toISOString().slice(0, 10), 'daily'),
      status: 'active',
      paymentMethod: settings.codEnabled ? 'cod' : 'online',
      ordersGeneratedCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'subscriptions', id), docData);
      setSubscriptions((prev) => [
        {
          id,
          ...(docData as Omit<Subscription, 'id' | 'createdAt' | 'updatedAt'>),
          createdAt: now.toISOString(),
        },
        ...prev,
      ]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `subscriptions/${id}`);
      return false;
    }
  };

  const handleUpdateSubscription = async (
    sub: Subscription,
    updates: { status?: SubscriptionStatus; frequency?: SubscriptionFrequency },
  ): Promise<boolean> => {
    if (!user) return false;
    const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.status) patch.status = updates.status;
    if (updates.frequency) patch.frequency = updates.frequency;
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), patch);
      setSubscriptions((prev) =>
        prev.map((s) => (s.id === sub.id ? { ...s, ...updates } : s)),
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `subscriptions/${sub.id}`);
      return false;
    }
  };

  const handleGenerateSubscriptionOrder = async (sub: Subscription): Promise<boolean> => {
    if (!user || (!isAdmin && !activePartnerHas('canViewOrders'))) return false;
    const orderNumber = generateOrderNumber();
    const orderId = sanitizeId(`ord_${orderNumber.toLowerCase()}`);
    const prod = products.find((p) => p.id === sub.productId);
    const gstRate = prod?.gstRate ?? 0;
    const lineTotal = Math.round(sub.unitPrice * sub.qty * 100) / 100;
    const subtotal = Math.round((lineTotal / (1 + gstRate / 100)) * 100) / 100;
    const gstTotal = Math.round((lineTotal - subtotal) * 100) / 100;
    const nextDate = computeNextDeliveryDate(sub.nextDeliveryDate, sub.frequency);
    const orderData = {
      orderNumber,
      customerId: sub.customerUid,
      customerName: sub.customerName.slice(0, 100),
      customerPhone: sub.customerPhone.slice(0, 20),
      address: sub.address.slice(0, 300),
      area: (sub.area || '').slice(0, 100),
      city: (sub.city || '').slice(0, 80),
      state: sub.state.slice(0, 60),
      pincode: sub.pincode.slice(0, 10),
      channel: 'website' as const,
      paymentMethod: sub.paymentMethod,
      paymentStatus: 'pending' as const,
      subtotal,
      gstTotal,
      discountTotal: 0,
      shippingFee: 0,
      grandTotal: lineTotal,
      amountPaid: 0,
      balanceDue: lineTotal,
      status: 'confirmed' as const,
      deliveryNote: `Subscription ${sub.subscriptionNumber}`,
      items: [
        {
          productId: sub.productId,
          sku: sub.productSku || prod?.sku || 'SUB',
          name: sub.productName,
          hsnCode: prod?.hsnCode || '',
          qty: sub.qty,
          price: sub.unitPrice,
          gstRate,
          lineTotal,
        },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderData);
      batch.update(doc(db, 'subscriptions', sub.id), {
        nextDeliveryDate: nextDate,
        ordersGeneratedCount: (sub.ordersGeneratedCount || 0) + 1,
        lastOrderNumber: orderNumber,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSubscriptions((prev) =>
        prev.map((s) =>
          s.id === sub.id
            ? {
                ...s,
                nextDeliveryDate: nextDate,
                ordersGeneratedCount: (s.ordersGeneratedCount || 0) + 1,
                lastOrderNumber: orderNumber,
              }
            : s,
        ),
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `subscriptions/${sub.id}`);
      return false;
    }
  };

  const handleDeleteSubscription = async (subId: string): Promise<void> => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'subscriptions', subId));
      setSubscriptions((prev) => prev.filter((s) => s.id !== subId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `subscriptions/${subId}`);
    }
  };

  const handleCreateStockAdjustment = async (payload: {
    product: Product;
    newQty: number;
    reason: StockAdjustmentReason;
    note?: string;
  }): Promise<boolean> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageProducts'))) return false;
    const prevQty = Math.max(0, Math.round(payload.product.stock));
    const newQty = Math.max(0, Math.min(1000000, Math.round(payload.newQty)));
    const deltaQty = newQty - prevQty;
    const unitCost = Math.round(payload.product.price * 0.72 * 100) / 100;
    const estimatedLoss =
      deltaQty < 0 ? Math.round(Math.abs(deltaQty) * unitCost * 100) / 100 : 0;
    const dateStr = new Date().toISOString().slice(0, 10);
    const id = sanitizeId(`adj_${payload.product.id}_${Date.now()}`);
    const adjData: Record<string, unknown> = {
      productId: payload.product.id,
      productName: payload.product.name.slice(0, 160),
      sku: payload.product.sku.slice(0, 60),
      previousQty: prevQty,
      deltaQty,
      newQty,
      reason: payload.reason,
      dateStr,
      unitCost,
      estimatedLoss,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (payload.note && payload.note.trim()) {
      adjData.note = payload.note.trim().slice(0, 300);
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'stockAdjustments', id), adjData);
      batch.update(doc(db, 'products', payload.product.id), {
        stock: newQty,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setCloudProducts((prev) =>
        prev.map((p) => (p.id === payload.product.id ? { ...p, stock: newQty } : p)),
      );
      setStockAdjustments((prev) => [
        {
          id,
          ...(adjData as Omit<StockAdjustment, 'id' | 'createdAt'>),
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stockAdjustments/${id}`);
      return false;
    }
  };

  const handleCreateEmiPlan = async (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    orderId?: string;
    orderNumber?: string;
    totalAmount: number;
    downPayment: number;
    installmentsCount: number;
    startDate: string;
    note?: string;
  }): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canOpenPosCrm') && !activePartnerHas('canViewOrders'))) {
      throw new Error('Unauthorized to create EMI plan');
    }
    const id = sanitizeId(`emi_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
    const planNumber = `EMI-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const financedAmount = Math.max(0, Number((payload.totalAmount - payload.downPayment).toFixed(2)));
    const count = Math.max(1, Math.min(60, Math.round(payload.installmentsCount)));
    const baseMonthly = Math.floor((financedAmount / count) * 100) / 100;
    const installments: EmiInstallment[] = [];
    const baseDate = new Date(`${payload.startDate}T00:00:00`);
    let running = 0;
    for (let i = 0; i < count; i++) {
      const due = new Date(baseDate.getTime());
      due.setMonth(due.getMonth() + i);
      const isLast = i === count - 1;
      const amt = isLast ? Number((financedAmount - running).toFixed(2)) : baseMonthly;
      running += amt;
      installments.push({
        index: i + 1,
        dueDate: due.toISOString().slice(0, 10),
        amount: amt,
        status: 'pending',
      });
    }
    const planData: Record<string, unknown> = {
      planNumber,
      customerName: payload.customerName.trim().slice(0, 120),
      customerPhone: payload.customerPhone.trim().slice(0, 30),
      totalAmount: Number(payload.totalAmount.toFixed(2)),
      downPayment: Number(payload.downPayment.toFixed(2)),
      financedAmount,
      installmentsCount: count,
      monthlyAmount: Number((financedAmount / count).toFixed(2)),
      startDate: payload.startDate,
      status: 'active',
      installments,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.orderId) planData.orderId = payload.orderId;
    if (payload.orderNumber) planData.orderNumber = payload.orderNumber;
    if (payload.customerId) planData.customerId = payload.customerId;
    if (payload.note) planData.note = payload.note.slice(0, 300);

    try {
      await setDoc(doc(db, 'emiPlans', id), planData);
      setEmiPlans((prev) => [
        {
          id,
          ...(planData as Omit<EmiPlan, 'id' | 'createdAt' | 'updatedAt'>),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `emiPlans/${id}`);
      throw error;
    }
  };

  const handleMarkEmiInstallmentPaid = async (
    plan: EmiPlan,
    installmentIndex: number,
  ): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canOpenPosCrm') && !activePartnerHas('canViewOrders'))) {
      return;
    }
    const paidAtIso = new Date().toISOString();
    const updatedInstallments: EmiInstallment[] = plan.installments.map((inst) =>
      inst.index === installmentIndex
        ? { ...inst, status: 'paid' as const, paidAtIso }
        : inst,
    );
    const allPaid = updatedInstallments.every((i) => i.status === 'paid');
    const nextStatus: EmiPlan['status'] = allPaid ? 'completed' : 'active';
    try {
      await updateDoc(doc(db, 'emiPlans', plan.id), {
        installments: updatedInstallments,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setEmiPlans((prev) =>
        prev.map((p) =>
          p.id === plan.id
            ? { ...p, installments: updatedInstallments, status: nextStatus, updatedAt: paidAtIso }
            : p,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `emiPlans/${plan.id}`);
    }
  };

  const handleDeleteEmiPlan = async (planId: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'emiPlans', planId));
      setEmiPlans((prev) => prev.filter((p) => p.id !== planId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `emiPlans/${planId}`);
    }
  };

  const handleCreateStockTransfer = async (payload: {
    productId: string;
    fromLocation: StockLocation;
    toLocation: StockLocation;
    qty: number;
    dateStr: string;
    note?: string;
  }): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageProducts'))) {
      throw new Error('Unauthorized to transfer stock');
    }
    if (payload.fromLocation === payload.toLocation) {
      throw new Error('Source and destination must differ.');
    }
    const product = cloudProducts.find((p) => p.id === payload.productId);
    if (!product) {
      throw new Error('Product not found.');
    }
    const split = getProductSplitStock(product);
    const qty = Math.round(Number(payload.qty));
    if (qty < 1) throw new Error('Quantity must be at least 1.');
    const nextShop =
      payload.fromLocation === 'main_shop' ? split.shopStock - qty : split.shopStock + qty;
    const nextGodown =
      payload.fromLocation === 'godown' ? split.godownStock - qty : split.godownStock + qty;
    if (nextShop < 0 || nextGodown < 0) {
      throw new Error('Insufficient stock at source location.');
    }
    const id = sanitizeId(`trf_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
    const transferNumber = `TRF-${payload.dateStr.replace(/-/g, '').slice(2)}-${Math.floor(100 + Math.random() * 900)}`;
    const transferData: Record<string, unknown> = {
      transferNumber,
      productId: product.id,
      productName: product.name.slice(0, 140),
      sku: product.sku.slice(0, 40),
      fromLocation: payload.fromLocation,
      toLocation: payload.toLocation,
      qty,
      dateStr: payload.dateStr,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (payload.note) transferData.note = payload.note.slice(0, 300);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'stockTransfers', id), transferData);
      batch.update(doc(db, 'products', product.id), {
        shopStock: nextShop,
        godownStock: nextGodown,
        stock: nextShop + nextGodown,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setCloudProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? { ...p, shopStock: nextShop, godownStock: nextGodown, stock: nextShop + nextGodown }
            : p,
        ),
      );
      setStockTransfers((prev) => [
        {
          id,
          ...(transferData as Omit<StockTransfer, 'id' | 'createdAt'>),
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stockTransfers/${id}`);
      throw error;
    }
  };

  const handleUpdateCustomerMeta = async (
    customerId: string,
    patch: { dob?: string; anniversary?: string },
  ): Promise<void> => {
    if (!isAdmin && !activePartnerHas('canOpenPosCrm')) return;
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.dob !== undefined) clean.dob = patch.dob;
    if (patch.anniversary !== undefined) clean.anniversary = patch.anniversary;
    try {
      await updateDoc(doc(db, 'customers', customerId), clean);
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId
            ? {
                ...c,
                ...(patch.dob !== undefined ? { dob: patch.dob } : {}),
                ...(patch.anniversary !== undefined ? { anniversary: patch.anniversary } : {}),
              }
            : c,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `customers/${customerId}`);
    }
  };

  const handleSyncSavedAddresses = async (
    addresses: SavedAddress[],
    gstin?: string,
    companyName?: string,
  ): Promise<void> => {
    if (!user || !user.emailVerified) return;
    const cust = customers.find((c) => c.ownerUid === user.uid);
    if (!cust) return;
    const patch: Record<string, unknown> = {
      savedAddresses: addresses.slice(0, 10),
      referralCode: cust.referralCode || makeReferralCode(user.uid),
      updatedAt: serverTimestamp(),
    };
    if (gstin !== undefined) patch.gstin = gstin.slice(0, 20);
    if (companyName !== undefined) patch.companyName = companyName.slice(0, 120);
    try {
      await updateDoc(doc(db, 'customers', cust.id), patch);
    } catch {
      // Non-blocking sync; localStorage remains immediate backup
    }
  };

  const handleSyncWishlistItems = async (items: WishlistSavedItem[]): Promise<void> => {
    if (!user || !user.emailVerified) return;
    const cust = customers.find((c) => c.ownerUid === user.uid);
    if (!cust) return;
    const cleanItems = items
      .filter((it) => it && typeof it.productId === 'string' && it.productId.trim())
      .slice(0, 50)
      .map((it) => ({
        productId: it.productId.slice(0, 128),
        savedPrice: Math.max(0, Number(it.savedPrice || 0)),
        savedStock: Math.max(0, Math.round(Number(it.savedStock || 0))),
        savedAtIso: (it.savedAtIso || new Date().toISOString()).slice(0, 40),
      }));
    try {
      await updateDoc(doc(db, 'customers', cust.id), {
        wishlistItems: cleanItems,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking sync; localStorage remains immediate backup
    }
  };

  const handleCreateQuotation = async (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    buyerGstin?: string;
    buyerCompanyName?: string;
    address?: string;
    city?: string;
    state: string;
    pincode: string;
    validUntil: string;
    items: OrderItem[];
    subtotal: number;
    gstTotal: number;
    discountTotal: number;
    grandTotal: number;
    note?: string;
  }): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canViewOrders') && !activePartnerHas('canOpenPosCrm'))) {
      throw new Error('Unauthorized to create quotation.');
    }
    const nowTag = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    const quoteNumber = `QT-${nowTag}-${Math.floor(100 + Math.random() * 900)}`;
    const id = sanitizeId(`qt_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
    const docData: Record<string, unknown> = {
      quoteNumber,
      customerName: payload.customerName.trim().slice(0, 100),
      customerPhone: payload.customerPhone.trim().slice(0, 20),
      state: (payload.state || settings.storeState || 'Uttar Pradesh').slice(0, 60),
      pincode: (payload.pincode || settings.storePincode || '').slice(0, 12),
      validUntil: payload.validUntil.slice(0, 10),
      status: 'draft' as QuotationStatus,
      items: payload.items.slice(0, 50),
      subtotal: Math.max(0, Number(payload.subtotal.toFixed(2))),
      gstTotal: Math.max(0, Number(payload.gstTotal.toFixed(2))),
      discountTotal: Math.max(0, Number(payload.discountTotal.toFixed(2))),
      grandTotal: Math.max(0, Number(payload.grandTotal.toFixed(2))),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.customerId) docData.customerId = payload.customerId.slice(0, 128);
    if (payload.customerEmail) docData.customerEmail = payload.customerEmail.slice(0, 120);
    if (payload.buyerGstin) docData.buyerGstin = payload.buyerGstin.slice(0, 20);
    if (payload.buyerCompanyName) docData.buyerCompanyName = payload.buyerCompanyName.slice(0, 120);
    if (payload.address) docData.address = payload.address.slice(0, 300);
    if (payload.city) docData.city = payload.city.slice(0, 80);
    if (payload.note) docData.note = payload.note.slice(0, 300);
    try {
      await setDoc(doc(db, 'quotations', id), docData);
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `quotations/${id}`);
      throw error;
    }
  };

  const handleUpdateQuotationStatus = async (
    quote: Quotation,
    status: QuotationStatus,
  ): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canViewOrders') && !activePartnerHas('canOpenPosCrm'))) return;
    try {
      await updateDoc(doc(db, 'quotations', quote.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setQuotations((prev) =>
        prev.map((q) => (q.id === quote.id ? { ...q, status } : q)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `quotations/${quote.id}`);
    }
  };

  const handleConvertQuotationToOrder = async (quote: Quotation): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canOpenPosCrm'))) {
      throw new Error('Only admin or POS staff can convert quotations to orders.');
    }
    const orderId = sanitizeId(`ord_qt_${Date.now()}`);
    const orderNumber = generateOrderNumber();
    const deliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
    const orderData: Record<string, unknown> = {
      orderNumber,
      customerId: quote.customerId || user.uid,
      customerName: quote.customerName.slice(0, 100),
      customerPhone: quote.customerPhone.slice(0, 20),
      address: (quote.address || quote.city || settings.storeCity || 'Store Pickup').slice(0, 300),
      state: (quote.state || settings.storeState || 'Uttar Pradesh').slice(0, 60),
      pincode: (quote.pincode || settings.storePincode || '000000').slice(0, 12),
      channel: 'whatsapp' as OrderChannel,
      paymentMethod: 'cod' as PaymentMethod,
      paymentStatus: 'pending',
      subtotal: Math.max(0, Number(quote.subtotal.toFixed(2))),
      gstTotal: Math.max(0, Number(quote.gstTotal.toFixed(2))),
      discountTotal: Math.max(0, Number(quote.discountTotal.toFixed(2))),
      shippingFee: 0,
      grandTotal: Math.max(0, Number(quote.grandTotal.toFixed(2))),
      amountPaid: 0,
      balanceDue: Math.max(0, Number(quote.grandTotal.toFixed(2))),
      status: 'confirmed',
      deliveryOtp,
      items: quote.items.slice(0, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (quote.customerEmail) orderData.customerEmail = quote.customerEmail.slice(0, 120);
    if (quote.city) orderData.city = quote.city.slice(0, 80);
    if (quote.buyerGstin) orderData.buyerGstin = quote.buyerGstin.slice(0, 20);
    if (quote.buyerCompanyName) orderData.buyerCompanyName = quote.buyerCompanyName.slice(0, 120);
    if (quote.note) orderData.deliveryNote = `Converted from ${quote.quoteNumber}: ${quote.note}`.slice(0, 280);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderData);
      batch.update(doc(db, 'quotations', quote.id), {
        status: 'converted',
        convertedOrderId: orderId,
        convertedOrderNumber: orderNumber,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
      throw error;
    }
  };

  const handleDeleteQuotation = async (quoteId: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'quotations', quoteId));
      setQuotations((prev) => prev.filter((q) => q.id !== quoteId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `quotations/${quoteId}`);
    }
  };

  const handleCreatePurchaseOrder = async (payload: {
    supplierId?: string;
    supplierName: string;
    supplierPhone?: string;
    dateStr: string;
    expectedDate?: string;
    items: StockInGrnItem[];
    totalAmount: number;
    note?: string;
  }): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageProducts'))) {
      throw new Error('Unauthorized to create purchase order.');
    }
    const nowTag = payload.dateStr.replace(/-/g, '').slice(2);
    const poNumber = `PO-${nowTag}-${Math.floor(100 + Math.random() * 900)}`;
    const id = sanitizeId(`po_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
    const docData: Record<string, unknown> = {
      poNumber,
      supplierName: payload.supplierName.trim().slice(0, 120),
      dateStr: payload.dateStr.slice(0, 10),
      status: 'draft' as PurchaseOrderStatus,
      items: payload.items.slice(0, 60),
      totalAmount: Math.max(0, Number(payload.totalAmount.toFixed(2))),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.supplierId) docData.supplierId = payload.supplierId.slice(0, 128);
    if (payload.supplierPhone) docData.supplierPhone = payload.supplierPhone.slice(0, 20);
    if (payload.expectedDate) docData.expectedDate = payload.expectedDate.slice(0, 20);
    if (payload.note) docData.note = payload.note.slice(0, 300);
    try {
      await setDoc(doc(db, 'purchaseOrders', id), docData);
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `purchaseOrders/${id}`);
      throw error;
    }
  };

  const handleUpdatePurchaseOrderStatus = async (
    po: PurchaseOrder,
    status: PurchaseOrderStatus,
  ): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageProducts'))) return;
    try {
      await updateDoc(doc(db, 'purchaseOrders', po.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setPurchaseOrders((prev) =>
        prev.map((item) => (item.id === po.id ? { ...item, status } : item)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${po.id}`);
    }
  };

  const handleReceivePurchaseOrderToGrn = async (
    po: PurchaseOrder,
    logAsExpense: boolean,
  ): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageProducts'))) {
      throw new Error('Unauthorized to receive purchase order.');
    }
    if (po.status === 'received') return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const grnNumber = `GRN-${Date.now().toString().slice(-6)}`;
    const grnId = sanitizeId(`grn_po_${Date.now()}`);
    const totalAmount = Number(
      po.items.reduce((s, it) => s + Number(it.lineTotal || 0), 0).toFixed(2),
    );
    const grnDoc: Record<string, unknown> = {
      grnNumber,
      supplierName: po.supplierName.trim().slice(0, 120),
      billNumber: po.poNumber.slice(0, 60),
      dateStr: todayStr,
      totalAmount,
      loggedAsExpense: Boolean(logAsExpense && isAdmin),
      items: po.items.slice(0, 50),
      note: `Received from ${po.poNumber}${po.note ? ` · ${po.note}` : ''}`.slice(0, 240),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    };
    if (po.supplierId) grnDoc.supplierId = sanitizeId(po.supplierId);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'stockInGrns', grnId), grnDoc);
      po.items.forEach((it) => {
        const qtyInc = Math.max(1, Math.round(Number(it.qty || 1)));
        const existingProd = cloudProducts.find((p) => p.id === it.productId);
        const prodPatch: Record<string, unknown> = {
          stock: increment(qtyInc),
          updatedAt: serverTimestamp(),
        };
        if (existingProd && existingProd.shopStock !== undefined) {
          prodPatch.shopStock = increment(qtyInc);
        }
        batch.update(doc(db, 'products', it.productId), prodPatch);
      });
      if (logAsExpense && isAdmin && totalAmount > 0) {
        const expId = sanitizeId(`exp_po_${Date.now()}`);
        batch.set(doc(db, 'expenses', expId), {
          category: 'purchase_bill',
          title: `PO Received ${po.poNumber} / ${grnNumber} (${po.supplierName})`.slice(0, 120),
          vendorName: po.supplierName.trim().slice(0, 100),
          billNumber: po.poNumber.slice(0, 60),
          amount: totalAmount,
          mode: 'bank',
          dateStr: todayStr,
          note: `Auto-logged from Purchase Order ${po.poNumber}`.slice(0, 240),
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'purchaseOrders', po.id), {
        status: 'received',
        linkedGrnId: grnId,
        linkedGrnNumber: grnNumber,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `purchaseOrders/${po.id}`);
      throw error;
    }
  };

  const handleCreateDebitNote = async (payload: {
    supplierId?: string;
    supplierName: string;
    supplierGstin?: string;
    billNumber?: string;
    dateStr: string;
    reason: DebitNoteReason;
    items: StockInGrnItem[];
    taxableAmount: number;
    gstAmount: number;
    totalAmount: number;
    deductStock: boolean;
    note?: string;
  }): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageProducts'))) {
      throw new Error('Unauthorized to create debit note.');
    }
    const nowTag = payload.dateStr.replace(/-/g, '').slice(2);
    const noteNumber = `DN-${nowTag}-${Math.floor(100 + Math.random() * 900)}`;
    const id = sanitizeId(`dn_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
    const docData: Record<string, unknown> = {
      noteNumber,
      supplierName: payload.supplierName.trim().slice(0, 120),
      dateStr: payload.dateStr.slice(0, 10),
      reason: payload.reason,
      status: 'issued' as DebitNoteStatus,
      items: payload.items.slice(0, 60),
      taxableAmount: Math.max(0, Number(payload.taxableAmount.toFixed(2))),
      gstAmount: Math.max(0, Number(payload.gstAmount.toFixed(2))),
      totalAmount: Math.max(0, Number(payload.totalAmount.toFixed(2))),
      stockDeducted: Boolean(payload.deductStock),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.supplierId) docData.supplierId = payload.supplierId.slice(0, 128);
    if (payload.supplierGstin) docData.supplierGstin = payload.supplierGstin.slice(0, 20);
    if (payload.billNumber) docData.billNumber = payload.billNumber.slice(0, 60);
    if (payload.note) docData.note = payload.note.slice(0, 300);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'debitNotes', id), docData);
      if (payload.deductStock) {
        payload.items.forEach((it) => {
          const prod = cloudProducts.find((p) => p.id === it.productId);
          if (!prod) return;
          const qtyDec = Math.max(1, Math.round(Number(it.qty || 1)));
          const nextStock = Math.max(0, Number(prod.stock || 0) - qtyDec);
          const patch: Record<string, unknown> = {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          };
          if (prod.shopStock !== undefined) {
            patch.shopStock = Math.max(0, Number(prod.shopStock) - qtyDec);
          }
          batch.update(doc(db, 'products', it.productId), patch);
        });
      }
      await batch.commit();
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `debitNotes/${id}`);
      throw error;
    }
  };

  const handleUpdateDebitNoteStatus = async (
    dn: DebitNote,
    status: DebitNoteStatus,
  ): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageProducts'))) return;
    try {
      await updateDoc(doc(db, 'debitNotes', dn.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setDebitNotes((prev) =>
        prev.map((item) => (item.id === dn.id ? { ...item, status } : item)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `debitNotes/${dn.id}`);
    }
  };

  const handleCreateCheque = async (payload: {
    chequeNumber: string;
    direction: ChequeDirection;
    partyName: string;
    partyPhone?: string;
    bankName: string;
    amount: number;
    chequeDate: string;
    maturityDate: string;
    note?: string;
  }): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canOpenPosCrm'))) return;
    const id = `chq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      const docData: Record<string, unknown> = {
        chequeNumber: payload.chequeNumber.trim().slice(0, 24),
        direction: payload.direction,
        partyName: payload.partyName.trim().slice(0, 120),
        bankName: payload.bankName.trim().slice(0, 80),
        amount: Math.max(0.01, Number(payload.amount.toFixed(2))),
        chequeDate: payload.chequeDate,
        maturityDate: payload.maturityDate,
        status: 'pending' as ChequeStatus,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.partyPhone?.trim()) docData.partyPhone = payload.partyPhone.trim().slice(0, 20);
      if (payload.note?.trim()) docData.note = payload.note.trim().slice(0, 240);
      await setDoc(doc(db, 'cheques', id), docData);
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `cheques/${id}`);
      throw error;
    }
  };

  const handleUpdateChequeStatus = async (
    cheque: ChequeRecord,
    status: ChequeStatus,
  ): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canOpenPosCrm'))) return;
    try {
      await updateDoc(doc(db, 'cheques', cheque.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setCheques((prev) =>
        prev.map((c) => (c.id === cheque.id ? { ...c, status } : c)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `cheques/${cheque.id}`);
    }
  };

  const handleDeleteCheque = async (chequeId: string): Promise<void> => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'cheques', chequeId));
      setCheques((prev) => prev.filter((c) => c.id !== chequeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `cheques/${chequeId}`);
    }
  };

  const handleSubmitBulkInquiry = async (payload: {
    customerName: string;
    customerPhone: string;
    companyName?: string;
    occasion: string;
    itemSummary: string;
    estimatedBudget: number;
    neededByDate: string;
    city?: string;
    note?: string;
  }): Promise<boolean> => {
    if (!user) return false;
    const stamp = Date.now().toString(36).toUpperCase();
    const inquiryNumber = `BLK-${stamp}`;
    const id = `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      const docData: Record<string, unknown> = {
        inquiryNumber,
        customerName: payload.customerName.trim().slice(0, 100),
        customerPhone: payload.customerPhone.replace(/\D/g, '').slice(-10),
        occasion: payload.occasion.trim().slice(0, 80),
        itemSummary: payload.itemSummary.trim().slice(0, 500),
        estimatedBudget: Math.max(0, Number(payload.estimatedBudget.toFixed(2))),
        neededByDate: payload.neededByDate,
        status: 'new' as BulkInquiryStatus,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.companyName?.trim()) docData.companyName = payload.companyName.trim().slice(0, 120);
      if (payload.city?.trim()) docData.city = payload.city.trim().slice(0, 80);
      if (payload.note?.trim()) docData.note = payload.note.trim().slice(0, 300);
      await setDoc(doc(db, 'bulkInquiries', id), docData);
      if (isAdmin || activePartnerHas('canViewOrders') || activePartnerHas('canOpenPosCrm')) {
        await loadAdminDirectory();
      }
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `bulkInquiries/${id}`);
      return false;
    }
  };

  const handleUpdateBulkInquiryStatus = async (
    inquiry: BulkInquiry,
    status: BulkInquiryStatus,
  ): Promise<boolean> => {
    if (!user || (!isAdmin && !activePartnerHas('canViewOrders') && !activePartnerHas('canOpenPosCrm'))) {
      return false;
    }
    try {
      await updateDoc(doc(db, 'bulkInquiries', inquiry.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setBulkInquiries((prev) =>
        prev.map((i) => (i.id === inquiry.id ? { ...i, status } : i)),
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bulkInquiries/${inquiry.id}`);
      return false;
    }
  };

  const handleConvertInquiryToQuotation = async (inquiry: BulkInquiry): Promise<boolean> => {
    if (!user || (!isAdmin && !activePartnerHas('canViewOrders') && !activePartnerHas('canOpenPosCrm'))) {
      return false;
    }
    const quoteId = `qt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const quoteNumber = `QT-${Date.now().toString(36).toUpperCase()}`;
    const validDate = new Date();
    validDate.setDate(validDate.getDate() + 14);
    const validUntil = validDate.toISOString().slice(0, 10);
    const budget = Math.max(0, Number(inquiry.estimatedBudget) || 0);
    const lineItem: OrderItem = {
      productId: 'bulk_custom',
      sku: 'BULK-REQ',
      name: `${inquiry.occasion}: ${inquiry.itemSummary.slice(0, 90)}`,
      price: budget,
      qty: 1,
      gstRate: 0,
      hsnCode: '999999',
      lineTotal: budget,
    };
    try {
      const batch = writeBatch(db);
      const qtDoc: Record<string, unknown> = {
        quoteNumber,
        customerName: inquiry.customerName.slice(0, 100),
        customerPhone: inquiry.customerPhone.slice(0, 20),
        city: (inquiry.city || settings.storeCity).slice(0, 80),
        state: settings.storeState.slice(0, 60),
        pincode: settings.storePincode.slice(0, 12),
        validUntil,
        status: 'draft' as QuotationStatus,
        items: [lineItem],
        subtotal: budget,
        gstTotal: 0,
        discountTotal: 0,
        grandTotal: budget,
        note: `From Bulk Inquiry ${inquiry.inquiryNumber}${inquiry.note ? ` · ${inquiry.note}` : ''}`.slice(0, 300),
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (inquiry.companyName?.trim()) qtDoc.buyerCompanyName = inquiry.companyName.trim().slice(0, 120);
      batch.set(doc(db, 'quotations', quoteId), qtDoc);
      batch.update(doc(db, 'bulkInquiries', inquiry.id), {
        status: 'quoted' as BulkInquiryStatus,
        linkedQuotationNumber: quoteNumber,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `quotations/${quoteId}`);
      return false;
    }
  };

  const handleDeleteBulkInquiry = async (id: string): Promise<void> => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'bulkInquiries', id));
      setBulkInquiries((prev) => prev.filter((i) => i.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bulkInquiries/${id}`);
    }
  };

  const handleCreateBankRecon = async (payload: {
    dateStr: string;
    mode: ReconMode;
    referenceUtr: string;
    expectedAmount: number;
    settledAmount: number;
    note?: string;
  }): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    const id = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const expected = Number(payload.expectedAmount.toFixed(2));
    const settled = Number(payload.settledAmount.toFixed(2));
    const diff = Number((settled - expected).toFixed(2));
    const status: ReconStatus =
      settled === 0 ? 'pending' : Math.abs(diff) < 1 ? 'matched' : 'mismatch';
    try {
      const docData: Record<string, unknown> = {
        dateStr: payload.dateStr,
        mode: payload.mode,
        referenceUtr: payload.referenceUtr.trim().slice(0, 60),
        expectedAmount: expected,
        settledAmount: settled,
        difference: diff,
        status,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.note?.trim()) docData.note = payload.note.trim().slice(0, 240);
      await setDoc(doc(db, 'bankReconciliations', id), docData);
      await loadAdminDirectory();
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `bankReconciliations/${id}`);
      return false;
    }
  };

  const handleUpdateBankReconStatus = async (
    entry: BankReconciliationEntry,
    status: ReconStatus,
  ): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      await updateDoc(doc(db, 'bankReconciliations', entry.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setBankReconciliations((prev) =>
        prev.map((e) => (e.id === entry.id ? { ...e, status } : e)),
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bankReconciliations/${entry.id}`);
      return false;
    }
  };

  const handleDeleteBankRecon = async (id: string): Promise<void> => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'bankReconciliations', id));
      setBankReconciliations((prev) => prev.filter((e) => e.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bankReconciliations/${id}`);
    }
  };

  const handleCreateCrmFollowUp = async (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    outcome: CrmFollowUpOutcome;
    note: string;
    callDate: string;
    nextFollowUpDate?: string;
  }): Promise<boolean> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canOpenPosCrm &&
        !partnerAccess?.permissions?.canViewOrders)
    ) {
      return false;
    }
    const id = `cfu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const cleanName = payload.customerName.trim().slice(0, 100);
    const cleanPhone = payload.customerPhone.trim().slice(0, 24);
    const cleanNote = payload.note.trim().slice(0, 400);
    const docData: Record<string, unknown> = {
      customerName: cleanName,
      customerPhone: cleanPhone,
      outcome: payload.outcome,
      note: cleanNote,
      callDate: payload.callDate,
      status: 'open',
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.customerId) {
      docData.customerId = payload.customerId.slice(0, 128);
    }
    if (payload.nextFollowUpDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.nextFollowUpDate)) {
      docData.nextFollowUpDate = payload.nextFollowUpDate;
    }
    try {
      await setDoc(doc(db, 'crmFollowups', id), docData);
      const localEntry: CrmFollowUp = {
        id,
        ...(payload.customerId ? { customerId: payload.customerId.slice(0, 128) } : {}),
        customerName: cleanName,
        customerPhone: cleanPhone,
        outcome: payload.outcome,
        note: cleanNote,
        callDate: payload.callDate,
        ...(payload.nextFollowUpDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.nextFollowUpDate)
          ? { nextFollowUpDate: payload.nextFollowUpDate }
          : {}),
        status: 'open',
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setCrmFollowUps((prev) => [localEntry, ...prev]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `crmFollowups/${id}`);
      return false;
    }
  };

  const handleCreateWarrantyRecord = async (payload: {
    serialNumber: string;
    productName: string;
    orderNumber?: string;
    customerName: string;
    customerPhone: string;
    ownerUid?: string;
    purchaseDate: string;
    expiryDate: string;
  }): Promise<boolean> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canViewOrders &&
        !partnerAccess?.permissions?.canOpenPosCrm)
    ) {
      return false;
    }
    const id = `war_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const serialNumber = payload.serialNumber.trim().toUpperCase().slice(0, 64);
    const productName = payload.productName.trim().slice(0, 140);
    const customerName = payload.customerName.trim().slice(0, 100);
    const customerPhone = payload.customerPhone.trim().slice(0, 24);
    const docData: Record<string, unknown> = {
      serialNumber,
      productName,
      customerName,
      customerPhone,
      purchaseDate: payload.purchaseDate,
      expiryDate: payload.expiryDate,
      status: 'active',
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.orderNumber?.trim()) {
      docData.orderNumber = payload.orderNumber.trim().slice(0, 40);
    }
    if (payload.ownerUid?.trim()) {
      docData.ownerUid = payload.ownerUid.trim().slice(0, 128);
    }
    try {
      await setDoc(doc(db, 'warrantyRecords', id), docData);
      const localRec: WarrantyRecord = {
        id,
        serialNumber,
        productName,
        ...(payload.orderNumber?.trim() ? { orderNumber: payload.orderNumber.trim().slice(0, 40) } : {}),
        customerName,
        customerPhone,
        ...(payload.ownerUid?.trim() ? { ownerUid: payload.ownerUid.trim().slice(0, 128) } : {}),
        purchaseDate: payload.purchaseDate,
        expiryDate: payload.expiryDate,
        status: 'active',
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setWarrantyRecords((prev) => [localRec, ...prev]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `warrantyRecords/${id}`);
      return false;
    }
  };

  const handleUpdateWarrantyStatus = async (
    record: WarrantyRecord,
    status: WarrantyClaimStatus,
    claimNote?: string,
  ): Promise<void> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canViewOrders &&
        !partnerAccess?.permissions?.canOpenPosCrm)
    ) {
      return;
    }
    const cleanNote = claimNote !== undefined ? claimNote.trim().slice(0, 360) : record.claimNote;
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (cleanNote !== undefined && cleanNote !== '') {
      patch.claimNote = cleanNote;
    }
    try {
      await updateDoc(doc(db, 'warrantyRecords', record.id), patch);
      setWarrantyRecords((prev) =>
        prev.map((r) =>
          r.id === record.id
            ? {
                ...r,
                status,
                ...(cleanNote !== undefined && cleanNote !== '' ? { claimNote: cleanNote } : {}),
                updatedAt: new Date().toISOString(),
              }
            : r,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `warrantyRecords/${record.id}`);
    }
  };

  const handleRequestWarrantyClaim = async (
    record: WarrantyRecord,
    claimNote: string,
  ): Promise<boolean> => {
    if (!user || !claimNote.trim()) return false;
    const cleanNote = claimNote.trim().slice(0, 360);
    try {
      await updateDoc(doc(db, 'warrantyRecords', record.id), {
        status: 'claim_open',
        claimNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      setWarrantyRecords((prev) =>
        prev.map((r) =>
          r.id === record.id
            ? { ...r, status: 'claim_open', claimNote: cleanNote, updatedAt: new Date().toISOString() }
            : r,
        ),
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `warrantyRecords/${record.id}`);
      return false;
    }
  };

  const handleDeleteWarrantyRecord = async (id: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'warrantyRecords', id));
      setWarrantyRecords((prev) => prev.filter((r) => r.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `warrantyRecords/${id}`);
    }
  };

  const handleCreateGiftCard = async (payload: {
    code: string;
    initialAmount: number;
    recipientName?: string;
    recipientPhone?: string;
    occasion?: string;
    expiryDate?: string;
  }): Promise<boolean> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageCoupons'))) return false;
    const id = `gc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const code = payload.code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
    const initialAmount = Math.round(Math.max(1, Math.min(1000000, payload.initialAmount)) * 100) / 100;
    const docData: Record<string, unknown> = {
      code,
      initialAmount,
      balance: initialAmount,
      active: true,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.recipientName?.trim()) docData.recipientName = payload.recipientName.trim().slice(0, 100);
    if (payload.recipientPhone?.trim()) docData.recipientPhone = payload.recipientPhone.trim().slice(0, 24);
    if (payload.occasion?.trim()) docData.occasion = payload.occasion.trim().slice(0, 60);
    if (payload.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.expiryDate)) {
      docData.expiryDate = payload.expiryDate;
    }
    try {
      await setDoc(doc(db, 'giftCards', id), docData);
      const localCard: GiftCard = {
        id,
        code,
        initialAmount,
        balance: initialAmount,
        ...(payload.recipientName?.trim() ? { recipientName: payload.recipientName.trim().slice(0, 100) } : {}),
        ...(payload.recipientPhone?.trim() ? { recipientPhone: payload.recipientPhone.trim().slice(0, 24) } : {}),
        ...(payload.occasion?.trim() ? { occasion: payload.occasion.trim().slice(0, 60) } : {}),
        ...(payload.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.expiryDate)
          ? { expiryDate: payload.expiryDate }
          : {}),
        active: true,
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setGiftCards((prev) => [localCard, ...prev]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `giftCards/${id}`);
      return false;
    }
  };

  const handleToggleGiftCardActive = async (card: GiftCard): Promise<void> => {
    if (!user || (!isAdmin && !activePartnerHas('canManageCoupons'))) return;
    const nextActive = !card.active;
    try {
      await updateDoc(doc(db, 'giftCards', card.id), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      setGiftCards((prev) =>
        prev.map((g) => (g.id === card.id ? { ...g, active: nextActive, updatedAt: new Date().toISOString() } : g)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `giftCards/${card.id}`);
    }
  };

  const handleRedeemGiftCard = async (card: GiftCard, amountUsed: number): Promise<void> => {
    if (!user || amountUsed <= 0) return;
    const nextBalance = Math.max(0, Math.round((card.balance - amountUsed) * 100) / 100);
    try {
      await updateDoc(doc(db, 'giftCards', card.id), {
        balance: nextBalance,
        updatedAt: serverTimestamp(),
      });
      setGiftCards((prev) =>
        prev.map((g) =>
          g.id === card.id ? { ...g, balance: nextBalance, updatedAt: new Date().toISOString() } : g,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `giftCards/${card.id}`);
    }
  };

  const handleDeleteGiftCard = async (id: string): Promise<void> => {
    if (!isAdmin && !activePartnerHas('canManageCoupons')) return;
    try {
      await deleteDoc(doc(db, 'giftCards', id));
      setGiftCards((prev) => prev.filter((g) => g.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `giftCards/${id}`);
    }
  };

  const handleCreateShopTask = async (payload: {
    dateStr: string;
    shift: ShopTaskShift;
    title: string;
    assignedTo?: string;
    handoverNote?: string;
  }): Promise<boolean> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canSeeBusinessOs &&
        !partnerAccess?.permissions?.canOpenPosCrm &&
        !partnerAccess?.permissions?.canViewOrders)
    ) {
      return false;
    }
    const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const title = payload.title.trim().slice(0, 160);
    const docData: Record<string, unknown> = {
      dateStr: payload.dateStr,
      shift: payload.shift,
      title,
      completed: false,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.assignedTo?.trim()) docData.assignedTo = payload.assignedTo.trim().slice(0, 80);
    if (payload.handoverNote?.trim()) docData.handoverNote = payload.handoverNote.trim().slice(0, 300);
    try {
      await setDoc(doc(db, 'shopTasks', id), docData);
      const localTask: ShopTask = {
        id,
        dateStr: payload.dateStr,
        shift: payload.shift,
        title,
        ...(payload.assignedTo?.trim() ? { assignedTo: payload.assignedTo.trim().slice(0, 80) } : {}),
        completed: false,
        ...(payload.handoverNote?.trim() ? { handoverNote: payload.handoverNote.trim().slice(0, 300) } : {}),
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setShopTasks((prev) => [localTask, ...prev]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `shopTasks/${id}`);
      return false;
    }
  };

  const handleToggleShopTask = async (task: ShopTask): Promise<void> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canSeeBusinessOs &&
        !partnerAccess?.permissions?.canOpenPosCrm &&
        !partnerAccess?.permissions?.canViewOrders)
    ) {
      return;
    }
    const nextDone = !task.completed;
    try {
      await updateDoc(doc(db, 'shopTasks', task.id), {
        completed: nextDone,
        updatedAt: serverTimestamp(),
      });
      setShopTasks((prev) =>
        prev.map((t) =>
          t.id === task.id ? { ...t, completed: nextDone, updatedAt: new Date().toISOString() } : t,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `shopTasks/${task.id}`);
    }
  };

  const handleDeleteShopTask = async (id: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'shopTasks', id));
      setShopTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `shopTasks/${id}`);
    }
  };

  const handleCreateAmcContract = async (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    itemName: string;
    serialNumber?: string;
    startDate: string;
    renewalDate: string;
    visitsIncluded: number;
    fee: number;
    note?: string;
  }): Promise<boolean> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canViewOrders &&
        !partnerAccess?.permissions?.canOpenPosCrm &&
        !partnerAccess?.permissions?.canSeeBusinessOs)
    ) {
      return false;
    }
    const id = `amc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const customerName = payload.customerName.trim().slice(0, 100);
    const customerPhone = payload.customerPhone.trim().slice(0, 24);
    const itemName = payload.itemName.trim().slice(0, 140);
    const visitsIncluded = Math.max(0, Math.min(100, Math.floor(payload.visitsIncluded)));
    const fee = Math.round(Math.max(0, Math.min(10000000, payload.fee)) * 100) / 100;
    const docData: Record<string, unknown> = {
      customerName,
      customerPhone,
      itemName,
      startDate: payload.startDate,
      renewalDate: payload.renewalDate,
      visitsIncluded,
      visitsDone: 0,
      fee,
      status: 'active',
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.customerId?.trim()) docData.customerId = payload.customerId.trim().slice(0, 128);
    if (payload.serialNumber?.trim()) docData.serialNumber = payload.serialNumber.trim().slice(0, 64);
    if (payload.note?.trim()) docData.note = payload.note.trim().slice(0, 300);
    try {
      await setDoc(doc(db, 'amcContracts', id), docData);
      const localContract: AmcContract = {
        id,
        ...(payload.customerId?.trim() ? { customerId: payload.customerId.trim().slice(0, 128) } : {}),
        customerName,
        customerPhone,
        itemName,
        ...(payload.serialNumber?.trim() ? { serialNumber: payload.serialNumber.trim().slice(0, 64) } : {}),
        startDate: payload.startDate,
        renewalDate: payload.renewalDate,
        visitsIncluded,
        visitsDone: 0,
        fee,
        status: 'active',
        ...(payload.note?.trim() ? { note: payload.note.trim().slice(0, 300) } : {}),
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setAmcContracts((prev) => [localContract, ...prev]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `amcContracts/${id}`);
      return false;
    }
  };

  const handleUpdateAmcContract = async (
    contract: AmcContract,
    patch: { status?: AmcContractStatus; visitsDone?: number },
  ): Promise<void> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canViewOrders &&
        !partnerAccess?.permissions?.canOpenPosCrm &&
        !partnerAccess?.permissions?.canSeeBusinessOs)
    ) {
      return;
    }
    const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status) updatePayload.status = patch.status;
    if (typeof patch.visitsDone === 'number') {
      updatePayload.visitsDone = Math.max(0, Math.min(100, Math.floor(patch.visitsDone)));
    }
    try {
      await updateDoc(doc(db, 'amcContracts', contract.id), updatePayload);
      setAmcContracts((prev) =>
        prev.map((c) =>
          c.id === contract.id
            ? {
                ...c,
                ...(patch.status ? { status: patch.status } : {}),
                ...(typeof patch.visitsDone === 'number'
                  ? { visitsDone: Math.max(0, Math.min(100, Math.floor(patch.visitsDone))) }
                  : {}),
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `amcContracts/${contract.id}`);
    }
  };

  const handleDeleteAmcContract = async (id: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'amcContracts', id));
      setAmcContracts((prev) => prev.filter((c) => c.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `amcContracts/${id}`);
    }
  };

  const handleCreateStaffTarget = async (payload: {
    staffId?: string;
    staffName: string;
    monthStr: string;
    targetAmount: number;
    commissionPercent: number;
    manualAchieved?: number;
    note?: string;
  }): Promise<boolean> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canSeeBusinessOs &&
        !partnerAccess?.permissions?.canOpenPosCrm)
    ) {
      return false;
    }
    const id = `stg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const staffName = payload.staffName.trim().slice(0, 100);
    const targetAmount = Math.round(Math.max(1, Math.min(100000000, payload.targetAmount)) * 100) / 100;
    const commissionPercent = Math.round(Math.max(0, Math.min(50, payload.commissionPercent)) * 100) / 100;
    const docData: Record<string, unknown> = {
      staffName,
      monthStr: payload.monthStr,
      targetAmount,
      commissionPercent,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.staffId?.trim()) docData.staffId = payload.staffId.trim().slice(0, 128);
    if (typeof payload.manualAchieved === 'number') {
      docData.manualAchieved = Math.round(Math.max(0, Math.min(100000000, payload.manualAchieved)) * 100) / 100;
    }
    if (payload.note?.trim()) docData.note = payload.note.trim().slice(0, 240);
    try {
      await setDoc(doc(db, 'staffTargets', id), docData);
      const localTarget: StaffSalesTarget = {
        id,
        ...(payload.staffId?.trim() ? { staffId: payload.staffId.trim().slice(0, 128) } : {}),
        staffName,
        monthStr: payload.monthStr,
        targetAmount,
        commissionPercent,
        ...(typeof payload.manualAchieved === 'number'
          ? { manualAchieved: Math.round(Math.max(0, Math.min(100000000, payload.manualAchieved)) * 100) / 100 }
          : {}),
        ...(payload.note?.trim() ? { note: payload.note.trim().slice(0, 240) } : {}),
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setStaffTargets((prev) => [localTarget, ...prev]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `staffTargets/${id}`);
      return false;
    }
  };

  const handleUpdateStaffAchieved = async (
    target: StaffSalesTarget,
    manualAchieved: number,
  ): Promise<void> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canSeeBusinessOs &&
        !partnerAccess?.permissions?.canOpenPosCrm)
    ) {
      return;
    }
    const cleanVal = Math.round(Math.max(0, Math.min(100000000, manualAchieved)) * 100) / 100;
    try {
      await updateDoc(doc(db, 'staffTargets', target.id), {
        manualAchieved: cleanVal,
        updatedAt: serverTimestamp(),
      });
      setStaffTargets((prev) =>
        prev.map((t) =>
          t.id === target.id ? { ...t, manualAchieved: cleanVal, updatedAt: new Date().toISOString() } : t,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `staffTargets/${target.id}`);
    }
  };

  const handleDeleteStaffTarget = async (id: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'staffTargets', id));
      setStaffTargets((prev) => prev.filter((t) => t.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `staffTargets/${id}`);
    }
  };

  const handleCreatePettyCash = async (payload: {
    dateStr: string;
    direction: PettyCashDirection;
    category: string;
    amount: number;
    paidTo: string;
    reference?: string;
    note?: string;
  }): Promise<boolean> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canSeeBusinessOs &&
        !partnerAccess?.permissions?.canOpenPosCrm)
    ) {
      return false;
    }
    const id = `pcv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const category = payload.category.trim().slice(0, 40) || 'Misc';
    const paidTo = payload.paidTo.trim().slice(0, 100);
    const amount = Math.round(Math.max(0.01, Math.min(500000, payload.amount)) * 100) / 100;
    const docData: Record<string, unknown> = {
      dateStr: payload.dateStr,
      direction: payload.direction,
      category,
      amount,
      paidTo,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.reference?.trim()) docData.reference = payload.reference.trim().slice(0, 60);
    if (payload.note?.trim()) docData.note = payload.note.trim().slice(0, 240);
    try {
      await setDoc(doc(db, 'pettyCashVouchers', id), docData);
      const localVoucher: PettyCashVoucher = {
        id,
        dateStr: payload.dateStr,
        direction: payload.direction,
        category,
        amount,
        paidTo,
        ...(payload.reference?.trim() ? { reference: payload.reference.trim().slice(0, 60) } : {}),
        ...(payload.note?.trim() ? { note: payload.note.trim().slice(0, 240) } : {}),
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setPettyCashVouchers((prev) => [localVoucher, ...prev]);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `pettyCashVouchers/${id}`);
      return false;
    }
  };

  const handleDeletePettyCash = async (id: string): Promise<void> => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'pettyCashVouchers', id));
      setPettyCashVouchers((prev) => prev.filter((v) => v.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `pettyCashVouchers/${id}`);
    }
  };

  const handleToggleCrmFollowUpStatus = async (item: CrmFollowUp): Promise<void> => {
    if (
      !user ||
      (!isAdmin &&
        !partnerAccess?.permissions?.canOpenPosCrm &&
        !partnerAccess?.permissions?.canViewOrders)
    ) {
      return;
    }
    const nextStatus = item.status === 'open' ? 'done' : 'open';
    try {
      await updateDoc(doc(db, 'crmFollowups', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setCrmFollowUps((prev) =>
        prev.map((f) => (f.id === item.id ? { ...f, status: nextStatus } : f)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `crmFollowups/${item.id}`);
    }
  };

  const handleDeleteCrmFollowUp = async (id: string): Promise<void> => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'crmFollowups', id));
      setCrmFollowUps((prev) => prev.filter((f) => f.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `crmFollowups/${id}`);
    }
  };

  const sanitizeProductFields = (item: Omit<Product, 'createdAt' | 'updatedAt'>) => {
    const rawImg = (item.imageUrl || '').trim();
    const safeImg = rawImg.startsWith('data:')
      ? '/src/assets/images/product_smart_kettle_1797095573705.jpg'
      : rawImg.slice(0, 500);
    const cleanGallery = Array.isArray(item.galleryUrls)
      ? Array.from(
          new Set(
            item.galleryUrls
              .map((u) => String(u || '').trim())
              .filter((u) => u && !u.startsWith('data:'))
              .map((u) => u.slice(0, 500)),
          ),
        ).slice(0, 8)
      : [];
    const cleanVariants = Array.isArray(item.variants)
      ? item.variants
          .filter((v) => v && String(v.label || '').trim() && Number(v.price) > 0)
          .slice(0, 12)
          .map((v) => ({
            label: String(v.label).trim().slice(0, 40),
            price: Number(v.price) || 0,
            ...(v.mrp && Number(v.mrp) > 0 ? { mrp: Number(v.mrp) } : {}),
            ...(v.stock !== undefined && Number.isFinite(Number(v.stock))
              ? { stock: Math.max(0, Number(v.stock)) }
              : {}),
            ...(v.skuSuffix ? { skuSuffix: String(v.skuSuffix).trim().slice(0, 16) } : {}),
          }))
      : [];
    const cleanSlabs = Array.isArray(item.wholesaleSlabs)
      ? item.wholesaleSlabs
          .filter((s) => s && Number(s.minQty) >= 2 && Number(s.price) > 0)
          .sort((a, b) => Number(a.minQty) - Number(b.minQty))
          .slice(0, 8)
          .map((s) => ({
            minQty: Math.round(Number(s.minQty)),
            price: Number(s.price),
          }))
      : [];
    return {
      sku: (item.sku || 'SKU-ITEM').trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40),
      esinCode: (item.esinCode || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
      name: (item.name || 'Product').trim().slice(0, 140),
      category: (item.category || 'General').trim().slice(0, 60),
      description: (item.description || '').trim().slice(0, 1000),
      price: Number(item.price) || 0,
      mrp: Number(item.mrp) || Number(item.price) || 0,
      gstRate: Number(item.gstRate) || 0,
      hsnCode: (item.hsnCode || '999999').trim().slice(0, 20),
      stock: Math.max(0, Number(item.stock) || 0),
      unit: (item.unit || 'Piece').trim().slice(0, 30),
      imageUrl: safeImg,
      ...(cleanGallery.length > 0 ? { galleryUrls: cleanGallery } : {}),
      sourceUrl: (item.sourceUrl || '').trim().slice(0, 500),
      isPublished: Boolean(item.isPublished),
      merchantId: (item.merchantId || '').trim().slice(0, 128),
      merchantName: (item.merchantName || '').trim().slice(0, 120),
      ...(cleanVariants.length > 0 ? { variants: cleanVariants } : {}),
      ...(cleanSlabs.length > 0 ? { wholesaleSlabs: cleanSlabs } : {}),
      ...(item.batchNo && item.batchNo.trim()
        ? { batchNo: item.batchNo.trim().slice(0, 40) }
        : {}),
      ...(item.expiryDate && item.expiryDate.trim()
        ? { expiryDate: item.expiryDate.trim().slice(0, 10) }
        : {}),
      ...(typeof item.shopStock === 'number' && Number.isFinite(item.shopStock)
        ? { shopStock: Math.max(0, Math.round(item.shopStock)) }
        : {}),
      ...(typeof item.godownStock === 'number' && Number.isFinite(item.godownStock)
        ? { godownStock: Math.max(0, Math.round(item.godownStock)) }
        : {}),
      ...(typeof item.warrantyMonths === 'number' && Number.isFinite(item.warrantyMonths)
        ? { warrantyMonths: Math.max(0, Math.round(item.warrantyMonths)) }
        : {}),
    };
  };

  const handleSaveProduct = async (product: Omit<Product, 'createdAt' | 'updatedAt'>) => {
    if (!isAdmin && !activePartnerHas('canManageProducts')) return;
    const id = sanitizeId(product.id || `prod_${product.sku.toLowerCase()}`);
    const payload = sanitizeProductFields(product);
    const exists = cloudProducts.some((p) => p.id === id);
    try {
      if (exists) {
        await updateDoc(doc(db, 'products', id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'products', id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
    }
  };

  const handleBulkUpsertProducts = async (items: Omit<Product, 'createdAt' | 'updatedAt'>[]) => {
    if (!isAdmin && !activePartnerHas('canManageProducts')) return;
    try {
      const batch = writeBatch(db);
      items.slice(0, 40).forEach((item) => {
        const id = sanitizeId(item.id || `prod_${item.sku.toLowerCase()}`);
        const payload = sanitizeProductFields(item);
        const exists = cloudProducts.some((p) => p.id === id);
        const ref = doc(db, 'products', id);
        if (exists) {
          batch.update(ref, { ...payload, updatedAt: serverTimestamp() });
        } else {
          batch.set(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      });
      await batch.commit();
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products_bulk_excel');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'products', productId));
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleAddCoupon = async (coupon: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!isAdmin && !activePartnerHas('canManageCoupons')) return;
    const id = sanitizeId(`cpn_${coupon.code.toLowerCase()}`);
    try {
      const cleanPayload = stripUndefinedFields(coupon);
      await setDoc(doc(db, 'coupons', id), {
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `coupons/${id}`);
    }
  };

  const handleUpdateCoupon = async (
    couponId: string,
    patch: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!isAdmin && !activePartnerHas('canManageCoupons')) return;
    try {
      const cleanPayload = stripUndefinedFields(patch);
      await updateDoc(doc(db, 'coupons', couponId), {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `coupons/${couponId}`);
    }
  };

  const handleToggleCoupon = async (coupon: Coupon) => {
    if (!isAdmin && !activePartnerHas('canManageCoupons')) return;
    try {
      await updateDoc(doc(db, 'coupons', coupon.id), {
        isActive: !coupon.isActive,
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `coupons/${coupon.id}`);
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'coupons', couponId));
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `coupons/${couponId}`);
    }
  };

  const canPartnerManageTargetService = (targetMerchantId?: string) => {
    if (isAdmin) return true;
    if (!activePartnerHas('canManageServices')) return false;
    if (partnerAccess?.role === 'staff') return true;
    const ownerId = (targetMerchantId || '').trim();
    return ownerId === '' || ownerId === (partnerAccess?.id || '');
  };

  const sanitizeServicePayload = (
    srv: Omit<ServiceOffering, 'id' | 'createdAt' | 'updatedAt'>,
    forceMerchantOnCreate = false,
  ) => {
    const cleanName = String(srv.name || '').trim().slice(0, 120);
    const cleanCat = String(srv.category || 'Service').trim().slice(0, 60) || 'Service';
    const cleanDesc = String(srv.description || '').trim().slice(0, 600);
    const cleanPrice = Math.max(0, Math.min(10000000, Number(srv.price) || 0));
    const cleanGst = Math.max(0, Math.min(100, Number(srv.gstRate) || 0));
    const cleanMins = Math.max(5, Math.min(1440, Math.round(Number(srv.durationMins) || 60)));
    let mId = String(srv.merchantId || '').trim().slice(0, 128);
    let mName = String(srv.merchantName || '').trim().slice(0, 120);
    if (forceMerchantOnCreate && !isAdmin && partnerAccess?.role !== 'staff' && partnerAccess?.id) {
      mId = partnerAccess.id.slice(0, 128);
      mName = (partnerAccess.businessName || '').slice(0, 120);
    }
    const cleanImageUrl = sanitizeServiceImageUrl(srv.imageUrl);
    const cleanImageKeyword = String(srv.imageKeyword || '').trim().slice(0, 100);
    const cleanServiceUpiId = String(srv.serviceUpiId || '').trim().slice(0, 80);

    return {
      name: cleanName,
      category: cleanCat,
      description: cleanDesc,
      price: cleanPrice,
      gstRate: cleanGst,
      durationMins: cleanMins,
      isActive: Boolean(srv.isActive),
      merchantId: mId,
      merchantName: mName,
      imageUrl: cleanImageUrl,
      imageKeyword: cleanImageKeyword,
      visitChargeEnabled: Boolean(srv.visitChargeEnabled),
      visitBaseFee: Math.max(0, Math.min(100000, Number(srv.visitBaseFee) || 0)),
      visitPerKmRate: Math.max(0, Math.min(10000, Number(srv.visitPerKmRate) || 0)),
      visitFreeKm: Math.max(0, Math.min(500, Number(srv.visitFreeKm) || 0)),
      timeChargeEnabled: Boolean(srv.timeChargeEnabled),
      timeRatePerHour: Math.max(0, Math.min(100000, Number(srv.timeRatePerHour) || 0)),
      dayChargeEnabled: Boolean(srv.dayChargeEnabled),
      dayRate: Math.max(0, Math.min(500000, Number(srv.dayRate) || 0)),
      allowUpfrontVisitPay: srv.allowUpfrontVisitPay !== false,
      allowUpiPayment: srv.allowUpiPayment !== false,
      allowCodPayment: srv.allowCodPayment !== false,
      serviceUpiId: cleanServiceUpiId,
      areaRestrictionEnabled: Boolean(srv.areaRestrictionEnabled),
      areaMode: normalizeServiceAreaMode(srv.areaMode),
      areaRules: sanitizeServiceAreaRules(srv.areaRules),
    };
  };

  const handleAddService = async (srv: Omit<ServiceOffering, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!isAdmin && !activePartnerHas('canManageServices')) {
      throw new Error('Permission denied: cannot manage services');
    }
    const id = sanitizeId(`srv_${Date.now()}`);
    const payload = sanitizeServicePayload(srv, true);
    if (!canPartnerManageTargetService(payload.merchantId)) {
      throw new Error('Permission denied: cannot create service for another merchant');
    }
    try {
      await setDoc(doc(db, 'services', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCloudServices((prev) => [{ id, ...payload }, ...prev.filter((s) => s.id !== id)]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `services/${id}`);
    }
  };

  const handleSaveService = async (srv: Omit<ServiceOffering, 'createdAt' | 'updatedAt'>) => {
    if (!isAdmin && !activePartnerHas('canManageServices')) {
      throw new Error('Permission denied: cannot manage services');
    }
    const { id, ...rest } = srv;
    const existing = cloudServices.find((s) => s.id === id);
    if (existing && !canPartnerManageTargetService(existing.merchantId)) {
      throw new Error('Permission denied: cannot edit another merchant service');
    }
    const payload = sanitizeServicePayload(rest, !existing);
    if (!canPartnerManageTargetService(payload.merchantId)) {
      throw new Error('Permission denied: cannot assign service to another merchant');
    }
    try {
      if (existing) {
        await updateDoc(doc(db, 'services', id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'services', id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setCloudServices((prev) => {
        const idx = prev.findIndex((s) => s.id === id);
        if (idx >= 0) {
          return prev.map((s) => (s.id === id ? { ...s, ...payload } : s));
        }
        return [{ id, ...payload }, ...prev];
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `services/${id}`);
    }
  };

  const handleDeleteService = async (serviceId: string) => {
    if (!isAdmin && !activePartnerHas('canManageServices')) {
      throw new Error('Permission denied: cannot delete services');
    }
    const existing = cloudServices.find((s) => s.id === serviceId);
    if (existing && !canPartnerManageTargetService(existing.merchantId)) {
      throw new Error('Permission denied: cannot delete another merchant service');
    }
    try {
      await deleteDoc(doc(db, 'services', serviceId));
      setCloudServices((prev) => prev.filter((s) => s.id !== serviceId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `services/${serviceId}`);
    }
  };

  const handleSaveMerchant = async (merchant: Omit<Merchant, 'createdAt' | 'updatedAt'>) => {
    if (!isAdmin) return;
    const { id, ...rest } = merchant;
    const cleanEmail = (rest.email || '').trim().toLowerCase().slice(0, 120);
    const cleanRole = rest.role === 'staff' ? ('staff' as const) : ('merchant' as const);
    const normalizedRest = {
      ...rest,
      role: cleanRole,
      email: cleanEmail,
    };
    const existing = merchants.find((m) => m.id === id);
    try {
      if (existing) {
        await updateDoc(doc(db, 'merchants', id), {
          ...normalizedRest,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'merchants', id), {
          ...normalizedRest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const oldEmail = (existing?.email || '').trim().toLowerCase();
      if (oldEmail && oldEmail !== cleanEmail) {
        await deleteDoc(doc(db, 'partnerAccess', emailToPartnerKey(oldEmail))).catch(() => {});
      }

      if (cleanEmail) {
        await setDoc(doc(db, 'partnerAccess', emailToPartnerKey(cleanEmail)), {
          merchantId: id,
          email: cleanEmail,
          role: cleanRole,
          businessName: normalizedRest.businessName.slice(0, 120),
          ownerName: normalizedRest.ownerName.slice(0, 100),
          status: normalizedRest.status,
          accessEnabled: Boolean(normalizedRest.accessEnabled),
          permissions: normalizedRest.permissions,
          updatedAt: serverTimestamp(),
        });
      }

      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `merchants/${id}`);
    }
  };

  const handleDeleteMerchant = async (merchantId: string) => {
    if (!isAdmin) return;
    try {
      const existing = merchants.find((m) => m.id === merchantId);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'merchants', merchantId));
      if (existing?.email?.trim()) {
        batch.delete(doc(db, 'partnerAccess', emailToPartnerKey(existing.email)));
      }
      cloudProducts
        .filter((p) => p.merchantId === merchantId)
        .forEach((p) => {
          batch.update(doc(db, 'products', p.id), {
            merchantId: '',
            merchantName: '',
            updatedAt: serverTimestamp(),
          });
        });
      cloudServices
        .filter((s) => s.merchantId === merchantId)
        .forEach((s) => {
          batch.update(doc(db, 'services', s.id), {
            merchantId: '',
            merchantName: '',
            updatedAt: serverTimestamp(),
          });
        });
      await batch.commit();
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `merchants/${merchantId}`);
    }
  };

  const handleUpdateBooking = async (
    booking: ServiceBooking,
    status: ServiceBooking['status'],
    assignedTech?: string,
    extra?: {
      paymentStatus?: ServiceBooking['paymentStatus'];
      paidUpfrontAmount?: number;
      balanceDue?: number;
      assignedTechPhone?: string;
      serviceOtp?: string;
      serviceOtpVerified?: boolean;
      startedAtIso?: string;
      completedAtIso?: string;
      beforePhotoUrl?: string;
      afterPhotoUrl?: string;
    },
  ) => {
    try {
      const updatePayload: Record<string, unknown> = {
        status,
        assignedTech: assignedTech !== undefined ? assignedTech : booking.assignedTech || '',
        updatedAt: serverTimestamp(),
      };
      if (extra?.paymentStatus) {
        updatePayload.paymentStatus = extra.paymentStatus;
      }
      if (typeof extra?.paidUpfrontAmount === 'number') {
        updatePayload.paidUpfrontAmount = Math.max(0, Math.min(10000000, Math.round(extra.paidUpfrontAmount)));
      }
      if (typeof extra?.balanceDue === 'number') {
        updatePayload.balanceDue = Math.max(0, Math.min(10000000, Math.round(extra.balanceDue)));
      }
      if (typeof extra?.assignedTechPhone === 'string') {
        updatePayload.assignedTechPhone = extra.assignedTechPhone.trim().slice(0, 20);
      }
      if (typeof extra?.serviceOtp === 'string' && /^[0-9]{4}$/.test(extra.serviceOtp)) {
        updatePayload.serviceOtp = extra.serviceOtp;
      }
      if (typeof extra?.serviceOtpVerified === 'boolean') {
        updatePayload.serviceOtpVerified = extra.serviceOtpVerified;
      }
      if (typeof extra?.startedAtIso === 'string') {
        updatePayload.startedAtIso = extra.startedAtIso.slice(0, 40);
      }
      if (typeof extra?.completedAtIso === 'string') {
        updatePayload.completedAtIso = extra.completedAtIso.slice(0, 40);
      }
      if (typeof extra?.beforePhotoUrl === 'string') {
        updatePayload.beforePhotoUrl =
          extra.beforePhotoUrl === '' || isSafePodPhotoDataUrl(extra.beforePhotoUrl)
            ? extra.beforePhotoUrl
            : '';
      }
      if (typeof extra?.afterPhotoUrl === 'string') {
        updatePayload.afterPhotoUrl =
          extra.afterPhotoUrl === '' || isSafePodPhotoDataUrl(extra.afterPhotoUrl)
            ? extra.afterPhotoUrl
            : '';
      }
      await updateDoc(doc(db, 'serviceBookings', booking.id), updatePayload);
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `serviceBookings/${booking.id}`);
    }
  };

  const handleMarkCartReminded = async (cartItem: AbandonedCart) => {
    if (!isAdmin && !activePartnerHas('canOpenPosCrm')) return;
    try {
      await updateDoc(doc(db, 'abandonedCarts', cartItem.id), {
        status: 'reminded',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `abandonedCarts/${cartItem.id}`);
    }
  };

  const handleMarkCartRecovered = async (cartItem: AbandonedCart) => {
    if (!isAdmin && !activePartnerHas('canOpenPosCrm')) return;
    try {
      await updateDoc(doc(db, 'abandonedCarts', cartItem.id), {
        status: 'recovered',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `abandonedCarts/${cartItem.id}`);
    }
  };

  const handleAddDeliveryBoy = async (payload: {
    name: string;
    phone: string;
    vehicleNo: string;
    zone: string;
  }) => {
    if (!isAdmin) return;
    const id = sanitizeId(`boy_${Date.now()}`);
    try {
      await setDoc(doc(db, 'deliveryBoys', id), {
        name: payload.name.slice(0, 100),
        phone: payload.phone.slice(0, 20),
        vehicleNo: payload.vehicleNo.slice(0, 30),
        zone: payload.zone.slice(0, 80),
        status: 'available',
        userUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `deliveryBoys/${id}`);
    }
  };

  const handleUpdateBoyStatus = async (boy: DeliveryBoy, status: DeliveryBoy['status']) => {
    try {
      await updateDoc(doc(db, 'deliveryBoys', boy.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await loadAdminDirectory();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `deliveryBoys/${boy.id}`);
    }
  };

  const handleTestOrderAlert = () => {
    if (!soundMuted) playOrderAlertSound(settings.orderSoundConfig);
    setLiveAlert({
      id: `demo_${Date.now()}`,
      orderNumber: generateOrderNumber(),
      customerName: 'Aarav Mehta (टेस्ट वेबसाइट ऑर्डर)',
      customerPhone: '9876543210',
      address: 'Shop 12, Main Market, New Delhi',
      pincode: '110020',
      paymentMethod: 'cod',
      grandTotal: 3490,
      channel: 'website',
      isDemo: true,
      items: [
        {
          productId: 'demo_1',
          sku: 'DEMO-001',
          name: 'Sample Store Product',
          hsnCode: '0000',
          qty: 2,
          price: 1745,
          gstRate: 18,
          lineTotal: 3490,
        },
      ],
    });
  };

  const handleTestServiceBookingAlert = () => {
    if (!soundMuted) playOrderAlertSound(settings.orderSoundConfig);
    const demoId = `demo_bk_${Date.now()}`;
    const demoBooking: ServiceBooking = {
      id: demoId,
      serviceId: 'demo_srv',
      serviceName: 'AC Foam Deep Cleaning (टेस्ट बुकिंग)',
      customerId: user?.uid || 'demo_user',
      customerName: 'Vikram Sharma',
      customerPhone: '9876543210',
      address: 'Flat 204, Green Park Residency, Main Road',
      city: settings.storeCity || 'New Delhi',
      state: settings.storeState || 'Delhi',
      pincode: settings.storePincode || '110020',
      preferredDate: new Date().toISOString().slice(0, 10),
      timeSlot: '11:00 AM - 1:00 PM',
      price: 1299,
      visitCharge: 199,
      paidUpfrontAmount: 199,
      balanceDue: 1100,
      paymentOption: 'upi_visit_first',
      paymentStatus: 'pending',
      upiUtr: '435891234567',
      distanceKm: 4.2,
      status: 'booked',
      customerNote: 'Please bring ladder and foam jet kit.',
    };
    setDemoServiceBooking(demoBooking);
    setActiveServicePopupId(demoId);
    setServicePopupMinimized(false);
    setServiceAlertDeliveryHint(
      'यह टेस्ट सर्विस बुकिंग अलर्ट है — असली बुकिंग आने पर रिंगटोन और मोबाइल SMS अलर्ट अपने आप चलेंगे।',
    );
  };

  const popupServiceBookings = useMemo(() => {
    if (demoServiceBooking) return [demoServiceBooking];
    if (!canManageAllBookings) return [];
    const booked = bookings.filter((b) => b.status === 'booked');
    const assignedTracked = bookings.filter(
      (b) =>
        b.status === 'assigned' &&
        activeAssignedPopupIds.includes(b.id) &&
        !hiddenAssignedBookingIds.includes(b.id),
    );
    return [...booked, ...assignedTracked];
  }, [
    demoServiceBooking,
    canManageAllBookings,
    bookings,
    activeAssignedPopupIds,
    hiddenAssignedBookingIds,
  ]);

  const handleAcceptServiceBookingFromPopup = async (
    booking: ServiceBooking,
    assignedTech?: string,
  ) => {
    stopOrderAlertPlayback();
    if (demoServiceBooking && booking.id === demoServiceBooking.id) {
      setDemoServiceBooking({
        ...demoServiceBooking,
        status: 'assigned',
        assignedTech: assignedTech || '',
      });
      setServicePopupMinimized(true);
      setServiceAlertDeliveryHint('टेस्ट बुकिंग एक्सेप्ट हो गई — काम फाइनल करने के लिए "Mark Completed" दबाएं।');
      return;
    }
    await handleUpdateBooking(booking, 'assigned', assignedTech || booking.assignedTech || '');
    setActiveAssignedPopupIds((prev) => (prev.includes(booking.id) ? prev : [...prev, booking.id]));
    setHiddenAssignedBookingIds((prev) => prev.filter((id) => id !== booking.id));
    setServicePopupMinimized(true);
    setServiceAlertDeliveryHint('');
  };

  const handleCompleteServiceBookingFromPopup = async (
    booking: ServiceBooking,
    assignedTech?: string,
  ) => {
    stopOrderAlertPlayback();
    if (demoServiceBooking && booking.id === demoServiceBooking.id) {
      setDemoServiceBooking(null);
      setServiceAlertDeliveryHint('');
      return;
    }
    await handleUpdateBooking(booking, 'completed', assignedTech || booking.assignedTech || '');
    setActiveAssignedPopupIds((prev) => prev.filter((id) => id !== booking.id));
    setHiddenAssignedBookingIds((prev) => prev.filter((id) => id !== booking.id));
    setServiceAlertDeliveryHint('');
  };

  const handleCancelServiceBookingFromPopup = async (
    booking: ServiceBooking,
    _reason: string,
  ) => {
    stopOrderAlertPlayback();
    if (demoServiceBooking && booking.id === demoServiceBooking.id) {
      setDemoServiceBooking(null);
      setServiceAlertDeliveryHint('');
      return;
    }
    await handleUpdateBooking(booking, 'cancelled', booking.assignedTech || '');
    setActiveAssignedPopupIds((prev) => prev.filter((id) => id !== booking.id));
    setHiddenAssignedBookingIds((prev) => prev.filter((id) => id !== booking.id));
    setServiceAlertDeliveryHint('');
  };

  const handleAcceptIncomingOrder = async (alert: IncomingAlertDetails) => {
    stopOrderAlertPlayback();
    if (!alert.isDemo) {
      const target = orders.find((o) => o.id === alert.id);
      if (target) {
        await handleUpdateOrder(target, { status: 'confirmed' });
      }
    }
    setAlertDeliveryHint('');
    setLiveAlert(null);
  };

  const handleAutoAcceptIncomingOrder = async (alert: IncomingAlertDetails) => {
    stopOrderAlertPlayback();
    const alertCfg = orderAutoAlertConfigRef.current;
    if (!alert.isDemo) {
      const target = orders.find((o) => o.id === alert.id);
      if (target && target.status === 'pending') {
        const autoNote = 'टाइम खत्म होने के बाद ऑटो-स्वीकार हुआ';
        const mergedNote = target.deliveryNote
          ? `${target.deliveryNote} · ${autoNote}`.slice(0, 240)
          : autoNote;
        await handleUpdateOrder(target, {
          status: 'confirmed',
          deliveryNote: mergedNote,
        });
      }
      const hasActiveRecipient = alertCfg.recipients.some(
        (r) =>
          r.enabled &&
          ((r.channel === 'email' && alertCfg.emailAlertsEnabled) ||
            (r.channel === 'sms' && alertCfg.smsAlertsEnabled)),
      );
      if (alertCfg.sendOnAutoAccept && hasActiveRecipient) {
        const authToken = await auth.currentUser?.getIdToken().catch(() => undefined);
        void dispatchOrderAlertNotifications({
          config: alertCfg,
          authToken,
          order: {
            orderNumber: alert.orderNumber,
            customerName: alert.customerName,
            customerPhone: alert.customerPhone,
            address: alert.address,
            pincode: alert.pincode,
            paymentMethod: alert.paymentMethod,
            grandTotal: alert.grandTotal,
            items: alert.items,
            storeName: storeNameRef.current,
            trigger: 'auto_accepted',
          },
        });
      }
    }
    setAlertDeliveryHint('');
    setLiveAlert(null);
  };

  const handleRejectIncomingOrder = async (alert: IncomingAlertDetails, reason: string) => {
    stopOrderAlertPlayback();
    if (!alert.isDemo) {
      const target = orders.find((o) => o.id === alert.id);
      if (target) {
        await handleUpdateOrder(target, {
          status: 'cancelled',
          returnNote: reason.slice(0, 300),
        });
      }
    }
    setLiveAlert(null);
  };

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthNotice('');
    try {
      await signInWithGoogle();
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('Sign-in popup was closed before completing. Click Sign in with Google to try again.');
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice('Your browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else if (code === 'auth/network-request-failed') {
        setAuthNotice('Network error while contacting Google Sign-In. Please check your internet connection and try again.');
      } else {
        setAuthNotice('Could not complete Google Sign-In right now. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const effectiveDeliveryBoys = useMemo(
    () => (deliveryBoys.length > 0 ? deliveryBoys : STARTER_DELIVERY_BOYS.map((b) => ({ ...b }))),
    [deliveryBoys],
  );

  return (
    <>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Full-Screen Ringing Incoming Order Modal with Accept, Reject & Auto-Accept Timer */}
      <IncomingOrderModal
        alert={liveAlert}
        playback={orderSoundPlayback}
        autoAcceptEnabled={activeOrderAutoAlertConfig.autoAcceptEnabled}
        autoAcceptSeconds={activeOrderAutoAlertConfig.autoAcceptSeconds}
        alertDeliveryHint={alertDeliveryHint}
        onAccept={handleAcceptIncomingOrder}
        onAutoAccept={handleAutoAcceptIncomingOrder}
        onReject={handleRejectIncomingOrder}
        onStopSound={() => stopOrderAlertPlayback()}
        onOpenOrders={() => {
          stopOrderAlertPlayback();
          setAlertDeliveryHint('');
          setLiveAlert(null);
          navigateTo({ viewMode: 'admin', adminTab: 'orders' });
        }}
        onDismiss={() => {
          stopOrderAlertPlayback();
          setAlertDeliveryHint('');
          setLiveAlert(null);
        }}
      />

      {/* Persistent Minimizable Service Booking Alert Popup (Ringtone + Owner SMS/WhatsApp) */}
      <IncomingServiceBookingPopup
        bookings={popupServiceBookings}
        deliveryBoys={deliveryBoys}
        storeName={settings.storeName}
        ownerPhone={settings.whatsappNumber}
        playback={orderSoundPlayback}
        minimized={servicePopupMinimized}
        activeBookingId={activeServicePopupId}
        alertDeliveryHint={serviceAlertDeliveryHint}
        isDemo={Boolean(demoServiceBooking)}
        onMinimizedChange={setServicePopupMinimized}
        onSelectBookingId={setActiveServicePopupId}
        onAcceptBooking={handleAcceptServiceBookingFromPopup}
        onCompleteBooking={handleCompleteServiceBookingFromPopup}
        onCancelBooking={handleCancelServiceBookingFromPopup}
        onStopSound={() => stopOrderAlertPlayback()}
        onReplaySound={() => {
          if (!soundMuted) playOrderAlertSound(settings.orderSoundConfig);
        }}
        onOpenServicesTab={() => {
          navigateTo({ viewMode: 'admin', adminTab: 'services' });
        }}
        onHideAssignedBooking={(bookingId) => {
          setHiddenAssignedBookingIds((prev) =>
            prev.includes(bookingId) ? prev : [...prev, bookingId],
          );
          setActiveAssignedPopupIds((prev) => prev.filter((id) => id !== bookingId));
        }}
        onDismissDemo={() => {
          stopOrderAlertPlayback();
          setDemoServiceBooking(null);
          setServiceAlertDeliveryHint('');
        }}
      />

      {viewMode === 'delivery' ? (
        <div className="min-h-screen bg-[#F9F9F8] text-stone-900 flex flex-col">
          <header className="sticky top-0 z-30 bg-emerald-950 text-white border-b border-emerald-900">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-800 flex items-center justify-center shrink-0">
                  <Bike className="w-4 h-4 text-emerald-100" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-bold leading-tight truncate">
                    {settings.storeName} · Delivery Boy App
                  </p>
                  <p className="text-[11px] text-emerald-200 truncate">
                    Mobile, Tablet &amp; Desktop Rider Console
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <PWAInstallButton
                  onOpenDownloadCenter={() => setDeliveryInstallModalOpen(true)}
                  label="Install Rider App"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white text-emerald-950 rounded-lg hover:bg-emerald-50 whitespace-nowrap"
                />
                <button
                  type="button"
                  onClick={() => navigateTo({ viewMode: 'storefront' })}
                  className="px-3 py-1.5 text-xs font-medium bg-emerald-900 text-emerald-100 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                >
                  Storefront
                </button>
                {canSeeBusinessOs && (
                  <button
                    type="button"
                    onClick={() => navigateTo({ viewMode: 'admin', adminTab: 'delivery' })}
                    className="hidden sm:inline-flex px-3 py-1.5 text-xs font-medium border border-emerald-700 text-white rounded-lg hover:bg-emerald-900 whitespace-nowrap"
                  >
                    Business OS
                  </button>
                )}
                {user ? (
                  <button
                    type="button"
                    onClick={() => signOutUser()}
                    title="Sign Out"
                    className="p-2 text-emerald-200 hover:text-white rounded-lg hover:bg-emerald-900"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleSignIn}
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-400 text-stone-950 rounded-lg hover:bg-amber-300 whitespace-nowrap"
                  >
                    {signingIn ? 'Signing in...' : 'Rider Sign In'}
                  </button>
                )}
              </div>
            </div>
          </header>

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
            {!user && (
              <div className="bg-white border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
                <div>
                  <p className="font-semibold text-stone-900">
                    Sign in as Delivery Partner or Admin to sync live orders
                  </p>
                  <p className="text-stone-600 mt-0.5">
                    You can still install or share this Rider App on Mobile, Tablet, or Desktop right away.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleSignIn}
                  className="px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950"
                >
                  {signingIn ? 'Signing in...' : 'Sign in with Google'}
                </button>
              </div>
            )}

            <Suspense fallback={<PageLoadingFallback label="Loading Delivery App…" />}>
            <DeliveryBoyApp
              deliveryBoys={effectiveDeliveryBoys}
              orders={orders}
              isAdmin={isAdmin || activePartnerHas('canViewOrders')}
              storeName={settings.storeName}
              merchantWhatsapp={settings.whatsappNumber}
              storeHubAddress={[
                settings.storeAddress,
                settings.storeCity,
                settings.storeState,
                settings.storePincode,
                'India',
              ]
                .filter(Boolean)
                .join(', ')}
              activeCouriers={privateSettings.activeCouriers}
              defaultCustomerName={user?.displayName || ''}
              gpsMarkerIcon={settings.deliveryGpsMarkerIcon}
              onChangeGpsMarkerIcon={handleUpdateGpsMarkerIcon}
              onAddDeliveryBoy={handleAddDeliveryBoy}
              onUpdateBoyStatus={handleUpdateBoyStatus}
              onProgressOrderDelivery={async (order, nextStatus, collectCod, note) => {
                await handleUpdateOrder(order, {
                  status: nextStatus,
                  paymentStatus: collectCod ? 'paid' : order.paymentStatus,
                  amountPaid: collectCod ? order.grandTotal : order.amountPaid,
                  balanceDue: collectCod ? 0 : order.balanceDue,
                  deliveryNote: note || order.deliveryNote || '',
                });
              }}
              onSaveDeliveryFeedback={async (order, rating, feedback) => {
                await handleUpdateOrder(order, {
                  customerRating: Math.min(5, Math.max(1, Math.round(rating))),
                  customerFeedback: feedback.trim().slice(0, 300),
                });
              }}
              onSyncRiderLiveLocation={handleSyncRiderLiveLocation}
              onTriggerRiderArrival={handleTriggerRiderArrival}
              onTriggerGeofenceAlert={handleTriggerGeofenceAlert}
              onSavePodSignature={async (order, podPayload) => {
                await handleUpdateOrder(order, podPayload);
              }}
              onCreateExternalDeliveryOrder={handleCreateExternalDeliveryOrder}
              riderOrderAcceptConfig={settings.riderOrderAcceptConfig}
              orderSoundConfig={settings.orderSoundConfig}
              orderAutoAlertConfig={settings.orderAutoAlertConfig}
              onAcceptOrderBroadcast={handleAcceptOrderBroadcast}
              onRejectOrderBroadcast={handleRejectOrderBroadcast}
              serviceBookings={bookings}
              canManageServices={canManageAllBookings}
              storeLat={settings.storeLat}
              storeLng={settings.storeLng}
              onUpdateServiceBooking={handleUpdateBooking}
            />
            </Suspense>
          </main>

          {deliveryInstallModalOpen && (
            <Suspense fallback={null}>
            <DeliveryAppDownloadModal
              storeName={settings.storeName}
              storeHubAddress={[
                settings.storeAddress,
                settings.storeCity,
                settings.storeState,
                settings.storePincode,
                'India',
              ]
                .filter(Boolean)
                .join(', ')}
              orders={orders}
              deliveryBoys={effectiveDeliveryBoys}
              onClose={() => setDeliveryInstallModalOpen(false)}
            />
            </Suspense>
          )}
        </div>
      ) : viewMode === 'storefront' ? (
        <StorefrontView
          user={user}
          isAdmin={isAdmin}
          partnerAccess={hasPartnerAccess ? partnerAccess : null}
          canSeeBusinessOs={canSeeBusinessOs}
          canOpenPosCrm={canOpenPosCrm}
          canDeliverAnyWebsite={canDeliverAnyWebsite}
          settings={settings}
          products={products}
          services={services}
          coupons={coupons}
          orders={orders}
          customers={customers}
          bookings={bookings}
          productReviews={productReviews}
          productQuestions={productQuestions}
          productBundles={productBundles}
          supportTickets={supportTickets}
          subscriptions={subscriptions}
          referrals={referrals}
          khataEntries={khataEntries}
          emiPlans={emiPlans}
          warrantyRecords={warrantyRecords}
          giftCards={giftCards}
          greetingCards={greetingCards}
          smartPopups={smartPopups}
          cart={cart}
          onSubmitReview={handleSubmitReview}
          onJoinWaitlist={handleJoinWaitlist}
          onAskQuestion={handleAskQuestion}
          onCreateTicket={handleCreateTicket}
          onCreateSubscription={handleCreateSubscription}
          onUpdateSubscription={handleUpdateSubscription}
          onSyncSavedAddresses={handleSyncSavedAddresses}
          onSyncWishlistItems={handleSyncWishlistItems}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleUpdateCartQty}
          onClearCart={() => setCart([])}
          onPlaceOrder={handlePlaceOrder}
          onRequestReturnOrder={handleRequestReturnOrder}
          onCancelOrder={handleCancelOrder}
          onCreateExternalDeliveryOrder={handleCreateExternalDeliveryOrder}
          onSyncAbandonedCart={handleSyncAbandonedCart}
          onBookService={handleBookService}
          liveTrackingConsent={liveTrackingConsent}
          onToggleLiveTrackingConsent={setLiveTrackingConsent}
          section={storeSection}
          onChangeSection={(nextSection) => navigateTo({ storeSection: nextSection })}
          activeOverlay={activeOverlay}
          onChangeOverlay={handleChangeOverlay}
          navControls={navControls}
          onOpenAdmin={() => navigateTo({ viewMode: 'admin', adminTab: 'overview' })}
          onOpenPosCrm={() => navigateTo({ viewMode: 'admin', adminTab: 'pos' })}
          onOpenDeliveryApp={() => navigateTo({ viewMode: 'delivery' })}
          onOpenAndroidApp={(tab = 'install') => {
            setAndroidModalTab(tab);
            setAndroidModalOpen(true);
          }}
          onUpdateLogoSettings={handleUpdateLogoSettings}
          onSubmitBulkInquiry={handleSubmitBulkInquiry}
          onRequestWarrantyClaim={handleRequestWarrantyClaim}
          onRedeemGiftCard={handleRedeemGiftCard}
          onSignIn={handleSignIn}
          onSignOut={() => signOutUser()}
        />
      ) : (
        <Suspense fallback={<PageLoadingFallback label="Loading Business OS…" />}>
        <AdminDashboard
          user={user}
          isAdmin={isAdmin}
          partnerAccess={hasPartnerAccess ? partnerAccess : null}
          canDeliverAnyWebsite={canDeliverAnyWebsite}
          initialTab={adminTab}
          activeTab={adminTab}
          onChangeTab={(nextTab) => navigateTo({ adminTab: nextTab })}
          catalogSubTab={catalogSubTab}
          onChangeCatalogSubTab={(nextSubTab) => navigateTo({ catalogSubTab: nextSubTab })}
          navControls={navControls}
          hasCloudData={hasCloudData}
          seeding={seeding}
          soundMuted={soundMuted}
          onToggleMute={() => setSoundMuted((m) => !m)}
          onTestOrderAlert={handleTestOrderAlert}
          onTestServiceBookingAlert={handleTestServiceBookingAlert}
          onSeedCloudData={handleSeedCloudData}
          signingIn={signingIn}
          authNotice={authNotice}
          onSignIn={handleSignIn}
          onSignOut={() => signOutUser()}
          onBackToStore={() => navigateTo({ viewMode: 'storefront' })}
          onOpenAndroidPreview={() => {
            setAndroidModalTab('install');
            setAndroidModalOpen(true);
          }}
          settings={settings}
          privateSettings={privateSettings}
          products={products}
          services={services}
          coupons={coupons}
          orders={orders}
          customers={customers}
          khataEntries={khataEntries}
          riderLedgerEntries={riderLedgerEntries}
          expenses={expenses}
          suppliers={suppliers}
          cashShifts={cashShifts}
          grns={stockInGrns}
          waitlist={stockWaitlist}
          staffMembers={staffMembers}
          staffAttendance={staffAttendance}
          staffAdvances={staffAdvances}
          productQuestions={productQuestions}
          productBundles={productBundles}
          supportTickets={supportTickets}
          subscriptions={subscriptions}
          stockAdjustments={stockAdjustments}
          stockTransfers={stockTransfers}
          emiPlans={emiPlans}
          quotations={quotations}
          purchaseOrders={purchaseOrders}
          debitNotes={debitNotes}
          cheques={cheques}
          bulkInquiries={bulkInquiries}
          bankReconciliations={bankReconciliations}
          crmFollowUps={crmFollowUps}
          warrantyRecords={warrantyRecords}
          giftCards={giftCards}
          shopTasks={shopTasks}
          amcContracts={amcContracts}
          staffTargets={staffTargets}
          pettyCashVouchers={pettyCashVouchers}
          referrals={referrals}
          walletTransactions={walletTransactions}
          bookings={bookings}
          abandonedCarts={abandonedCarts}
          deliveryBoys={effectiveDeliveryBoys}
          merchants={merchants}
          onAnswerQuestion={handleAnswerQuestion}
          onDeleteQuestion={handleDeleteQuestion}
          onSaveBundle={handleSaveBundle}
          onToggleBundle={handleToggleBundle}
          onDeleteBundle={handleDeleteBundle}
          onUpdateTicket={handleUpdateTicket}
          onDeleteTicket={handleDeleteTicket}
          onGenerateSubscriptionOrder={handleGenerateSubscriptionOrder}
          onUpdateSubscriptionStatus={(sub, status) => handleUpdateSubscription(sub, { status })}
          onDeleteSubscription={handleDeleteSubscription}
          onCreateStockAdjustment={handleCreateStockAdjustment}
          onCreateStockTransfer={handleCreateStockTransfer}
          onCreateEmiPlan={handleCreateEmiPlan}
          onMarkEmiPaid={handleMarkEmiInstallmentPaid}
          onDeleteEmiPlan={handleDeleteEmiPlan}
          onUpdateCustomerMeta={handleUpdateCustomerMeta}
          onCreateQuotation={handleCreateQuotation}
          onUpdateQuotationStatus={handleUpdateQuotationStatus}
          onConvertQuotationToOrder={handleConvertQuotationToOrder}
          onDeleteQuotation={handleDeleteQuotation}
          onCreateCheque={handleCreateCheque}
          onUpdateChequeStatus={handleUpdateChequeStatus}
          onDeleteCheque={handleDeleteCheque}
          onUpdateBulkInquiryStatus={handleUpdateBulkInquiryStatus}
          onConvertInquiryToQuotation={handleConvertInquiryToQuotation}
          onDeleteBulkInquiry={handleDeleteBulkInquiry}
          onCreateBankRecon={handleCreateBankRecon}
          onUpdateBankReconStatus={handleUpdateBankReconStatus}
          onDeleteBankRecon={handleDeleteBankRecon}
          onCreateCrmFollowUp={handleCreateCrmFollowUp}
          onToggleCrmFollowUpStatus={handleToggleCrmFollowUpStatus}
          onDeleteCrmFollowUp={handleDeleteCrmFollowUp}
          onCreateWarrantyRecord={handleCreateWarrantyRecord}
          onUpdateWarrantyStatus={handleUpdateWarrantyStatus}
          onDeleteWarrantyRecord={handleDeleteWarrantyRecord}
          onCreateGiftCard={handleCreateGiftCard}
          onToggleGiftCardActive={handleToggleGiftCardActive}
          onDeleteGiftCard={handleDeleteGiftCard}
          onCreateShopTask={handleCreateShopTask}
          onToggleShopTask={handleToggleShopTask}
          onDeleteShopTask={handleDeleteShopTask}
          onCreateAmcContract={handleCreateAmcContract}
          onUpdateAmcContract={handleUpdateAmcContract}
          onDeleteAmcContract={handleDeleteAmcContract}
          onCreateStaffTarget={handleCreateStaffTarget}
          onUpdateStaffAchieved={handleUpdateStaffAchieved}
          onDeleteStaffTarget={handleDeleteStaffTarget}
          onCreatePettyCash={handleCreatePettyCash}
          onDeletePettyCash={handleDeletePettyCash}
          onCreatePurchaseOrder={handleCreatePurchaseOrder}
          onUpdatePurchaseOrderStatus={handleUpdatePurchaseOrderStatus}
          onReceivePurchaseOrderToGrn={handleReceivePurchaseOrderToGrn}
          onCreateDebitNote={handleCreateDebitNote}
          onUpdateDebitNoteStatus={handleUpdateDebitNoteStatus}
          onAdjustWallet={handleAdjustWallet}
          onSaveSettings={handleSaveSettings}
          onSaveStoreAvailability={handleSaveStoreAvailability}
          onSaveOrderSoundConfig={handleSaveOrderSoundConfig}
          onSaveDeliveryChargeRules={handleSaveDeliveryChargeRules}
          onSaveProductPageConfig={handleSaveProductPageConfig}
          onSaveLoyaltySettings={handleSaveLoyaltySettings}
          onUpdateLogoSettings={handleUpdateLogoSettings}
          onUpdateAiHubConfig={handleUpdateAiHubConfig}
          onOpenAiHub={(tab) => {
            const cfg = resolveAiHubConfig(settings.aiHubConfig);
            const target = getFirstEnabledAiTab(cfg, tab) || 'voice';
            setAiHubTab(target);
            setAiHubOpen(true);
          }}
          onUpdateGpsMarkerIcon={handleUpdateGpsMarkerIcon}
          onUpdateRiderPopupConfig={handleUpdateRiderPopupConfig}
          onSyncRiderLiveLocation={handleSyncRiderLiveLocation}
          onTriggerRiderArrival={handleTriggerRiderArrival}
          onTriggerGeofenceAlert={handleTriggerGeofenceAlert}
          onUpdateOrder={handleUpdateOrder}
          onProcessReturnOrder={handleProcessReturnOrder}
          onCreatePosOrder={handleCreatePosOrder}
          onCreateExternalDeliveryOrder={handleCreateExternalDeliveryOrder}
          onAddCustomer={handleAddCustomer}
          onUpdateCustomerPaymentPolicy={handleUpdateCustomerPaymentPolicy}
          onRecordKhata={handleRecordKhata}
          onAddRiderLedgerEntry={handleAddRiderLedgerEntry}
          onDeleteRiderLedgerEntry={handleDeleteRiderLedgerEntry}
          onAddExpense={handleAddExpense}
          onDeleteExpense={handleDeleteExpense}
          onSaveSupplier={handleSaveSupplier}
          onRecordSupplierPayment={handleRecordSupplierPayment}
          onDeleteSupplier={handleDeleteSupplier}
          onSaveCashShift={handleSaveCashShift}
          onCreateGrn={handleCreateGrn}
          onMarkWaitlistNotified={handleMarkWaitlistNotified}
          onDeleteWaitlistEntry={handleDeleteWaitlistEntry}
          onSaveStaff={handleSaveStaff}
          onDeleteStaff={handleDeleteStaff}
          onMarkAttendance={handleMarkAttendance}
          onAddStaffAdvance={handleAddStaffAdvance}
          onDeleteStaffAdvance={handleDeleteStaffAdvance}
          onSaveProduct={handleSaveProduct}
          onBulkUpsertProducts={handleBulkUpsertProducts}
          onDeleteProduct={handleDeleteProduct}
          onAddCoupon={handleAddCoupon}
          onUpdateCoupon={handleUpdateCoupon}
          onToggleCoupon={handleToggleCoupon}
          onDeleteCoupon={handleDeleteCoupon}
          onAddService={handleAddService}
          onSaveService={handleSaveService}
          onDeleteService={handleDeleteService}
          onSaveMerchant={handleSaveMerchant}
          onDeleteMerchant={handleDeleteMerchant}
          onUpdateBooking={handleUpdateBooking}
          onMarkCartReminded={handleMarkCartReminded}
          onMarkCartRecovered={handleMarkCartRecovered}
          onAddDeliveryBoy={handleAddDeliveryBoy}
          onUpdateBoyStatus={handleUpdateBoyStatus}
          linkWatchers={linkWatchers}
          linkSyncLogs={linkSyncLogs}
          linkSyncPopupConfig={linkSyncPopupConfig}
          onSaveLinkWatcher={handleSaveLinkWatcher}
          onDeleteLinkWatcher={handleDeleteLinkWatcher}
          onToggleLinkWatcherEnabled={handleToggleLinkWatcherEnabled}
          onRunLinkSyncWatcher={handleRunLinkSyncWatcher}
          onApplyLinkManualUpdates={handleApplyLinkManualUpdates}
          onImportExtractedItemsLive={handleImportExtractedItemsLive}
          onSaveLinkSyncPopupConfig={handleSaveLinkSyncPopupConfig}
          onMarkLinkSyncLogsRead={handleMarkLinkSyncLogsRead}
          onDeleteLinkSyncLog={handleDeleteLinkSyncLog}
          greetingCards={greetingCards}
          onSaveGreetingCard={handleSaveGreetingCard}
          onToggleGreetingCardEnabled={handleToggleGreetingCardEnabled}
          onDeleteGreetingCard={handleDeleteGreetingCard}
          onGenerateGreetingPack={handleGenerateGreetingPack}
          onSaveGreetingSliderConfig={handleSaveGreetingSliderConfig}
          onSaveStoreLocations={handleSaveStoreLocations}
          onSaveRiderOrderAcceptConfig={handleSaveRiderOrderAcceptConfig}
          onSaveOrderAutoAlertConfig={handleSaveOrderAutoAlertConfig}
          onSaveOrderSuccessAutomationConfig={handleSaveOrderSuccessAutomationConfig}
          onSaveUpiPaymentConfig={handleSaveUpiPaymentConfig}
          onSaveDirectBankConfig={handleSaveDirectBankConfig}
          onSaveHomeCollectionsConfig={handleSaveHomeCollectionsConfig}
          onAcceptOrderBroadcast={handleAcceptOrderBroadcast}
          onRejectOrderBroadcast={handleRejectOrderBroadcast}
          smartPopups={smartPopups}
          onSaveSmartPopupConfig={handleSaveSmartPopupConfig}
          onSaveSmartPopupItem={handleSaveSmartPopupItem}
          onToggleSmartPopupItem={handleToggleSmartPopupItem}
          onDeleteSmartPopupItem={handleDeleteSmartPopupItem}
        />
        </Suspense>
      )}

      {androidModalOpen && (
        <Suspense fallback={null}>
        <AndroidAppPreview
          settings={settings}
          products={products}
          services={services}
          cart={cart}
          onAddToCart={handleAddToCart}
          initialTab={androidModalTab}
          onClose={() => setAndroidModalOpen(false)}
          onOpenSettings={() => {
            setAndroidModalOpen(false);
            navigateTo({ viewMode: 'admin', adminTab: 'settings' });
          }}
        />
        </Suspense>
      )}

      {(() => {
        const aiCfg = resolveAiHubConfig(settings.aiHubConfig);
        const firstTab = getFirstEnabledAiTab(aiCfg, aiCfg.defaultTab);
        return (
          <>
            {aiCfg.enabled && firstTab && (
              <button
                type="button"
                onClick={() => {
                  setAiHubTab(firstTab);
                  setAiHubOpen(true);
                }}
                data-testid="open-ai-hub-btn"
                className="fixed right-4 bottom-16 z-40 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/40 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-zinc-900 sm:bottom-5"
                title={aiCfg.title}
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                {aiCfg.buttonLabel}
              </button>
            )}

            {aiHubOpen && (
              <Suspense fallback={null}>
                <VyaparAiHubModal
                  open={aiHubOpen}
                  initialTab={aiHubTab}
                  config={aiCfg}
                  isAdmin={isAdmin}
                  onSaveConfig={handleUpdateAiHubConfig}
                  onClose={() => setAiHubOpen(false)}
                />
              </Suspense>
            )}
          </>
        );
      })()}

      {isAdmin && (
        <LinkSyncActivityPopup
          unreadLogs={linkSyncLogs.filter((l) => !l.isRead)}
          popupConfig={linkSyncPopupConfig}
          onMarkReadAndClose={handleMarkLinkSyncLogsRead}
          onSavePopupConfig={handleSaveLinkSyncPopupConfig}
          onOpenLinkSyncTab={() => {
            navigateTo({ viewMode: 'admin', adminTab: 'link_sync' });
          }}
        />
      )}

      <CustomerOrderStatusPopup
        order={customerStatusPopup?.order || null}
        stage={customerStatusPopup?.stage || null}
        settings={settings}
        onTrackOrder={(orderNum) => {
          setCustomerStatusPopup(null);
          navigateTo({ viewMode: 'storefront' });
          try {
            const url = new URL(window.location.href);
            url.searchParams.set('trackOrder', orderNum);
            window.history.replaceState({}, '', url.toString());
          } catch {
            // ignore URL errors
          }
          window.setTimeout(() => {
            window.dispatchEvent(new CustomEvent('vyapar:track-order', { detail: orderNum }));
          }, 80);
        }}
        onClose={() => setCustomerStatusPopup(null)}
      />

      <OfflineIndicator />
      <GlobalFeedbackHost />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CommerceApp />
    </ErrorBoundary>
  );
}

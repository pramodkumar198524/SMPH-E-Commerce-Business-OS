import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  BarChart3,
  Barcode,
  Bell,
  BellRing,
  Bike,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Link2,
  LocateFixed,
  LogOut,
  MapPin,
  MessageCircle,
  Mic,
  Music,
  Navigation,
  Pencil,
  PenLine,
  Phone,
  Plus,
  Power,
  QrCode,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  IndianRupee,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Wand2,
  Wrench,
} from 'lucide-react';
import { COURIER_PARTNERS, INDIAN_STATES } from '../data/starterData';
import type { DeliveryChargeRules } from '../utils/deliveryChargeRules';
import type { ProductPageConfig } from '../utils/productPageFields';
import {
  AbandonedCart,
  AiHubConfig,
  AiHubTab,
  AmcContract,
  AmcContractStatus,
  BankReconciliationEntry,
  CrmFollowUp,
  CrmFollowUpOutcome,
  BulkInquiry,
  BulkInquiryStatus,
  ChequeDirection,
  ChequeRecord,
  ChequeStatus,
  Coupon,
  Customer,
  CustomerPaymentOverride,
  DebitNote,
  DebitNoteReason,
  DebitNoteStatus,
  DeliveryBoy,
  DeliveryGpsMarkerIcon,
  EmiPlan,
  ExpenseCategory,
  ExpenseEntry,
  GreetingCardItem,
  GreetingSliderConfig,
  GiftCard,
  KhataEntry,
  Merchant,
  Order,
  OrderItem,
  OrderStatus,
  CashRegisterShift,
  PaymentMethod,
  PettyCashDirection,
  PettyCashVoucher,
  PrivateIntegrationSettings,
  Product,
  ProductBundle,
  ProductQuestion,
  PublicStoreSettings,
  PurchaseOrder,
  PurchaseOrderStatus,
  Quotation,
  QuotationStatus,
  ReconMode,
  ReconStatus,
  RiderLedgerEntry,
  RiderLedgerEntryType,
  OrderAutoAlertConfig,
  UpiPaymentConfig,
  DirectBankConfig,
  HomeCollectionsConfig,
  RiderOrderAcceptPopupConfig,
  RiderPopupConfig,
  AttendanceStatus,
  ReferralRecord,
  ServiceBooking,
  ServiceOffering,
  SmartPopupConfig,
  SmartPopupItem,
  StoreAvailabilityConfig,
  StoreLocationItem,
  ShopTask,
  ShopTaskShift,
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
  SubscriptionStatus,
  Supplier,
  SupportTicket,
  SupportTicketStatus,
  WalletTransaction,
  WarrantyClaimStatus,
  WarrantyRecord,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  computeWarrantyExpiry,
  DEFAULT_DELIVERY_TIME_SLOTS,
  downloadDispatchManifestPdf,
  downloadEwayBillSummaryPdf,
  downloadGstCreditNotePdf,
  downloadGstInvoicePdf,
  downloadPackingSlipPdf,
  exportEwayBillJson,
  formatINR,
  generateAwbNumber,
} from '../utils/commerceHelpers';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
  isValidLatLng,
} from '../utils/locationHelpers';
import { ADMIN_COPY } from '../utils/adminI18n';
import { useAppLang } from '../utils/i18n';
import { LanguageToggleButton } from './LanguageToggleButton';
import { AnalyticsOpsDrawer } from './AnalyticsOpsDrawer';
import { BankReconciliationCard } from './BankReconciliationCard';
import { BulkInquiriesCard } from './BulkInquiriesCard';
import { CashRegisterShiftCard } from './CashRegisterShiftCard';
import { ChequeRegisterCard } from './ChequeRegisterCard';
import { DeliveryBoyApp } from './DeliveryBoyApp';
import { ExpiryAlertsCard } from './ExpiryAlertsCard';
import { CatalogSubTab, ExcelPdfToolsModule } from './ExcelPdfToolsModule';
import {
  ExternalDeliveryOrderInput,
  ExternalWebsiteDeliveryModal,
} from './ExternalWebsiteDeliveryModal';
import { CrmCelebrationsCard } from './CrmCelebrationsCard';
import { CrmFollowupsCard } from './CrmFollowupsCard';
import { CrmKhataAgingCard } from './CrmKhataAgingCard';
import { DailySummaryCard } from './DailySummaryCard';
import { EmiPlansCard } from './EmiPlansCard';
import { FeedbackNpsCard } from './FeedbackNpsCard';
import { LowStockReorderCard } from './LowStockReorderCard';
import { ProductQaAdminCard } from './ProductQaAdminCard';
import { QuotationsCard } from './QuotationsCard';
import { ReferralsAdminCard } from './ReferralsAdminCard';
import { RouteManifestCard } from './RouteManifestCard';
import { SubscriptionsPanel } from './SubscriptionsPanel';
import { SupportTicketsPanel } from './SupportTicketsPanel';
import { VipTiersCard } from './VipTiersCard';
import { WhatsAppBroadcastCard } from './WhatsAppBroadcastCard';
import { LogoStudioModal } from './LogoStudioModal';
import {
  BarcodeStickerModal,
  StickerTab,
} from './BarcodeStickerModal';
import {
  ParsedScanResult,
  QrBarcodeScannerModal,
} from './QrBarcodeScannerModal';
import { MerchantsPanel } from './MerchantsPanel';
import { OverviewAnalyticsPanel } from './OverviewAnalyticsPanel';
import { OverviewExpenseProfitPanel } from './OverviewExpenseProfitPanel';
import { PaymentRulesPanel } from './PaymentRulesPanel';
import { PosKhataModule } from './PosKhataModule';
import { RiderCodSettlementTable } from './RiderCodSettlementTable';
import { RiderLedgerPanel } from './RiderLedgerPanel';
import { StaffPayrollPanel } from './StaffPayrollPanel';
import { BannerManagerCard } from './BannerManagerCard';
import { CouponRuleEditorForm } from './CouponRuleEditorForm';
import { CouponsCampaignsCard } from './CouponsCampaignsCard';
import { isCouponExpired, summarizeCouponRules } from '../utils/couponRules';
import { GiftCardsAdminCard } from './GiftCardsAdminCard';
import { CollectDeliveryChargeModal } from './CollectDeliveryChargeModal';
import { DeliveryChargeRulesCard } from './DeliveryChargeRulesCard';
import { PodSignatureModal } from './PodSignatureModal';
import { ReturnQcModal } from './ReturnQcModal';
import { ShopChecklistCard } from './ShopChecklistCard';
import { StoreBrandLogo } from './StoreBrandLogo';
import { SupplierDueCalendarCard } from './SupplierDueCalendarCard';
import { TaxAndExportsPanel } from './TaxAndExportsPanel';
import { ToolsAndPrintingPanel } from './ToolsAndPrintingPanel';
import { QuickToolsPanel } from './QuickToolsPanel';
import { WarrantyTrackerCard } from './WarrantyTrackerCard';
import { AiHubSettingsCard } from './AiHubSettingsCard';
import { CollapsibleGroup } from './CollapsibleGroup';
import { ProductPageFieldsSettingsCard } from './ProductPageFieldsSettingsCard';
import { resolveAiHubConfig } from '../utils/aiHubConfig';
import { NavControlsState } from './StorefrontView';
import { LinkExtractorAutoUpdatePanel } from './LinkExtractorAutoUpdatePanel';
import { GreetingCardStudio } from './GreetingCardStudio';
import { StoreAvailabilityModal } from './StoreAvailabilityModal';
import { sanitizeStoreAvailability, useStoreAvailability } from '../utils/storeAvailability';
import type { OrderSoundConfig } from '../utils/orderSoundConfig';
import { SmartPopupManagerPanel } from './SmartPopupManagerPanel';
import { AnnouncementBarEditorCard } from './AnnouncementBarEditorCard';
import { OrderPageFieldsSettingsCard } from './OrderPageFieldsSettingsCard';
import { OrderRingtoneSettingsCard } from './OrderRingtoneSettingsCard';
import { OrderSoundQuickStudio } from './OrderSoundQuickStudio';
import { AdminQuickCommandBar } from './AdminQuickCommandBar';
import { ServicesManagerPanel } from './ServicesManagerPanel';
import { ServiceBookingsOpsPanel } from './ServiceBookingsOpsPanel';
import { StoreLocationsManagerPanel } from './StoreLocationsManagerPanel';
import { RiderOrderAcceptSettingsCard } from './RiderOrderAcceptSettingsCard';
import { OrderAutoAlertSettingsCard } from './OrderAutoAlertSettingsCard';
import { OrderSuccessAutomationSettingsCard } from './OrderSuccessAutomationSettingsCard';
import type { OrderSuccessAutomationConfig } from '../utils/orderSuccessAutomation';
import { UpiPaymentSettingsCard } from './UpiPaymentSettingsCard';
import { DirectBankSettingsCard } from './DirectBankSettingsCard';
import { UpiVerificationQueueCard } from './UpiVerificationQueueCard';
import { UnifiedAlertsLogTab } from './UnifiedAlertsLogTab';
import { FloatingQuickActionBar } from './FloatingQuickActionBar';
import { LowStockAlertPopup } from './LowStockAlertPopup';
import { CodClosingSlipModal } from './CodClosingSlipModal';
import { DailyProfitGstCloseCard } from './DailyProfitGstCloseCard';
import { buildWhatsAppBillShareText } from '../utils/quickCommerceOps';
import { CollectionsStudioPanel } from './CollectionsStudioPanel';
import type {
  ExtractedLinkItem,
  LinkExtractionResponse,
  LinkSyncActivityLog,
  LinkSyncPopupConfig,
  LinkWatcherRule,
  ProductMatchCandidate,
} from '../utils/linkSync';
import { DEFAULT_LINK_SYNC_POPUP_CONFIG } from '../utils/linkSync';

export type AdminTab =
  | 'overview'
  | 'orders'
  | 'pos'
  | 'catalog'
  | 'merchants'
  | 'crm'
  | 'services'
  | 'coupons'
  | 'delivery'
  | 'rider_ledger'
  | 'staff'
  | 'subscriptions'
  | 'support'
  | 'quick_tools'
  | 'greeting_studio'
  | 'collections_studio'
  | 'smart_popups'
  | 'link_sync'
  | 'alerts'
  | 'settings';

interface AdminDashboardProps {
  user: User | null;
  isAdmin: boolean;
  partnerAccess?: Merchant | null;
  canDeliverAnyWebsite?: boolean;
  initialTab?: AdminTab;
  activeTab?: AdminTab;
  onChangeTab?: (tab: AdminTab) => void;
  catalogSubTab?: CatalogSubTab;
  onChangeCatalogSubTab?: (tab: CatalogSubTab) => void;
  navControls?: NavControlsState;
  hasCloudData: boolean;
  seeding: boolean;
  soundMuted: boolean;
  onToggleMute: () => void;
  onTestOrderAlert: () => void;
  onTestServiceBookingAlert?: () => void;
  onSeedCloudData: () => Promise<void>;
  signingIn?: boolean;
  authNotice?: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onBackToStore: () => void;
  onOpenAndroidPreview: () => void;
  settings: PublicStoreSettings;
  privateSettings: PrivateIntegrationSettings;
  products: Product[];
  services: ServiceOffering[];
  coupons: Coupon[];
  orders: Order[];
  customers: Customer[];
  khataEntries: KhataEntry[];
  riderLedgerEntries?: RiderLedgerEntry[];
  expenses?: ExpenseEntry[];
  suppliers?: Supplier[];
  cashShifts?: CashRegisterShift[];
  grns?: StockInGrn[];
  waitlist?: StockWaitlistEntry[];
  staffMembers?: StaffMember[];
  staffAttendance?: StaffAttendance[];
  staffAdvances?: StaffAdvance[];
  productQuestions?: ProductQuestion[];
  productBundles?: ProductBundle[];
  supportTickets?: SupportTicket[];
  subscriptions?: Subscription[];
  stockAdjustments?: StockAdjustment[];
  stockTransfers?: StockTransfer[];
  emiPlans?: EmiPlan[];
  quotations?: Quotation[];
  purchaseOrders?: PurchaseOrder[];
  debitNotes?: DebitNote[];
  cheques?: ChequeRecord[];
  bulkInquiries?: BulkInquiry[];
  bankReconciliations?: BankReconciliationEntry[];
  crmFollowUps?: CrmFollowUp[];
  warrantyRecords?: WarrantyRecord[];
  giftCards?: GiftCard[];
  shopTasks?: ShopTask[];
  amcContracts?: AmcContract[];
  staffTargets?: StaffSalesTarget[];
  pettyCashVouchers?: PettyCashVoucher[];
  referrals?: ReferralRecord[];
  walletTransactions?: WalletTransaction[];
  bookings: ServiceBooking[];
  abandonedCarts: AbandonedCart[];
  deliveryBoys: DeliveryBoy[];
  merchants: Merchant[];
  onAnswerQuestion?: (questionId: string, answer: string) => Promise<boolean>;
  onDeleteQuestion?: (questionId: string) => Promise<void>;
  onSaveBundle?: (bundle: Omit<ProductBundle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<boolean>;
  onToggleBundle?: (bundle: ProductBundle) => Promise<void>;
  onDeleteBundle?: (bundleId: string) => Promise<void>;
  onUpdateTicket?: (
    ticket: SupportTicket,
    updates: { status: SupportTicketStatus; adminReply?: string },
  ) => Promise<boolean>;
  onDeleteTicket?: (ticketId: string) => Promise<void>;
  onGenerateSubscriptionOrder?: (sub: Subscription) => Promise<boolean>;
  onUpdateSubscriptionStatus?: (sub: Subscription, status: SubscriptionStatus) => Promise<boolean>;
  onDeleteSubscription?: (subId: string) => Promise<void>;
  onCreateStockAdjustment?: (payload: {
    product: Product;
    newQty: number;
    reason: StockAdjustmentReason;
    note?: string;
  }) => Promise<boolean>;
  onCreateStockTransfer?: (payload: {
    productId: string;
    fromLocation: StockLocation;
    toLocation: StockLocation;
    qty: number;
    dateStr: string;
    note?: string;
  }) => Promise<void>;
  onCreateEmiPlan?: (payload: {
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
  }) => Promise<void>;
  onMarkEmiPaid?: (plan: EmiPlan, installmentIndex: number) => Promise<void>;
  onDeleteEmiPlan?: (planId: string) => Promise<void>;
  onUpdateCustomerMeta?: (
    customerId: string,
    patch: { dob?: string; anniversary?: string },
  ) => Promise<void>;
  onCreateQuotation?: (payload: {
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
  }) => Promise<void>;
  onUpdateQuotationStatus?: (quote: Quotation, status: QuotationStatus) => Promise<void>;
  onConvertQuotationToOrder?: (quote: Quotation) => Promise<void>;
  onDeleteQuotation?: (quoteId: string) => Promise<void>;
  onCreateCheque?: (payload: {
    chequeNumber: string;
    direction: ChequeDirection;
    partyName: string;
    partyPhone?: string;
    bankName: string;
    amount: number;
    chequeDate: string;
    maturityDate: string;
    note?: string;
  }) => Promise<void>;
  onUpdateChequeStatus?: (cheque: ChequeRecord, status: ChequeStatus) => Promise<void>;
  onDeleteCheque?: (chequeId: string) => Promise<void>;
  onUpdateBulkInquiryStatus?: (inquiry: BulkInquiry, status: BulkInquiryStatus) => Promise<boolean>;
  onConvertInquiryToQuotation?: (inquiry: BulkInquiry) => Promise<boolean>;
  onDeleteBulkInquiry?: (id: string) => Promise<void>;
  onCreateBankRecon?: (payload: {
    dateStr: string;
    mode: ReconMode;
    referenceUtr: string;
    expectedAmount: number;
    settledAmount: number;
    note?: string;
  }) => Promise<boolean>;
  onUpdateBankReconStatus?: (entry: BankReconciliationEntry, status: ReconStatus) => Promise<boolean>;
  onDeleteBankRecon?: (id: string) => Promise<void>;
  onCreateCrmFollowUp?: (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    outcome: CrmFollowUpOutcome;
    note: string;
    callDate: string;
    nextFollowUpDate?: string;
  }) => Promise<boolean>;
  onToggleCrmFollowUpStatus?: (item: CrmFollowUp) => Promise<void>;
  onDeleteCrmFollowUp?: (id: string) => Promise<void>;
  onCreateWarrantyRecord?: (payload: {
    serialNumber: string;
    productName: string;
    orderNumber?: string;
    customerName: string;
    customerPhone: string;
    ownerUid?: string;
    purchaseDate: string;
    expiryDate: string;
  }) => Promise<boolean>;
  onUpdateWarrantyStatus?: (record: WarrantyRecord, status: WarrantyClaimStatus, claimNote?: string) => Promise<void>;
  onDeleteWarrantyRecord?: (id: string) => Promise<void>;
  onCreateGiftCard?: (payload: {
    code: string;
    initialAmount: number;
    recipientName?: string;
    recipientPhone?: string;
    occasion?: string;
    expiryDate?: string;
  }) => Promise<boolean>;
  onToggleGiftCardActive?: (card: GiftCard) => Promise<void>;
  onDeleteGiftCard?: (id: string) => Promise<void>;
  onCreateShopTask?: (payload: {
    dateStr: string;
    shift: ShopTaskShift;
    title: string;
    assignedTo?: string;
    handoverNote?: string;
  }) => Promise<boolean>;
  onToggleShopTask?: (task: ShopTask) => Promise<void>;
  onDeleteShopTask?: (id: string) => Promise<void>;
  onCreateAmcContract?: (payload: {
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
  }) => Promise<boolean>;
  onUpdateAmcContract?: (
    contract: AmcContract,
    patch: { status?: AmcContractStatus; visitsDone?: number },
  ) => Promise<void>;
  onDeleteAmcContract?: (id: string) => Promise<void>;
  onCreateStaffTarget?: (payload: {
    staffId?: string;
    staffName: string;
    monthStr: string;
    targetAmount: number;
    commissionPercent: number;
    manualAchieved?: number;
    note?: string;
  }) => Promise<boolean>;
  onUpdateStaffAchieved?: (target: StaffSalesTarget, manualAchieved: number) => Promise<void>;
  onDeleteStaffTarget?: (id: string) => Promise<void>;
  onCreatePettyCash?: (payload: {
    dateStr: string;
    direction: PettyCashDirection;
    category: string;
    amount: number;
    paidTo: string;
    reference?: string;
    note?: string;
  }) => Promise<boolean>;
  onDeletePettyCash?: (id: string) => Promise<void>;
  onCreatePurchaseOrder?: (payload: {
    supplierId?: string;
    supplierName: string;
    supplierPhone?: string;
    dateStr: string;
    expectedDate?: string;
    items: StockInGrnItem[];
    totalAmount: number;
    note?: string;
  }) => Promise<void>;
  onUpdatePurchaseOrderStatus?: (po: PurchaseOrder, status: PurchaseOrderStatus) => Promise<void>;
  onReceivePurchaseOrderToGrn?: (po: PurchaseOrder, logAsExpense: boolean) => Promise<void>;
  onCreateDebitNote?: (payload: {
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
  }) => Promise<void>;
  onUpdateDebitNoteStatus?: (note: DebitNote, status: DebitNoteStatus) => Promise<void>;
  onAdjustWallet?: (payload: {
    customer: Customer;
    entryType: 'credit' | 'debit';
    amount: number;
    reason: string;
    referenceOrder?: string;
  }) => Promise<boolean>;
  onSaveSettings: (
    pub: PublicStoreSettings,
    priv: PrivateIntegrationSettings,
  ) => Promise<void>;
  onSaveStoreAvailability?: (next: StoreAvailabilityConfig) => Promise<void>;
  onSaveOrderSoundConfig?: (next: OrderSoundConfig) => Promise<void>;
  onSaveDeliveryChargeRules?: (rules: DeliveryChargeRules) => Promise<void>;
  onSaveProductPageConfig?: (config: ProductPageConfig) => Promise<void>;
  onSaveLoyaltySettings?: (patch: {
    loyaltyEnabled: boolean;
    loyaltyPointsPer100: number;
  }) => Promise<void>;
  onUpdateLogoSettings?: (
    patch: Pick<
      PublicStoreSettings,
      'storeLogoUrl' | 'storeLogoFit' | 'storeLogoShape' | 'storeLogoShowText'
    >,
  ) => Promise<void>;
  onUpdateGpsMarkerIcon?: (icon: DeliveryGpsMarkerIcon) => Promise<void>;
  onUpdateRiderPopupConfig?: (config: RiderPopupConfig) => Promise<void>;
  onUpdateAiHubConfig?: (config: AiHubConfig) => Promise<void>;
  onOpenAiHub?: (tab?: AiHubTab) => void;
  onSyncRiderLiveLocation?: (order: Order, pos: { lat: number; lng: number }) => Promise<void> | void;
  onTriggerRiderArrival?: (order: Order, pos?: { lat: number; lng: number } | null) => Promise<void> | void;
  onTriggerGeofenceAlert?: (
    order: Order,
    distanceMeters: number,
    pos?: { lat: number; lng: number } | null,
  ) => Promise<void> | void;
  onUpdateOrder: (
    order: Order,
    updates: Partial<Order>,
  ) => Promise<void>;
  onProcessReturnOrder?: (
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
  ) => Promise<void>;
  onCreatePosOrder: (payload: {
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
  }) => Promise<Order | null>;
  onCreateExternalDeliveryOrder?: (
    payload: ExternalDeliveryOrderInput,
  ) => Promise<Order | null>;
  onAddCustomer: (payload: {
    name: string;
    phone: string;
    city: string;
    state: string;
    gstin: string;
  }) => Promise<void>;
  onUpdateCustomerPaymentPolicy: (
    customer: Customer,
    policy: CustomerPaymentOverride,
  ) => Promise<void>;
  onRecordKhata: (payload: {
    customer: Customer;
    entryType: 'debit' | 'credit';
    amount: number;
    mode: 'cash' | 'upi' | 'bank' | 'pos_bill';
    note: string;
  }) => Promise<void>;
  onSaveProduct: (product: Omit<Product, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onBulkUpsertProducts: (items: Omit<Product, 'createdAt' | 'updatedAt'>[]) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onAddCoupon: (coupon: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateCoupon?: (
    couponId: string,
    patch: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onToggleCoupon: (coupon: Coupon) => Promise<void>;
  onDeleteCoupon: (couponId: string) => Promise<void>;
  onAddService: (srv: Omit<ServiceOffering, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onSaveService: (srv: Omit<ServiceOffering, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteService: (serviceId: string) => Promise<void>;
  onSaveMerchant: (merchant: Omit<Merchant, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteMerchant: (merchantId: string) => Promise<void>;
  onUpdateBooking: (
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
  ) => Promise<void>;
  onMarkCartReminded: (cart: AbandonedCart) => Promise<void>;
  onMarkCartRecovered?: (cart: AbandonedCart) => Promise<void>;
  onAddDeliveryBoy: (payload: {
    name: string;
    phone: string;
    vehicleNo: string;
    zone: string;
  }) => Promise<void>;
  onUpdateBoyStatus: (boy: DeliveryBoy, status: DeliveryBoy['status']) => Promise<void>;
  onAddRiderLedgerEntry?: (payload: {
    rider: DeliveryBoy;
    entryType: RiderLedgerEntryType;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }) => Promise<boolean>;
  onDeleteRiderLedgerEntry?: (entryId: string) => Promise<void>;
  onAddExpense?: (payload: {
    category: ExpenseCategory;
    title: string;
    vendorName: string;
    billNumber: string;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }) => Promise<boolean>;
  onDeleteExpense?: (expenseId: string) => Promise<void>;
  onSaveSupplier?: (payload: {
    id?: string;
    name: string;
    contactName: string;
    phone: string;
    gstin: string;
    city: string;
    category: string;
    openingBalance: number;
    notes: string;
  }) => Promise<boolean>;
  onRecordSupplierPayment?: (supplier: Supplier, amount: number) => Promise<boolean>;
  onDeleteSupplier?: (supplierId: string) => Promise<void>;
  onSaveCashShift?: (payload: {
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
  }) => Promise<boolean>;
  onCreateGrn?: (payload: {
    supplierId?: string;
    supplierName: string;
    billNumber: string;
    dateStr: string;
    note: string;
    logAsExpense: boolean;
    items: StockInGrnItem[];
  }) => Promise<boolean>;
  onMarkWaitlistNotified?: (entry: StockWaitlistEntry) => Promise<void>;
  onDeleteWaitlistEntry?: (entryId: string) => Promise<void>;
  onSaveStaff?: (payload: {
    id?: string;
    name: string;
    role: string;
    phone: string;
    monthlySalary: number;
    joiningDate: string;
    status: 'active' | 'inactive';
    upiId: string;
    notes: string;
  }) => Promise<boolean>;
  onDeleteStaff?: (staffId: string) => Promise<void>;
  onMarkAttendance?: (payload: {
    staffId: string;
    staffName: string;
    dateStr: string;
    status: AttendanceStatus;
  }) => Promise<boolean>;
  onAddStaffAdvance?: (payload: {
    staffId: string;
    staffName: string;
    entryType: StaffAdvanceType;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }) => Promise<boolean>;
  onDeleteStaffAdvance?: (advanceId: string) => Promise<void>;
  linkWatchers?: LinkWatcherRule[];
  linkSyncLogs?: LinkSyncActivityLog[];
  linkSyncPopupConfig?: LinkSyncPopupConfig;
  onSaveLinkWatcher?: (watcher: LinkWatcherRule) => Promise<void>;
  onDeleteLinkWatcher?: (watcherId: string) => Promise<void>;
  onToggleLinkWatcherEnabled?: (watcher: LinkWatcherRule, enabled: boolean) => Promise<void>;
  onRunLinkSyncWatcher?: (
    watcher: LinkWatcherRule,
    options?: {
      mode?: 'auto' | 'manual';
      manualProductIds?: string[];
      extractedOverride?: LinkExtractionResponse;
    },
  ) => Promise<{ extraction: LinkExtractionResponse; updatedCount: number }>;
  onApplyLinkManualUpdates?: (params: {
    watcher: LinkWatcherRule;
    sourceUrl: string;
    selected: ProductMatchCandidate[];
  }) => Promise<void>;
  onImportExtractedItemsLive?: (params: {
    watcher: LinkWatcherRule;
    sourceUrl: string;
    items: ExtractedLinkItem[];
    categoryOverride?: string;
    mode?: 'auto' | 'manual';
  }) => Promise<{ importedCount: number; updatedCount: number; addedProductIds: string[] }>;
  onSaveLinkSyncPopupConfig?: (next: LinkSyncPopupConfig) => Promise<void>;
  onMarkLinkSyncLogsRead?: (logIds: string[]) => Promise<void>;
  onDeleteLinkSyncLog?: (logId: string) => Promise<void>;
  greetingCards?: GreetingCardItem[];
  onSaveGreetingCard?: (card: GreetingCardItem) => Promise<void>;
  onToggleGreetingCardEnabled?: (card: GreetingCardItem, nextEnabled: boolean) => Promise<void>;
  onDeleteGreetingCard?: (cardId: string) => Promise<void>;
  onGenerateGreetingPack?: (items: GreetingCardItem[]) => Promise<void>;
  onSaveGreetingSliderConfig?: (next: GreetingSliderConfig) => Promise<void>;
  onSaveStoreLocations?: (nextLocations: StoreLocationItem[]) => Promise<void>;
  onSaveRiderOrderAcceptConfig?: (next: RiderOrderAcceptPopupConfig | null) => Promise<void>;
  onSaveOrderAutoAlertConfig?: (next: OrderAutoAlertConfig | null) => Promise<void>;
  onSaveOrderSuccessAutomationConfig?: (
    next: OrderSuccessAutomationConfig | null,
  ) => Promise<void>;
  onSaveUpiPaymentConfig?: (next: UpiPaymentConfig | null) => Promise<void>;
  onSaveDirectBankConfig?: (next: DirectBankConfig | null) => Promise<void>;
  onSaveHomeCollectionsConfig?: (next: HomeCollectionsConfig | null) => Promise<void>;
  onAcceptOrderBroadcast?: (order: Order, rider: DeliveryBoy) => Promise<void>;
  onRejectOrderBroadcast?: (order: Order, rider: DeliveryBoy | null) => Promise<void>;
  smartPopups?: SmartPopupItem[];
  onSaveSmartPopupConfig?: (next: SmartPopupConfig) => Promise<void>;
  onSaveSmartPopupItem?: (item: SmartPopupItem) => Promise<void>;
  onToggleSmartPopupItem?: (item: SmartPopupItem, nextEnabled: boolean) => Promise<void>;
  onDeleteSmartPopupItem?: (itemId: string) => Promise<void>;
}

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders & Couriers', icon: Truck },
  { id: 'pos', label: 'POS Billing & Khata', icon: BookOpen },
  { id: 'catalog', label: 'Products, Excel & PDF', icon: FileSpreadsheet },
  { id: 'merchants', label: 'Merchants & Access', icon: Briefcase },
  { id: 'crm', label: 'CRM & Abandoned Carts', icon: Users },
  { id: 'services', label: 'Service Bookings', icon: Calendar },
  { id: 'coupons', label: 'Coupons & Offers', icon: Tag },
  { id: 'greeting_studio', label: 'Greeting Cards & Banners', icon: Sparkles },
  { id: 'collections_studio', label: 'Collections Studio', icon: LayoutGrid },
  { id: 'smart_popups', label: 'Smart Popups', icon: BellRing },
  { id: 'delivery', label: 'Delivery Boy App', icon: Bike },
  { id: 'rider_ledger', label: 'Rider Ledger', icon: Wallet },
  { id: 'staff', label: 'Staff & Payroll', icon: UserCheck },
  { id: 'subscriptions', label: 'Subscriptions', icon: CalendarClock },
  { id: 'support', label: 'Support Tickets', icon: LifeBuoy },
  { id: 'quick_tools', label: 'Quick Tools', icon: Wrench },
  { id: 'link_sync', label: 'Link Auto-Update', icon: Link2 },
  { id: 'alerts', label: 'Alerts & Logs', icon: BellRing },
  { id: 'settings', label: 'Payment Rules & Zones', icon: Settings },
];

export function AdminDashboard({
  user,
  isAdmin,
  partnerAccess,
  canDeliverAnyWebsite,
  initialTab = 'overview',
  activeTab: controlledActiveTab,
  onChangeTab,
  catalogSubTab,
  onChangeCatalogSubTab,
  navControls: _navControls,
  hasCloudData,
  seeding,
  soundMuted,
  onToggleMute,
  onTestOrderAlert,
  onTestServiceBookingAlert,
  onSeedCloudData,
  signingIn = false,
  authNotice = '',
  onSignIn,
  onSignOut,
  onBackToStore,
  onOpenAndroidPreview,
  settings,
  privateSettings,
  products,
  services,
  coupons,
  orders,
  customers,
  khataEntries,
  riderLedgerEntries = [],
  expenses = [],
  suppliers = [],
  cashShifts = [],
  grns = [],
  waitlist = [],
  staffMembers = [],
  staffAttendance = [],
  staffAdvances = [],
  productQuestions = [],
  productBundles = [],
  supportTickets = [],
  subscriptions = [],
  stockAdjustments = [],
  stockTransfers = [],
  emiPlans = [],
  quotations = [],
  purchaseOrders = [],
  debitNotes = [],
  cheques = [],
  bulkInquiries = [],
  bankReconciliations = [],
  crmFollowUps = [],
  warrantyRecords = [],
  giftCards = [],
  shopTasks = [],
  amcContracts = [],
  staffTargets = [],
  pettyCashVouchers = [],
  referrals = [],
  walletTransactions = [],
  bookings,
  abandonedCarts,
  deliveryBoys,
  merchants,
  onAnswerQuestion,
  onDeleteQuestion,
  onSaveBundle,
  onToggleBundle,
  onDeleteBundle,
  onUpdateTicket,
  onDeleteTicket,
  onGenerateSubscriptionOrder,
  onUpdateSubscriptionStatus,
  onDeleteSubscription,
  onCreateStockAdjustment,
  onCreateStockTransfer,
  onCreateEmiPlan,
  onMarkEmiPaid,
  onDeleteEmiPlan,
  onUpdateCustomerMeta,
  onCreateQuotation,
  onUpdateQuotationStatus,
  onConvertQuotationToOrder,
  onDeleteQuotation,
  onCreateCheque,
  onUpdateChequeStatus,
  onDeleteCheque,
  onUpdateBulkInquiryStatus,
  onConvertInquiryToQuotation,
  onDeleteBulkInquiry,
  onCreateBankRecon,
  onUpdateBankReconStatus,
  onDeleteBankRecon,
  onCreateCrmFollowUp,
  onToggleCrmFollowUpStatus,
  onDeleteCrmFollowUp,
  onCreateWarrantyRecord,
  onUpdateWarrantyStatus,
  onDeleteWarrantyRecord,
  onCreateGiftCard,
  onToggleGiftCardActive,
  onDeleteGiftCard,
  onCreateShopTask,
  onToggleShopTask,
  onDeleteShopTask,
  onCreateAmcContract,
  onUpdateAmcContract,
  onDeleteAmcContract,
  onCreateStaffTarget,
  onUpdateStaffAchieved,
  onDeleteStaffTarget,
  onCreatePettyCash,
  onDeletePettyCash,
  onCreatePurchaseOrder,
  onUpdatePurchaseOrderStatus,
  onReceivePurchaseOrderToGrn,
  onCreateDebitNote,
  onUpdateDebitNoteStatus,
  onAdjustWallet,
  onSaveSettings,
  onSaveStoreAvailability,
  onSaveOrderSoundConfig,
  onSaveDeliveryChargeRules,
  onSaveProductPageConfig,
  onSaveLoyaltySettings,
  onUpdateLogoSettings,
  onUpdateGpsMarkerIcon,
  onUpdateRiderPopupConfig,
  onUpdateAiHubConfig,
  onOpenAiHub,
  onSyncRiderLiveLocation,
  onTriggerRiderArrival,
  onTriggerGeofenceAlert,
  onUpdateOrder,
  onProcessReturnOrder,
  onCreatePosOrder,
  onCreateExternalDeliveryOrder,
  onAddCustomer,
  onUpdateCustomerPaymentPolicy,
  onRecordKhata,
  onSaveProduct,
  onBulkUpsertProducts,
  onDeleteProduct,
  onAddCoupon,
  onUpdateCoupon,
  onToggleCoupon,
  onDeleteCoupon,
  onAddService,
  onSaveService,
  onDeleteService,
  onSaveMerchant,
  onDeleteMerchant,
  onUpdateBooking,
  onMarkCartReminded,
  onMarkCartRecovered,
  onAddDeliveryBoy,
  onUpdateBoyStatus,
  onAddRiderLedgerEntry,
  onDeleteRiderLedgerEntry,
  onAddExpense,
  onDeleteExpense,
  onSaveSupplier,
  onRecordSupplierPayment,
  onDeleteSupplier,
  onSaveCashShift,
  onCreateGrn,
  onMarkWaitlistNotified,
  onDeleteWaitlistEntry,
  onSaveStaff,
  onDeleteStaff,
  onMarkAttendance,
  onAddStaffAdvance,
  onDeleteStaffAdvance,
  linkWatchers = [],
  linkSyncLogs = [],
  linkSyncPopupConfig = DEFAULT_LINK_SYNC_POPUP_CONFIG,
  onSaveLinkWatcher,
  onDeleteLinkWatcher,
  onToggleLinkWatcherEnabled,
  onRunLinkSyncWatcher,
  onApplyLinkManualUpdates,
  onImportExtractedItemsLive,
  onSaveLinkSyncPopupConfig,
  onMarkLinkSyncLogsRead,
  onDeleteLinkSyncLog,
  greetingCards = [],
  onSaveGreetingCard,
  onToggleGreetingCardEnabled,
  onDeleteGreetingCard,
  onGenerateGreetingPack,
  onSaveGreetingSliderConfig,
  onSaveStoreLocations,
  onSaveRiderOrderAcceptConfig,
  onSaveOrderAutoAlertConfig,
  onSaveOrderSuccessAutomationConfig,
  onSaveUpiPaymentConfig,
  onSaveDirectBankConfig,
  onSaveHomeCollectionsConfig,
  onAcceptOrderBroadcast,
  onRejectOrderBroadcast,
  smartPopups = [],
  onSaveSmartPopupConfig,
  onSaveSmartPopupItem,
  onToggleSmartPopupItem,
  onDeleteSmartPopupItem,
}: AdminDashboardProps) {
  const [internalActiveTab, setInternalActiveTab] = useState<AdminTab>(initialTab);
  const [qcOrder, setQcOrder] = useState<Order | null>(null);
  const [lowStockPopupOpen, setLowStockPopupOpen] = useState(false);
  const [codClosingModalOpen, setCodClosingModalOpen] = useState(false);
  const [adminLang, setAdminLang] = useAppLang();
  const ta = ADMIN_COPY[adminLang];
  const storeAvailability = useStoreAvailability(settings.storeAvailability);
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);
  const [togglingStoreStatus, setTogglingStoreStatus] = useState(false);
  const [storeToggleNotice, setStoreToggleNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!storeToggleNotice) return;
    const timer = window.setTimeout(() => setStoreToggleNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [storeToggleNotice]);

  const handleSaveStoreAvailabilitySafe = async (next: StoreAvailabilityConfig) => {
    if (onSaveStoreAvailability) {
      await onSaveStoreAvailability(next);
    } else {
      await onSaveSettings(
        { ...settings, storeAvailability: next },
        privateSettings,
      );
    }
  };

  const handleSaveOrderSoundSafe = async (nextSoundCfg: OrderSoundConfig) => {
    if (onSaveOrderSoundConfig) {
      await onSaveOrderSoundConfig(nextSoundCfg);
    } else {
      await onSaveSettings(
        {
          ...settings,
          orderSoundEnabled: nextSoundCfg.enabled,
          orderSoundConfig: nextSoundCfg,
        },
        privateSettings,
      );
    }
  };

  const handleQuickToggleStoreAvailability = async () => {
    if (!isAdmin || togglingStoreStatus) return;
    const base = sanitizeStoreAvailability(settings.storeAvailability);
    const nextMode = storeAvailability.isOnline ? 'offline' : 'online';
    const nextConfig: StoreAvailabilityConfig = {
      ...base,
      mode: nextMode,
      reopenAtIso: '',
      autoScheduleEnabled: false,
    };
    setTogglingStoreStatus(true);
    setStoreToggleNotice(null);
    try {
      await handleSaveStoreAvailabilitySafe(nextConfig);
      setStoreToggleNotice({
        kind: 'ok',
        text:
          adminLang === 'hi'
            ? nextMode === 'online'
              ? 'स्टोर 1-क्लिक में ऑनलाइन हो गया है।'
              : 'स्टोर 1-क्लिक में ऑफलाइन हो गया है।'
            : nextMode === 'online'
              ? 'Store is now ONLINE.'
              : 'Store is now OFFLINE.',
      });
    } catch (err) {
      console.error('Quick store toggle failed:', err);
      const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
      const isPerm = rawMsg.includes('permission');
      setStoreToggleNotice({
        kind: 'err',
        text:
          adminLang === 'hi'
            ? isPerm
              ? 'एडमिन अनुमति नहीं मिली। कृपया एडमिन Google अकाउंट से लॉगिन करें।'
              : 'स्टोर स्थिति सेव करने में दिक्कत आई। कृपया दोबारा कोशिश करें।'
            : isPerm
              ? 'Admin permission required to toggle store status.'
              : 'Failed to update store status. Please try again.',
      });
    } finally {
      setTogglingStoreStatus(false);
    }
  };
  const rawActiveTab = controlledActiveTab ?? internalActiveTab;
  const setActiveTab = (tab: AdminTab) => {
    if (onChangeTab) {
      onChangeTab(tab);
    } else {
      setInternalActiveTab(tab);
    }
  };
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [cartStatusFilter, setCartStatusFilter] = useState<'all' | AbandonedCart['status']>('all');
  const [recoveryCouponCode, setRecoveryCouponCode] = useState<string>('');
  const [orderScanQuery, setOrderScanQuery] = useState<string>('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>('packed');
  const [applyingBulk, setApplyingBulk] = useState(false);
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);
  const [stickerModal, setStickerModal] = useState<{
    open: boolean;
    tab: StickerTab;
    orderId?: string;
    productId?: string;
  }>({ open: false, tab: 'sku' });
  const [externalDeliveryModalOpen, setExternalDeliveryModalOpen] = useState(false);
  const [logoStudioOpen, setLogoStudioOpen] = useState(false);
  const [analyticsDrawerOpen, setAnalyticsDrawerOpen] = useState(false);
  const [editingWarrantyOrderId, setEditingWarrantyOrderId] = useState<string>('');
  const [warrantyMonthsInput, setWarrantyMonthsInput] = useState<string>('12');
  const [warrantySerialInput, setWarrantySerialInput] = useState<string>('');

  const isAuthorizedPartner = Boolean(
    !isAdmin &&
      partnerAccess &&
      partnerAccess.accessEnabled &&
      partnerAccess.status === 'active',
  );
  const partnerPerms = isAuthorizedPartner ? partnerAccess?.permissions : undefined;

  const canManageOrders = isAdmin || Boolean(partnerPerms?.canViewOrders);
  const canUsePosCrm = isAdmin || Boolean(partnerPerms?.canOpenPosCrm);
  const canManageCatalog = isAdmin || Boolean(partnerPerms?.canManageProducts);
  const canManageServices = isAdmin || Boolean(partnerPerms?.canManageServices);
  const canManageCoupons = isAdmin || Boolean(partnerPerms?.canManageCoupons);
  const canViewSettings = isAdmin || Boolean(partnerPerms?.canEditProfile);
  const canUseDeliverAnyWebsite = Boolean(canDeliverAnyWebsite ?? isAdmin);

  const hasAnyWorkspaceAccess =
    isAdmin ||
    (isAuthorizedPartner &&
      Boolean(
        partnerPerms?.canSeeBusinessOs ||
          partnerPerms?.canOpenPosCrm ||
          partnerPerms?.canManageProducts ||
          partnerPerms?.canManageServices ||
          partnerPerms?.canViewOrders ||
          partnerPerms?.canManageCoupons ||
          partnerPerms?.canEditProfile,
      ));

  const visibleNavItems = useMemo(() => {
    return NAV_ITEMS.filter((item) => {
      if (isAdmin) return true;
      switch (item.id) {
        case 'overview':
          return hasAnyWorkspaceAccess;
        case 'orders':
          return canManageOrders;
        case 'pos':
          return canUsePosCrm;
        case 'catalog':
          return canManageCatalog;
        case 'merchants':
          return false;
        case 'crm':
          return canUsePosCrm;
        case 'services':
          return canManageServices;
        case 'coupons':
          return canManageCoupons;
        case 'greeting_studio':
          return canManageCoupons || isAdmin;
        case 'collections_studio':
          return canManageCatalog || canManageCoupons || isAdmin;
        case 'smart_popups':
          return canManageCoupons || isAdmin;
        case 'delivery':
          return canManageOrders;
        case 'rider_ledger':
          return false;
        case 'staff':
          return false;
        case 'subscriptions':
          return canManageOrders;
        case 'support':
          return canManageOrders;
        case 'quick_tools':
          return hasAnyWorkspaceAccess;
        case 'link_sync':
          return isAdmin;
        case 'alerts':
          return isAdmin || canManageOrders;
        case 'settings':
          return canViewSettings;
        default:
          return false;
      }
    });
  }, [
    isAdmin,
    hasAnyWorkspaceAccess,
    canManageOrders,
    canUsePosCrm,
    canManageCatalog,
    canManageServices,
    canManageCoupons,
    canViewSettings,
  ]);

  const activeTab: AdminTab = visibleNavItems.some((item) => item.id === rawActiveTab)
    ? rawActiveTab
    : visibleNavItems[0]?.id || 'overview';

  // Local editable settings drafts
  const [pubDraft, setPubDraft] = useState<PublicStoreSettings>(settings);
  const [privDraft, setPrivDraft] = useState<PrivateIntegrationSettings>(privateSettings);
  const [pincodesInput, setPincodesInput] = useState(settings.allowedPincodes.join(', '));
  const [timeSlotsInput, setTimeSlotsInput] = useState(
    (settings.deliveryTimeSlots?.length ? settings.deliveryTimeSlots : DEFAULT_DELIVERY_TIME_SLOTS).join(', '),
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');
  const [walletDraftCustomerId, setWalletDraftCustomerId] = useState<string | null>(null);
  const [walletDraftType, setWalletDraftType] = useState<'credit' | 'debit'>('credit');
  const [walletDraftAmount, setWalletDraftAmount] = useState('');
  const [walletDraftReason, setWalletDraftReason] = useState('');
  const [walletSaving, setWalletSaving] = useState(false);
  const [podOrder, setPodOrder] = useState<Order | null>(null);
  const [deliveryChargeOrder, setDeliveryChargeOrder] = useState<Order | null>(null);
  const [deliveryRulesOpen, setDeliveryRulesOpen] = useState(false);
  const [orderPageFieldsOpen, setOrderPageFieldsOpen] = useState(false);
  const [orderSoundOpen, setOrderSoundOpen] = useState(false);
  const [productPageFieldsOpen, setProductPageFieldsOpen] = useState(false);
  const [popupPanelOpen, setPopupPanelOpen] = useState(false);
  const [savingRiderPopup, setSavingRiderPopup] = useState(false);
  const [riderPopupDraft, setRiderPopupDraft] = useState<RiderPopupConfig>(() => ({
    enabled: settings.riderPopupConfig?.enabled ?? true,
    autoOpenOnConfirm: settings.riderPopupConfig?.autoOpenOnConfirm ?? true,
    showContactNumber: settings.riderPopupConfig?.showContactNumber ?? true,
    showLiveLocation: settings.riderPopupConfig?.showLiveLocation ?? true,
    showVehicleInfo: settings.riderPopupConfig?.showVehicleInfo ?? true,
    customTitle:
      settings.riderPopupConfig?.customTitle || 'Delivery Partner Assigned & Live GPS',
    customMessage:
      settings.riderPopupConfig?.customMessage ||
      'Aapka order confirm ho gaya hai. Live rider location aur contact details neeche hain.',
  }));

  useEffect(() => {
    setPubDraft(settings);
    setPincodesInput(settings.allowedPincodes.join(', '));
    setTimeSlotsInput(
      (settings.deliveryTimeSlots?.length ? settings.deliveryTimeSlots : DEFAULT_DELIVERY_TIME_SLOTS).join(', '),
    );
    if (settings.riderPopupConfig) {
      setRiderPopupDraft({
        enabled: settings.riderPopupConfig.enabled ?? true,
        autoOpenOnConfirm: settings.riderPopupConfig.autoOpenOnConfirm ?? true,
        showContactNumber: settings.riderPopupConfig.showContactNumber ?? true,
        showLiveLocation: settings.riderPopupConfig.showLiveLocation ?? true,
        showVehicleInfo: settings.riderPopupConfig.showVehicleInfo ?? true,
        customTitle:
          settings.riderPopupConfig.customTitle || 'Delivery Partner Assigned & Live GPS',
        customMessage:
          settings.riderPopupConfig.customMessage ||
          'Aapka order confirm ho gaya hai. Live rider location aur contact details neeche hain.',
      });
    }
  }, [settings]);

  useEffect(() => {
    setPrivDraft(privateSettings);
  }, [privateSettings]);

  const productCategories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category?.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  // Coupon edit state
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);

  const metrics = useMemo(() => {
    const totalSales = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((s, o) => s + o.grandTotal, 0);
    const pendingOrders = orders.filter((o) => o.status === 'pending' || o.status === 'confirmed').length;
    const khataDue = customers.reduce((s, c) => s + Math.max(0, c.khataBalance), 0);
    const activeAbandoned = abandonedCarts.filter((a) => a.status !== 'recovered').length;
    return { totalSales, pendingOrders, khataDue, activeAbandoned };
  }, [orders, customers, abandonedCarts]);

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.stock <= 5)
        .sort((a, b) => a.stock - b.stock),
    [products],
  );

  const filteredOrders = useMemo(() => {
    const base =
      orderFilter === 'all'
        ? orders
        : orderFilter === 'returns'
          ? orders.filter(
              (o) =>
                o.status === 'return_requested' ||
                o.status === 'returned' ||
                o.status === 'refunded',
            )
          : orders.filter((o) => o.status === orderFilter || o.paymentMethod === orderFilter);
    const q = orderScanQuery.trim().replace(/\s+/g, '').toUpperCase();
    if (!q) return base;
    return base.filter(
      (o) =>
        o.orderNumber.replace(/\s+/g, '').toUpperCase().includes(q) ||
        (o.awbNumber || '').replace(/\s+/g, '').toUpperCase().includes(q) ||
        (o.deliveryOtp || '') === q,
    );
  }, [orders, orderFilter, orderScanQuery]);

  const handleAdminScanResult = (
    result: ParsedScanResult,
  ): { ok: boolean; message: string } => {
    const normalize = (v?: string) => (v || '').trim().replace(/\s+/g, '').toUpperCase();
    const token =
      result.kind === 'otp' && result.orderNumber
        ? result.orderNumber
        : result.kind === 'otp' && result.otp
          ? result.otp
          : result.code || result.raw;
    const normToken = normalize(token);

    const matched = orders.find(
      (o) =>
        normalize(o.orderNumber) === normToken ||
        normalize(o.awbNumber) === normToken ||
        (result.kind === 'otp' && o.deliveryOtp === result.otp) ||
        (normToken.length >= 4 &&
          (normalize(o.orderNumber).includes(normToken) ||
            normalize(o.awbNumber).includes(normToken))),
    );

    if (!matched) {
      return {
        ok: false,
        message: `No order found matching "${token}". Try another barcode or clear filters.`,
      };
    }

    setOrderFilter('all');
    setOrderScanQuery(matched.orderNumber);
    return {
      ok: true,
      message: `Found Order ${matched.orderNumber}${matched.awbNumber ? ` (AWB ${matched.awbNumber})` : ''}!`,
    };
  };

  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg('');
    try {
      const parsedPins = pincodesInput
        .split(/[,\s]+/)
        .map((p) => p.trim())
        .filter((p) => /^[0-9]{6}$/.test(p));
      const parsedSlots = timeSlotsInput
        .split(/[,\n]+/)
        .map((s) => s.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 10);
      const updatedPub: PublicStoreSettings = {
        ...pubDraft,
        allowedPincodes: parsedPins,
        deliveryTimeSlots: parsedSlots.length ? parsedSlots : DEFAULT_DELIVERY_TIME_SLOTS,
      };
      await onSaveSettings(updatedPub, privDraft);
      setSettingsSavedMsg('Settings saved to cloud and synced live to storefront & Android app.');
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleAllowedState = (st: string) => {
    setPubDraft((prev) => {
      const exists = prev.allowedStates.includes(st);
      return {
        ...prev,
        allowedStates: exists
          ? prev.allowedStates.filter((x) => x !== st)
          : [...prev.allowedStates, st],
      };
    });
  };

  const toggleCourier = (courier: string) => {
    setPrivDraft((prev) => {
      const exists = prev.activeCouriers.includes(courier);
      return {
        ...prev,
        activeCouriers: exists
          ? prev.activeCouriers.filter((c) => c !== courier)
          : [...prev.activeCouriers, courier],
      };
    });
  };

  const handleAssignCourier = async (order: Order, courier: string) => {
    const awb = courier ? generateAwbNumber(courier) : '';
    await onUpdateOrder(order, {
      courierPartner: courier,
      awbNumber: awb,
      status: order.status === 'pending' ? 'confirmed' : order.status,
    });
  };

  const handleAssignDeliveryBoy = async (order: Order, boyId: string) => {
    const boy = deliveryBoys.find((b) => b.id === boyId);
    if (!boy) {
      await onUpdateOrder(order, {
        deliveryBoyId: '',
        deliveryBoyName: '',
        deliveryBoyUid: '',
        deliveryBoyPhone: '',
        deliveryBoyVehicle: '',
      });
      return;
    }
    await onUpdateOrder(order, {
      deliveryBoyId: boy.id,
      deliveryBoyName: boy.name,
      deliveryBoyUid: boy.userUid || '',
      deliveryBoyPhone: boy.phone.slice(0, 20),
      deliveryBoyVehicle: (boy.vehicleNo || 'Delivery Bike').slice(0, 40),
      courierPartner: 'In-House Rider',
      status: order.status === 'pending' ? 'confirmed' : order.status,
    });
  };

  const handleSaveRiderPopupSettings = async () => {
    if (!onUpdateRiderPopupConfig) return;
    setSavingRiderPopup(true);
    try {
      await onUpdateRiderPopupConfig(riderPopupDraft);
    } finally {
      setSavingRiderPopup(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F9F9F8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <p className="text-xs font-medium text-emerald-900 mb-2">{settings.storeName} Business OS</p>
          <h1 className="text-2xl font-bold text-stone-900 mb-2">
            Admin, Merchant &amp; Staff Sign In
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed mb-6">
            Sign in with your authorized Google account to access POS billing, Khata ledger, live order alerts, CRM, Excel catalog upload, and Delivery Boy App.
          </p>
          <div className="space-y-3">
            {authNotice && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 text-left">
                {authNotice}
              </p>
            )}
            <button
              disabled={signingIn}
              onClick={onSignIn}
              className="w-full py-2.5 px-4 bg-emerald-900 text-white text-sm font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 transition-colors"
            >
              {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
            </button>
            <button
              onClick={onBackToStore}
              className="w-full py-2.5 px-4 border border-stone-200 text-stone-700 text-sm font-medium rounded-lg hover:bg-stone-50"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!hasAnyWorkspaceAccess) {
    return (
      <div className="min-h-screen bg-[#F9F9F8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
              Admin Approval Required
            </p>
            <h1 className="text-xl font-bold text-stone-900">
              Business OS Access Not Enabled
            </h1>
            <p className="text-xs text-stone-600 leading-relaxed">
              Signed in as <strong className="text-stone-900">{user.email}</strong>. Ask the Store Admin to add your email under{' '}
              <span className="font-semibold">Merchants &amp; Staff Access Control</span> and enable Business OS / POS &amp; CRM permissions.
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={onBackToStore}
              className="w-full py-2.5 px-4 bg-emerald-900 text-white text-sm font-semibold rounded-lg hover:bg-emerald-950"
            >
              Return to Storefront
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full py-2.5 px-4 border border-stone-200 text-stone-700 text-sm font-medium rounded-lg hover:bg-stone-50"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F9F8] text-stone-900 flex flex-col lg:flex-row">
      {/* Left Sidebar (240px on Desktop) */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-stone-200 flex flex-col shrink-0">
        <div className="h-16 px-4 border-b border-stone-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <StoreBrandLogo
              storeName={settings.storeName}
              logoUrl={settings.storeLogoUrl}
              fit={settings.storeLogoFit}
              shape={settings.storeLogoShape}
              size="sidebar"
            />
            <span className="text-sm font-bold tracking-tight text-stone-900 truncate">
              {settings.storeName} OS
            </span>
          </div>
          <button
            onClick={onBackToStore}
            title="View Storefront"
            className="p-1.5 text-stone-500 hover:text-emerald-900 rounded-lg hover:bg-stone-100 shrink-0"
          >
            <Store className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 text-left ${
                  active
                    ? 'bg-emerald-900 text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-stone-200 space-y-2">
          <div className="text-xs">
            <p className="font-semibold text-stone-900 truncate">{user.displayName || user.email}</p>
            <p className="text-stone-500">
              {isAdmin
                ? 'Owner / Admin Access'
                : partnerAccess?.role === 'staff'
                  ? `Staff · ${partnerAccess.businessName}`
                  : `Merchant · ${partnerAccess?.businessName || 'Partner'}`}
            </p>
          </div>
          <button
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-200 rounded-lg text-stone-700 hover:bg-stone-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            {ta.signOut}
          </button>
        </div>
      </aside>

      {/* Main Workspace Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Breadcrumb Bar */}
        <header className="h-16 bg-white border-b border-stone-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-stone-500 flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 truncate">
              <span>{ta.businessOs}</span>
              <span>/</span>
              <span className="font-semibold text-stone-900 truncate">
                {visibleNavItems.find((n) => n.id === activeTab)?.label || 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAdmin && (
              <div className="inline-flex items-center rounded-lg overflow-hidden border shadow-sm">
                <button
                  id="quick-store-toggle-btn"
                  type="button"
                  disabled={togglingStoreStatus}
                  onClick={handleQuickToggleStoreAvailability}
                  title={
                    adminLang === 'hi'
                      ? storeAvailability.isOnline
                        ? '1 क्लिक में स्टोर ऑफलाइन करें'
                        : '1 क्लिक में स्टोर ऑनलाइन करें'
                      : storeAvailability.isOnline
                        ? 'Click to take store OFFLINE immediately'
                        : 'Click to bring store ONLINE immediately'
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-60 ${
                    storeAvailability.isOnline
                      ? 'bg-emerald-50 text-emerald-950 hover:bg-rose-50 hover:text-rose-900'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <Power className="w-3.5 h-3.5 shrink-0" />
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      storeAvailability.isOnline ? 'bg-emerald-600 animate-pulse' : 'bg-amber-300'
                    }`}
                  />
                  {togglingStoreStatus
                    ? adminLang === 'hi'
                      ? 'बदल रहे हैं...'
                      : 'Updating...'
                    : storeAvailability.isOnline
                      ? adminLang === 'hi'
                        ? 'ऑनलाइन · ऑफलाइन करें'
                        : 'Online · Go Offline'
                      : adminLang === 'hi'
                        ? 'ऑफलाइन · ऑनलाइन करें'
                        : 'Offline · Go Online'}
                </button>
                <button
                  type="button"
                  onClick={() => setAvailabilityModalOpen(true)}
                  title={
                    adminLang === 'hi'
                      ? 'ऑटो टाइमिंग, बंद दिनों और री-ओपन संदेश की सेटिंग खोलें'
                      : 'Open schedule, closed days & reopen message settings'
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold bg-stone-50 text-stone-700 border-l border-stone-200 hover:bg-stone-100 whitespace-nowrap"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-stone-600" />
                  <span className="hidden xl:inline">
                    {adminLang === 'hi' ? 'टाइमिंग' : 'Schedule'}
                  </span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setAnalyticsDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-950 hover:bg-emerald-100 whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-800" />
              {adminLang === 'hi' ? 'एनालिटिक्स' : 'Analytics'}
            </button>
            <button
              onClick={onToggleMute}
              title={soundMuted ? 'Unmute order sound' : 'Mute order sound'}
              className="p-2 border border-stone-200 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-50"
            >
              {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-800" />}
            </button>
            <button
              onClick={onTestOrderAlert}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-200 text-xs font-medium rounded-lg hover:bg-stone-50 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-emerald-800" />
              {ta.testAlert}
            </button>
            <button
              onClick={onBackToStore}
              className="px-3.5 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800 whitespace-nowrap"
            >
              {ta.backToStore}
            </button>
            <LanguageToggleButton lang={adminLang} onChange={setAdminLang} />
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 p-6 max-w-[1360px] w-full mx-auto space-y-6">
          {storeToggleNotice && (
            <div
              role={storeToggleNotice.kind === 'err' ? 'alert' : 'status'}
              className={`px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
                storeToggleNotice.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <span>{storeToggleNotice.text}</span>
              <button
                type="button"
                onClick={() => setStoreToggleNotice(null)}
                className="text-xs underline shrink-0"
              >
                {adminLang === 'hi' ? 'बंद करें' : 'Dismiss'}
              </button>
            </div>
          )}
          <AdminQuickCommandBar
            lang={adminLang}
            isAdmin={isAdmin}
            storeOnline={storeAvailability.isOnline}
            togglingStore={togglingStoreStatus}
            onQuickToggleStore={handleQuickToggleStoreAvailability}
            pendingOrdersCount={orders.filter((o) => o.status === 'pending').length}
            orders={orders}
            products={products}
            customers={customers}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenRingtoneSettings={() => {
              setActiveTab('orders');
              setOrderSoundOpen(true);
            }}
            onOpenOrderPageEditor={() => {
              setActiveTab('orders');
              setOrderPageFieldsOpen(true);
            }}
            onOpenStoreAvailability={() => setAvailabilityModalOpen(true)}
            onTestOrderAlert={onTestOrderAlert}
          />
          {!isAdmin && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950">
              Signed in as{' '}
              <strong>
                {partnerAccess?.role === 'staff' ? 'Authorized Staff' : 'Authorized Merchant'}
              </strong>{' '}
              (<code>{user.email}</code>). You can access the modules enabled for your account by Admin.
            </div>
          )}

          {/* Seed Cloud Data Banner (explicit user action, <= 10 docs) */}
          {isAdmin && !hasCloudData && (
            <div className="bg-white border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-stone-900">
                  Initialize Cloud Database with Starter Business Data
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Save starter GST products, bookable services, coupons, Khata parties, and delivery riders into Firestore in one click.
                </p>
              </div>
              <button
                disabled={seeding}
                onClick={onSeedCloudData}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap shrink-0"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Saving to Firestore...' : 'Load Starter Data to Cloud'}
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <p className="text-xs text-stone-500">Gross Revenue (Web + POS)</p>
                  <p className="text-2xl font-bold text-stone-900 mt-1">{formatINR(metrics.totalSales)}</p>
                  <p className="text-[11px] text-stone-500 mt-1">{orders.length} total orders</p>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <p className="text-xs text-stone-500">Pending Dispatch</p>
                  <p className="text-2xl font-bold text-emerald-900 mt-1">{metrics.pendingOrders}</p>
                  <p className="text-[11px] text-stone-500 mt-1">Awaiting courier or rider</p>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <p className="text-xs text-stone-500">Khata Udhaar Receivable</p>
                  <p className="text-2xl font-bold text-amber-700 mt-1">{formatINR(metrics.khataDue)}</p>
                  <p className="text-[11px] text-stone-500 mt-1">{customers.length} CRM parties</p>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <p className="text-xs text-stone-500">Live Abandoned Carts</p>
                  <p className="text-2xl font-bold text-stone-900 mt-1">{metrics.activeAbandoned}</p>
                  <p className="text-[11px] text-stone-500 mt-1">Ready for WhatsApp recovery</p>
                </div>
              </div>

              {lowStockProducts.length > 0 && (
                <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-950">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <div>
                        <p className="text-xs sm:text-sm font-semibold">
                          Low Stock Alert ({lowStockProducts.length}{' '}
                          {lowStockProducts.length === 1 ? 'item' : 'items'})
                        </p>
                        <p className="text-[11px] text-amber-800 tabular-nums">
                          {lowStockProducts.filter((p) => p.stock === 0).length} out of stock ·{' '}
                          {lowStockProducts.filter((p) => p.stock > 0).length} with 5 or fewer units remaining
                        </p>
                      </div>
                    </div>
                    {canManageCatalog && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('catalog')}
                        className="px-3.5 py-1.5 bg-amber-900 text-white text-xs font-semibold rounded-lg hover:bg-amber-950 transition-colors whitespace-nowrap"
                      >
                        Restock in Catalogue
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {lowStockProducts.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="bg-white border border-amber-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-900 truncate">{item.name}</p>
                          <p className="text-[11px] text-stone-500 font-mono truncate">{item.sku}</p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                            item.stock === 0 ? 'text-rose-700' : 'text-amber-800'
                          }`}
                        >
                          {item.stock === 0 ? 'Out of stock' : `${item.stock} left`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <OverviewAnalyticsPanel orders={orders} settings={settings} />

              {isAdmin && (
                <DailyProfitGstCloseCard
                  orders={orders}
                  expenses={expenses}
                  grns={grns}
                  purchaseOrders={purchaseOrders}
                  suppliers={suppliers}
                  products={products}
                  settings={settings}
                  lang={adminLang}
                />
              )}

              {isAdmin && onAddExpense && onDeleteExpense && (
                <OverviewExpenseProfitPanel
                  orders={orders}
                  expenses={expenses}
                  riderLedgerEntries={riderLedgerEntries}
                  suppliers={suppliers}
                  products={products}
                  grns={grns}
                  purchaseOrders={purchaseOrders}
                  debitNotes={debitNotes}
                  settings={settings}
                  onAddExpense={onAddExpense}
                  onDeleteExpense={onDeleteExpense}
                  onSaveSupplier={onSaveSupplier}
                  onRecordSupplierPayment={onRecordSupplierPayment}
                  onDeleteSupplier={onDeleteSupplier}
                  onCreateDebitNote={onCreateDebitNote}
                  onUpdateDebitNoteStatus={onUpdateDebitNoteStatus}
                />
              )}

              {isAdmin && onSaveCashShift && (
                <CashRegisterShiftCard
                  orders={orders}
                  expenses={expenses}
                  riderLedgerEntries={riderLedgerEntries}
                  shifts={cashShifts}
                  settings={settings}
                  onSaveShift={onSaveCashShift}
                />
              )}

              {isAdmin && (
                <BankReconciliationCard
                  entries={bankReconciliations}
                  settings={settings}
                  onCreateEntry={onCreateBankRecon}
                  onUpdateStatus={onUpdateBankReconStatus}
                  onDeleteEntry={onDeleteBankRecon}
                />
              )}

              {isAdmin && (
                <DailySummaryCard
                  orders={orders}
                  expenses={expenses}
                  customers={customers}
                  products={products}
                  emiPlans={emiPlans}
                  settings={settings}
                />
              )}

              {(isAdmin || partnerPerms?.canOpenPosCrm || partnerPerms?.canViewOrders) && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <FeedbackNpsCard orders={orders} />
                  {onCreateCrmFollowUp && onToggleCrmFollowUpStatus && onDeleteCrmFollowUp && (
                    <CrmFollowupsCard
                      followUps={crmFollowUps}
                      customers={customers}
                      isAdmin={isAdmin}
                      onCreateFollowUp={onCreateCrmFollowUp}
                      onToggleStatus={onToggleCrmFollowUpStatus}
                      onDeleteFollowUp={onDeleteCrmFollowUp}
                    />
                  )}
                </div>
              )}

              {(isAdmin || partnerPerms?.canSeeBusinessOs || partnerPerms?.canOpenPosCrm || partnerPerms?.canViewOrders) && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <SupplierDueCalendarCard
                    suppliers={suppliers}
                    expenses={expenses}
                    purchaseOrders={purchaseOrders}
                    cheques={cheques}
                  />
                  {onCreateShopTask && onToggleShopTask && onDeleteShopTask && (
                    <ShopChecklistCard
                      tasks={shopTasks}
                      isAdmin={isAdmin}
                      onCreateTask={onCreateShopTask}
                      onToggleTask={onToggleShopTask}
                      onDeleteTask={onDeleteShopTask}
                    />
                  )}
                </div>
              )}

              {(isAdmin || partnerPerms?.canViewOrders || partnerPerms?.canOpenPosCrm) &&
                onCreateWarrantyRecord &&
                onUpdateWarrantyStatus &&
                onDeleteWarrantyRecord && (
                  <WarrantyTrackerCard
                    records={warrantyRecords}
                    customers={customers}
                    isAdmin={isAdmin}
                    onCreateRecord={onCreateWarrantyRecord}
                    onUpdateStatus={onUpdateWarrantyStatus}
                    onDeleteRecord={onDeleteWarrantyRecord}
                  />
                )}

              {isAdmin && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <ExpiryAlertsCard products={products} />
                  {onAnswerQuestion && onDeleteQuestion && (
                    <ProductQaAdminCard
                      questions={productQuestions}
                      onAnswerQuestion={onAnswerQuestion}
                      onDeleteQuestion={onDeleteQuestion}
                    />
                  )}
                </div>
              )}

              {isAdmin && (
                <LowStockReorderCard
                  products={products}
                  suppliers={suppliers}
                  settings={settings}
                />
              )}

              {isAdmin && (
                <RiderCodSettlementTable
                  deliveryBoys={deliveryBoys}
                  orders={orders}
                />
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 bg-white border border-stone-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-stone-900">Recent Incoming Orders</h3>
                    {canManageOrders && (
                      <button
                        onClick={() => setActiveTab('orders')}
                        className="text-xs font-medium text-emerald-900 hover:underline"
                      >
                        Manage All
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left">
                          <th className="py-2.5 px-4 font-medium">Order</th>
                          <th className="py-2.5 px-3 font-medium">Customer</th>
                          <th className="py-2.5 px-3 font-medium">Mode</th>
                          <th className="py-2.5 px-3 font-medium text-right">Total</th>
                          <th className="py-2.5 px-4 font-medium text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 tabular-nums">
                        {orders.slice(0, 6).map((o) => (
                          <tr key={o.id}>
                            <td className="py-3 px-4 font-mono font-semibold text-stone-900">
                              {o.orderNumber}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-stone-800">{o.customerName}</p>
                              <p className="text-[11px] text-stone-500">
                                {o.state} · {o.pincode}
                              </p>
                            </td>
                            <td className="py-3 px-3 uppercase font-mono text-stone-600">
                              {o.paymentMethod}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold">{formatINR(o.grandTotal)}</td>
                            <td className="py-3 px-4 text-right uppercase text-emerald-900 font-semibold">
                              {o.status.replace(/_/g, ' ')}
                            </td>
                          </tr>
                        ))}
                        {orders.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-stone-400">
                              No orders yet. Place a test order from the Storefront or POS Billing Counter to hear the live chime!
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-stone-900">Quick Operations</h3>
                  <div className="space-y-2 text-xs">
                    {canUsePosCrm && (
                      <button
                        onClick={() => setActiveTab('pos')}
                        className="w-full p-3 border border-stone-200 rounded-lg text-left hover:bg-stone-50 flex items-center justify-between"
                      >
                        <span className="font-medium text-stone-900">Open POS Billing Counter</span>
                        <span className="text-stone-400">GST + Khata</span>
                      </button>
                    )}
                    {canManageCatalog && (
                      <button
                        onClick={() => setActiveTab('catalog')}
                        className="w-full p-3 border border-stone-200 rounded-lg text-left hover:bg-stone-50 flex items-center justify-between"
                      >
                        <span className="font-medium text-stone-900">Excel Bulk Upload &amp; PDF Catalogue</span>
                        <span className="text-stone-400">.xlsx / .pdf</span>
                      </button>
                    )}
                    {(canManageCatalog || canManageOrders) && (
                      <button
                        type="button"
                        onClick={() =>
                          setStickerModal({
                            open: true,
                            tab: canManageCatalog ? 'sku' : 'awb',
                          })
                        }
                        className="w-full p-3 border border-stone-200 rounded-lg text-left hover:bg-stone-50 flex items-center justify-between"
                      >
                        <span className="font-medium text-stone-900 inline-flex items-center gap-2">
                          <Barcode className="w-4 h-4 text-emerald-800 shrink-0" />
                          Print SKU &amp; AWB Barcode Stickers
                        </span>
                        <span className="text-stone-400 whitespace-nowrap">Code 128 + QR</span>
                      </button>
                    )}
                    {canManageOrders && (
                      <button
                        onClick={() => setActiveTab('delivery')}
                        className="w-full p-3 border border-stone-200 rounded-lg text-left hover:bg-stone-50 flex items-center justify-between"
                      >
                        <span className="font-medium text-stone-900">Launch Delivery Boy App</span>
                        <span className="text-stone-400">{deliveryBoys.length} Riders</span>
                      </button>
                    )}
                    {canUseDeliverAnyWebsite && onCreateExternalDeliveryOrder && (
                      <button
                        type="button"
                        onClick={() => setExternalDeliveryModalOpen(true)}
                        className="w-full p-3 border border-emerald-200 bg-emerald-50/50 rounded-lg text-left hover:bg-emerald-50 flex items-center justify-between"
                      >
                        <span className="font-medium text-emerald-950">Deliver Any Website Product</span>
                        <span className="text-emerald-800">External Pickup</span>
                      </button>
                    )}
                    <button
                      onClick={onOpenAndroidPreview}
                      className="w-full p-3 border border-stone-200 rounded-lg text-left hover:bg-stone-50 flex items-center justify-between"
                    >
                      <span className="font-medium text-stone-900">Download App, Share QR &amp; Offline Site</span>
                      <span className="text-stone-400">1-Click / QR</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ORDERS & COURIER PARTNER ASSIGNMENT */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-stone-900">
                    Orders, GST Bills &amp; Courier / Rider Assignment
                  </h2>
                  <p className="text-xs text-stone-500">
                    Assign Delhivery / Shiprocket / BlueDart AWB or dispatch to an in-house Delivery Boy.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryRulesOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-semibold rounded-lg whitespace-nowrap ${
                      deliveryRulesOpen
                        ? 'bg-emerald-900 border-emerald-900 text-white'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {adminLang === 'hi'
                      ? deliveryRulesOpen ? 'डिलीवरी नियम बंद करें' : 'डिलीवरी चार्ज नियम'
                      : deliveryRulesOpen ? 'Hide Delivery Rules' : 'Delivery Charge Rules'}
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setOrderPageFieldsOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-semibold rounded-lg whitespace-nowrap ${
                        orderPageFieldsOpen
                          ? 'bg-emerald-900 border-emerald-900 text-white'
                          : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      {adminLang === 'hi'
                        ? orderPageFieldsOpen ? 'ऑर्डर पेज सेटिंग बंद करें' : 'ऑर्डर पेज कस्टमाइज़ (ड्रैग & ड्रॉप)'
                        : orderPageFieldsOpen ? 'Hide Order Page Editor' : 'Customize Order Page'}
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setOrderSoundOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-semibold rounded-lg whitespace-nowrap ${
                        orderSoundOpen
                          ? 'bg-emerald-900 border-emerald-900 text-white'
                          : 'bg-violet-50 border-violet-300 text-violet-950 hover:bg-violet-100'
                      }`}
                    >
                      <Music className="w-3.5 h-3.5" />
                      {adminLang === 'hi'
                        ? orderSoundOpen ? 'रिंगटोन सेटिंग बंद करें' : 'ऑर्डर रिंगटोन और टाइमर'
                        : orderSoundOpen ? 'Hide Ringtone Settings' : 'Order Ringtone & Timer'}
                    </button>
                  )}
                  {isAdmin && onUpdateRiderPopupConfig && (
                    <button
                      type="button"
                      onClick={() => setPopupPanelOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {popupPanelOpen ? 'Hide Rider Popup Editor' : 'Rider Popup Settings (Add / Hide / Edit)'}
                    </button>
                  )}
                  {canUseDeliverAnyWebsite && onCreateExternalDeliveryOrder && (
                    <button
                      type="button"
                      onClick={() => setExternalDeliveryModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800 whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5 text-emerald-300" />
                      Deliver Any Website Product
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Scan Waybill / OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => setStickerModal({ open: true, tab: 'awb' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
                  >
                    <Barcode className="w-3.5 h-3.5 text-emerald-800" />
                    AWB Stickers
                  </button>
                  <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg text-xs overflow-x-auto">
                    {['all', 'pending', 'confirmed', 'out_for_delivery', 'delivered', 'returns', 'cod', 'partial'].map(
                      (flt) => (
                        <button
                          key={flt}
                          onClick={() => setOrderFilter(flt)}
                          className={`px-2.5 py-1 rounded-md font-medium capitalize whitespace-nowrap ${
                            orderFilter === flt ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                          }`}
                        >
                          {flt.replace(/_/g, ' ')}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>

              {deliveryRulesOpen && (
                <DeliveryChargeRulesCard
                  settings={settings}
                  onSaveToCloud={onSaveDeliveryChargeRules}
                  onClose={() => setDeliveryRulesOpen(false)}
                />
              )}

              {isAdmin && orderPageFieldsOpen && (
                <OrderPageFieldsSettingsCard
                  initialConfig={settings.orderPageConfig}
                  onSaveToCloud={async (nextCfg) => {
                    await onSaveSettings(
                      { ...settings, orderPageConfig: nextCfg },
                      privateSettings,
                    );
                  }}
                  onClose={() => setOrderPageFieldsOpen(false)}
                />
              )}

              {isAdmin && orderSoundOpen && (
                <OrderRingtoneSettingsCard
                  initialEnabled={settings.orderSoundEnabled}
                  initialConfig={settings.orderSoundConfig}
                  onSaveToCloud={async (nextSoundCfg) => {
                    await handleSaveOrderSoundSafe(nextSoundCfg);
                  }}
                  onClose={() => setOrderSoundOpen(false)}
                />
              )}

              <RouteManifestCard orders={orders} settings={settings} />

              {onCreateQuotation &&
                onUpdateQuotationStatus &&
                onConvertQuotationToOrder &&
                onDeleteQuotation && (
                  <QuotationsCard
                    quotations={quotations}
                    products={products}
                    customers={customers}
                    settings={settings}
                    isAdmin={isAdmin}
                    onCreateQuotation={onCreateQuotation}
                    onUpdateQuotationStatus={onUpdateQuotationStatus}
                    onConvertQuotationToOrder={onConvertQuotationToOrder}
                    onDeleteQuotation={onDeleteQuotation}
                  />
                )}

              <BulkInquiriesCard
                inquiries={bulkInquiries}
                settings={settings}
                isAdmin={isAdmin}
                onUpdateStatus={onUpdateBulkInquiryStatus}
                onConvertToQuotation={onConvertInquiryToQuotation}
                onDelete={onDeleteBulkInquiry}
              />

              {orderScanQuery && (
                <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 text-xs text-emerald-950">
                  <span className="font-medium font-mono">
                    Showing scanned match: {orderScanQuery} ({filteredOrders.length}{' '}
                    {filteredOrders.length === 1 ? 'order' : 'orders'})
                  </span>
                  <button
                    type="button"
                    onClick={() => setOrderScanQuery('')}
                    className="font-semibold text-emerald-900 underline whitespace-nowrap"
                  >
                    Clear Scan Filter
                  </button>
                </div>
              )}

              {isAdmin && popupPanelOpen && onUpdateRiderPopupConfig && (
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-emerald-950">
                        Buyer Panel: Rider Info Auto-Popup Control (Add / Hide / Edit)
                      </p>
                      <p className="text-[11px] text-emerald-800">
                        Controls the popup that automatically opens for buyers once Admin/Merchant confirms an order.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingRiderPopup}
                      onClick={handleSaveRiderPopupSettings}
                      className="px-3.5 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
                    >
                      {savingRiderPopup ? 'Saving...' : 'Save Popup Controls'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <label className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={riderPopupDraft.enabled}
                        onChange={(e) =>
                          setRiderPopupDraft((d) => ({ ...d, enabled: e.target.checked }))
                        }
                      />
                      <span className="font-semibold text-stone-800">Show Rider Popup (Master)</span>
                    </label>
                    <label className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={riderPopupDraft.autoOpenOnConfirm}
                        onChange={(e) =>
                          setRiderPopupDraft((d) => ({ ...d, autoOpenOnConfirm: e.target.checked }))
                        }
                      />
                      <span>Auto-Open on Order Confirm</span>
                    </label>
                    <label className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={riderPopupDraft.showContactNumber}
                        onChange={(e) =>
                          setRiderPopupDraft((d) => ({ ...d, showContactNumber: e.target.checked }))
                        }
                      />
                      <span>Show Rider Phone Number</span>
                    </label>
                    <label className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={riderPopupDraft.showLiveLocation}
                        onChange={(e) =>
                          setRiderPopupDraft((d) => ({ ...d, showLiveLocation: e.target.checked }))
                        }
                      />
                      <span>Show Rider Live GPS</span>
                    </label>
                    <label className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={riderPopupDraft.showVehicleInfo}
                        onChange={(e) =>
                          setRiderPopupDraft((d) => ({ ...d, showVehicleInfo: e.target.checked }))
                        }
                      />
                      <span>Show Vehicle Number</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Popup Header Title (Editable)
                      </label>
                      <input
                        value={riderPopupDraft.customTitle}
                        onChange={(e) =>
                          setRiderPopupDraft((d) => ({ ...d, customTitle: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 bg-white border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Popup Message to Buyer (Editable)
                      </label>
                      <input
                        value={riderPopupDraft.customMessage}
                        onChange={(e) =>
                          setRiderPopupDraft((d) => ({ ...d, customMessage: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 bg-white border border-stone-200 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {canManageOrders && onSaveRiderOrderAcceptConfig && (
                <RiderOrderAcceptSettingsCard
                  initialConfig={settings.riderOrderAcceptConfig}
                  orderSoundConfig={settings.orderSoundConfig}
                  deliveryBoys={deliveryBoys}
                  storeName={settings.storeName}
                  storeHubAddress={[
                    settings.storeAddress,
                    settings.storeCity,
                    settings.storeState,
                    settings.storePincode,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  sampleOrder={
                    orders.find((o) => o.status !== 'cancelled' && !o.deliveryBoyId) ||
                    orders.find((o) => o.status !== 'cancelled') ||
                    null
                  }
                  onSaveConfig={onSaveRiderOrderAcceptConfig}
                  onTriggerTestBroadcast={onTestOrderAlert}
                />
              )}

              {canManageOrders && onSaveOrderAutoAlertConfig && (
                <OrderAutoAlertSettingsCard
                  initialConfig={settings.orderAutoAlertConfig}
                  storeName={settings.storeName}
                  defaultEmail={user?.email || ''}
                  defaultPhone={settings.whatsappNumber}
                  onSaveConfig={onSaveOrderAutoAlertConfig}
                />
              )}

              {canManageOrders && onSaveOrderSuccessAutomationConfig && (
                <OrderSuccessAutomationSettingsCard
                  initialConfig={settings.orderSuccessAutomationConfig}
                  settings={settings}
                  products={products}
                  sampleOrder={orders.find((o) => o.status !== 'cancelled') || null}
                  lang={adminLang}
                  onSaveConfig={onSaveOrderSuccessAutomationConfig}
                />
              )}

              {canManageOrders && (
                <UpiVerificationQueueCard
                  orders={orders}
                  bookings={bookings}
                  storeName={settings.storeName}
                  lang={adminLang}
                  canManageServices={canManageServices}
                  onUpdateOrder={onUpdateOrder}
                  onUpdateBooking={onUpdateBooking}
                />
              )}

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
                  No orders match this filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Bulk Selection & Dispatch Manifest Toolbar */}
                  <div className="bg-white border border-stone-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <label className="inline-flex items-center gap-2 font-medium text-stone-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={
                          filteredOrders.length > 0 &&
                          filteredOrders.every((o) => selectedOrderIds.includes(o.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedOrderIds(filteredOrders.map((o) => o.id));
                          } else {
                            setSelectedOrderIds([]);
                          }
                        }}
                        className="rounded border-stone-300 text-emerald-900 focus:ring-emerald-900"
                      />
                      <span>
                        {selectedOrderIds.length > 0
                          ? `${selectedOrderIds.length} selected`
                          : `Select all ${filteredOrders.length} orders`}
                      </span>
                    </label>
                    {selectedOrderIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {canManageOrders && (
                          <>
                            <select
                              value={bulkStatus}
                              onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}
                              aria-label="Bulk order status"
                              className="px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-stone-800"
                            >
                              <option value="confirmed">Confirmed</option>
                              <option value="packed">Packed</option>
                              <option value="shipped">Shipped</option>
                              <option value="out_for_delivery">Out for Delivery</option>
                            </select>
                            <button
                              type="button"
                              disabled={applyingBulk}
                              onClick={async () => {
                                setApplyingBulk(true);
                                try {
                                  const targets = orders.filter((o) =>
                                    selectedOrderIds.includes(o.id),
                                  );
                                  for (const ord of targets) {
                                    await onUpdateOrder(ord, { status: bulkStatus });
                                  }
                                  setSelectedOrderIds([]);
                                } finally {
                                  setApplyingBulk(false);
                                }
                              }}
                              className="px-3 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                            >
                              {applyingBulk ? 'Updating...' : 'Apply Status'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const targets = orders.filter((o) =>
                              selectedOrderIds.includes(o.id),
                            );
                            downloadDispatchManifestPdf(targets, settings);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 text-stone-800 font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5 text-emerald-800" />
                          Dispatch Manifest PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedOrderIds([])}
                          className="px-2.5 py-1.5 text-stone-500 hover:text-stone-900 font-medium"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {filteredOrders.map((order) => {
                    const isOrderActive = order.status !== 'delivered' && order.status !== 'cancelled';
                    const hasCustomerLive =
                      isOrderActive && isValidLatLng(order.customerLiveLat, order.customerLiveLng);
                    const navLat = hasCustomerLive ? order.customerLiveLat : order.dropLat;
                    const navLng = hasCustomerLive ? order.customerLiveLng : order.dropLng;
                    const dropMapsUrl = buildGoogleMapsDirectionsUrl({
                      originLat: order.pickupLat,
                      originLng: order.pickupLng,
                      originAddress: order.pickupAddress,
                      lat: navLat,
                      lng: navLng,
                      address:
                        order.dropFormattedAddress ||
                        `${order.address}, ${order.city || ''} ${order.state} ${order.pincode}`,
                    });
                    const pickupMapsUrl = buildGoogleMapsPinUrl({
                      lat: order.pickupLat,
                      lng: order.pickupLng,
                      address:
                        order.pickupAddress ||
                        `${settings.storeAddress}, ${settings.storeCity}, ${settings.storePincode}`,
                    });

                    return (
                      <div
                        key={order.id}
                        className="bg-white border border-stone-200 rounded-xl p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                              <input
                                type="checkbox"
                                checked={selectedOrderIds.includes(order.id)}
                                onChange={(e) =>
                                  setSelectedOrderIds((prev) =>
                                    e.target.checked
                                      ? [...prev, order.id]
                                      : prev.filter((id) => id !== order.id),
                                  )
                                }
                                aria-label={`Select order ${order.orderNumber}`}
                                className="rounded border-stone-300 text-emerald-900 focus:ring-emerald-900"
                              />
                              <span className="font-mono font-bold text-stone-900">
                                {order.orderNumber}
                              </span>
                              <span>·</span>
                              <span>{order.channel.toUpperCase()}</span>
                              <span>·</span>
                              <span>{order.paymentMethod.toUpperCase()}</span>
                              <span>·</span>
                              <span className="font-mono">
                                Paid {formatINR(order.amountPaid)} / Due {formatINR(order.balanceDue)}
                              </span>
                              <span>·</span>
                              <span className="font-mono text-emerald-900 font-semibold">
                                Del. Fee {formatINR(order.shippingFee || 0)}
                              </span>
                              {(order.externalProductUrl || order.pickupSourceName) && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-900 rounded font-semibold">
                                  <Globe className="w-3 h-3" />
                                  {order.pickupSourceName || 'Website Delivery'}
                                </span>
                              )}
                              {hasCustomerLive && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-900 rounded font-semibold">
                                  <LocateFixed className="w-3 h-3" />
                                  Customer Live GPS
                                </span>
                              )}
                              {order.riderArrivedAtDrop && isOrderActive && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 border border-amber-300 text-amber-950 rounded font-semibold">
                                  <BellRing className="w-3 h-3" />
                                  Doorbell Rung · OTP {order.deliveryOtp}
                                </span>
                              )}
                              {!order.riderArrivedAtDrop && order.geofenceAlertSent && isOrderActive && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-900 rounded font-semibold">
                                  <Navigation className="w-3 h-3" />
                                  500m Alert Sent
                                  {typeof order.geofenceDistanceMeters === 'number'
                                    ? ` (~${Math.round(order.geofenceDistanceMeters)} m)`
                                    : ''}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-stone-900 mt-1">
                              {order.customerName} ({order.customerPhone})
                            </p>
                            <p className="text-xs text-stone-600">
                              Manual: {order.address}, {order.city || ''} {order.state} — {order.pincode}
                              {order.distanceKm ? ` (${order.distanceKm} km)` : ''}
                            </p>
                            {order.dropFormattedAddress && (
                              <p className="text-xs text-emerald-900 font-medium mt-0.5">
                                Exact Browser/Geo Drop: {order.dropFormattedAddress}
                                {order.locationSource ? ` [${order.locationSource.replace(/_/g, ' ')}]` : ''}
                              </p>
                            )}
                            {hasCustomerLive && (
                              <p className="text-[11px] font-mono text-sky-800 mt-0.5">
                                Live Customer GPS: {order.customerLiveLat?.toFixed(5)}, {order.customerLiveLng?.toFixed(5)}
                              </p>
                            )}
                            {order.pickupAddress && (
                              <p className="text-[11px] text-stone-500 mt-0.5">
                                Pickup Hub: {order.pickupAddress}
                              </p>
                            )}
                            {order.deliveryTimeSlot && (
                              <p className="text-[11px] text-emerald-900 font-medium mt-0.5">
                                Delivery Slot: {order.deliveryTimeSlot}
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <a
                                href={dropMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 text-white text-[11px] font-semibold rounded-md hover:bg-blue-700"
                              >
                                <Navigation className="w-3 h-3" />
                                Open Drop in Google Maps
                              </a>
                              <a
                                href={pickupMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-100 border border-stone-200 text-stone-800 text-[11px] font-semibold rounded-md hover:bg-stone-200"
                              >
                                <MapPin className="w-3 h-3 text-emerald-800" />
                                Open Pickup in Maps
                              </a>
                              {order.externalProductUrl && (
                                <a
                                  href={order.externalProductUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  Website Product Link
                                </a>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-stone-900 tabular-nums mr-1">
                              {formatINR(order.grandTotal)}
                            </span>
                            {canManageOrders && isOrderActive && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateOrder(order, { hideRiderPopup: !order.hideRiderPopup })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 border text-xs font-semibold rounded-lg ${
                                    order.hideRiderPopup
                                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                                      : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                                  }`}
                                >
                                  {order.hideRiderPopup ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                  {order.hideRiderPopup ? 'Popup Hidden' : 'Hide Popup'}
                                </button>
                                {onTriggerRiderArrival && (
                                  <button
                                    type="button"
                                    onClick={() => onTriggerRiderArrival(order)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700"
                                  >
                                    <BellRing className="w-3.5 h-3.5" />
                                    Ring Buyer Bell &amp; OTP
                                  </button>
                                )}
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setStickerModal({
                                  open: true,
                                  tab: 'awb',
                                  orderId: order.id,
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-stone-200 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
                              title="Print AWB barcode sticker for this order"
                            >
                              <Barcode className="w-3.5 h-3.5 text-emerald-800" />
                              Label
                            </button>
                            <button
                              onClick={() => downloadGstInvoicePdf(order, settings)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-stone-200 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" />
                              GST Bill
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadPackingSlipPdf(order, settings)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-200 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
                              title="Download printable warehouse packing slip"
                            >
                              <FileText className="w-3.5 h-3.5 text-stone-600" />
                              Packing Slip
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadEwayBillSummaryPdf(order, settings)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 border text-xs font-semibold rounded-lg whitespace-nowrap ${
                                order.grandTotal >= 50000
                                  ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                                  : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                              }`}
                              title="Download GST E-Way Bill draft summary PDF"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              E-Way PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => exportEwayBillJson(order, settings)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                              title="Export NIC GST E-Way Bill portal-ready JSON (v1.0.0421)"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              E-Way JSON
                            </button>
                            {canManageOrders && (
                              <button
                                type="button"
                                onClick={() => setDeliveryChargeOrder(order)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                                title="Calculate & collect delivery charge by distance, pincode, state, weight, or dimensions"
                              >
                                <IndianRupee className="w-3.5 h-3.5" />
                                Delivery Charge
                              </button>
                            )}
                            {(order.status === 'delivered' ||
                              order.status === 'out_for_delivery' ||
                              Boolean(order.podSignatureDataUrl) ||
                              Boolean(order.podPhotoDataUrl)) &&
                              (canManageOrders ||
                                Boolean(order.podSignatureDataUrl) ||
                                Boolean(order.podPhotoDataUrl)) && (
                                <button
                                  type="button"
                                  onClick={() => setPodOrder(order)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 border text-xs font-semibold rounded-lg whitespace-nowrap ${
                                    order.podSignatureDataUrl || order.podPhotoDataUrl
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                      : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                                  }`}
                                  title={
                                    order.podSignatureDataUrl || order.podPhotoDataUrl
                                      ? 'View, download, or update Proof of Delivery signature & photo'
                                      : 'Capture Proof of Delivery signature & photo'
                                  }
                                >
                                  <PenLine className="w-3.5 h-3.5" />
                                  {order.podSignatureDataUrl || order.podPhotoDataUrl
                                    ? 'View POD'
                                    : 'POD / Photo'}
                                </button>
                              )}
                            <a
                              href={buildWhatsAppLink(
                                order.customerPhone,
                                `Namaste ${order.customerName}, update on Order ${order.orderNumber}: Status is ${order.status.replace(/_/g, ' ').toUpperCase()}.${order.awbNumber ? ` Courier: ${order.courierPartner}, AWB: ${order.awbNumber}.` : ''}${order.deliveryBoyName ? ` Delivery Partner: ${order.deliveryBoyName}${order.deliveryBoyPhone ? ` (${order.deliveryBoyPhone})` : ''}.` : ''}`,
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div>
                            <label className="block text-stone-500 mb-1">Order Status</label>
                            <select
                              disabled={!canManageOrders}
                              value={order.status}
                              onChange={(e) =>
                                onUpdateOrder(order, { status: e.target.value as OrderStatus })
                              }
                              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-medium"
                            >
                              <option value="pending">Pending</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="packed">Packed</option>
                              <option value="shipped">Shipped</option>
                              <option value="out_for_delivery">Out for Delivery</option>
                              <option value="delivered">Delivered</option>
                              <option value="return_requested">Return Requested</option>
                              <option value="returned">Returned</option>
                              <option value="refunded">Refunded</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-stone-500 mb-1">
                              Courier Partner Integration {order.awbNumber ? `(AWB: ${order.awbNumber})` : ''}
                            </label>
                            <select
                              disabled={!canManageOrders}
                              value={order.courierPartner || ''}
                              onChange={(e) => handleAssignCourier(order, e.target.value)}
                              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                            >
                              <option value="">-- Select Courier Partner --</option>
                              {privateSettings.activeCouriers.map((cp) => (
                                <option key={cp} value={cp}>
                                  {cp} (Auto-Generate AWB)
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-stone-500 mb-1">
                              Assign Delivery Boy App
                            </label>
                            <select
                              disabled={!canManageOrders}
                              value={order.deliveryBoyId || ''}
                              onChange={(e) => handleAssignDeliveryBoy(order, e.target.value)}
                              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                            >
                              <option value="">-- Assign In-House Rider --</option>
                              {deliveryBoys.map((boy) => (
                                <option key={boy.id} value={boy.id}>
                                  {boy.name} ({boy.zone})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Warranty & Serial Number Tracker */}
                        <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            {order.warrantyMonths || order.warrantyExpiresAt || order.serialNumbers ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                  order.warrantyExpiresAt &&
                                  order.warrantyExpiresAt < new Date().toISOString().slice(0, 10)
                                    ? 'bg-stone-100 text-stone-600 border-stone-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {order.warrantyMonths ? `${order.warrantyMonths} mo warranty` : 'Warranty'}
                                {order.warrantyExpiresAt ? ` · Till ${order.warrantyExpiresAt}` : ''}
                              </span>
                            ) : (
                              <span className="text-[11px] text-stone-400 inline-flex items-center gap-1">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                No warranty / serial logged
                              </span>
                            )}
                            {order.serialNumbers && (
                              <span className="font-mono text-[11px] text-stone-700 bg-stone-100 px-2 py-0.5 rounded">
                                S/N: {order.serialNumbers}
                              </span>
                            )}
                          </div>
                          {canManageOrders &&
                            (editingWarrantyOrderId === order.id ? (
                              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                                <input
                                  type="number"
                                  min="0"
                                  max="120"
                                  value={warrantyMonthsInput}
                                  onChange={(e) => setWarrantyMonthsInput(e.target.value)}
                                  placeholder="Months"
                                  className="w-20 px-2 py-1 border border-stone-300 rounded-lg text-[11px] tabular-nums"
                                />
                                <input
                                  type="text"
                                  value={warrantySerialInput}
                                  onChange={(e) => setWarrantySerialInput(e.target.value)}
                                  placeholder="Serial / IMEI no."
                                  className="w-40 px-2 py-1 border border-stone-300 rounded-lg text-[11px] font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const months = Math.max(0, Math.round(Number(warrantyMonthsInput) || 0));
                                    const expiresAt = months > 0 ? computeWarrantyExpiry(order.createdAt, months) : '';
                                    await onUpdateOrder(order, {
                                      warrantyMonths: months || undefined,
                                      warrantyExpiresAt: expiresAt || undefined,
                                      serialNumbers: warrantySerialInput.trim() || undefined,
                                    });
                                    setEditingWarrantyOrderId('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingWarrantyOrderId('')}
                                  className="px-2 py-1 rounded-lg border border-stone-200 text-stone-600 text-[11px] font-semibold whitespace-nowrap"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingWarrantyOrderId(order.id);
                                  setWarrantyMonthsInput(String(order.warrantyMonths ?? 12));
                                  setWarrantySerialInput(order.serialNumbers || '');
                                }}
                                className="text-[11px] font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                              >
                                {order.warrantyMonths || order.serialNumbers
                                  ? 'Edit Serial / Warranty'
                                  : '+ Add Serial / Warranty'}
                              </button>
                            ))}
                        </div>

                        {(order.podSignatureDataUrl || order.podPhotoDataUrl) && (
                          <div className="pt-2.5 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3 text-xs bg-emerald-50/70 border border-emerald-200/80 rounded-lg px-3 py-2">
                            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                              {order.podSignatureDataUrl && (
                                <img
                                  src={order.podSignatureDataUrl}
                                  alt={`POD signature for ${order.orderNumber}`}
                                  className="h-11 w-24 sm:w-28 bg-white rounded border border-emerald-200 object-contain p-0.5 shrink-0"
                                />
                              )}
                              {order.podPhotoDataUrl && (
                                <img
                                  src={order.podPhotoDataUrl}
                                  alt={`POD photo for ${order.orderNumber}`}
                                  className="h-11 w-16 bg-white rounded border border-emerald-200 object-cover shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-emerald-950 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                  <span className="truncate">
                                    Proof of Delivery Verified
                                    {order.podSignatureDataUrl && order.podPhotoDataUrl
                                      ? ' (Signature + Photo)'
                                      : order.podPhotoDataUrl
                                        ? ' (Photo)'
                                        : ''}
                                  </span>
                                </p>
                                <p className="text-[11px] text-emerald-800 truncate">
                                  {order.podSignatureDataUrl ? 'Signed by' : 'Received by'}{' '}
                                  {order.podRecipientName || order.customerName}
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
                            </div>
                            <button
                              type="button"
                              onClick={() => setPodOrder(order)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-[11px] font-semibold hover:bg-emerald-100 whitespace-nowrap"
                            >
                              <PenLine className="w-3 h-3" />
                              {canManageOrders ? 'View / Edit POD' : 'View / Download'}
                            </button>
                          </div>
                        )}

                        {(order.status === 'return_requested' ||
                          order.status === 'returned' ||
                          order.status === 'refunded' ||
                          Boolean(order.returnReason)) && (
                          <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3 text-xs bg-amber-50/60 border border-amber-200/70 rounded-lg px-3 py-2.5">
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-semibold text-amber-950 flex items-center gap-1.5">
                                <RotateCcw className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                {order.status === 'return_requested'
                                  ? 'Buyer Return / Refund Request'
                                  : order.status === 'refunded'
                                    ? `Refunded (${formatINR(order.refundAmount ?? order.grandTotal)})`
                                    : 'Order Returned'}
                                {order.restockedAt && (
                                  <span className="text-[11px] font-medium text-emerald-800 ml-1">
                                    · Stock Restocked
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-amber-900">
                                Reason: {order.returnReason || 'Not specified'}
                                {order.returnNote ? ` — "${order.returnNote}"` : ''}
                              </p>
                              {Boolean(order.walletAmountUsed && order.walletAmountUsed > 0) && (
                                <p className="text-[11px] font-semibold text-emerald-800 tabular-nums">
                                  Store wallet credit requested at checkout: {formatINR(order.walletAmountUsed || 0)}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => downloadGstCreditNotePdf(order, settings)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-rose-200 text-rose-900 font-semibold rounded-lg hover:bg-rose-50 whitespace-nowrap"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Credit Note PDF
                              </button>
                              {canManageOrders && onProcessReturnOrder && order.status !== 'refunded' && (
                                <>
                                  {order.status === 'return_requested' && (
                                    <button
                                      type="button"
                                      onClick={() => setQcOrder(order)}
                                      className="px-2.5 py-1.5 bg-white border border-amber-300 text-amber-950 font-semibold rounded-lg hover:bg-amber-100 whitespace-nowrap"
                                    >
                                      {order.restockedAt ? 'QC & Mark Returned' : 'Return QC & Restock'}
                                    </button>
                                  )}
                                  {onAdjustWallet && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const matched = customers.find(
                                          (c) =>
                                            c.id === order.customerId ||
                                            c.ownerUid === order.customerId ||
                                            c.phone === order.customerPhone,
                                        );
                                        if (!matched) return;
                                        const amt = Math.max(0, Number(order.refundAmount ?? order.grandTotal) || 0);
                                        if (amt <= 0) return;
                                        const ok = await onAdjustWallet({
                                          customer: matched,
                                          entryType: 'credit',
                                          amount: amt,
                                          reason: `Refund to wallet for ${order.orderNumber}`,
                                          referenceOrder: order.orderNumber,
                                        });
                                        if (ok) {
                                          await onProcessReturnOrder(
                                            order,
                                            'refunded',
                                            !order.restockedAt,
                                            amt,
                                          );
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 whitespace-nowrap"
                                    >
                                      <Wallet className="w-3.5 h-3.5" />
                                      Refund to Wallet
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onProcessReturnOrder(
                                        order,
                                        'refunded',
                                        !order.restockedAt,
                                        order.grandTotal,
                                      )
                                    }
                                    className="px-2.5 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                                  >
                                    {order.restockedAt
                                      ? `Mark Refunded (${formatINR(order.grandTotal)})`
                                      : `Refund + Auto Restock (${formatINR(order.grandTotal)})`}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: POS BILLING & KHATA */}
          {activeTab === 'pos' && (
            <div className="space-y-6">
              <PosKhataModule
                products={products}
                customers={customers}
                khataEntries={khataEntries}
                settings={settings}
                coupons={coupons}
                orders={orders}
                onCreatePosOrder={onCreatePosOrder}
                onAddCustomer={onAddCustomer}
                onRecordKhata={onRecordKhata}
              />
              {onCreateEmiPlan && onMarkEmiPaid && onDeleteEmiPlan && (
                <EmiPlansCard
                  emiPlans={emiPlans}
                  customers={customers}
                  orders={orders}
                  settings={settings}
                  isAdmin={isAdmin}
                  onCreateEmiPlan={onCreateEmiPlan}
                  onMarkEmiPaid={onMarkEmiPaid}
                  onDeleteEmiPlan={onDeleteEmiPlan}
                />
              )}
            </div>
          )}

          {/* TAB 4: PRODUCTS, EXCEL BULK & PDF CATALOGUE */}
          {activeTab === 'catalog' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-200 rounded-xl px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-stone-900">
                    Printable Product SKU &amp; AWB Barcode Stickers
                  </p>
                  <p className="text-xs text-stone-500">
                    Generate thermal 50×25 mm, 100×60 mm, or A4 3×8 barcode sheets ready for the camera scanner.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProductPageFieldsOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                      productPageFieldsOpen
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                        : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-50'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4 text-emerald-800" />
                    {adminLang === 'hi'
                      ? productPageFieldsOpen
                        ? 'प्रोडक्ट पेज कंट्रोल बंद करें'
                        : 'प्रोडक्ट पेज फ़ील्ड (चालू/बंद व एडिट)'
                      : productPageFieldsOpen
                        ? 'Hide Product Page Controls'
                        : 'Product Page Fields (Toggle & Edit)'}
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('link_sync')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 whitespace-nowrap transition-colors"
                    >
                      <Link2 className="w-4 h-4 text-emerald-800" />
                      {adminLang === 'hi' ? 'लिंक एक्सट्रैक्टर व ऑटो-अपडेट' : 'Link Extractor & Auto-Update'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStickerModal({ open: true, tab: 'sku' })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                  >
                    <Barcode className="w-4 h-4" />
                    {adminLang === 'hi' ? 'बारकोड स्टिकर प्रिंट करें' : 'Print Barcode Stickers'}
                  </button>
                </div>
              </div>
              {productPageFieldsOpen && (
                <ProductPageFieldsSettingsCard
                  initialConfig={settings.productPageConfig}
                  onSaveToCloud={onSaveProductPageConfig}
                  onClose={() => setProductPageFieldsOpen(false)}
                />
              )}
              <ExcelPdfToolsModule
                products={products}
                bundles={productBundles}
                merchants={merchants}
                orders={orders}
                suppliers={suppliers}
                grns={grns}
                purchaseOrders={purchaseOrders}
                waitlist={waitlist}
                stockAdjustments={stockAdjustments}
                stockTransfers={stockTransfers}
                settings={settings}
                subTab={catalogSubTab}
                onChangeSubTab={onChangeCatalogSubTab}
                onSaveProduct={onSaveProduct}
                onBulkUpsertProducts={onBulkUpsertProducts}
                onDeleteProduct={onDeleteProduct}
                onSaveBundle={onSaveBundle}
                onToggleBundle={onToggleBundle}
                onDeleteBundle={onDeleteBundle}
                onCreateGrn={onCreateGrn}
                onCreatePurchaseOrder={onCreatePurchaseOrder}
                onUpdatePurchaseOrderStatus={onUpdatePurchaseOrderStatus}
                onReceivePurchaseOrderToGrn={onReceivePurchaseOrderToGrn}
                onMarkWaitlistNotified={onMarkWaitlistNotified}
                onDeleteWaitlistEntry={onDeleteWaitlistEntry}
                onCreateStockAdjustment={onCreateStockAdjustment}
                onCreateStockTransfer={onCreateStockTransfer}
              />
            </div>
          )}

          {activeTab === 'subscriptions' &&
            onGenerateSubscriptionOrder &&
            onUpdateSubscriptionStatus &&
            onDeleteSubscription && (
              <SubscriptionsPanel
                subscriptions={subscriptions}
                settings={settings}
                isAdmin={isAdmin}
                onGenerateOrder={onGenerateSubscriptionOrder}
                onUpdateStatus={onUpdateSubscriptionStatus}
                onDeleteSubscription={onDeleteSubscription}
              />
            )}

          {activeTab === 'support' && onUpdateTicket && onDeleteTicket && (
            <SupportTicketsPanel
              tickets={supportTickets}
              settings={settings}
              isAdmin={isAdmin}
              onUpdateTicket={onUpdateTicket}
              onDeleteTicket={onDeleteTicket}
            />
          )}

          {/* TAB 4B: MERCHANTS & ADMIN FULL-ACCESS CONTROL */}
          {activeTab === 'merchants' && (
            <MerchantsPanel
              isAdmin={isAdmin}
              merchants={merchants}
              products={products}
              services={services}
              orders={orders}
              settings={settings}
              onSaveMerchant={onSaveMerchant}
              onDeleteMerchant={onDeleteMerchant}
              onSaveProduct={onSaveProduct}
              onDeleteProduct={onDeleteProduct}
              onSaveService={onSaveService}
              onDeleteService={onDeleteService}
            />
          )}

          {/* TAB 5: CRM & LIVE ABANDONED CART TRACKING */}
          {activeTab === 'crm' && (
            <div className="space-y-6">
              <CrmKhataAgingCard
                customers={customers}
                khataEntries={khataEntries}
                settings={settings}
              />
              {onUpdateCustomerMeta && (
                <CrmCelebrationsCard
                  customers={customers}
                  coupons={coupons}
                  settings={settings}
                  onUpdateCustomerMeta={onUpdateCustomerMeta}
                />
              )}
              <VipTiersCard customers={customers} orders={orders} settings={settings} />
              {onCreateCheque && onUpdateChequeStatus && onDeleteCheque && (
                <ChequeRegisterCard
                  cheques={cheques}
                  settings={settings}
                  isAdmin={isAdmin}
                  onCreateCheque={onCreateCheque}
                  onUpdateChequeStatus={onUpdateChequeStatus}
                  onDeleteCheque={onDeleteCheque}
                />
              )}
              <WhatsAppBroadcastCard customers={customers} settings={settings} />

              {/* Live Abandoned Cart Tracking & WhatsApp Recovery */}
              <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                      <ShoppingCart className="w-5 h-5 text-amber-700" />
                      Abandoned Cart WhatsApp Recovery
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Send personalized WhatsApp reminders with cart items and an optional coupon code.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {coupons.filter((c) => c.isActive).length > 0 && (
                      <select
                        value={recoveryCouponCode}
                        onChange={(e) => setRecoveryCouponCode(e.target.value)}
                        aria-label="Include coupon in WhatsApp recovery message"
                        className="px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-stone-700"
                      >
                        <option value="">No coupon in message</option>
                        {coupons
                          .filter((c) => c.isActive)
                          .map((c) => (
                            <option key={c.id} value={c.code}>
                              Include {c.code} ({c.discountType === 'percent' ? `${c.discountValue}%` : formatINR(c.discountValue)})
                            </option>
                          ))}
                      </select>
                    )}
                    <div className="inline-flex items-center gap-0.5 p-0.5 bg-stone-100 rounded-lg">
                      {(['all', 'abandoned', 'reminded', 'recovered'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setCartStatusFilter(st)}
                          className={`px-2 py-1 rounded font-semibold capitalize ${
                            cartStatusFilter === st
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Summary Strip */}
                {abandonedCarts.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                    <div className="border border-stone-200 rounded-lg p-3 bg-stone-50/50">
                      <p className="text-stone-500">Pending Recovery</p>
                      <p className="text-base font-bold text-amber-800 mt-0.5">
                        {formatINR(
                          abandonedCarts
                            .filter((c) => c.status !== 'recovered')
                            .reduce((s, c) => s + c.cartValue, 0),
                        )}
                      </p>
                    </div>
                    <div className="border border-stone-200 rounded-lg p-3 bg-stone-50/50">
                      <p className="text-stone-500">Reminded</p>
                      <p className="text-base font-bold text-blue-900 mt-0.5">
                        {abandonedCarts.filter((c) => c.status === 'reminded').length} carts
                      </p>
                    </div>
                    <div className="border border-stone-200 rounded-lg p-3 bg-stone-50/50">
                      <p className="text-stone-500">Recovered</p>
                      <p className="text-base font-bold text-emerald-900 mt-0.5">
                        {abandonedCarts.filter((c) => c.status === 'recovered').length} carts
                      </p>
                    </div>
                  </div>
                )}

                {(() => {
                  const filteredCarts = abandonedCarts.filter((c) =>
                    cartStatusFilter === 'all' ? true : c.status === cartStatusFilter,
                  );
                  if (filteredCarts.length === 0) {
                    return (
                      <p className="text-xs text-stone-500 py-8 text-center">
                        {abandonedCarts.length === 0
                          ? 'No abandoned carts right now. When a signed-in buyer adds items to the storefront bag and enters their name/phone without completing checkout, they appear here live.'
                          : `No carts matching status "${cartStatusFilter}".`}
                      </p>
                    );
                  }
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-stone-200 text-stone-500 text-left">
                            <th className="py-2.5 font-medium">Shopper</th>
                            <th className="py-2.5 font-medium">Items Left in Bag</th>
                            <th className="py-2.5 font-medium text-right">Cart Value</th>
                            <th className="py-2.5 font-medium text-right">Status</th>
                            <th className="py-2.5 font-medium text-right">Recovery</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 tabular-nums">
                          {filteredCarts.map((cart) => {
                            const itemsText = cart.items
                              .map((i) => `${i.name} x${i.qty}`)
                              .join(', ');
                            const baseTemplate = privateSettings.whatsappTemplateCart
                              .replace('{{name}}', cart.customerName || 'Friend')
                              .replace('{{total}}', cart.cartValue.toFixed(0));
                            const couponSuffix = recoveryCouponCode
                              ? ` Use code ${recoveryCouponCode} at checkout for an extra discount!`
                              : '';
                            const recoveryText = `${baseTemplate}\nItems: ${itemsText}.${couponSuffix}`;
                            return (
                              <tr key={cart.id}>
                                <td className="py-3 pr-3">
                                  <p className="font-semibold text-stone-900">
                                    {cart.customerName || 'Store Visitor'}
                                  </p>
                                  <p className="text-[11px] text-stone-500">
                                    {cart.customerPhone || cart.customerEmail || cart.customerId}
                                    {cart.pincode ? ` · Pin ${cart.pincode}` : ''}
                                  </p>
                                </td>
                                <td className="py-3 pr-3 text-stone-700 max-w-[260px]">
                                  {itemsText}
                                </td>
                                <td className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                                  {formatINR(cart.cartValue)}
                                </td>
                                <td className="py-3 px-2 text-right uppercase font-mono whitespace-nowrap">
                                  <span
                                    className={
                                      cart.status === 'recovered'
                                        ? 'text-emerald-800 font-semibold'
                                        : cart.status === 'reminded'
                                          ? 'text-blue-800 font-semibold'
                                          : 'text-amber-800 font-semibold'
                                    }
                                  >
                                    {cart.status}
                                  </span>
                                </td>
                                <td className="py-3 pl-2 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <a
                                      href={buildWhatsAppLink(
                                        cart.customerPhone || settings.whatsappNumber,
                                        recoveryText,
                                      )}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={() => onMarkCartReminded(cart)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      WhatsApp
                                    </a>
                                    {onMarkCartRecovered && cart.status !== 'recovered' && (
                                      <button
                                        type="button"
                                        onClick={() => onMarkCartRecovered(cart)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 bg-white text-stone-800 rounded-lg font-semibold hover:bg-stone-50"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                        Recovered
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>

              {/* CRM Customer Directory */}
              <div className="bg-white border border-stone-200 rounded-xl p-6">
                <h2 className="text-lg font-bold text-stone-900 mb-4">CRM Customer Directory</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 text-stone-500 text-left">
                        <th className="py-2.5 font-medium">Customer</th>
                        <th className="py-2.5 font-medium">Location / GSTIN</th>
                        <th className="py-2.5 font-medium text-right">Orders</th>
                        <th className="py-2.5 font-medium text-right">Lifetime Spend</th>
                        <th className="py-2.5 font-medium text-right">Khata Due</th>
                        <th className="py-2.5 font-medium text-right">Wallet Credit</th>
                        <th className="py-2.5 font-medium">Payment Access</th>
                        <th className="py-2.5 font-medium text-right">WhatsApp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 tabular-nums">
                      {customers.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3">
                            <p className="font-semibold text-stone-900">{c.name}</p>
                            <p className="text-[11px] font-mono text-stone-500">{c.phone}</p>
                          </td>
                          <td className="py-3 text-stone-600">
                            {c.city || '-'}, {c.state || '-'}
                            {c.gstin ? ` · ${c.gstin}` : ''}
                          </td>
                          <td className="py-3 text-right font-mono">{c.ordersCount}</td>
                          <td className="py-3 text-right font-semibold">{formatINR(c.totalSpent)}</td>
                          <td className="py-3 text-right font-semibold text-amber-700">
                            {formatINR(c.khataBalance)}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex flex-col items-end gap-1">
                              <span className="font-semibold font-mono text-emerald-900">
                                {formatINR(c.walletBalance || 0)}
                              </span>
                              {canUsePosCrm && onAdjustWallet && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWalletDraftCustomerId((prev) =>
                                      prev === c.id ? null : c.id,
                                    );
                                    setWalletDraftType('credit');
                                    setWalletDraftAmount('');
                                    setWalletDraftReason('');
                                  }}
                                  className="text-[10px] font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                                >
                                  + Credit / − Debit
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 pr-2">
                            <select
                              disabled={!canUsePosCrm}
                              value={c.paymentPolicy || 'default'}
                              onChange={(e) =>
                                onUpdateCustomerPaymentPolicy(
                                  c,
                                  e.target.value as CustomerPaymentOverride,
                                )
                              }
                              aria-label={`Payment access for ${c.name}`}
                              className="px-2 py-1 text-[11px] border border-stone-200 rounded-md bg-white"
                            >
                              <option value="default">Default Rules</option>
                              <option value="both">Both (COD + Online)</option>
                              <option value="online_only">Online Only</option>
                              <option value="cod_only">COD Only</option>
                            </select>
                          </td>
                          <td className="py-3 text-right">
                            <a
                              href={buildWhatsAppLink(c.phone, `Namaste ${c.name} from ${settings.storeName}!`)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-900 font-semibold hover:underline"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Message
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {walletDraftCustomerId && onAdjustWallet && (() => {
                  const target = customers.find((c) => c.id === walletDraftCustomerId);
                  if (!target) return null;
                  return (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const amt = Number(walletDraftAmount);
                        if (!Number.isFinite(amt) || amt <= 0) return;
                        setWalletSaving(true);
                        try {
                          const ok = await onAdjustWallet({
                            customer: target,
                            entryType: walletDraftType,
                            amount: amt,
                            reason:
                              walletDraftReason.trim() ||
                              (walletDraftType === 'credit'
                                ? 'Manual store credit'
                                : 'Store wallet redemption'),
                          });
                          if (ok) {
                            setWalletDraftCustomerId(null);
                            setWalletDraftAmount('');
                            setWalletDraftReason('');
                          }
                        } finally {
                          setWalletSaving(false);
                        }
                      }}
                      className="mt-4 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-wrap items-end gap-2 text-xs"
                    >
                      <div className="min-w-[140px]">
                        <p className="text-[11px] font-semibold text-emerald-950 mb-1">
                          Adjust Wallet: {target.name}
                        </p>
                        <select
                          value={walletDraftType}
                          onChange={(e) => setWalletDraftType(e.target.value as 'credit' | 'debit')}
                          className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white"
                        >
                          <option value="credit">Add Credit (+)</option>
                          <option value="debit">Deduct Balance (−)</option>
                        </select>
                      </div>
                      <div className="w-28">
                        <label className="block text-[11px] text-stone-600 mb-1">Amount (₹)</label>
                        <input
                          required
                          type="number"
                          min={1}
                          step="0.01"
                          value={walletDraftAmount}
                          onChange={(e) => setWalletDraftAmount(e.target.value)}
                          placeholder="200"
                          className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono"
                        />
                      </div>
                      <div className="flex-1 min-w-[160px]">
                        <label className="block text-[11px] text-stone-600 mb-1">Reason</label>
                        <input
                          value={walletDraftReason}
                          onChange={(e) => setWalletDraftReason(e.target.value)}
                          placeholder="e.g. Return refund or wallet redemption"
                          className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={walletSaving}
                        className="px-3 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                      >
                        {walletSaving ? 'Saving...' : 'Save Adjustment'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setWalletDraftCustomerId(null)}
                        className="px-2.5 py-1.5 border border-stone-300 bg-white text-stone-700 rounded-lg hover:bg-stone-50"
                      >
                        Cancel
                      </button>
                    </form>
                  );
                })()}

                {walletTransactions.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-stone-200">
                    <h3 className="text-xs font-bold text-stone-800 mb-2">
                      Recent Store Wallet Ledger
                    </h3>
                    <div className="max-h-44 overflow-y-auto divide-y divide-stone-100 text-xs">
                      {walletTransactions.slice(0, 15).map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between gap-2 py-1.5">
                          <div className="min-w-0">
                            <span className="font-semibold text-stone-900">{tx.customerName}</span>
                            <span className="text-stone-500 ml-2">{tx.reason}</span>
                          </div>
                          <span
                            className={`font-mono font-semibold tabular-nums shrink-0 ${
                              tx.entryType === 'credit' ? 'text-emerald-800' : 'text-rose-700'
                            }`}
                          >
                            {tx.entryType === 'credit' ? '+' : '−'}
                            {formatINR(tx.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: SERVICES & BOOKINGS */}
          {activeTab === 'services' && (
            <div className="space-y-6">
              <ServicesManagerPanel
                lang={adminLang}
                services={services}
                bookings={bookings}
                merchants={merchants}
                storeName={settings.storeName}
                storeUpiId={settings.upiPaymentConfig?.upiId}
                storeHasQr={Boolean(
                  settings.upiPaymentConfig?.enabled &&
                    (settings.upiPaymentConfig?.upiId || settings.upiPaymentConfig?.qrImageUrl),
                )}
                isAdmin={isAdmin}
                canManageServices={canManageServices}
                partnerAccess={partnerAccess}
                onAddService={onAddService}
                onSaveService={onSaveService}
                onDeleteService={onDeleteService}
              />

              <ServiceBookingsOpsPanel
                lang={adminLang}
                bookings={bookings}
                deliveryBoys={deliveryBoys}
                settings={settings}
                canManageServices={canManageServices}
                onUpdateBooking={onUpdateBooking}
                onTestServiceBookingAlert={onTestServiceBookingAlert}
              />
            </div>
          )}

          {/* TAB 7: COUPONS & OFFERS */}
          {activeTab === 'coupons' && (
            <div className="space-y-6">
              {(isAdmin || canManageCoupons) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
                    <div className="text-xs">
                      <p className="font-bold text-stone-900">
                        {adminLang === 'hi'
                          ? 'डिजिटल ग्रीटिंग कार्ड, बैनर और मैसेज स्टूडियो'
                          : 'Digital Greeting Card, Banner & Message Studio'}
                      </p>
                      <p className="text-stone-600">
                        {adminLang === 'hi'
                          ? 'Product, Service, ऑफर, कूपन कोड, फ्लैश सेल और स्टोर चालू/बंद कार्ड ऑटो-जनरेट व शेयर करें।'
                          : 'Auto-generate, edit, toggle ON/OFF, download PNG & share cards for Products, Services, Offers, Coupons, Flash Sales & Store Open/Closed.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('greeting_studio')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    {adminLang === 'hi' ? 'स्टूडियो खोलें' : 'Open Studio'}
                  </button>
                </div>
              )}
              {isAdmin && (
                <>
                  <CouponsCampaignsCard
                    settings={settings}
                    privateSettings={privateSettings}
                    coupons={coupons}
                    onSaveSettings={onSaveSettings}
                  />
                  <ReferralsAdminCard
                    settings={settings}
                    privateSettings={privateSettings}
                    referrals={referrals}
                    onSaveSettings={onSaveSettings}
                  />
                  <AnnouncementBarEditorCard
                    config={settings.announcementBarConfig}
                    onSaveConfig={(next) =>
                      onSaveSettings(
                        { ...settings, announcementBarConfig: next },
                        privateSettings,
                      )
                    }
                  />
                  <BannerManagerCard
                    settings={settings}
                    categories={productCategories}
                    onSaveSettings={(patch) =>
                      onSaveSettings({ ...settings, ...patch }, privateSettings)
                    }
                  />
                  {onCreateGiftCard && onToggleGiftCardActive && onDeleteGiftCard && (
                    <GiftCardsAdminCard
                      giftCards={giftCards}
                      storeName={settings.storeName}
                      onCreateGiftCard={onCreateGiftCard}
                      onToggleActive={onToggleGiftCardActive}
                      onDeleteGiftCard={onDeleteGiftCard}
                    />
                  )}
                </>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <CouponRuleEditorForm
                  products={products}
                  customers={customers}
                  editingCoupon={editingCoupon}
                  onCancelEdit={() => setEditingCoupon(null)}
                  onCreateCoupon={onAddCoupon}
                  onUpdateCoupon={onUpdateCoupon}
                />
              </div>

              <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-stone-900 mb-4">Active &amp; Scheduled Coupons</h3>
                <div className="divide-y divide-stone-100">
                  {coupons.map((c) => {
                    const expired = isCouponExpired(c.validUntil);
                    const ruleTags = summarizeCouponRules(c, products);
                    return (
                      <div key={c.id} className="py-3 flex flex-wrap items-start justify-between gap-3 text-xs">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-stone-900">{c.code}</span>
                            <span className="text-stone-400">·</span>
                            <span className="font-medium text-stone-800">{c.title}</span>
                            {expired && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold">
                                Expired
                              </span>
                            )}
                          </div>
                          <p className="text-stone-500 tabular-nums">
                            {c.discountType === 'percent'
                              ? `${c.discountValue}% off${c.maxDiscount > 0 ? ` (max ${formatINR(c.maxDiscount)})` : ''}`
                              : `Flat ${formatINR(c.discountValue)} off`}{' '}
                            · Min order {formatINR(c.minOrderAmount)} · Valid till {c.validUntil}
                          </p>
                          {ruleTags.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {ruleTags.map((tag) => (
                                <span
                                  key={tag}
                                  className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                                    tag === 'Expired'
                                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                                      : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                                  }`}
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingCoupon(c)}
                            className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 hover:text-emerald-900"
                            title="Edit coupon rules"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleCoupon(c)}
                            className={`px-2.5 py-1.5 rounded-lg font-semibold border whitespace-nowrap ${
                              c.isActive && !expired
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-stone-200 text-stone-500'
                            }`}
                          >
                            {c.isActive ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCoupon(c.id)}
                            className="p-1.5 text-stone-400 hover:text-red-700"
                            title="Delete coupon"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              </div>
            </div>
          )}

          {/* TAB 8: DELIVERY BOY APP */}
          {activeTab === 'delivery' && (
            <DeliveryBoyApp
              deliveryBoys={deliveryBoys}
              orders={orders}
              isAdmin={canManageOrders}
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
              onChangeGpsMarkerIcon={onUpdateGpsMarkerIcon}
              onAddDeliveryBoy={onAddDeliveryBoy}
              onUpdateBoyStatus={onUpdateBoyStatus}
              onSyncRiderLiveLocation={onSyncRiderLiveLocation}
              onTriggerRiderArrival={onTriggerRiderArrival}
              onTriggerGeofenceAlert={onTriggerGeofenceAlert}
              onSavePodSignature={async (order, podPayload) => {
                await onUpdateOrder(order, podPayload);
              }}
              onProgressOrderDelivery={async (order, nextStatus, collectCod, note) => {
                await onUpdateOrder(order, {
                  status: nextStatus,
                  paymentStatus: collectCod ? 'paid' : order.paymentStatus,
                  amountPaid: collectCod ? order.grandTotal : order.amountPaid,
                  balanceDue: collectCod ? 0 : order.balanceDue,
                  deliveryNote: note || order.deliveryNote || '',
                });
              }}
              onSaveDeliveryFeedback={async (order, rating, feedback) => {
                await onUpdateOrder(order, {
                  customerRating: Math.min(5, Math.max(1, Math.round(rating))),
                  customerFeedback: feedback.trim().slice(0, 300),
                });
              }}
              onCreateExternalDeliveryOrder={onCreateExternalDeliveryOrder}
              riderOrderAcceptConfig={settings.riderOrderAcceptConfig}
              orderSoundConfig={settings.orderSoundConfig}
              orderAutoAlertConfig={settings.orderAutoAlertConfig}
              onAcceptOrderBroadcast={onAcceptOrderBroadcast}
              onRejectOrderBroadcast={onRejectOrderBroadcast}
              serviceBookings={bookings}
              canManageServices={canManageServices}
              storeLat={settings.storeLat}
              storeLng={settings.storeLng}
              onUpdateServiceBooking={onUpdateBooking}
            />
          )}

          {/* TAB 8B: ADMIN RIDER LEDGER */}
          {activeTab === 'rider_ledger' && isAdmin && onAddRiderLedgerEntry && onDeleteRiderLedgerEntry && (
            <RiderLedgerPanel
              deliveryBoys={deliveryBoys}
              orders={orders}
              ledgerEntries={riderLedgerEntries}
              settings={settings}
              onAddEntry={onAddRiderLedgerEntry}
              onDeleteEntry={onDeleteRiderLedgerEntry}
            />
          )}

          {/* TAB 8C: ADMIN STAFF & PAYROLL */}
          {activeTab === 'staff' && isAdmin && onSaveStaff && onDeleteStaff && onMarkAttendance && onAddStaffAdvance && onDeleteStaffAdvance && (
            <StaffPayrollPanel
              staffMembers={staffMembers}
              attendance={staffAttendance}
              advances={staffAdvances}
              settings={settings}
              onSaveStaff={onSaveStaff}
              onDeleteStaff={onDeleteStaff}
              onMarkAttendance={onMarkAttendance}
              onAddAdvance={onAddStaffAdvance}
              onDeleteAdvance={onDeleteStaffAdvance}
            />
          )}

          {/* TAB 9: ZONES, WHATSAPP API, COURIERS, CUSTOM DOMAIN & ANDROID APP */}
          {activeTab === 'quick_tools' && (
            <QuickToolsPanel
              settings={settings}
              products={products}
              customers={customers}
              orders={orders}
              coupons={coupons}
              onSaveProduct={onSaveProduct}
              onSaveLoyaltySettings={onSaveLoyaltySettings}
              onAdjustWallet={onAdjustWallet}
            />
          )}

          {activeTab === 'greeting_studio' &&
            (isAdmin || canManageCoupons) &&
            onSaveGreetingCard &&
            onToggleGreetingCardEnabled &&
            onDeleteGreetingCard &&
            onGenerateGreetingPack && (
              <GreetingCardStudio
                cards={greetingCards}
                settings={settings}
                products={products}
                services={services}
                coupons={coupons}
                onSaveCard={onSaveGreetingCard}
                onToggleCardEnabled={onToggleGreetingCardEnabled}
                onDeleteCard={onDeleteGreetingCard}
                onGeneratePack={onGenerateGreetingPack}
                onSaveSliderConfig={onSaveGreetingSliderConfig}
              />
            )}

          {activeTab === 'collections_studio' &&
            (isAdmin || canManageCatalog || canManageCoupons) &&
            onSaveHomeCollectionsConfig && (
              <CollectionsStudioPanel
                initialConfig={settings.homeCollectionsConfig}
                products={products}
                services={services}
                onSaveConfig={onSaveHomeCollectionsConfig}
              />
            )}

          {activeTab === 'smart_popups' &&
            (isAdmin || canManageCoupons) &&
            onSaveSmartPopupConfig &&
            onSaveSmartPopupItem &&
            onToggleSmartPopupItem &&
            onDeleteSmartPopupItem && (
              <SmartPopupManagerPanel
                config={settings.smartPopupConfig}
                items={smartPopups}
                products={products}
                services={services}
                onSaveConfig={onSaveSmartPopupConfig}
                onSaveItem={onSaveSmartPopupItem}
                onToggleItem={onToggleSmartPopupItem}
                onDeleteItem={onDeleteSmartPopupItem}
              />
            )}

          {activeTab === 'link_sync' &&
            isAdmin &&
            onSaveLinkWatcher &&
            onDeleteLinkWatcher &&
            onToggleLinkWatcherEnabled &&
            onRunLinkSyncWatcher &&
            onApplyLinkManualUpdates &&
            onSaveLinkSyncPopupConfig &&
            onMarkLinkSyncLogsRead &&
            onDeleteLinkSyncLog && (
              <LinkExtractorAutoUpdatePanel
                products={products}
                watchers={linkWatchers}
                logs={linkSyncLogs}
                popupConfig={linkSyncPopupConfig}
                isAdmin={isAdmin}
                onSaveWatcher={onSaveLinkWatcher}
                onDeleteWatcher={onDeleteLinkWatcher}
                onToggleWatcherEnabled={onToggleLinkWatcherEnabled}
                onRunSyncWatcher={onRunLinkSyncWatcher}
                onApplyManualUpdates={onApplyLinkManualUpdates}
                onImportExtractedItemsLive={onImportExtractedItemsLive}
                onSavePopupConfig={onSaveLinkSyncPopupConfig}
                onMarkLogRead={onMarkLinkSyncLogsRead}
                onDeleteLog={onDeleteLinkSyncLog}
              />
            )}

          {activeTab === 'alerts' && (isAdmin || canManageOrders) && (
            <UnifiedAlertsLogTab />
          )}

          {activeTab === 'settings' && (
            <form onSubmit={handleSaveAllSettings} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-stone-900">
                    Delivery Zones, WhatsApp API, Custom Domain &amp; Android App
                  </h2>
                  <p className="text-xs text-stone-500">
                    Configure distance/pincode/state rules, payment gateways, WhatsApp templates, DNS domain, and app banner.
                  </p>
                </div>
                <button
                  disabled={savingSettings || !isAdmin}
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40"
                >
                  <Check className="w-4 h-4" />
                  {savingSettings ? 'Saving...' : 'Save All Settings'}
                </button>
              </div>

              {settingsSavedMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                  {settingsSavedMsg}
                </div>
              )}

              {/* Smart Payment Visibility Customization (Collapsible) */}
              <CollapsibleGroup
                title="Payment Visibility & Checkout Rules"
                subtitle="Category, pincode, distance & VIP buyer payment rules"
                icon={CreditCard}
                defaultOpen={false}
              >
                <PaymentRulesPanel
                  settings={pubDraft}
                  categories={productCategories}
                  customers={customers}
                  isAdmin={isAdmin}
                  onChangeRules={(nextRules) =>
                    setPubDraft((prev) => ({ ...prev, paymentRules: nextRules }))
                  }
                  onUpdateCustomerPaymentPolicy={onUpdateCustomerPaymentPolicy}
                />
              </CollapsibleGroup>

              {isAdmin && (
                <CollapsibleGroup
                  title="Tax & Exports — Tally XML, GSTR-2B & Budget Caps"
                  subtitle="Export Tally vouchers, reconcile GSTR-2B & set monthly expense alerts"
                  icon={FileCode2}
                  defaultOpen={false}
                >
                  <TaxAndExportsPanel
                    settings={settings}
                    orders={orders}
                    expenses={expenses}
                    grns={grns}
                    onSaveSettings={(patch) =>
                      onSaveSettings({ ...settings, ...patch }, privateSettings)
                    }
                  />
                </CollapsibleGroup>
              )}

              {(isAdmin || partnerPerms?.canSeeBusinessOs || partnerPerms?.canOpenPosCrm) && (
                <CollapsibleGroup
                  title="Tools and Printing"
                  subtitle="Shelf tags (PNG & PDF sheet), campaign ROI, supplier scorecard, petty cash & VIP coupons"
                  icon={Wrench}
                  defaultOpen={false}
                >
                  <ToolsAndPrintingPanel
                    storeName={settings.storeName}
                    isAdmin={isAdmin}
                    products={products}
                    orders={orders}
                    coupons={coupons}
                    expenses={expenses}
                    suppliers={suppliers}
                    purchaseOrders={purchaseOrders}
                    grns={grns}
                    debitNotes={debitNotes}
                    customers={customers}
                    pettyCashVouchers={pettyCashVouchers}
                    onCreatePettyCash={onCreatePettyCash}
                    onDeletePettyCash={onDeletePettyCash}
                    onAddCoupon={onAddCoupon}
                  />
                </CollapsibleGroup>
              )}

              {isAdmin && (() => {
                const aiCfg = resolveAiHubConfig(settings.aiHubConfig);
                const onCount = [aiCfg.voiceEnabled, aiCfg.translateEnabled, aiCfg.mapsEnabled].filter(Boolean).length;
                return (
                  <CollapsibleGroup
                    title="Voice Assistant, Live Translate & Maps"
                    subtitle="ON/OFF controls, edit labels & prompts, and custom voice profiles"
                    badge={aiCfg.enabled ? `ON · ${onCount}/3` : 'OFF'}
                    badgeTone={aiCfg.enabled ? 'emerald' : 'rose'}
                    icon={Mic}
                    defaultOpen
                  >
                    <AiHubSettingsCard
                      config={aiCfg}
                      isAdmin={isAdmin}
                      onSaveConfig={async (nextAiHub) => {
                        if (onUpdateAiHubConfig) {
                          await onUpdateAiHubConfig(nextAiHub);
                        } else {
                          await onSaveSettings({ ...settings, aiHubConfig: nextAiHub }, privateSettings);
                        }
                      }}
                      onOpenHub={onOpenAiHub}
                    />
                  </CollapsibleGroup>
                );
              })()}

              <div className="space-y-4">
                {isAdmin && (
                  <CollapsibleGroup
                    title={
                      adminLang === 'hi'
                        ? 'ऑर्डर अलर्ट रिंगटोन, ऑडियो अपलोड व जनरेटर'
                        : 'Incoming Order Alert Sound, Upload & Ringtone Generator'
                    }
                    subtitle={
                      adminLang === 'hi'
                        ? 'ऑडियो फ़ाइल अपलोड करें, कस्टम रिंगटोन जनरेट व प्रीव्यू करें और टाइमर सेट करें'
                        : 'Upload audio files, generate & preview custom ringtones, and set alert duration timer'
                    }
                    badge={
                      pubDraft.orderSoundEnabled && pubDraft.orderSoundConfig?.enabled !== false
                        ? `ON · ${pubDraft.orderSoundConfig?.durationSeconds ?? 10}s`
                        : 'OFF'
                    }
                    badgeTone={
                      pubDraft.orderSoundEnabled && pubDraft.orderSoundConfig?.enabled !== false
                        ? 'emerald'
                        : 'rose'
                    }
                    icon={Music}
                    defaultOpen
                    bodyClassName="space-y-3"
                  >
                    <OrderSoundQuickStudio
                      enabled={pubDraft.orderSoundEnabled}
                      config={pubDraft.orderSoundConfig || settings.orderSoundConfig}
                      onToggleEnabled={(nextEnabled) =>
                        setPubDraft({
                          ...pubDraft,
                          orderSoundEnabled: nextEnabled,
                          orderSoundConfig: pubDraft.orderSoundConfig
                            ? { ...pubDraft.orderSoundConfig, enabled: nextEnabled }
                            : undefined,
                        })
                      }
                      onSaveConfig={async (nextSoundCfg) => {
                        const updatedPub = {
                          ...pubDraft,
                          orderSoundEnabled: nextSoundCfg.enabled,
                          orderSoundConfig: nextSoundCfg,
                        };
                        setPubDraft(updatedPub);
                        await handleSaveOrderSoundSafe(nextSoundCfg);
                      }}
                      fullManagerOpen={orderSoundOpen}
                      onOpenFullManager={() => setOrderSoundOpen((v) => !v)}
                    />
                    {orderSoundOpen && (
                      <OrderRingtoneSettingsCard
                        initialEnabled={pubDraft.orderSoundEnabled}
                        initialConfig={pubDraft.orderSoundConfig || settings.orderSoundConfig}
                        onSaveToCloud={async (nextSoundCfg) => {
                          const updatedPub = {
                            ...pubDraft,
                            orderSoundEnabled: nextSoundCfg.enabled,
                            orderSoundConfig: nextSoundCfg,
                          };
                          setPubDraft(updatedPub);
                          await handleSaveOrderSoundSafe(nextSoundCfg);
                        }}
                        onClose={() => setOrderSoundOpen(false)}
                      />
                    )}
                  </CollapsibleGroup>
                )}

                {/* Multiple Store Locations / Branches Manager */}
                <CollapsibleGroup
                  title="स्टोर लोकेशन और ब्रांच (Multiple Store Locations)"
                  subtitle="GPS ऑटो-फेच, पते से खोज या मैनुअल कई ब्रांच जोड़ें — चालू/बंद (ON/OFF) और डिलीट करें"
                  icon={MapPin}
                  defaultOpen={true}
                  bodyClassName="space-y-4"
                >
                  <StoreLocationsManagerPanel
                    settings={pubDraft}
                    onSaveLocations={async (nextLocations) => {
                      const primaryLoc =
                        nextLocations.find((l) => l.isPrimary && l.isActive) ||
                        nextLocations.find((l) => l.isActive) ||
                        nextLocations.find((l) => l.isPrimary);
                      const updatedPub: PublicStoreSettings = {
                        ...pubDraft,
                        storeLocations: nextLocations,
                        ...(primaryLoc?.address ? { storeAddress: primaryLoc.address } : {}),
                        ...(primaryLoc?.city ? { storeCity: primaryLoc.city } : {}),
                        ...(primaryLoc?.state ? { storeState: primaryLoc.state } : {}),
                        ...(primaryLoc?.pincode ? { storePincode: primaryLoc.pincode } : {}),
                        ...(typeof primaryLoc?.lat === 'number' && typeof primaryLoc?.lng === 'number'
                          ? { storeLat: primaryLoc.lat, storeLng: primaryLoc.lng }
                          : {}),
                      };
                      setPubDraft(updatedPub);
                      if (onSaveStoreLocations) {
                        await onSaveStoreLocations(nextLocations);
                      } else {
                        await onSaveSettings(updatedPub, privDraft);
                      }
                    }}
                  />
                </CollapsibleGroup>

                {/* 1. Store Profile, GST & Payments */}
                <CollapsibleGroup
                  title="Business Identity, Logo, GST & Payment Options"
                  subtitle="Store name, GSTIN, pickup hub coordinates, COD & partial payment toggles"
                  icon={Store}
                  defaultOpen={false}
                  bodyClassName="space-y-4"
                >

                  {/* Top-Left Brand Logo Slot Manager */}
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <StoreBrandLogo
                        storeName={pubDraft.storeName}
                        logoUrl={pubDraft.storeLogoUrl}
                        fit={pubDraft.storeLogoFit}
                        shape={pubDraft.storeLogoShape}
                        size="preview"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900">
                          Top-Left Website Brand Logo
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {pubDraft.storeLogoUrl
                            ? `Custom logo (${pubDraft.storeLogoShape || 'square'} · ${pubDraft.storeLogoFit || 'contain'})`
                            : 'Auto-generated SVG monogram badge active'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLogoStudioOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      {pubDraft.storeLogoUrl ? 'Edit / Auto-Fit Logo' : 'Add / Auto-Generate Logo'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-stone-500 mb-1">Store Name</label>
                      <input
                        value={pubDraft.storeName}
                        onChange={(e) => setPubDraft({ ...pubDraft, storeName: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">Store GSTIN</label>
                      <input
                        value={pubDraft.gstin}
                        onChange={(e) => setPubDraft({ ...pubDraft, gstin: e.target.value.toUpperCase() })}
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-stone-500 mb-1">Registered Address (Default Pickup Hub)</label>
                      <input
                        value={pubDraft.storeAddress}
                        onChange={(e) => setPubDraft({ ...pubDraft, storeAddress: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">Pickup Hub Latitude</label>
                      <input
                        type="number"
                        step="0.00001"
                        value={pubDraft.storeLat ?? ''}
                        onChange={(e) =>
                          setPubDraft({
                            ...pubDraft,
                            storeLat: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        placeholder="28.5355"
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">Pickup Hub Longitude</label>
                      <input
                        type="number"
                        step="0.00001"
                        value={pubDraft.storeLng ?? ''}
                        onChange={(e) =>
                          setPubDraft({
                            ...pubDraft,
                            storeLng: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        placeholder="77.2732"
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100 space-y-2 text-xs">
                    <p className="font-semibold text-stone-800">Checkout Payment Methods</p>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pubDraft.codEnabled}
                        onChange={(e) => setPubDraft({ ...pubDraft, codEnabled: e.target.checked })}
                      />
                      Enable Cash on Delivery (COD)
                    </label>
                    <div className="flex items-center justify-between gap-3">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pubDraft.partialPaymentEnabled}
                          onChange={(e) =>
                            setPubDraft({ ...pubDraft, partialPaymentEnabled: e.target.checked })
                          }
                        />
                        Enable Partial Payment (Advance UPI + Balance COD)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={5}
                          max={90}
                          value={pubDraft.partialPaymentPercent}
                          onChange={(e) =>
                            setPubDraft({
                              ...pubDraft,
                              partialPaymentPercent: Math.min(90, Math.max(5, Number(e.target.value) || 20)),
                            })
                          }
                          className="w-16 px-2 py-1 font-mono border border-stone-200 rounded"
                        />
                        <span>%</span>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pubDraft.onlinePaymentEnabled}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, onlinePaymentEnabled: e.target.checked })
                        }
                      />
                      Enable Online Prepaid Payment (UPI / Cards)
                    </label>
                    {!isAdmin && (
                      <label className="flex items-center gap-2 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={pubDraft.orderSoundEnabled}
                          onChange={(e) =>
                            setPubDraft({ ...pubDraft, orderSoundEnabled: e.target.checked })
                          }
                        />
                        Play Chime Sound &amp; Message Toast on Incoming Orders
                      </label>
                    )}
                  </div>
                </CollapsibleGroup>

                {isAdmin && onSaveUpiPaymentConfig && (
                  <UpiPaymentSettingsCard
                    initialConfig={settings.upiPaymentConfig}
                    storeName={settings.storeName}
                    onSaveConfig={onSaveUpiPaymentConfig}
                  />
                )}

                {isAdmin && onSaveDirectBankConfig && (
                  <DirectBankSettingsCard
                    initialConfig={settings.directBankConfig}
                    onSaveConfig={onSaveDirectBankConfig}
                  />
                )}

                {/* 2. Distance / Pincode / Area / State Order Settings */}
                <CollapsibleGroup
                  title="Distance, Pincode, Area & State Order Rules"
                  subtitle="Origin hub, radius limit, allowed pincodes & shipping thresholds"
                  icon={MapPin}
                  defaultOpen={false}
                  bodyClassName="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-stone-500 mb-1">Origin Pincode</label>
                      <input
                        maxLength={6}
                        value={pubDraft.storePincode}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, storePincode: e.target.value.replace(/\D/g, '') })
                        }
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">Origin State</label>
                      <select
                        value={pubDraft.storeState}
                        onChange={(e) => setPubDraft({ ...pubDraft, storeState: e.target.value })}
                        className="w-full px-2.5 py-2 border border-stone-200 rounded-lg bg-white"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">Max Distance (km)</label>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={pubDraft.maxDeliveryRadiusKm}
                        onChange={(e) =>
                          setPubDraft({
                            ...pubDraft,
                            maxDeliveryRadiusKm: Number(e.target.value) || 50,
                          })
                        }
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">Base Shipping ₹</label>
                      <input
                        type="number"
                        value={pubDraft.baseShippingFee}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, baseShippingFee: Number(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-stone-500 mb-1">Free Shipping Above ₹</label>
                      <input
                        type="number"
                        value={pubDraft.freeShippingAbove}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, freeShippingAbove: Number(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="text-xs">
                    <label className="block text-stone-500 mb-1">
                      Allowed Pincodes (comma-separated, leave blank for all pincodes in allowed states)
                    </label>
                    <input
                      value={pincodesInput}
                      onChange={(e) => setPincodesInput(e.target.value)}
                      placeholder="110001, 110020, 400001"
                      className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                    />
                  </div>

                  <div className="text-xs">
                    <label className="block text-stone-500 mb-1">
                      Custom Delivery Time Slots at Checkout (comma-separated, up to 10 slots)
                    </label>
                    <input
                      value={timeSlotsInput}
                      onChange={(e) => setTimeSlotsInput(e.target.value)}
                      placeholder="Morning (9 AM – 12 PM), Afternoon (12 PM – 4 PM), Evening (4 PM – 8 PM)"
                      className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                    />
                    <p className="text-[11px] text-stone-400 mt-1">
                      Buyers choose one of these slot labels while placing an order.
                    </p>
                  </div>

                  <div className="text-xs">
                    <p className="text-stone-500 mb-1.5">Allowed Delivery States</p>
                    <div className="flex flex-wrap gap-1.5">
                      {INDIAN_STATES.map((st) => {
                        const selected = pubDraft.allowedStates.includes(st);
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => toggleAllowedState(st)}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                              selected
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </CollapsibleGroup>

                {/* 3. WhatsApp Business API & Courier Partners */}
                <CollapsibleGroup
                  title="WhatsApp API & Courier Partner Integration"
                  subtitle="WABA number, message templates & integrated courier partners"
                  icon={MessageCircle}
                  defaultOpen={false}
                  bodyClassName="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-stone-500 mb-1">Business WhatsApp Number</label>
                      <input
                        value={pubDraft.whatsappNumber}
                        onChange={(e) => setPubDraft({ ...pubDraft, whatsappNumber: e.target.value })}
                        placeholder="919810045678"
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">WABA Phone Number ID</label>
                      <input
                        value={privDraft.whatsappPhoneId}
                        onChange={(e) => setPrivDraft({ ...privDraft, whatsappPhoneId: e.target.value })}
                        className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="text-xs">
                    <label className="block text-stone-500 mb-1">Order Confirmation Template</label>
                    <textarea
                      rows={2}
                      value={privDraft.whatsappTemplateOrder}
                      onChange={(e) =>
                        setPrivDraft({ ...privDraft, whatsappTemplateOrder: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                    />
                  </div>
                  <div className="text-xs">
                    <label className="block text-stone-500 mb-1">Abandoned Cart Recovery Template</label>
                    <textarea
                      rows={2}
                      value={privDraft.whatsappTemplateCart}
                      onChange={(e) =>
                        setPrivDraft({ ...privDraft, whatsappTemplateCart: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                    />
                  </div>
                  <div className="pt-2 border-t border-stone-100 text-xs">
                    <p className="font-semibold text-stone-800 mb-2">Integrated Courier Partners</p>
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {COURIER_PARTNERS.map((cp) => {
                        const on = privDraft.activeCouriers.includes(cp);
                        return (
                          <button
                            key={cp}
                            type="button"
                            onClick={() => toggleCourier(cp)}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                              on
                                ? 'bg-stone-900 text-white border-stone-900'
                                : 'bg-white text-stone-600 border-stone-200'
                            }`}
                          >
                            {cp}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      value={privDraft.pickupWarehouseCode}
                      onChange={(e) =>
                        setPrivDraft({ ...privDraft, pickupWarehouseCode: e.target.value })
                      }
                      placeholder="Pickup Warehouse Code"
                      className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                    />
                  </div>
                </CollapsibleGroup>

                {/* 4. Custom Domain & Android App Banner */}
                <CollapsibleGroup
                  title="Custom Domain & Android App Store Banner"
                  subtitle="DNS setup, custom storefront domain & app header banner"
                  icon={Globe}
                  defaultOpen={false}
                  bodyClassName="space-y-4"
                >
                  <div className="text-xs space-y-2">
                    <label className="block text-stone-500">Custom Storefront Domain</label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={pubDraft.customDomain}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, customDomain: e.target.value.trim() })
                        }
                        placeholder="shop.yourdomain.in"
                        className="flex-1 px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPubDraft({ ...pubDraft, domainVerified: !pubDraft.domainVerified })
                        }
                        className={`px-3 py-2 rounded-lg font-semibold border whitespace-nowrap ${
                          pubDraft.domainVerified
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'border-stone-300 text-stone-700'
                        }`}
                      >
                        {pubDraft.domainVerified ? 'DNS Verified' : 'Verify DNS'}
                      </button>
                    </div>
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg font-mono text-[11px] text-stone-600 space-y-1">
                      <p>A Record: @ → 34.120.145.88 (Auto SSL)</p>
                      <p>CNAME: www → cname.vyaparbazaar.in</p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-stone-800 flex items-center gap-1.5">
                        <Smartphone className="w-4 h-4 text-emerald-800" />
                        Android App &amp; Store Banner
                      </span>
                      <button
                        type="button"
                        onClick={onOpenAndroidPreview}
                        className="text-emerald-900 font-semibold hover:underline"
                      >
                        Open Live Preview
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        value={pubDraft.androidAppName}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, androidAppName: e.target.value })
                        }
                        placeholder="Android App Name"
                        className="px-3 py-2 border border-stone-200 rounded-lg"
                      />
                      <input
                        value={pubDraft.androidPackageId}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, androidPackageId: e.target.value })
                        }
                        placeholder="in.yourstore.android"
                        className="px-3 py-2 font-mono border border-stone-200 rounded-lg"
                      />
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pubDraft.showAppBanner}
                        onChange={(e) =>
                          setPubDraft({ ...pubDraft, showAppBanner: e.target.checked })
                        }
                      />
                      Show Android App Install Banner on Website Header
                    </label>
                    <input
                      value={pubDraft.appBannerText}
                      onChange={(e) =>
                        setPubDraft({ ...pubDraft, appBannerText: e.target.value })
                      }
                      placeholder="Banner copy..."
                      className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                    />
                  </div>
                </CollapsibleGroup>
              </div>
            </form>
          )}
        </main>
      </div>

      {externalDeliveryModalOpen && onCreateExternalDeliveryOrder && (
        <ExternalWebsiteDeliveryModal
          isAdmin={canManageOrders}
          defaultPickupAddress={[
            settings.storeAddress,
            settings.storeCity,
            settings.storeState,
            settings.storePincode,
            'India',
          ]
            .filter(Boolean)
            .join(', ')}
          defaultCity={settings.storeCity}
          defaultState={settings.storeState}
          defaultCustomerName={user?.displayName || ''}
          deliveryBoys={deliveryBoys}
          activeCouriers={privateSettings.activeCouriers}
          onCreateExternalDeliveryOrder={onCreateExternalDeliveryOrder}
          onClose={() => setExternalDeliveryModalOpen(false)}
        />
      )}

      {isAdmin && (
        <LogoStudioModal
          isOpen={logoStudioOpen}
          settings={pubDraft}
          onClose={() => setLogoStudioOpen(false)}
          onSaveLogo={async (patch) => {
            setPubDraft((prev) => ({ ...prev, ...patch }));
            if (onUpdateLogoSettings) {
              await onUpdateLogoSettings(patch);
            }
          }}
        />
      )}

      <QrBarcodeScannerModal
        isOpen={scannerOpen}
        initialMode="waybill"
        title="Scan Waybill Barcode or Delivery OTP"
        subtitle="Filter and open orders instantly by AWB barcode, Order #, or OTP QR"
        onClose={() => setScannerOpen(false)}
        onScan={handleAdminScanResult}
      />

      <BarcodeStickerModal
        isOpen={stickerModal.open}
        initialTab={stickerModal.tab}
        initialOrderId={stickerModal.orderId}
        initialProductId={stickerModal.productId}
        products={products}
        orders={orders}
        settings={settings}
        onClose={() => setStickerModal((prev) => ({ ...prev, open: false }))}
      />

      {onProcessReturnOrder && (
        <ReturnQcModal
          order={qcOrder}
          inspectorName={user?.displayName || user?.email || 'Admin'}
          onClose={() => setQcOrder(null)}
          onConfirm={async ({ order, decision, checks, note, inspectorName, refundAmount }) => {
            const nextStatus = decision === 'rejected' ? 'delivered' : 'returned';
            await onProcessReturnOrder(
              order,
              nextStatus,
              decision === 'restock',
              refundAmount,
              {
                returnQcStatus: decision,
                returnQcChecks: checks,
                returnQcNote: note || undefined,
                returnQcByName: inspectorName,
                returnQcAtIso: new Date().toISOString(),
              },
            );
          }}
        />
      )}

      <PodSignatureModal
        order={podOrder}
        readOnly={!canManageOrders}
        onClose={() => setPodOrder(null)}
        onSavePod={async (order, payload) => {
          await onUpdateOrder(order, payload);
        }}
      />

      <CollectDeliveryChargeModal
        order={deliveryChargeOrder}
        products={products}
        settings={settings}
        onClose={() => setDeliveryChargeOrder(null)}
        onApplyDeliveryCharge={async (order, patch) => {
          await onUpdateOrder(order, patch);
        }}
      />

      <AnalyticsOpsDrawer
        open={analyticsDrawerOpen}
        onClose={() => setAnalyticsDrawerOpen(false)}
        storeName={settings.storeName}
        isAdmin={isAdmin}
        products={products}
        orders={orders}
        customers={customers}
        khataEntries={khataEntries}
        deliveryBoys={deliveryBoys}
        staffMembers={staffMembers}
        amcContracts={amcContracts}
        staffTargets={staffTargets}
        onCreateAmcContract={onCreateAmcContract}
        onUpdateAmcContract={onUpdateAmcContract}
        onDeleteAmcContract={onDeleteAmcContract}
        onCreateStaffTarget={onCreateStaffTarget}
        onUpdateStaffAchieved={onUpdateStaffAchieved}
        onDeleteStaffTarget={onDeleteStaffTarget}
      />

      {isAdmin && (
        <StoreAvailabilityModal
          open={availabilityModalOpen}
          initialConfig={settings.storeAvailability}
          onClose={() => setAvailabilityModalOpen(false)}
          onSave={async (nextAvailability) => {
            await handleSaveStoreAvailabilitySafe(nextAvailability);
          }}
        />
      )}

      <LowStockAlertPopup
        open={lowStockPopupOpen}
        products={products}
        suppliers={suppliers}
        settings={settings}
        lang={adminLang}
        onOpenPurchaseOrders={() => setActiveTab('catalog')}
        onClose={() => setLowStockPopupOpen(false)}
      />

      <CodClosingSlipModal
        open={codClosingModalOpen}
        deliveryBoys={deliveryBoys}
        orders={orders}
        settings={settings}
        lang={adminLang}
        onClose={() => setCodClosingModalOpen(false)}
      />

      <FloatingQuickActionBar
        mode="admin"
        lang={adminLang}
        lowStockCount={products.filter((p) => p.stock <= 5).length}
        pendingCodTotal={formatINR(
          orders
            .filter(
              (o) =>
                (o.paymentMethod === 'cod' || o.paymentMethod === 'partial') &&
                !['delivered', 'cancelled', 'returned', 'refunded'].includes(o.status),
            )
            .reduce((sum, o) => sum + (o.balanceDue || 0), 0),
        )}
        abandonedCartsCount={abandonedCarts.filter((c) => c.status !== 'recovered').length}
        pendingOrdersCount={orders.filter((o) => o.status === 'pending').length}
        onOpenLowStock={() => setLowStockPopupOpen(true)}
        onOpenCodClosing={() => setCodClosingModalOpen(true)}
        onOpenAbandonedCarts={() => setActiveTab('crm')}
        onOpenOrders={() => setActiveTab('orders')}
        latestBillWhatsappHref={
          orders[0]
            ? buildWhatsAppLink(
                orders[0].customerPhone || settings.whatsappNumber,
                buildWhatsAppBillShareText({
                  order: orders[0],
                  storeName: settings.storeName,
                  lang: adminLang,
                }),
              )
            : undefined
        }
      />
    </div>
  );
}

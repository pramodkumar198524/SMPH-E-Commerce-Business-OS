import { Timestamp } from 'firebase/firestore';
import type { DeliveryChargeRules } from '../utils/deliveryChargeRules';
import type { ProductPageConfig } from '../utils/productPageFields';

export type OrderChannel = 'website' | 'pos' | 'whatsapp' | 'android_app';
export type PaymentMethod = 'cod' | 'partial' | 'online' | 'khata';
export type PaymentStatus = 'pending' | 'partial_paid' | 'paid' | 'khata_due';
export type PaymentVisibilityPolicy = 'both' | 'online_only' | 'cod_only';
export type CustomerPaymentOverride = 'default' | PaymentVisibilityPolicy;
export type DeliveryGpsMarkerIcon = 'bike' | 'scooter' | 'drone';

export interface PaymentCustomizationRules {
  categoryPolicies: Record<string, PaymentVisibilityPolicy>;
  pincodePolicies: Record<string, PaymentVisibilityPolicy>;
  codMaxDistanceKm: number;
  onlineMinDistanceKm: number;
  onlineMaxDistanceKm: number;
  buyerPolicies: {
    guest: PaymentVisibilityPolicy;
    newBuyer: PaymentVisibilityPolicy;
    repeatBuyer: PaymentVisibilityPolicy;
    vipBuyer: PaymentVisibilityPolicy;
    vipMinSpend: number;
  };
}
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'returned'
  | 'refunded';

export interface ProductVariant {
  label: string;
  price: number;
  mrp?: number;
  stock?: number;
  skuSuffix?: string;
}

export interface WholesaleSlab {
  minQty: number;
  price: number;
}

export interface Product {
  id: string;
  sku: string;
  esinCode?: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  mrp: number;
  gstRate: number;
  hsnCode: string;
  stock: number;
  unit: string;
  imageUrl?: string;
  galleryUrls?: string[];
  sourceUrl?: string;
  rating?: number;
  isPublished: boolean;
  merchantId?: string;
  merchantName?: string;
  variants?: ProductVariant[];
  wholesaleSlabs?: WholesaleSlab[];
  batchNo?: string;
  expiryDate?: string;
  shopStock?: number;
  godownStock?: number;
  warrantyMonths?: number;
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface ServiceOffering {
  id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  gstRate: number;
  durationMins: number;
  isActive: boolean;
  merchantId?: string;
  merchantName?: string;
  // Image & keyword auto-generation
  imageUrl?: string;
  imageKeyword?: string;
  // Distance-based visit charge
  visitChargeEnabled?: boolean;
  visitBaseFee?: number;
  visitPerKmRate?: number;
  visitFreeKm?: number;
  // Time-based charge (per hour)
  timeChargeEnabled?: boolean;
  timeRatePerHour?: number;
  // Per-day charge
  dayChargeEnabled?: boolean;
  dayRate?: number;
  // Payment controls (Upfront visit charge, UPI QR, COD)
  allowUpfrontVisitPay?: boolean;
  allowUpiPayment?: boolean;
  allowCodPayment?: boolean;
  serviceUpiId?: string;
  // Service area restrictions & variable area charges
  areaRestrictionEnabled?: boolean;
  areaMode?: ServiceAreaMode;
  areaRules?: ServiceAreaRule[];
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type ServiceAreaRuleType = 'distance' | 'pincode' | 'state_city';
export type ServiceAreaMode = 'all' | 'distance' | 'pincode' | 'state_city' | 'any_match';
export type ServiceAreaChargeMode = 'flat' | 'per_km' | 'percent' | 'replace_visit';

export interface ServiceAreaRule {
  id: string;
  label: string;
  type: ServiceAreaRuleType;
  enabled: boolean;
  minKm?: number;
  maxKm?: number;
  pincodes?: string[];
  state?: string;
  cities?: string[];
  chargeMode: ServiceAreaChargeMode;
  chargeValue: number;
  extraPerKm?: number;
  allowCod?: boolean;
}

export interface MerchantPermissions {
  canManageProducts: boolean;
  canManageServices: boolean;
  canViewOrders: boolean;
  canManageCoupons: boolean;
  canEditProfile: boolean;
  canSeeBusinessOs?: boolean;
  canOpenPosCrm?: boolean;
  canDeliverAnyWebsite?: boolean;
}

export type PartnerRole = 'merchant' | 'staff';

export interface Merchant {
  id: string;
  role?: PartnerRole;
  businessName: string;
  ownerName: string;
  phone: string;
  email?: string;
  gstin?: string;
  city?: string;
  state?: string;
  pincode?: string;
  commissionPercent: number;
  status: 'active' | 'suspended' | 'pending';
  accessEnabled: boolean;
  permissions: MerchantPermissions;
  notes?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type CouponCustomerOrderMode = 'all' | 'first_order' | 'repeat' | 'exact_orders';

export interface Coupon {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  validUntil: string;
  isActive: boolean;
  minQuantity?: number;
  allowedQuantities?: number[];
  applicableProductIds?: string[];
  allowedPincodes?: string[];
  allowedStates?: string[];
  minDistanceKm?: number;
  maxDistanceKm?: number;
  customerOrderMode?: CouponCustomerOrderMode;
  allowedOrderNumbers?: number[];
  minCustomerOrders?: number;
  allowedCustomerIds?: string[];
  maxTotalUses?: number;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  hsnCode: string;
  qty: number;
  price: number;
  gstRate: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address: string;
  area?: string;
  city?: string;
  state: string;
  pincode: string;
  distanceKm?: number;
  channel: OrderChannel;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  gstTotal: number;
  discountTotal: number;
  shippingFee: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  couponCode?: string;
  status: OrderStatus;
  courierPartner?: string;
  awbNumber?: string;
  deliveryBoyId?: string;
  deliveryBoyName?: string;
  deliveryBoyUid?: string;
  deliveryOtp?: string;
  deliveryNote?: string;
  externalProductUrl?: string;
  pickupAddress?: string;
  pickupSourceName?: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  dropFormattedAddress?: string;
  locationSource?: 'browser_gps' | 'geocoded_address' | 'pincode_fallback';
  customerLiveLat?: number;
  customerLiveLng?: number;
  customerLiveUpdatedAt?: string;
  riderLiveLat?: number;
  riderLiveLng?: number;
  riderLiveUpdatedAt?: string;
  riderArrivedAtDrop?: boolean;
  riderArrivedAt?: string;
  geofenceAlertSent?: boolean;
  geofenceAlertSentAt?: string;
  geofenceDistanceMeters?: number;
  geofenceRadiusMeters?: number;
  deliveryBoyPhone?: string;
  deliveryBoyVehicle?: string;
  hideRiderPopup?: boolean;
  rejectedRiderIds?: string[];
  riderOfferExpiresAtIso?: string;
  customerRating?: number;
  customerFeedback?: string;
  returnReason?: string;
  returnNote?: string;
  returnRequestedAt?: string;
  refundAmount?: number;
  restockedAt?: string;
  loyaltyPointsRedeemed?: number;
  walletAmountUsed?: number;
  deliveryTimeSlot?: string;
  buyerGstin?: string;
  buyerCompanyName?: string;
  referralCodeUsed?: string;
  warrantyMonths?: number;
  warrantyExpiresAt?: string;
  serialNumbers?: string;
  podRecipientName?: string;
  podSignatureDataUrl?: string;
  podSignedAtIso?: string;
  podPhotoDataUrl?: string;
  podPhotoCapturedAtIso?: string;
  returnQcStatus?: 'restock' | 'damaged_writeoff' | 'rejected';
  returnQcChecks?: string[];
  returnQcNote?: string;
  returnQcByName?: string;
  returnQcAtIso?: string;
  items: OrderItem[];
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  area?: string;
  city?: string;
  state: string;
  pincode: string;
}

export interface Customer {
  id: string;
  ownerUid?: string;
  name: string;
  phone: string;
  email?: string;
  city?: string;
  state?: string;
  pincode?: string;
  gstin?: string;
  companyName?: string;
  savedAddresses?: SavedAddress[];
  referralCode?: string;
  dob?: string;
  anniversary?: string;
  wishlistItems?: WishlistSavedItem[];
  khataBalance: number;
  totalSpent: number;
  ordersCount: number;
  loyaltyPoints?: number;
  walletBalance?: number;
  paymentPolicy?: CustomerPaymentOverride;
  notes?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface KhataEntry {
  id: string;
  customerId: string;
  customerName: string;
  entryType: 'debit' | 'credit';
  amount: number;
  mode: 'cash' | 'upi' | 'bank' | 'pos_bill';
  note?: string;
  referenceOrder?: string;
  createdAt?: Timestamp | Date | string;
}

export type RiderLedgerEntryType = 'cash_advance' | 'fuel_allowance' | 'cod_settlement';

export interface RiderLedgerEntry {
  id: string;
  riderId: string;
  riderName: string;
  entryType: RiderLedgerEntryType;
  amount: number;
  mode: 'cash' | 'upi' | 'bank';
  dateStr: string;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
}

export type ExpenseCategory =
  | 'purchase_bill'
  | 'rent'
  | 'electricity'
  | 'salary'
  | 'packaging'
  | 'transport'
  | 'other';

export interface ExpenseEntry {
  id: string;
  category: ExpenseCategory;
  title: string;
  vendorName?: string;
  billNumber?: string;
  amount: number;
  mode: 'cash' | 'upi' | 'bank';
  dateStr: string;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
}

export interface Supplier {
  id: string;
  name: string;
  contactName?: string;
  phone: string;
  gstin?: string;
  city?: string;
  category?: string;
  openingBalance: number;
  totalPaid: number;
  notes?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface CashRegisterShift {
  id: string;
  dateStr: string;
  openingFloat: number;
  expectedCash: number;
  countedCash?: number;
  variance?: number;
  status: 'open' | 'closed';
  note?: string;
  openedAtIso: string;
  closedAtIso?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface ProductReview {
  id: string;
  productId: string;
  orderId: string;
  orderNumber: string;
  reviewerUid: string;
  reviewerName: string;
  rating: number;
  title?: string;
  comment: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface StockWaitlistEntry {
  id: string;
  productId: string;
  productName: string;
  productSku?: string;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  status: 'waiting' | 'notified';
  notifiedAtIso?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface StockInGrnItem {
  productId: string;
  sku: string;
  name: string;
  qty: number;
  unitCost: number;
  lineTotal: number;
}

export interface StockInGrn {
  id: string;
  grnNumber: string;
  supplierId?: string;
  supplierName: string;
  billNumber?: string;
  dateStr: string;
  totalAmount: number;
  note?: string;
  loggedAsExpense?: boolean;
  items: StockInGrnItem[];
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  phone: string;
  monthlySalary: number;
  joiningDate: string;
  status: 'active' | 'inactive';
  upiId?: string;
  notes?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type AttendanceStatus = 'present' | 'half_day' | 'absent' | 'paid_leave';

export interface StaffAttendance {
  id: string;
  staffId: string;
  staffName: string;
  dateStr: string;
  status: AttendanceStatus;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type StaffAdvanceType = 'advance' | 'bonus' | 'salary_paid';

export interface StaffAdvance {
  id: string;
  staffId: string;
  staffName: string;
  entryType: StaffAdvanceType;
  amount: number;
  mode: 'cash' | 'upi' | 'bank';
  dateStr: string;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
}

export interface WalletTransaction {
  id: string;
  customerId: string;
  customerName: string;
  customerUid?: string;
  entryType: 'credit' | 'debit';
  amount: number;
  reason: string;
  referenceOrder?: string;
  dateStr: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
}

export interface ProductQuestion {
  id: string;
  productId: string;
  productName: string;
  askerUid: string;
  askerName: string;
  question: string;
  answer?: string;
  answeredByName?: string;
  answeredAtIso?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface ProductBundleItem {
  productId: string;
  name: string;
  qty: number;
  unitPrice: number;
}

export interface ProductBundle {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  comboPrice: number;
  originalPrice: number;
  items: ProductBundleItem[];
  isActive: boolean;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type SupportTicketCategory =
  | 'order_delay'
  | 'damaged'
  | 'wrong_item'
  | 'payment'
  | 'refund'
  | 'other';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  orderId?: string;
  orderNumber?: string;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  repliedAtIso?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type SubscriptionFrequency =
  | 'daily'
  | 'alternate_days'
  | 'weekly'
  | 'biweekly'
  | 'monthly';

export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

export interface Subscription {
  id: string;
  subscriptionNumber: string;
  customerUid: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  address: string;
  area?: string;
  city?: string;
  state: string;
  pincode: string;
  deliveryTimeSlot?: string;
  productId: string;
  productName: string;
  productSku?: string;
  productImageUrl?: string;
  variantLabel?: string;
  qty: number;
  unitPrice: number;
  frequency: SubscriptionFrequency;
  nextDeliveryDate: string;
  status: SubscriptionStatus;
  paymentMethod: PaymentMethod;
  ordersGeneratedCount: number;
  lastOrderNumber?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type StockAdjustmentReason =
  | 'physical_count'
  | 'damage'
  | 'expiry_writeoff'
  | 'theft_loss'
  | 'manual_add'
  | 'return_restock';

export interface StockAdjustment {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  previousQty: number;
  deltaQty: number;
  newQty: number;
  reason: StockAdjustmentReason;
  note?: string;
  dateStr: string;
  unitCost?: number;
  estimatedLoss?: number;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
}

export interface ReferralRecord {
  id: string;
  referralCode: string;
  referrerUid: string;
  referrerName: string;
  refereeUid: string;
  refereeName: string;
  refereePhone?: string;
  orderId?: string;
  orderNumber?: string;
  status: 'pending' | 'rewarded';
  rewardCouponCode?: string;
  rewardAmount: number;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface EmiInstallment {
  index: number;
  dueDate: string;
  amount: number;
  status: 'pending' | 'paid';
  paidAtIso?: string;
}

export interface EmiPlan {
  id: string;
  planNumber: string;
  orderId?: string;
  orderNumber?: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  downPayment: number;
  financedAmount: number;
  installmentsCount: number;
  monthlyAmount: number;
  startDate: string;
  status: 'active' | 'completed' | 'defaulted';
  installments: EmiInstallment[];
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type StockLocation = 'main_shop' | 'godown';

export interface StockTransfer {
  id: string;
  transferNumber: string;
  productId: string;
  productName: string;
  sku: string;
  fromLocation: StockLocation;
  toLocation: StockLocation;
  qty: number;
  dateStr: string;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
}

export interface WishlistSavedItem {
  productId: string;
  savedPrice: number;
  savedStock: number;
  savedAtIso: string;
}

export type QuotationStatus = 'draft' | 'sent' | 'converted' | 'expired' | 'cancelled';

export interface Quotation {
  id: string;
  quoteNumber: string;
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
  status: QuotationStatus;
  items: OrderItem[];
  subtotal: number;
  gstTotal: number;
  discountTotal: number;
  grandTotal: number;
  note?: string;
  convertedOrderId?: string;
  convertedOrderNumber?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type PurchaseOrderStatus = 'draft' | 'ordered' | 'received' | 'cancelled';

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId?: string;
  supplierName: string;
  supplierPhone?: string;
  dateStr: string;
  expectedDate?: string;
  status: PurchaseOrderStatus;
  items: StockInGrnItem[];
  totalAmount: number;
  note?: string;
  linkedGrnId?: string;
  linkedGrnNumber?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type ServiceBillingMode = 'standard' | 'hourly' | 'daily';
export type ServicePaymentOption = 'cod' | 'upi_full' | 'upi_visit_first';
export type ServicePaymentStatus = 'pending' | 'visit_paid' | 'paid' | 'rejected';

export interface ServiceBooking {
  id: string;
  serviceId: string;
  serviceName: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  address: string;
  pincode: string;
  preferredDate: string;
  timeSlot: string;
  price: number;
  status: 'booked' | 'assigned' | 'completed' | 'cancelled';
  assignedTech?: string;
  pickupAddress?: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  dropFormattedAddress?: string;
  locationSource?: 'browser_gps' | 'geocoded_address' | 'pincode_fallback';
  customerLiveLat?: number;
  customerLiveLng?: number;
  customerLiveUpdatedAt?: string;
  // Dynamic pricing & payment breakdown
  billingMode?: ServiceBillingMode;
  distanceKm?: number;
  visitCharge?: number;
  timeHours?: number;
  timeCharge?: number;
  daysCount?: number;
  dayCharge?: number;
  baseServiceFee?: number;
  paymentOption?: ServicePaymentOption;
  paymentStatus?: ServicePaymentStatus;
  paidUpfrontAmount?: number;
  balanceDue?: number;
  upiUtr?: string;
  customerNote?: string;
  // Matched service area & variable area charge
  state?: string;
  city?: string;
  areaCharge?: number;
  matchedAreaLabel?: string;
  matchedAreaType?: ServiceAreaRuleType;
  // Technician execution, completion OTP & proof photos
  assignedTechPhone?: string;
  serviceOtp?: string;
  serviceOtpVerified?: boolean;
  startedAtIso?: string;
  completedAtIso?: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface AbandonedCart {
  id: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  pincode?: string;
  items: { productId: string; name: string; qty: number; price: number }[];
  cartValue: number;
  status: 'abandoned' | 'reminded' | 'recovered';
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface DeliveryBoy {
  id: string;
  name: string;
  phone: string;
  vehicleNo?: string;
  zone: string;
  status: 'available' | 'on_delivery' | 'offline';
  userUid?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type StoreLogoFit = 'contain' | 'cover';
export type StoreLogoShape = 'square' | 'wide' | 'circle';

export interface RiderPopupConfig {
  enabled: boolean;
  autoOpenOnConfirm: boolean;
  showContactNumber: boolean;
  showLiveLocation: boolean;
  showVehicleInfo: boolean;
  customTitle: string;
  customMessage: string;
}

export interface RiderOrderAcceptPopupConfig {
  enabled: boolean;
  autoBroadcastNewOrders: boolean;
  timerSeconds: number;
  ringtoneEnabled: boolean;
  ringtoneToneId: string;
  ringtoneVolume: number;
  title: string;
  subtitle: string;
  acceptButtonLabel: string;
  rejectButtonLabel: string;
  showPickupLocation: boolean;
  showDropLocation: boolean;
  showAmountAndCod: boolean;
  showItemsSummary: boolean;
  showCustomerPhone: boolean;
  showDistance: boolean;
  updatedAtIso?: string;
}

export interface OrderAlertRecipient {
  id: string;
  label?: string;
  channel: 'email' | 'sms';
  value: string;
  enabled: boolean;
}

export interface OrderAutoAlertConfig {
  autoAcceptEnabled: boolean;
  autoAcceptSeconds: number;
  emailAlertsEnabled: boolean;
  smsAlertsEnabled: boolean;
  sendOnNewOrder: boolean;
  sendOnAutoAccept: boolean;
  messageTemplate: string;
  recipients: OrderAlertRecipient[];
  updatedAtIso?: string;
}

export type UpiQrMode = 'dynamic' | 'custom_image';

export interface UpiPaymentConfig {
  enabled: boolean;
  upiId: string;
  payeeName: string;
  qrMode: UpiQrMode;
  qrImageUrl?: string;
  instructions?: string;
  requireUtrConfirmation: boolean;
  autoAcceptOnPayment: boolean;
  updatedAtIso?: string;
}

export type BankAccountType = 'current' | 'savings';

export interface DirectBankAccount {
  id: string;
  enabled: boolean;
  isPrimary?: boolean;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchName?: string;
  accountType: BankAccountType;
  linkedUpiId?: string;
  note?: string;
}

export interface DirectBankConfig {
  enabled: boolean;
  accounts: DirectBankAccount[];
  instructions?: string;
  requireReferenceConfirmation: boolean;
  autoAcceptOnPayment: boolean;
  updatedAtIso?: string;
}

export interface PromoCampaign {
  enabled: boolean;
  title: string;
  subtitle?: string;
  couponCode?: string;
  endsAtIso?: string;
  accent?: 'emerald' | 'amber' | 'rose';
}

export type AiHubBaseVoice = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';
export type AiHubTab = 'voice' | 'translate' | 'maps';

export interface CustomVoiceProfile {
  id: string;
  label: string;
  baseVoice: AiHubBaseVoice;
  styleInstruction: string;
  browserVoiceUri?: string;
  rate?: number;
  pitch?: number;
  sampleText?: string;
}

export interface AiHubConfig {
  enabled: boolean;
  voiceEnabled: boolean;
  translateEnabled: boolean;
  mapsEnabled: boolean;
  buttonLabel: string;
  title: string;
  subtitle: string;
  defaultTab: AiHubTab;
  defaultVoice: string;
  defaultTranslateVoice: string;
  defaultTargetLang: string;
  voiceSystemPrompt: string;
  voiceWelcomeText: string;
  translateHelperText: string;
  mapsPlaceholder: string;
  mapsSystemPrompt: string;
  customVoices: CustomVoiceProfile[];
}

export interface PublicStoreSettings {
  storeName: string;
  storeLogoUrl?: string;
  storeLogoFit?: StoreLogoFit;
  storeLogoShape?: StoreLogoShape;
  storeLogoShowText?: boolean;
  gstin: string;
  storeState: string;
  storeCity: string;
  storePincode: string;
  storeAddress: string;
  storeLat?: number;
  storeLng?: number;
  whatsappNumber: string;
  customDomain: string;
  domainVerified: boolean;
  maxDeliveryRadiusKm: number;
  allowedStates: string[];
  allowedPincodes: string[];
  freeShippingAbove: number;
  baseShippingFee: number;
  codEnabled: boolean;
  partialPaymentEnabled: boolean;
  partialPaymentPercent: number;
  onlinePaymentEnabled: boolean;
  paymentRules?: PaymentCustomizationRules;
  androidAppName: string;
  androidPackageId: string;
  showAppBanner: boolean;
  appBannerText: string;
  orderSoundEnabled: boolean;
  deliveryGpsMarkerIcon?: DeliveryGpsMarkerIcon;
  riderPopupConfig?: RiderPopupConfig;
  riderOrderAcceptConfig?: RiderOrderAcceptPopupConfig;
  orderAutoAlertConfig?: OrderAutoAlertConfig;
  orderSuccessAutomationConfig?: import('../utils/orderSuccessAutomation').OrderSuccessAutomationConfig;
  upiPaymentConfig?: UpiPaymentConfig;
  directBankConfig?: DirectBankConfig;
  promoCampaign?: PromoCampaign;
  loyaltyEnabled?: boolean;
  loyaltyPointsPer100?: number;
  deliveryTimeSlots?: string[];
  referralEnabled?: boolean;
  referralRewardAmount?: number;
  referralMinOrderAmount?: number;
  flashSaleActive?: boolean;
  flashSaleTitle?: string;
  flashSaleDiscountPercent?: number;
  flashSaleEndsAt?: string;
  cartRewardThreshold?: number;
  cartRewardLabel?: string;
  heroBanners?: HeroBannerSlide[];
  expenseBudgetCaps?: Partial<Record<ExpenseCategory, number>>;
  aiHubConfig?: AiHubConfig;
  deliveryChargeRules?: DeliveryChargeRules;
  productPageConfig?: ProductPageConfig;
  storeAvailability?: StoreAvailabilityConfig;
  smartPopupConfig?: SmartPopupConfig;
  announcementBarConfig?: AnnouncementBarConfig;
  orderPageConfig?: import('../utils/orderPageFields').OrderPageConfig;
  orderSoundConfig?: import('../utils/orderSoundConfig').OrderSoundConfig;
  greetingSliderConfig?: GreetingSliderConfig;
  storeLocations?: StoreLocationItem[];
  homeCollectionsConfig?: HomeCollectionsConfig;
}

export type CollectionLayoutType =
  | 'grid'
  | 'carousel'
  | 'bento'
  | 'spotlight'
  | 'bubbles'
  | 'stacked_tilt'
  | 'masonry';

export type CollectionAngleStyle =
  | 'flat'
  | 'tilt_left'
  | 'tilt_right'
  | 'perspective_3d'
  | 'floating'
  | 'zoom_frame';

export type CollectionImageFit = 'auto' | 'cover' | 'contain';
export type CollectionAspectRatio = 'auto' | 'square' | 'portrait' | 'landscape' | 'wide';
export type CollectionPosition = 'below_hero' | 'after_products';
export type CollectionAccentTheme = 'emerald' | 'stone' | 'amber' | 'rose' | 'sky' | 'indigo';
export type CollectionCardFocal = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type CollectionCardTargetType = 'product' | 'service' | 'category' | 'custom';

export interface HomeCollectionCard {
  id: string;
  targetType: CollectionCardTargetType;
  targetId?: string;
  title: string;
  subtitle?: string;
  badge?: string;
  priceLabel?: string;
  imageUrl?: string;
  focalPoint?: CollectionCardFocal;
  angleOverride?: CollectionAngleStyle;
  linkUrl?: string;
  imageLinkUrl?: string;
  textLinkUrl?: string;
  openInNewTab?: boolean;
}

export interface HomeCollectionItem {
  id: string;
  enabled: boolean;
  title: string;
  subtitle?: string;
  badge?: string;
  layout: CollectionLayoutType;
  angleStyle: CollectionAngleStyle;
  imageFit: CollectionImageFit;
  aspectRatio: CollectionAspectRatio;
  mobileAutoFit: boolean;
  desktopAutoFit: boolean;
  mobileCols: 1 | 2 | 3;
  desktopCols: 2 | 3 | 4 | 5;
  accentTheme: CollectionAccentTheme;
  ctaLabel?: string;
  ctaLinkUrl?: string;
  headerLinkUrl?: string;
  linkOpenInNewTab?: boolean;
  categoryFilter?: string;
  cards: HomeCollectionCard[];
  order: number;
  createdAtIso?: string;
}

export interface HomeCollectionsConfig {
  enabled: boolean;
  position: CollectionPosition;
  mobileAutoFit: boolean;
  desktopAutoFit: boolean;
  collections: HomeCollectionItem[];
  updatedAtIso?: string;
}

export type AnnouncementAnimationStyle = 'marquee' | 'slide' | 'pulse' | 'static';
export type AnnouncementTheme = 'emerald' | 'crimson' | 'amber' | 'royal' | 'midnight' | 'sunset';
export type AnnouncementSpeed = 'slow' | 'normal' | 'fast';

export interface AnnouncementBarItem {
  id: string;
  text: string;
  linkUrl?: string;
}

export interface AnnouncementBarConfig {
  enabled: boolean;
  items: AnnouncementBarItem[];
  animation: AnnouncementAnimationStyle;
  theme: AnnouncementTheme;
  speed: AnnouncementSpeed;
  pauseOnHover?: boolean;
  dismissible?: boolean;
}

export type SmartPopupPosition = 'bottom-left' | 'bottom-right';

export interface SmartPopupConfig {
  enabled: boolean;
  trackInterest: boolean;
  position: SmartPopupPosition;
  delaySeconds: number;
  backgroundAlertsEnabled?: boolean;
  maxPerDay?: number;
  scheduleTimes?: string[];
}

export type SmartPopupItemKind = 'product' | 'service' | 'text' | 'image';

export interface SmartPopupItem {
  id: string;
  kind: SmartPopupItemKind;
  title: string;
  message: string;
  badgeText?: string;
  highlightText?: string;
  imageUrl?: string;
  ctaText: string;
  linkUrl?: string;
  refId?: string;
  enabled: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export type StoreAvailabilityMode = 'online' | 'offline' | 'auto';

export interface StoreAvailabilityConfig {
  mode: StoreAvailabilityMode;
  reopenAtIso?: string;
  closedMessage?: string;
  autoScheduleEnabled?: boolean;
  openTime?: string; // HH:mm 24h
  closeTime?: string; // HH:mm 24h
  closedDays?: number[]; // 0=Sun..6=Sat
}

export type StoreLocationSource = 'auto_gps' | 'auto_address' | 'manual';

export interface StoreLocationItem {
  id: string;
  name: string;
  address: string;
  area?: string;
  city: string;
  state: string;
  pincode: string;
  phone?: string;
  openingHours?: string;
  googleMapsUrl?: string;
  lat?: number;
  lng?: number;
  isActive: boolean;
  isPrimary: boolean;
  source?: StoreLocationSource;
  updatedAtIso: string;
}

export interface HeroBannerSlide {
  id: string;
  title: string;
  subtitle?: string;
  ctaText?: string;
  categoryFilter?: string;
  imageUrl?: string;
}

export type GreetingCardKind =
  | 'product'
  | 'service'
  | 'offer'
  | 'coupon'
  | 'flash_sale'
  | 'store_product'
  | 'store_status';

export type GreetingCardTheme =
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'royal'
  | 'midnight'
  | 'festival';

export type GreetingCardTone = 'friendly' | 'festive' | 'urgent' | 'premium';
export type GreetingCardPlacement = 'top_strip' | 'hero_card';
export type StoreStatusMode = 'open' | 'closed';

export type GreetingSliderPosition =
  | 'above_header'
  | 'below_header'
  | 'below_search'
  | 'below_hero'
  | 'after_products'
  | 'before_footer';

export type GreetingSliderSizePreset = 'auto' | 'compact' | 'standard' | 'tall';

export interface GreetingSliderConfig {
  enabled: boolean;
  displayMode: 'slider' | 'grid';
  autoPlay: boolean;
  autoPlayIntervalSec: number;
  pauseOnHover: boolean;
  showArrows: boolean;
  showDots: boolean;
  position: GreetingSliderPosition;
  desktopVisibleCount: number;
  mobileVisibleCount: number;
  autoResize: boolean;
  sizePreset: GreetingSliderSizePreset;
  imageFit: 'contain' | 'cover';
  orderedCardIds: string[];
}

export interface GreetingCardItem {
  id: string;
  kind: GreetingCardKind;
  title: string;
  subtitle: string;
  badgeText: string;
  highlightText: string;
  messageText: string;
  ctaText: string;
  ctaUrl?: string;
  imageUrl?: string;
  couponCode?: string;
  refId?: string;
  refName?: string;
  storeStatus?: StoreStatusMode;
  storeHoursText?: string;
  theme: GreetingCardTheme;
  tone: GreetingCardTone;
  language: 'en' | 'hi';
  placement: GreetingCardPlacement;
  enabled: boolean;
  showOnStorefront: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PrivateIntegrationSettings {
  whatsappPhoneId: string;
  whatsappTemplateOrder: string;
  whatsappTemplateCart: string;
  activeCouriers: string[];
  defaultCourier: string;
  pickupWarehouseCode: string;
}

export interface CartLine {
  product: Product;
  qty: number;
  variantLabel?: string;
  unitPriceOverride?: number;
}

export type DebitNoteReason = 'damaged' | 'expired' | 'wrong_item' | 'rate_diff' | 'other';
export type DebitNoteStatus = 'issued' | 'settled' | 'cancelled';

export interface DebitNote {
  id: string;
  noteNumber: string;
  supplierId?: string;
  supplierName: string;
  supplierGstin?: string;
  billNumber?: string;
  dateStr: string;
  reason: DebitNoteReason;
  status: DebitNoteStatus;
  items: StockInGrnItem[];
  taxableAmount: number;
  gstAmount: number;
  totalAmount: number;
  note?: string;
  stockDeducted?: boolean;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type ChequeDirection = 'received' | 'issued';
export type ChequeStatus = 'pending' | 'deposited' | 'cleared' | 'bounced';

export interface ChequeRecord {
  id: string;
  chequeNumber: string;
  direction: ChequeDirection;
  partyName: string;
  partyPhone?: string;
  bankName: string;
  amount: number;
  chequeDate: string;
  maturityDate: string;
  status: ChequeStatus;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type BulkInquiryStatus = 'new' | 'quoted' | 'closed';

export interface BulkInquiry {
  id: string;
  inquiryNumber: string;
  customerName: string;
  customerPhone: string;
  companyName?: string;
  occasion: string;
  itemSummary: string;
  estimatedBudget: number;
  neededByDate: string;
  city?: string;
  status: BulkInquiryStatus;
  linkedQuotationNumber?: string;
  note?: string;
  createdByUid?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type ReconMode = 'upi' | 'bank_neft' | 'card' | 'pg_settlement';
export type ReconStatus = 'matched' | 'pending' | 'mismatch';

export interface BankReconciliationEntry {
  id: string;
  dateStr: string;
  mode: ReconMode;
  referenceUtr: string;
  expectedAmount: number;
  settledAmount: number;
  difference: number;
  status: ReconStatus;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type CrmFollowUpOutcome =
  | 'connected'
  | 'no_answer'
  | 'callback'
  | 'converted'
  | 'not_interested';

export type CrmFollowUpStatus = 'open' | 'done';

export interface CrmFollowUp {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  outcome: CrmFollowUpOutcome;
  note: string;
  callDate: string;
  nextFollowUpDate?: string;
  status: CrmFollowUpStatus;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type WarrantyClaimStatus =
  | 'active'
  | 'claim_open'
  | 'repaired'
  | 'replaced'
  | 'expired';

export interface WarrantyRecord {
  id: string;
  serialNumber: string;
  productName: string;
  orderNumber?: string;
  customerName: string;
  customerPhone: string;
  ownerUid?: string;
  purchaseDate: string;
  expiryDate: string;
  status: WarrantyClaimStatus;
  claimNote?: string;
  createdByUid?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface GiftCard {
  id: string;
  code: string;
  initialAmount: number;
  balance: number;
  recipientName?: string;
  recipientPhone?: string;
  occasion?: string;
  expiryDate?: string;
  active: boolean;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type ShopTaskShift = 'opening' | 'day' | 'closing';

export interface ShopTask {
  id: string;
  dateStr: string;
  shift: ShopTaskShift;
  title: string;
  assignedTo?: string;
  completed: boolean;
  handoverNote?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type AmcContractStatus = 'active' | 'due_soon' | 'expired' | 'renewed';

export interface AmcContract {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  itemName: string;
  serialNumber?: string;
  startDate: string;
  renewalDate: string;
  visitsIncluded: number;
  visitsDone: number;
  fee: number;
  status: AmcContractStatus;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface StaffSalesTarget {
  id: string;
  staffId?: string;
  staffName: string;
  monthStr: string;
  targetAmount: number;
  commissionPercent: number;
  manualAchieved?: number;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface WholesaleTier {
  id: string;
  name: string;
  minTotalQty: number;
  discountPercent: number;
  description: string;
}

export type PettyCashDirection = 'cash_out' | 'cash_in';

export interface PettyCashVoucher {
  id: string;
  dateStr: string;
  direction: PettyCashDirection;
  category: string;
  amount: number;
  paidTo: string;
  reference?: string;
  note?: string;
  createdByUid: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

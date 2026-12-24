export type FeedbackKind = 'success' | 'error' | 'warning' | 'info';

export interface FeedbackItem {
  id: string;
  kind: FeedbackKind;
  title: string;
  message: string;
  details?: string;
  durationMs: number;
  createdAt: number;
}

type FeedbackListener = (item: FeedbackItem) => void;

const listeners = new Set<FeedbackListener>();
const recentDedupeMap = new Map<string, number>();

function makeId(): string {
  return `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function shouldDedupe(key: string, windowMs: number): boolean {
  const now = Date.now();
  const prev = recentDedupeMap.get(key) || 0;
  if (now - prev < windowMs) return true;
  recentDedupeMap.set(key, now);
  if (recentDedupeMap.size > 60) {
    for (const [k, ts] of recentDedupeMap.entries()) {
      if (now - ts > 10_000) recentDedupeMap.delete(k);
    }
  }
  return false;
}

export function subscribeFeedback(listener: FeedbackListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(item: FeedbackItem, dedupeWindowMs: number): void {
  const key = `${item.kind}:${item.title}:${item.message}`;
  if (shouldDedupe(key, dedupeWindowMs)) return;
  for (const listener of listeners) {
    try {
      listener(item);
    } catch {
      // Never break caller flow from a toast subscriber
    }
  }
}

export function notifySuccess(message: string, title = 'Saved Successfully'): void {
  const cleanMsg = String(message || 'Changes saved.').trim();
  emit(
    {
      id: makeId(),
      kind: 'success',
      title,
      message: cleanMsg,
      durationMs: 3600,
      createdAt: Date.now(),
    },
    650,
  );
}

export function notifyWarning(message: string, title = 'Attention Required'): void {
  const cleanMsg = String(message || 'Please check your input.').trim();
  emit(
    {
      id: makeId(),
      kind: 'warning',
      title,
      message: cleanMsg,
      durationMs: 5200,
      createdAt: Date.now(),
    },
    900,
  );
}

export function notifyInfo(message: string, title = 'Info'): void {
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) return;
  emit(
    {
      id: makeId(),
      kind: 'info',
      title,
      message: cleanMsg,
      durationMs: 3600,
      createdAt: Date.now(),
    },
    700,
  );
}

export interface ParsedErrorInfo {
  title: string;
  message: string;
  details?: string;
}

export function parseReadableError(error: unknown, fallbackTitle = 'Action Failed'): ParsedErrorInfo {
  let rawMessage = '';
  let rawPath = '';
  let rawOp = '';
  let rawDetails = '';

  if (typeof error === 'string') {
    rawMessage = error;
  } else if (error instanceof Error) {
    rawMessage = error.message || error.name;
    rawDetails = error.message;
  } else if (error && typeof error === 'object') {
    const obj = error as Record<string, unknown>;
    rawMessage = String(obj.error || obj.message || obj.code || JSON.stringify(obj));
    if (obj.path) rawPath = String(obj.path);
    if (obj.operationType) rawOp = String(obj.operationType);
    try {
      rawDetails = JSON.stringify(obj, null, 2);
    } catch {
      rawDetails = rawMessage;
    }
  } else {
    rawMessage = String(error || 'Unknown error occurred.');
  }

  // Unwrap JSON payloads thrown by handleFirestoreError()
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: string;
        path?: string;
        operationType?: string;
      };
      if (parsed.error) rawMessage = String(parsed.error);
      if (parsed.path) rawPath = String(parsed.path);
      if (parsed.operationType) rawOp = String(parsed.operationType);
      rawDetails = trimmed;
    } catch {
      // Keep original text
    }
  }

  const lower = rawMessage.toLowerCase();
  const area = rawPath ? formatCollectionLabel(rawPath) : '';

  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return {
      title: 'Permission Denied',
      message: area
        ? `You do not have permission to modify ${area}. Please verify you are signed in with the right Admin/Partner account.`
        : 'You do not have permission to perform this action. Please sign in with the right account.',
      details: rawDetails || rawMessage,
    };
  }
  if (
    lower.includes('unavailable') ||
    lower.includes('client is offline') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('could not reach cloud firestore')
  ) {
    return {
      title: 'Connection Problem',
      message: 'Could not reach the server. Please check your internet connection and try again.',
      details: rawDetails || rawMessage,
    };
  }
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return {
      title: 'Quota Limit Reached',
      message: 'Database daily quota or size limit was reached. Please wait or reduce large uploads.',
      details: rawDetails || rawMessage,
    };
  }
  if (lower.includes('unauthenticated') || lower.includes('auth/')) {
    return {
      title: 'Sign-In Required',
      message: 'Your session expired or you are not signed in. Please sign in again and retry.',
      details: rawDetails || rawMessage,
    };
  }
  if (lower.includes('document') && lower.includes('exceeds') && lower.includes('maximum')) {
    return {
      title: 'Data Too Large',
      message: 'This record is too large to save (likely a large image). Use a smaller compressed image or HTTPS URL.',
      details: rawDetails || rawMessage,
    };
  }
  if (lower.includes('invalid-argument') || lower.includes('unsupported field value')) {
    return {
      title: 'Invalid Field Value',
      message: `One or more fields contain an invalid value${area ? ` in ${area}` : ''}. Please review and try again.`,
      details: rawDetails || rawMessage,
    };
  }
  if (lower.includes('deadline-exceeded') || lower.includes('timeout')) {
    return {
      title: 'Request Timed Out',
      message: 'The save operation took too long. Please try again.',
      details: rawDetails || rawMessage,
    };
  }

  const concise = rawMessage.length > 180 ? `${rawMessage.slice(0, 177)}...` : rawMessage;
  return {
    title: rawOp ? `${fallbackTitle} (${rawOp.toUpperCase()})` : fallbackTitle,
    message: concise || 'Something went wrong while saving your changes.',
    details: rawDetails && rawDetails !== concise ? rawDetails : undefined,
  };
}

export function notifyError(error: unknown, title = 'Error Occurred'): void {
  const parsed = parseReadableError(error, title);
  emit(
    {
      id: makeId(),
      kind: 'error',
      title: parsed.title,
      message: parsed.message,
      details: parsed.details,
      durationMs: 8000,
      createdAt: Date.now(),
    },
    1400,
  );
}

const SILENT_COLLECTIONS = new Set([
  'abandonedCarts',
  'alertLogs',
  'linkSyncLogs',
  'test',
]);

const COLLECTION_LABELS: Record<string, string> = {
  storeSettings: 'Store Settings',
  privateIntegrations: 'Integration Settings',
  products: 'Product',
  services: 'Service',
  orders: 'Order',
  bookings: 'Service Booking',
  coupons: 'Coupon',
  merchants: 'Merchant Access',
  partnerAccess: 'Partner Access',
  deliveryBoys: 'Delivery Partner',
  customers: 'Customer',
  staff: 'Staff Member',
  staffAdvances: 'Staff Advance',
  suppliers: 'Supplier',
  expenses: 'Expense Entry',
  pettyCash: 'Petty Cash Voucher',
  cashShifts: 'Cash Shift',
  riderLedger: 'Rider Ledger Entry',
  quotations: 'Quotation',
  purchaseOrders: 'Purchase Order',
  debitNotes: 'Debit Note',
  cheques: 'Cheque Record',
  bulkInquiries: 'Bulk Inquiry',
  bankReconciliations: 'Bank Reconciliation',
  warrantyRecords: 'Warranty Record',
  giftCards: 'Gift Card',
  productReviews: 'Product Review',
  productQuestions: 'Product Q&A',
  productBundles: 'Product Bundle',
  waitlist: 'Waitlist Entry',
  supportTickets: 'Support Ticket',
  subscriptions: 'Subscription',
  emiPlans: 'EMI Plan',
  greetingCards: 'Greeting Card',
  smartPopups: 'Smart Popup',
  linkWatchers: 'Link Auto-Update Rule',
};

export function formatCollectionLabel(path: string): string {
  const root = String(path || '').split('/')[0] || '';
  return COLLECTION_LABELS[root] || (root ? root.replace(/([A-Z])/g, ' $1').trim() : 'Record');
}

const NOISY_GPS_KEYS = [
  'riderLiveLat',
  'riderLiveLng',
  'riderLiveUpdatedAt',
  'customerLiveLat',
  'customerLiveLng',
  'customerLiveUpdatedAt',
  'geofenceAlertSent',
];

export function shouldNotifyWriteSuccess(path: string, data?: unknown): boolean {
  const root = String(path || '').split('/')[0] || '';
  if (!root || SILENT_COLLECTIONS.has(root)) return false;

  if (data && typeof data === 'object') {
    const keys = Object.keys(data as Record<string, unknown>).filter((k) => k !== 'updatedAt');
    if (keys.length > 0 && keys.every((k) => NOISY_GPS_KEYS.includes(k))) {
      return false;
    }
  }
  return true;
}

export function buildWriteSuccessMessage(
  op: 'set' | 'update' | 'delete',
  path: string,
  data?: unknown,
): string {
  const label = formatCollectionLabel(path);
  if (op === 'delete') return `${label} deleted successfully.`;
  if (path === 'storeSettings/public' && data && typeof data === 'object') {
    const keys = Object.keys(data as Record<string, unknown>);
    if (keys.includes('directBankConfig')) return 'Direct Bank Transfer settings saved successfully.';
    if (keys.includes('upiPaymentConfig')) return 'UPI QR payment settings saved successfully.';
    if (keys.includes('homeCollectionsConfig')) return 'Homepage Collections saved successfully.';
    if (keys.includes('greetingSliderConfig')) return 'Greeting slider settings saved successfully.';
    if (keys.includes('orderAutoAlertConfig')) return 'Auto-alert settings saved successfully.';
    if (keys.includes('riderOrderAcceptConfig')) return 'Rider popup settings saved successfully.';
    if (keys.includes('storeLocations')) return 'Store locations saved successfully.';
    if (keys.includes('storeAvailability')) return 'Store timing & availability saved successfully.';
  }
  if (op === 'update') return `${label} updated and saved successfully.`;
  return `${label} saved successfully.`;
}

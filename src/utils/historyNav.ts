import type { AdminTab } from '../components/AdminDashboard';
import type { CatalogSubTab } from '../components/ExcelPdfToolsModule';
import type { StoreSection } from '../components/StorefrontView';

export type AppViewMode = 'storefront' | 'admin' | 'delivery';

export interface NavSnapshot {
  viewMode: AppViewMode;
  storeSection: StoreSection;
  adminTab: AdminTab;
  catalogSubTab: CatalogSubTab;
  overlay?: string;
}

const VALID_VIEW_MODES = new Set<AppViewMode>(['storefront', 'admin', 'delivery']);
const VALID_STORE_SECTIONS = new Set<StoreSection>(['shop', 'services', 'track']);
const VALID_ADMIN_TABS = new Set<AdminTab>([
  'overview',
  'orders',
  'pos',
  'catalog',
  'merchants',
  'crm',
  'services',
  'coupons',
  'delivery',
  'rider_ledger',
  'staff',
  'subscriptions',
  'support',
  'quick_tools',
  'greeting_studio',
  'smart_popups',
  'link_sync',
  'settings',
]);
const VALID_CATALOG_SUB_TABS = new Set<CatalogSubTab>([
  'catalog',
  'excel',
  'pdf',
  'grn_tax',
  'bundles_bulk',
  'stock_audit',
]);

export function sanitizeOverlayKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().slice(0, 120);
  if (!cleaned) return '';
  if (/^(bag|wishlist|bulk|warranty|logo_studio|external_delivery|android_modal|ai_hub|delivery_install)$/.test(cleaned)) {
    return cleaned;
  }
  if (/^(product|service):[a-zA-Z0-9_-]{1,96}$/.test(cleaned)) {
    return cleaned;
  }
  return '';
}

export function sanitizeNavSnapshot(
  raw: unknown,
  fallbackViewMode: AppViewMode = 'storefront',
): NavSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const viewMode = VALID_VIEW_MODES.has(obj.viewMode as AppViewMode)
    ? (obj.viewMode as AppViewMode)
    : fallbackViewMode;
  const storeSection = VALID_STORE_SECTIONS.has(obj.storeSection as StoreSection)
    ? (obj.storeSection as StoreSection)
    : 'shop';
  const adminTab = VALID_ADMIN_TABS.has(obj.adminTab as AdminTab)
    ? (obj.adminTab as AdminTab)
    : 'overview';
  const catalogSubTab = VALID_CATALOG_SUB_TABS.has(obj.catalogSubTab as CatalogSubTab)
    ? (obj.catalogSubTab as CatalogSubTab)
    : 'catalog';
  const overlay = sanitizeOverlayKey(obj.overlay);

  return {
    viewMode,
    storeSection,
    adminTab,
    catalogSubTab,
    ...(overlay ? { overlay } : {}),
  };
}

export function isSameNavSnapshot(a: NavSnapshot, b: NavSnapshot): boolean {
  return (
    a.viewMode === b.viewMode &&
    a.storeSection === b.storeSection &&
    a.adminTab === b.adminTab &&
    a.catalogSubTab === b.catalogSubTab &&
    (a.overlay || '') === (b.overlay || '')
  );
}

export function serializeNavToHash(snap: NavSnapshot): string {
  let base = '#/shop';
  if (snap.viewMode === 'delivery') {
    base = '#/delivery';
  } else if (snap.viewMode === 'admin') {
    base =
      snap.adminTab === 'catalog' && snap.catalogSubTab !== 'catalog'
        ? `#/admin/catalog/${snap.catalogSubTab}`
        : `#/admin/${snap.adminTab}`;
  } else {
    base = `#/${snap.storeSection}`;
  }

  const overlay = sanitizeOverlayKey(snap.overlay);
  if (!overlay) return base;
  return `${base}?o=${encodeURIComponent(overlay)}`;
}

export function parseNavFromHash(
  hash: string,
  fallbackViewMode: AppViewMode = 'storefront',
): NavSnapshot | null {
  if (!hash || !hash.startsWith('#/')) return null;
  const withoutPrefix = hash.slice(2);
  const [pathPart, queryPart = ''] = withoutPrefix.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart);
  const overlay = sanitizeOverlayKey(params.get('o'));

  const base: NavSnapshot = {
    viewMode: fallbackViewMode,
    storeSection: 'shop',
    adminTab: 'overview',
    catalogSubTab: 'catalog',
    ...(overlay ? { overlay } : {}),
  };

  if (segments.length === 0) return base;

  const first = segments[0];
  if (first === 'delivery') {
    return { ...base, viewMode: 'delivery' };
  }
  if (first === 'admin') {
    const rawTab = segments[1] as AdminTab | undefined;
    const adminTab = rawTab && VALID_ADMIN_TABS.has(rawTab) ? rawTab : 'overview';
    const rawSub = segments[2] as CatalogSubTab | undefined;
    const catalogSubTab =
      adminTab === 'catalog' && rawSub && VALID_CATALOG_SUB_TABS.has(rawSub)
        ? rawSub
        : 'catalog';
    return { ...base, viewMode: 'admin', adminTab, catalogSubTab };
  }
  if (VALID_STORE_SECTIONS.has(first as StoreSection)) {
    return { ...base, viewMode: 'storefront', storeSection: first as StoreSection };
  }
  return base;
}

export function buildInitialNavSnapshot(fallbackViewMode: AppViewMode): NavSnapshot {
  if (typeof window !== 'undefined') {
    const fromHash = parseNavFromHash(window.location.hash, fallbackViewMode);
    if (fromHash) return fromHash;
    const fromState = (window.history.state as { nav?: unknown } | null)?.nav;
    const validatedState = sanitizeNavSnapshot(fromState, fallbackViewMode);
    if (validatedState) return validatedState;
  }
  return {
    viewMode: fallbackViewMode,
    storeSection: 'shop',
    adminTab: 'overview',
    catalogSubTab: 'catalog',
  };
}

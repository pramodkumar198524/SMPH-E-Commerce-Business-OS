import { Order, OrderItem, Product } from '../types/commerce';

export interface SavedCheckoutProfile {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  updatedAtIso: string;
}

export interface SavedLastOrderItem {
  productId: string;
  name: string;
  qty: number;
  price: number;
  variantLabel?: string;
}

export interface SavedLastOrderSnapshot {
  orderNumber: string;
  grandTotal: number;
  savedAtIso: string;
  items: SavedLastOrderItem[];
}

const PROFILE_KEY = 'vb_saved_checkout_profile_v1';
const LAST_ORDER_KEY = 'vb_saved_last_order_v1';

export function saveCheckoutProfile(profile: Omit<SavedCheckoutProfile, 'updatedAtIso'>): void {
  try {
    const clean: SavedCheckoutProfile = {
      customerName: (profile.customerName || '').trim().slice(0, 80),
      customerPhone: (profile.customerPhone || '').trim().slice(0, 20),
      customerEmail: (profile.customerEmail || '').trim().slice(0, 120),
      address: (profile.address || '').trim().slice(0, 240),
      area: (profile.area || '').trim().slice(0, 80),
      city: (profile.city || '').trim().slice(0, 80),
      state: (profile.state || '').trim().slice(0, 80),
      pincode: (profile.pincode || '').trim().slice(0, 10),
      updatedAtIso: new Date().toISOString(),
    };
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedCheckoutProfile(): SavedCheckoutProfile | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedCheckoutProfile>;
    if (!parsed || (!parsed.customerName && !parsed.customerPhone && !parsed.address)) {
      return null;
    }
    return {
      customerName: String(parsed.customerName || ''),
      customerPhone: String(parsed.customerPhone || ''),
      customerEmail: String(parsed.customerEmail || ''),
      address: String(parsed.address || ''),
      area: String(parsed.area || ''),
      city: String(parsed.city || ''),
      state: String(parsed.state || ''),
      pincode: String(parsed.pincode || ''),
      updatedAtIso: String(parsed.updatedAtIso || ''),
    };
  } catch {
    return null;
  }
}

export function clearSavedCheckoutProfile(): void {
  try {
    window.localStorage.removeItem(PROFILE_KEY);
  } catch {
    // Ignore errors
  }
}

export function saveLastOrderSnapshot(
  order: Pick<Order, 'orderNumber' | 'grandTotal'>,
  items: OrderItem[],
): void {
  try {
    const cleanItems: SavedLastOrderItem[] = items
      .slice(0, 25)
      .map((item) => {
        // Recover optional variant label appended as "Product Name (Variant)"
        const variantMatch = item.name.match(/\(([^()]+)\)$/);
        return {
          productId: String(item.productId || ''),
          name: String(item.name || '').slice(0, 120),
          qty: Math.max(1, Math.min(99, Math.round(Number(item.qty) || 1))),
          price: Number(item.price) || 0,
          ...(variantMatch?.[1] ? { variantLabel: variantMatch[1].trim() } : {}),
        };
      })
      .filter((i) => i.productId);

    if (cleanItems.length === 0) return;

    const snap: SavedLastOrderSnapshot = {
      orderNumber: String(order.orderNumber || ''),
      grandTotal: Number(order.grandTotal) || 0,
      savedAtIso: new Date().toISOString(),
      items: cleanItems,
    };
    window.localStorage.setItem(LAST_ORDER_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLastOrderSnapshot(): SavedLastOrderSnapshot | null {
  try {
    const raw = window.localStorage.getItem(LAST_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLastOrderSnapshot>;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    return {
      orderNumber: String(parsed.orderNumber || ''),
      grandTotal: Number(parsed.grandTotal) || 0,
      savedAtIso: String(parsed.savedAtIso || ''),
      items: parsed.items.slice(0, 25),
    };
  } catch {
    return null;
  }
}

export function matchRepeatOrderProducts(
  snapshot: SavedLastOrderSnapshot,
  catalog: Product[],
): Array<{ product: Product; qty: number; variantLabel?: string }> {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const matched: Array<{ product: Product; qty: number; variantLabel?: string }> = [];
  snapshot.items.forEach((item) => {
    const prod = byId.get(item.productId);
    if (prod && prod.isPublished !== false && (prod.stock ?? 0) > 0) {
      matched.push({
        product: prod,
        qty: Math.min(item.qty, Math.max(1, prod.stock ?? 1)),
        ...(item.variantLabel ? { variantLabel: item.variantLabel } : {}),
      });
    }
  });
  return matched;
}

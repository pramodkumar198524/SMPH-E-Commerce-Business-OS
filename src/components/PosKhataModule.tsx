import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  FileText,
  MessageCircle,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  QrCode,
  Receipt,
  ScanLine,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  Coupon,
  Customer,
  KhataEntry,
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  PublicStoreSettings,
  WholesaleTier,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  calculateCartGst,
  downloadGstInvoicePdf,
  downloadKhataStatementPdf,
  downloadQuotationPdf,
  formatINR,
} from '../utils/commerceHelpers';
import {
  ParsedScanResult,
  QrBarcodeScannerModal,
} from './QrBarcodeScannerModal';
import { ThermalReceiptModal } from './ThermalReceiptModal';
import {
  computeWholesaleDiscount,
  loadWholesaleTiers,
  WHOLESALE_TIERS_EVENT,
} from '../utils/wholesaleTiers';
import {
  BOGO_OFFERS_EVENT,
  BogoOffer,
  evaluateBestBogoOffer,
  loadBogoOffers,
  pickBestSingleDiscount,
} from '../utils/bogoOffers';
import { evaluateCouponEligibility } from '../utils/couponRules';
import { useAppLang } from '../utils/i18n';

const POS_UPI_STORAGE_KEY = 'vyaparbazaar_pos_upi_v1';
const POS_PARKED_STORAGE_KEY = 'vyaparbazaar_pos_parked_v1';

interface ParkedPosBill {
  id: string;
  label: string;
  parkedAt: string;
  customerId: string;
  walkInName: string;
  walkInPhone: string;
  discount: number;
  items: { productId: string; name: string; price: number; qty: number }[];
}

interface PosKhataModuleProps {
  products: Product[];
  customers: Customer[];
  khataEntries: KhataEntry[];
  settings: PublicStoreSettings;
  coupons?: Coupon[];
  orders?: Order[];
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
  onAddCustomer: (payload: {
    name: string;
    phone: string;
    city: string;
    state: string;
    gstin: string;
  }) => Promise<void>;
  onRecordKhata: (payload: {
    customer: Customer;
    entryType: 'debit' | 'credit';
    amount: number;
    mode: 'cash' | 'upi' | 'bank' | 'pos_bill';
    note: string;
  }) => Promise<void>;
}

export function PosKhataModule({
  products,
  customers,
  khataEntries,
  settings,
  coupons = [],
  orders = [],
  onCreatePosOrder,
  onAddCustomer,
  onRecordKhata,
}: PosKhataModuleProps) {
  const [lang] = useAppLang();
  const [subTab, setSubTab] = useState<'pos' | 'khata'>('pos');
  const [search, setSearch] = useState('');
  const [posItems, setPosItems] = useState<{ product: Product; qty: number }[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('walkin');
  const [walkInName, setWalkInName] = useState('Walk-in Customer');
  const [walkInPhone, setWalkInPhone] = useState('9999999999');
  const [posPaymentMethod, setPosPaymentMethod] = useState<PaymentMethod>('online');
  const [posDiscount, setPosDiscount] = useState<number>(0);
  const [posAdvance, setPosAdvance] = useState<number>(0);
  const [savingBill, setSavingBill] = useState(false);
  const [lastBill, setLastBill] = useState<Order | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanNotice, setScanNotice] = useState('');
  const [thermalModalOpen, setThermalModalOpen] = useState(false);
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [quoteValidDays, setQuoteValidDays] = useState('7');
  const [quoteNotes, setQuoteNotes] = useState('Prices inclusive of GST. Subject to stock availability.');
  const [showUpiQr, setShowUpiQr] = useState(false);
  const [wholesaleTiers, setWholesaleTiers] = useState<WholesaleTier[]>(() => loadWholesaleTiers());
  const [selectedTierId, setSelectedTierId] = useState<string>('auto');
  const [bogoOffers, setBogoOffers] = useState<BogoOffer[]>(() => loadBogoOffers());
  const [posCouponInput, setPosCouponInput] = useState('');
  const [appliedPosCoupon, setAppliedPosCoupon] = useState<Coupon | null>(null);
  const [posCouponError, setPosCouponError] = useState('');
  const [upiId, setUpiId] = useState<string>(() => {
    try {
      return localStorage.getItem(POS_UPI_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [splitTenderEnabled, setSplitTenderEnabled] = useState(false);
  const [splitCash, setSplitCash] = useState<string>('');
  const [splitUpi, setSplitUpi] = useState<string>('');
  const [parkedBills, setParkedBills] = useState<ParkedPosBill[]>(() => {
    try {
      const raw = localStorage.getItem(POS_PARKED_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
    } catch {
      return [];
    }
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const persistParked = (next: ParkedPosBill[]) => {
    setParkedBills(next);
    try {
      localStorage.setItem(POS_PARKED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleParkCurrentBill = () => {
    if (posItems.length === 0) return;
    const cust = customers.find((c) => c.id === selectedCustomerId);
    const label = cust?.name || walkInName.trim() || `Bill #${parkedBills.length + 1}`;
    const entry: ParkedPosBill = {
      id: `pk_${Date.now()}`,
      label: label.slice(0, 26),
      parkedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      customerId: selectedCustomerId,
      walkInName,
      walkInPhone,
      discount: posDiscount,
      items: posItems.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        price: i.product.price,
        qty: i.qty,
      })),
    };
    persistParked([entry, ...parkedBills].slice(0, 8));
    setPosItems([]);
    setPosDiscount(0);
    setPosAdvance(0);
    setSplitCash('');
    setSplitUpi('');
    setScanNotice(`Parked bill for ${entry.label}`);
    setTimeout(() => setScanNotice(''), 2500);
  };

  const handleRestoreParked = (parked: ParkedPosBill) => {
    const restored: { product: Product; qty: number }[] = [];
    parked.items.forEach((it) => {
      const prod = products.find((p) => p.id === it.productId);
      if (prod) restored.push({ product: prod, qty: it.qty });
    });
    if (restored.length === 0) return;
    setPosItems(restored);
    setSelectedCustomerId(parked.customerId || 'walkin');
    setWalkInName(parked.walkInName || 'Walk-in Customer');
    setWalkInPhone(parked.walkInPhone || '9999999999');
    setPosDiscount(parked.discount || 0);
    persistParked(parkedBills.filter((p) => p.id !== parked.id));
    setSubTab('pos');
  };

  // Khata state
  const [khataCustId, setKhataCustId] = useState<string>('');
  const [entryType, setEntryType] = useState<'credit' | 'debit'>('credit');
  const [khataAmount, setKhataAmount] = useState<string>('');
  const [khataMode, setKhataMode] = useState<'cash' | 'upi' | 'bank'>('upi');
  const [khataNote, setKhataNote] = useState('');
  const [savingKhata, setSavingKhata] = useState(false);

  // Quick Add Customer in Khata
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCity, setNewCity] = useState(settings.storeCity);
  const [newGstin, setNewGstin] = useState('');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [products, search]);

  const addPosProduct = (product: Product) => {
    setPosItems((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const updatePosQty = (productId: string, delta: number) => {
    setPosItems((prev) =>
      prev
        .map((i) => (i.product.id === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  };

  useEffect(() => {
    const sync = () => setWholesaleTiers(loadWholesaleTiers());
    window.addEventListener(WHOLESALE_TIERS_EVENT, sync);
    return () => window.removeEventListener(WHOLESALE_TIERS_EVENT, sync);
  }, []);

  const posTotalQty = useMemo(
    () => posItems.reduce((sum, i) => sum + i.qty, 0),
    [posItems],
  );
  const posRawGross = useMemo(
    () => posItems.reduce((sum, i) => sum + i.product.price * i.qty, 0),
    [posItems],
  );
  const wholesaleMatch = useMemo(
    () => computeWholesaleDiscount(posRawGross, posTotalQty, wholesaleTiers, selectedTierId),
    [posRawGross, posTotalQty, wholesaleTiers, selectedTierId],
  );
  const selectedCustomerObj = customers.find((c) => c.id === selectedCustomerId) || null;
  const posCouponEval = useMemo(() => {
    if (!appliedPosCoupon) return null;
    return evaluateCouponEligibility(appliedPosCoupon, {
      cart: posItems.map((i) => ({ product: i.product, qty: i.qty })),
      pincode: selectedCustomerObj?.pincode || settings.storePincode || '',
      stateName: selectedCustomerObj?.state || settings.storeState || '',
      distanceKm: 0,
      userUid: selectedCustomerObj?.ownerUid || null,
      customerPhone: selectedCustomerObj?.phone || walkInPhone,
      matchedCustomer: selectedCustomerObj,
      allOrders: orders,
    });
  }, [appliedPosCoupon, posItems, selectedCustomerObj, settings.storePincode, settings.storeState, walkInPhone, orders]);

  const posBogoEval = useMemo(
    () =>
      evaluateBestBogoOffer(
        bogoOffers,
        posItems.map((i) => ({ product: i.product, qty: i.qty, unitPrice: i.product.price })),
        products,
      ),
    [bogoOffers, posItems, products],
  );

  const posBestOffer = useMemo(
    () =>
      pickBestSingleDiscount({
        couponDiscount: posCouponEval?.valid ? posCouponEval.discountAmount : 0,
        couponLabel: appliedPosCoupon ? `Coupon ${appliedPosCoupon.code}` : 'Coupon',
        wholesaleDiscount: wholesaleMatch.discountAmount,
        wholesaleLabel: wholesaleMatch.tier ? `Wholesale (${wholesaleMatch.tier.name})` : 'Wholesale Slab',
        bogoDiscount: posBogoEval.discountAmount,
        bogoLabel: posBogoEval.offer ? `${posBogoEval.offer.title} (${posBogoEval.giftLabel})` : 'BOGO / Gift',
      }),
    [posCouponEval, appliedPosCoupon, wholesaleMatch, posBogoEval],
  );

  const effectivePosDiscount = Math.min(
    posRawGross,
    Math.round((posDiscount + posBestOffer.amount) * 100) / 100,
  );

  useEffect(() => {
    const syncBogo = () => setBogoOffers(loadBogoOffers());
    const syncTiers = () => setWholesaleTiers(loadWholesaleTiers());
    window.addEventListener(BOGO_OFFERS_EVENT, syncBogo);
    window.addEventListener(WHOLESALE_TIERS_EVENT, syncTiers);
    window.addEventListener('storage', syncBogo);
    window.addEventListener('storage', syncTiers);
    return () => {
      window.removeEventListener(BOGO_OFFERS_EVENT, syncBogo);
      window.removeEventListener(WHOLESALE_TIERS_EVENT, syncTiers);
      window.removeEventListener('storage', syncBogo);
      window.removeEventListener('storage', syncTiers);
    };
  }, []);

  const handleApplyPosCoupon = () => {
    setPosCouponError('');
    const code = posCouponInput.trim().toUpperCase();
    if (!code) {
      setAppliedPosCoupon(null);
      return;
    }
    const found = coupons.find((c) => c.code.toUpperCase() === code && c.isActive);
    if (!found) {
      setPosCouponError('Invalid or inactive coupon code.');
      setAppliedPosCoupon(null);
      return;
    }
    const result = evaluateCouponEligibility(found, {
      cart: posItems.map((i) => ({ product: i.product, qty: i.qty })),
      pincode: selectedCustomerObj?.pincode || settings.storePincode || '',
      stateName: selectedCustomerObj?.state || settings.storeState || '',
      distanceKm: 0,
      userUid: selectedCustomerObj?.ownerUid || null,
      customerPhone: selectedCustomerObj?.phone || walkInPhone,
      matchedCustomer: selectedCustomerObj,
      allOrders: orders,
    });
    if (!result.valid) {
      setPosCouponError(result.reason || 'Coupon not eligible for this bill.');
      setAppliedPosCoupon(null);
      return;
    }
    setAppliedPosCoupon(found);
  };

  const posGst = useMemo(
    () =>
      calculateCartGst(
        posItems.map((i) => ({ price: i.product.price, qty: i.qty, gstRate: i.product.gstRate })),
        effectivePosDiscount,
      ),
    [posItems, effectivePosDiscount],
  );

  const grandTotal = Math.max(0, Math.round((posGst.grossTotal - effectivePosDiscount) * 100) / 100);
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const payableViaUpiNow =
    posPaymentMethod === 'partial'
      ? Math.min(grandTotal, Math.max(0, posAdvance || 0))
      : grandTotal;

  useEffect(() => {
    try {
      localStorage.setItem(POS_UPI_STORAGE_KEY, upiId.trim());
    } catch {
      // ignore storage errors
    }
  }, [upiId]);

  useEffect(() => {
    const shouldShow =
      showUpiQr &&
      (posPaymentMethod === 'online' || posPaymentMethod === 'partial') &&
      upiId.trim().includes('@') &&
      payableViaUpiNow > 0;
    if (!shouldShow) {
      setUpiQrDataUrl('');
      return;
    }
    const uri = `upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(
      settings.storeName,
    )}&am=${payableViaUpiNow.toFixed(2)}&cu=INR&tn=${encodeURIComponent('POS Counter Bill')}`;
    let active = true;
    QRCode.toDataURL(uri, { width: 170, margin: 1 })
      .then((url) => {
        if (active) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (active) setUpiQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [showUpiQr, posPaymentMethod, upiId, payableViaUpiNow, settings.storeName]);

  const matchAndAddByCode = (rawCode: string): boolean => {
    const code = rawCode.trim().toLowerCase();
    if (!code) return false;
    const exactMatch =
      products.find((p) => p.sku.toLowerCase() === code) ||
      products.find((p) => (p.esinCode || '').toLowerCase() === code) ||
      products.find((p) => p.id.toLowerCase() === code);
    const partialMatches = !exactMatch
      ? products.filter(
          (p) =>
            p.sku.toLowerCase().includes(code) ||
            p.name.toLowerCase().includes(code),
        )
      : [];
    const target = exactMatch || (partialMatches.length === 1 ? partialMatches[0] : undefined);
    if (target) {
      addPosProduct(target);
      setScanNotice(`Added ${target.name} (${target.sku})`);
      setSearch('');
      setTimeout(() => setScanNotice(''), 2600);
      return true;
    }
    setScanNotice(`No single product matched "${rawCode.trim()}"`);
    setTimeout(() => setScanNotice(''), 3000);
    return false;
  };

  const handlePosScanResult = (result: ParsedScanResult) => {
    const candidate = result.code || result.raw;
    matchAndAddByCode(candidate);
    setScannerOpen(false);
    searchInputRef.current?.focus();
  };

  const handlePosSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (search.trim()) {
        matchAndAddByCode(search);
      }
    }
  };

  const handleGenerateBill = async () => {
    if (posItems.length === 0) return;
    if (posPaymentMethod === 'khata' && !selectedCustomer) {
      return;
    }
    setSavingBill(true);
    try {
      const orderItems: OrderItem[] = posItems.map((i) => ({
        productId: i.product.id,
        sku: i.product.sku,
        name: i.product.name,
        hsnCode: i.product.hsnCode,
        qty: i.qty,
        price: i.product.price,
        gstRate: i.product.gstRate,
        lineTotal: i.product.price * i.qty,
      }));
      const splitSum = splitTenderEnabled
        ? Math.max(0, Number(splitCash || 0)) + Math.max(0, Number(splitUpi || 0))
        : 0;
      const paid = splitTenderEnabled && posPaymentMethod !== 'khata'
        ? Math.min(grandTotal, splitSum)
        : posPaymentMethod === 'online'
          ? grandTotal
          : posPaymentMethod === 'partial'
            ? Math.min(grandTotal, Math.max(0, posAdvance))
            : 0;
      const created = await onCreatePosOrder({
        customer: selectedCustomer,
        walkInName: walkInName.trim() || 'Walk-in Customer',
        walkInPhone: walkInPhone.trim() || '9999999999',
        paymentMethod: posPaymentMethod,
        amountPaid: paid,
        discountTotal: effectivePosDiscount,
        items: orderItems,
        subtotal: posGst.taxableSubtotal,
        gstTotal: posGst.gstTotal,
        grandTotal,
        couponCode: posBestOffer.source === 'coupon' && appliedPosCoupon ? appliedPosCoupon.code : '',
      });
      if (created) {
        setLastBill(created);
        setPosItems([]);
        setPosDiscount(0);
        setPosAdvance(0);
        setAppliedPosCoupon(null);
        setPosCouponInput('');
        setPosCouponError('');
        setSplitCash('');
        setSplitUpi('');
        setSplitTenderEnabled(false);
      }
    } finally {
      setSavingBill(false);
    }
  };

  const totalReceivable = useMemo(
    () => customers.reduce((sum, c) => sum + (c.khataBalance > 0 ? c.khataBalance : 0), 0),
    [customers],
  );

  const activeKhataCustomer = customers.find((c) => c.id === khataCustId) || customers[0];

  const handleKhataSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKhataCustomer) return;
    const amt = Number(khataAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setSavingKhata(true);
    try {
      await onRecordKhata({
        customer: activeKhataCustomer,
        entryType,
        amount: amt,
        mode: khataMode,
        note: khataNote.trim() || (entryType === 'credit' ? 'Payment received' : 'Credit balance added'),
      });
      setKhataAmount('');
      setKhataNote('');
    } finally {
      setSavingKhata(false);
    }
  };

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2 || newPhone.trim().length < 10) return;
    await onAddCustomer({
      name: newName.trim(),
      phone: newPhone.trim(),
      city: newCity.trim(),
      state: settings.storeState,
      gstin: newGstin.trim(),
    });
    setNewName('');
    setNewPhone('');
    setNewGstin('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900">POS Billing Counter &amp; Khata Book</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Fast counter GST billing with automatic stock deduction and customer Udhaar / Jama ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'pos' && (
            <button
              type="button"
              disabled={posItems.length === 0}
              onClick={handleParkCurrentBill}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 disabled:opacity-40 whitespace-nowrap"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              Park Bill
            </button>
          )}
          <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
            <button
              onClick={() => setSubTab('pos')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subTab === 'pos' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              Billing Counter (POS)
            </button>
            <button
              onClick={() => setSubTab('khata')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subTab === 'khata' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Khata Ledger ({formatINR(totalReceivable)})
            </button>
          </div>
        </div>
      </div>

      {/* Parked Bills Top Bar inside POS Header */}
      {subTab === 'pos' && parkedBills.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 bg-amber-50/80 border border-amber-200 rounded-xl text-xs">
          <span className="font-bold text-amber-950 whitespace-nowrap">
            Parked Bills ({parkedBills.length}):
          </span>
          {parkedBills.map((pk) => {
            const pkTotal = pk.items.reduce((s, it) => s + it.price * it.qty, 0) - pk.discount;
            return (
              <div
                key={pk.id}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 bg-white border border-amber-300 rounded-lg shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => handleRestoreParked(pk)}
                  className="inline-flex items-center gap-1 font-semibold text-stone-900 hover:text-emerald-900 tabular-nums whitespace-nowrap"
                >
                  <PlayCircle className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{pk.label}</span>
                  <span className="text-stone-500 font-mono">{formatINR(Math.max(0, pkTotal))}</span>
                  <span className="text-[10px] text-stone-400">({pk.parkedAt})</span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove parked bill ${pk.label}`}
                  onClick={() => persistParked(parkedBills.filter((x) => x.id !== pk.id))}
                  className="p-0.5 text-stone-400 hover:text-rose-600 rounded"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Product Picker */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handlePosSearchKeyDown}
                  placeholder="Scan USB barcode (Enter) or search SKU / product..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-900"
                />
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
              >
                <ScanLine className="w-4 h-4" />
                Scan SKU
              </button>
            </div>
            {scanNotice && (
              <p className="mb-3 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
                {scanNotice}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto pr-1">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addPosProduct(p)}
                  className="text-left p-3.5 border border-stone-200 rounded-lg hover:border-emerald-800 hover:bg-stone-50 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-stone-500 font-mono">
                      <span>{p.sku}</span>
                      <span>Stock: {p.stock}</span>
                    </div>
                    <p className="text-sm font-semibold text-stone-900 mt-1 line-clamp-1">{p.name}</p>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-emerald-900">{formatINR(p.price)}</span>
                    <span className="text-stone-500">GST {p.gstRate}% · HSN {p.hsnCode}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Live GST Bill Terminal */}
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-sm font-semibold text-stone-900">Counter GST Invoice</h3>
              <span className="text-xs font-mono text-stone-500">GSTIN {settings.gstin}</span>
            </div>

            {/* Customer selector */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-stone-600">Customer / Khata Party</label>
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white"
              >
                <option value="walkin">Walk-in Counter Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) — Khata Due: {formatINR(c.khataBalance)}
                  </option>
                ))}
              </select>
              {selectedCustomerId === 'walkin' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Customer Name"
                    className="px-3 py-1.5 text-xs border border-stone-200 rounded-lg"
                  />
                  <input
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    placeholder="Mobile Number"
                    className="px-3 py-1.5 text-xs border border-stone-200 rounded-lg"
                  />
                </div>
              )}
            </div>

            {/* Line Items */}
            <div className="border-y border-stone-100 py-3 max-h-52 overflow-y-auto space-y-2.5">
              {posItems.length === 0 ? (
                <p className="text-xs text-stone-400 text-center py-6">
                  Tap products on the left to add them to the counter bill.
                </p>
              ) : (
                posItems.map(({ product, qty }) => (
                  <div key={product.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-stone-900 truncate">{product.name}</p>
                      <p className="text-stone-500 tabular-nums">
                        {formatINR(product.price)} × {qty} = {formatINR(product.price * qty)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => updatePosQty(product.id, -1)}
                        className="p-1 border border-stone-200 rounded"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center font-mono">{qty}</span>
                      <button
                        onClick={() => updatePosQty(product.id, 1)}
                        className="p-1 border border-stone-200 rounded"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => updatePosQty(product.id, -qty)}
                        className="p-1 text-stone-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Payment Mode & Discount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-stone-500 mb-1">Flat Discount (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={posDiscount}
                  onChange={(e) => setPosDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 font-mono border border-stone-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-stone-500 mb-1">Settlement Mode</label>
                <select
                  value={posPaymentMethod}
                  onChange={(e) => setPosPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-1.5 border border-stone-200 rounded-lg bg-white"
                >
                  <option value="online">Cash / UPI Paid Full</option>
                  <option value="partial">Partial Paid + Due</option>
                  <option value="khata">Add Full Bill to Khata (Udhaar)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-stone-500 mb-1">Wholesale Price Tier</label>
                <select
                  value={selectedTierId}
                  onChange={(e) => setSelectedTierId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-stone-200 rounded-lg bg-white text-xs"
                >
                  <option value="auto">
                    Auto Slab ({wholesaleMatch.tier?.name || 'Retail'} · {wholesaleMatch.tier?.discountPercent || 0}% off)
                  </option>
                  {wholesaleTiers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.minTotalQty}+ units · {t.discountPercent}% off)
                    </option>
                  ))}
                </select>
              </div>
              {coupons.length > 0 && (
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-stone-500">POS Coupon Code (Optional)</label>
                  <div className="flex gap-1.5">
                    <input
                      value={posCouponInput}
                      onChange={(e) => setPosCouponInput(e.target.value.toUpperCase())}
                      placeholder="e.g. SAVE20"
                      className="flex-1 px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white font-mono text-xs uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPosCoupon}
                      className="px-3 py-1.5 bg-stone-900 text-white rounded-lg text-xs font-semibold hover:bg-stone-800 whitespace-nowrap"
                    >
                      Apply
                    </button>
                    {appliedPosCoupon && (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedPosCoupon(null);
                          setPosCouponInput('');
                          setPosCouponError('');
                        }}
                        className="px-2 py-1.5 border border-stone-200 rounded-lg text-stone-600 hover:bg-stone-50"
                        title="Remove coupon"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {posCouponError && (
                    <p className="text-[11px] text-rose-700">{posCouponError}</p>
                  )}
                  {appliedPosCoupon && posCouponEval && !posCouponEval.valid && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                      {appliedPosCoupon.code} paused: {posCouponEval.reason}
                    </p>
                  )}
                </div>
              )}
            </div>

            {posPaymentMethod === 'partial' && !splitTenderEnabled && (
              <div className="text-xs">
                <label className="block text-stone-500 mb-1">Cash / UPI Received Now (₹)</label>
                <input
                  type="number"
                  min={0}
                  max={grandTotal}
                  value={posAdvance}
                  onChange={(e) => setPosAdvance(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 font-mono border border-stone-200 rounded-lg"
                />
              </div>
            )}

            {(posPaymentMethod === 'online' || posPaymentMethod === 'partial') && (
              <div className="border border-stone-200 rounded-lg p-3 bg-stone-50/70 space-y-2 text-xs">
                <label className="flex items-center justify-between gap-2 font-semibold text-stone-800 cursor-pointer">
                  <span>Split Tender (Cash + UPI)</span>
                  <input
                    type="checkbox"
                    checked={splitTenderEnabled}
                    onChange={(e) => {
                      setSplitTenderEnabled(e.target.checked);
                      if (e.target.checked && !splitCash && !splitUpi && grandTotal > 0) {
                        const half = Math.round(grandTotal / 2);
                        setSplitCash(String(half));
                        setSplitUpi(String(Math.max(0, grandTotal - half)));
                      }
                    }}
                  />
                </label>
                {splitTenderEnabled && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-stone-500 mb-0.5">Cash (₹)</label>
                        <input
                          type="number"
                          min={0}
                          value={splitCash}
                          onChange={(e) => setSplitCash(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono border border-stone-200 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-stone-500 mb-0.5">UPI (₹)</label>
                        <input
                          type="number"
                          min={0}
                          value={splitUpi}
                          onChange={(e) => setSplitUpi(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono border border-stone-200 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                    {(() => {
                      const c = Math.max(0, Number(splitCash || 0));
                      const u = Math.max(0, Number(splitUpi || 0));
                      const diff = Number((c + u - grandTotal).toFixed(2));
                      return (
                        <p
                          className={`text-[11px] font-semibold tabular-nums ${
                            diff === 0
                              ? 'text-emerald-800'
                              : diff > 0
                                ? 'text-sky-800'
                                : 'text-amber-800'
                          }`}
                        >
                          Collected: {formatINR(c + u)}{' '}
                          {diff === 0
                            ? '· Matched exactly'
                            : diff > 0
                              ? `· Change due ${formatINR(diff)}`
                              : `· Balance remaining ${formatINR(Math.abs(diff))}`}
                        </p>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {posPaymentMethod === 'khata' && !selectedCustomer && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                Select a registered CRM customer above to post a Khata (Udhaar) bill.
              </p>
            )}

            <div className="bg-stone-50 border border-stone-200 rounded-lg p-3.5 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between text-stone-600">
                <span>Taxable Value</span>
                <span>{formatINR(posGst.taxableSubtotal)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>GST (CGST + SGST)</span>
                <span>{formatINR(posGst.gstTotal)}</span>
              </div>
              {posBestOffer.amount > 0 && (
                <div className="text-emerald-800 font-medium space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span className="truncate">Best Offer: {posBestOffer.label}</span>
                    <span className="whitespace-nowrap">-{formatINR(posBestOffer.amount)}</span>
                  </div>
                  {posBestOffer.skippedOffers.length > 0 && (
                    <p className="text-[10px] text-stone-500 font-normal">
                      Best single discount auto-applied (skipped: {posBestOffer.skippedOffers.join(', ')})
                    </p>
                  )}
                </div>
              )}
              <div className="flex justify-between font-bold text-sm text-stone-900 pt-1.5 border-t border-stone-200">
                <span>Net Payable</span>
                <span>{formatINR(grandTotal)}</span>
              </div>
            </div>

            {(posPaymentMethod === 'online' || posPaymentMethod === 'partial') && (
              <div className="border border-stone-200 rounded-lg p-3 bg-stone-50/60 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-stone-800 inline-flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-emerald-800" />
                    Collect via UPI QR
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowUpiQr((v) => !v)}
                    className="text-emerald-900 font-semibold hover:underline"
                  >
                    {showUpiQr ? 'Hide QR' : 'Show QR'}
                  </button>
                </div>
                {showUpiQr && (
                  <div className="space-y-2.5 pt-1">
                    <input
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="Enter Store UPI ID (e.g. shopname@okaxis)"
                      className="w-full px-3 py-1.5 text-xs font-mono border border-stone-200 rounded-lg bg-white"
                    />
                    {upiQrDataUrl ? (
                      <div className="flex flex-col items-center bg-white border border-stone-200 rounded-lg p-3">
                        <img src={upiQrDataUrl} alt="UPI Payment QR" className="w-36 h-36" />
                        <p className="text-[11px] font-semibold text-stone-900 mt-1.5 tabular-nums">
                          Scan to pay {formatINR(payableViaUpiNow)}
                        </p>
                        <p className="text-[10px] font-mono text-stone-500">{upiId.trim()}</p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-stone-500">
                        {payableViaUpiNow <= 0
                          ? 'Add items or enter received amount to generate QR.'
                          : 'Enter a valid UPI ID containing @ to generate a live payment QR.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              disabled={savingBill || posItems.length === 0 || (posPaymentMethod === 'khata' && !selectedCustomer)}
              onClick={handleGenerateBill}
              className="w-full py-2.5 bg-emerald-900 text-white text-sm font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40"
            >
              {savingBill ? 'Saving GST Bill...' : `Complete POS Bill · ${formatINR(grandTotal)}`}
            </button>

            <button
              type="button"
              disabled={posItems.length === 0}
              onClick={() => setShowQuoteForm((v) => !v)}
              className="w-full py-2 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-amber-700" />
              {showQuoteForm ? 'Hide Quotation Builder' : 'Estimate / Quotation PDF'}
            </button>

            {showQuoteForm && posItems.length > 0 && (() => {
              const targetName = selectedCustomer ? selectedCustomer.name : walkInName || 'Customer';
              const targetPhone = selectedCustomer ? selectedCustomer.phone : walkInPhone || '';
              const validDays = Math.max(1, Math.min(90, Number(quoteValidDays) || 7));
              const validDate = new Date(Date.now() + validDays * 86400000).toLocaleDateString('en-IN');
              const quoteNum = `QT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
              const qItems: OrderItem[] = posItems.map((i) => ({
                productId: i.product.id,
                sku: i.product.sku,
                name: i.product.name,
                hsnCode: i.product.hsnCode,
                qty: i.qty,
                price: i.product.price,
                gstRate: i.product.gstRate,
                lineTotal: Number((i.product.price * i.qty).toFixed(2)),
              }));
              const waQuoteText = [
                `Namaste ${targetName},`,
                `Estimate / Quotation from *${settings.storeName}* (Valid till ${validDate}):`,
                ...qItems.map((it, idx) => `${idx + 1}. ${it.name} x${it.qty} = Rs.${it.lineTotal.toFixed(0)}`),
                `Estimated Total: Rs.${grandTotal.toFixed(2)} (Incl. GST)`,
              ].join('\n');

              return (
                <div className="border border-amber-200 bg-amber-50/50 rounded-lg p-3 space-y-2 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                    <div className="col-span-1">
                      <label className="block text-[10px] text-stone-600 mb-0.5">Valid Days</label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={quoteValidDays}
                        onChange={(e) => setQuoteValidDays(e.target.value)}
                        className="w-full px-2 py-1 border border-amber-300 rounded bg-white font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-stone-600 mb-0.5">Terms / Note</label>
                      <input
                        value={quoteNotes}
                        onChange={(e) => setQuoteNotes(e.target.value)}
                        className="w-full px-2 py-1 border border-amber-300 rounded bg-white"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadQuotationPdf({
                          settings,
                          quoteNumber: quoteNum,
                          validUntil: validDate,
                          customerName: targetName,
                          customerPhone: targetPhone,
                          discountTotal: Math.max(0, Number(posDiscount) || 0),
                          subtotal: posGst.taxableSubtotal,
                          gstTotal: posGst.gstTotal,
                          grandTotal,
                          notes: quoteNotes,
                          items: qItems,
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-amber-700 text-white font-semibold rounded hover:bg-amber-800 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Quote PDF
                    </button>
                    {targetPhone && (
                      <a
                        href={buildWhatsAppLink(targetPhone, waQuoteText)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white font-semibold rounded hover:bg-emerald-950 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              );
            })()}

            {lastBill && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2 text-xs">
                <span className="block text-emerald-900 font-semibold">
                  Bill {lastBill.orderNumber} saved!
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setThermalModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-900 text-white rounded font-semibold whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Thermal 58/80mm
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadGstInvoicePdf(lastBill, settings)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-emerald-300 text-emerald-900 rounded font-semibold whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    GST PDF
                  </button>
                  <a
                    href={buildWhatsAppLink(
                      lastBill.customerPhone,
                      `Namaste ${lastBill.customerName}, thank you for shopping at ${settings.storeName}! Your GST Bill ${lastBill.orderNumber} total is Rs.${lastBill.grandTotal.toFixed(2)}.`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-800 text-white rounded font-semibold whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Khata Book Ledger View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Party List + Add Party */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-stone-900">Khata Parties</h3>
                <span className="text-xs font-mono font-semibold text-amber-800 tabular-nums">
                  Total Lena Hai: {formatINR(totalReceivable)}
                </span>
              </div>
              {customers.length === 0 ? (
                <p className="text-xs text-stone-500 py-6 text-center">
                  Add a party below or load starter data to begin Khata tracking.
                </p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {customers.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setKhataCustId(c.id)}
                      className={`w-full py-3 px-2 text-left flex items-center justify-between rounded-lg transition-colors ${
                        activeKhataCustomer?.id === c.id ? 'bg-stone-100' : 'hover:bg-stone-50'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-medium text-stone-900">{c.name}</p>
                        <p className="text-xs text-stone-500 font-mono">{c.phone}</p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p
                          className={`text-sm font-semibold ${
                            c.khataBalance > 0 ? 'text-amber-700' : 'text-emerald-800'
                          }`}
                        >
                          {formatINR(Math.abs(c.khataBalance))}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {c.khataBalance > 0 ? 'Lena Hai (Due)' : 'Settled'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={handleQuickAddCustomer}
              className="bg-white border border-stone-200 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                <UserPlus className="w-4 h-4 text-emerald-800" />
                Add New Khata / CRM Party
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Party Name *"
                  className="px-3 py-2 text-xs border border-stone-200 rounded-lg"
                />
                <input
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Mobile Number *"
                  className="px-3 py-2 text-xs border border-stone-200 rounded-lg"
                />
                <input
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  placeholder="City"
                  className="px-3 py-2 text-xs border border-stone-200 rounded-lg"
                />
                <input
                  value={newGstin}
                  onChange={(e) => setNewGstin(e.target.value.toUpperCase())}
                  placeholder="GSTIN (Optional)"
                  className="px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800"
              >
                Save Party to Khata &amp; CRM
              </button>
            </form>
          </div>

          {/* Right: Selected Party Ledger & Entry Form */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-6">
            {activeKhataCustomer ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-stone-100">
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">{activeKhataCustomer.name}</h3>
                    <p className="text-xs text-stone-500">
                      {activeKhataCustomer.phone} · {activeKhataCustomer.city || settings.storeCity}
                      {activeKhataCustomer.gstin ? ` · GSTIN ${activeKhataCustomer.gstin}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="text-right tabular-nums mr-1">
                      <p className="text-xs text-stone-500">Current Balance</p>
                      <p className="text-lg font-bold text-amber-700">
                        {formatINR(activeKhataCustomer.khataBalance)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadKhataStatementPdf(
                          activeKhataCustomer,
                          khataEntries.filter((e) => e.customerId === activeKhataCustomer.id),
                          settings,
                          upiId,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-800" />
                      Statement PDF
                    </button>
                    <a
                      href={buildWhatsAppLink(
                        activeKhataCustomer.phone,
                        (() => {
                          const hi = lang === 'hi';
                          const cleanUpi = (
                            upiId.trim() || settings.upiPaymentConfig?.upiId?.trim() || ''
                          );
                          const hasPayLink =
                            cleanUpi.includes('@') && activeKhataCustomer.khataBalance > 0;
                          const upiPayLink = hasPayLink
                            ? `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(settings.storeName)}&am=${activeKhataCustomer.khataBalance.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Khata-${activeKhataCustomer.name}`)}`
                            : '';
                          if (hi) {
                            const base = `नमस्ते ${activeKhataCustomer.name}, ${settings.storeName} की ओर से विनम्र स्मरण: आपका बकाया खाता राशि Rs.${activeKhataCustomer.khataBalance.toFixed(2)} है।`;
                            return hasPayLink
                              ? `${base} सीधे UPI (${cleanUpi}) से भुगतान करें: ${upiPayLink} धन्यवाद!`
                              : `${base} कृपया UPI या कैश से भुगतान करें। धन्यवाद!`;
                          }
                          const base = `Namaste ${activeKhataCustomer.name}, friendly reminder from ${settings.storeName}: your pending Khata balance is Rs.${activeKhataCustomer.khataBalance.toFixed(2)}.`;
                          return hasPayLink
                            ? `${base} Pay directly via UPI (${cleanUpi}): ${upiPayLink} Thank you!`
                            : `${base} Please pay via UPI or Cash. Thank you!`;
                        })(),
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp Reminder
                    </a>
                  </div>
                </div>

                {/* Optional UPI ID for Khata Reminder Links & PDF */}
                <div className="flex flex-wrap items-center gap-2 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-xs">
                  <span className="font-semibold text-stone-700 inline-flex items-center gap-1.5 whitespace-nowrap">
                    <QrCode className="w-3.5 h-3.5 text-emerald-800" />
                    Reminder UPI ID:
                  </span>
                  <input
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. shopname@okaxis (added to WhatsApp & PDF)"
                    className="flex-1 min-w-[180px] px-2.5 py-1 text-xs font-mono border border-stone-200 rounded bg-white"
                  />
                </div>

                {/* Record Jama / Udhaar Entry */}
                <form onSubmit={handleKhataSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-stone-500 mb-1">Entry Type</label>
                    <select
                      value={entryType}
                      onChange={(e) => setEntryType(e.target.value as 'credit' | 'debit')}
                      className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white"
                    >
                      <option value="credit">Jama (Received -)</option>
                      <option value="debit">Udhaar (Given +)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-stone-500 mb-1">Amount (₹)</label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={khataAmount}
                      onChange={(e) => setKhataAmount(e.target.value)}
                      placeholder="500"
                      className="w-full px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-stone-500 mb-1">Mode</label>
                    <select
                      value={khataMode}
                      onChange={(e) => setKhataMode(e.target.value as 'cash' | 'upi' | 'bank')}
                      className="w-full px-2.5 py-2 text-xs border border-stone-200 rounded-lg bg-white"
                    >
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="bank">Bank</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs text-stone-500 mb-1">Note</label>
                    <div className="flex gap-2">
                      <input
                        value={khataNote}
                        onChange={(e) => setKhataNote(e.target.value)}
                        placeholder="Bill # / Remark"
                        className="flex-1 min-w-0 px-3 py-2 text-xs border border-stone-200 rounded-lg"
                      />
                      <button
                        disabled={savingKhata}
                        type="submit"
                        className="px-3.5 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800 whitespace-nowrap"
                      >
                        Record
                      </button>
                    </div>
                  </div>
                </form>

                {/* Ledger History Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 text-stone-500 text-left">
                        <th className="py-2 font-medium">Note / Reference</th>
                        <th className="py-2 font-medium">Mode</th>
                        <th className="py-2 font-medium text-right">Udhaar (Debit)</th>
                        <th className="py-2 font-medium text-right">Jama (Credit)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 tabular-nums">
                      {khataEntries
                        .filter((e) => e.customerId === activeKhataCustomer.id)
                        .map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-2.5 text-stone-800">
                              {entry.note || entry.referenceOrder || 'Khata transaction'}
                            </td>
                            <td className="py-2.5 uppercase font-mono text-stone-500">{entry.mode}</td>
                            <td className="py-2.5 text-right font-mono text-amber-700">
                              {entry.entryType === 'debit' ? formatINR(entry.amount) : '—'}
                            </td>
                            <td className="py-2.5 text-right font-mono text-emerald-800">
                              {entry.entryType === 'credit' ? formatINR(entry.amount) : '—'}
                            </td>
                          </tr>
                        ))}
                      {khataEntries.filter((e) => e.customerId === activeKhataCustomer.id).length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-stone-400">
                            No Khata entries recorded for {activeKhataCustomer.name} yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="text-sm text-stone-500 py-12 text-center">
                Select or create a customer party to manage their Khata ledger.
              </p>
            )}
          </div>
        </div>
      )}

      <QrBarcodeScannerModal
        isOpen={scannerOpen}
        initialMode="waybill"
        title="Scan Product SKU Barcode"
        subtitle="Aim at a product SKU sticker or QR code to add it to the POS bill"
        onClose={() => setScannerOpen(false)}
        onScan={handlePosScanResult}
      />

      <ThermalReceiptModal
        isOpen={thermalModalOpen}
        order={lastBill}
        settings={settings}
        upiId={upiId}
        onClose={() => setThermalModalOpen(false)}
      />
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, MapPin, Package, Plus, Save, Search, Users, X } from 'lucide-react';
import { INDIAN_STATES } from '../data/starterData';
import {
  Coupon,
  CouponCustomerOrderMode,
  Customer,
  Product,
} from '../types/commerce';
import {
  getOrdinalLabel,
  parsePincodeList,
  parsePositiveIntList,
  stripUndefinedFields,
} from '../utils/couponRules';
import { CollapsibleGroup } from './CollapsibleGroup';

interface CouponRuleEditorFormProps {
  products: Product[];
  customers: Customer[];
  editingCoupon: Coupon | null;
  onCancelEdit: () => void;
  onCreateCoupon: (coupon: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateCoupon?: (
    couponId: string,
    patch: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
}

const QUICK_QTY_OPTIONS = [2, 3, 4, 5, 6, 10, 12];
const QUICK_ORDER_NUM_OPTIONS = [1, 2, 3, 4, 5, 6];

function addDaysIsoDate(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export const CouponRuleEditorForm: React.FC<CouponRuleEditorFormProps> = ({
  products,
  customers,
  editingCoupon,
  onCancelEdit,
  onCreateCoupon,
  onUpdateCoupon,
}) => {
  const [cpnCode, setCpnCode] = useState('');
  const [cpnTitle, setCpnTitle] = useState('');
  const [cpnType, setCpnType] = useState<'percent' | 'flat'>('percent');
  const [cpnVal, setCpnVal] = useState('15');
  const [cpnMin, setCpnMin] = useState('0');
  const [cpnMax, setCpnMax] = useState('500');
  const [cpnValid, setCpnValid] = useState('2026-12-31');

  // Quantity rules
  const [minQty, setMinQty] = useState('');
  const [allowedQtyText, setAllowedQtyText] = useState('');

  // Product rules
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productSearch, setProductSearch] = useState('');

  // Location rules
  const [pincodeText, setPincodeText] = useState('');
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [stateSearch, setStateSearch] = useState('');
  const [minDistanceKm, setMinDistanceKm] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState('');

  // Customer rules
  const [customerOrderMode, setCustomerOrderMode] = useState<CouponCustomerOrderMode>('all');
  const [orderNumbersText, setOrderNumbersText] = useState('');
  const [minCustomerOrders, setMinCustomerOrders] = useState('1');
  const [maxTotalUses, setMaxTotalUses] = useState('');
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const resetForm = () => {
    setCpnCode('');
    setCpnTitle('');
    setCpnType('percent');
    setCpnVal('15');
    setCpnMin('0');
    setCpnMax('500');
    setCpnValid('2026-12-31');
    setMinQty('');
    setAllowedQtyText('');
    setSelectedProductIds([]);
    setProductSearch('');
    setPincodeText('');
    setSelectedStates([]);
    setStateSearch('');
    setMinDistanceKm('');
    setMaxDistanceKm('');
    setCustomerOrderMode('all');
    setOrderNumbersText('');
    setMinCustomerOrders('1');
    setMaxTotalUses('');
    setSelectedCustomerIds([]);
    setCustomerSearch('');
    setErrorMsg('');
  };

  useEffect(() => {
    if (!editingCoupon) {
      resetForm();
      return;
    }
    setCpnCode(editingCoupon.code || '');
    setCpnTitle(editingCoupon.title || '');
    setCpnType(editingCoupon.discountType || 'percent');
    setCpnVal(String(editingCoupon.discountValue ?? 10));
    setCpnMin(String(editingCoupon.minOrderAmount ?? 0));
    setCpnMax(String(editingCoupon.maxDiscount ?? 500));
    setCpnValid(editingCoupon.validUntil || '2026-12-31');
    setMinQty(editingCoupon.minQuantity ? String(editingCoupon.minQuantity) : '');
    setAllowedQtyText(editingCoupon.allowedQuantities?.join(', ') || '');
    setSelectedProductIds(editingCoupon.applicableProductIds || []);
    setPincodeText(editingCoupon.allowedPincodes?.join(', ') || '');
    setSelectedStates(editingCoupon.allowedStates || []);
    setMinDistanceKm(
      typeof editingCoupon.minDistanceKm === 'number' && editingCoupon.minDistanceKm > 0
        ? String(editingCoupon.minDistanceKm)
        : '',
    );
    setMaxDistanceKm(
      typeof editingCoupon.maxDistanceKm === 'number' && editingCoupon.maxDistanceKm > 0
        ? String(editingCoupon.maxDistanceKm)
        : '',
    );
    setCustomerOrderMode(editingCoupon.customerOrderMode || 'all');
    setOrderNumbersText(editingCoupon.allowedOrderNumbers?.join(', ') || '');
    setMinCustomerOrders(String(editingCoupon.minCustomerOrders ?? 1));
    setMaxTotalUses(editingCoupon.maxTotalUses ? String(editingCoupon.maxTotalUses) : '');
    setSelectedCustomerIds(editingCoupon.allowedCustomerIds || []);
    setErrorMsg('');
    setFeedback('');
  }, [editingCoupon]);

  const parsedQtyList = useMemo(() => parsePositiveIntList(allowedQtyText, 30), [allowedQtyText]);
  const parsedOrderNums = useMemo(
    () => parsePositiveIntList(orderNumbersText, 30),
    [orderNumbersText],
  );
  const parsedPincodes = useMemo(() => parsePincodeList(pincodeText, 200), [pincodeText]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q),
    );
  }, [products, productSearch]);

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return INDIAN_STATES;
    return INDIAN_STATES.filter((st) => st.toLowerCase().includes(q));
  }, [stateSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q),
    );
  }, [customers, customerSearch]);

  const toggleInList = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  const toggleNumberInText = (currentList: number[], num: number, setter: (v: string) => void) => {
    const next = currentList.includes(num)
      ? currentList.filter((n) => n !== num)
      : [...currentList, num].sort((a, b) => a - b);
    setter(next.join(', '));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');

    const cleanCode = cpnCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
    const cleanTitle = cpnTitle.trim().slice(0, 100);
    if (cleanCode.length < 3) {
      setErrorMsg('Coupon code must be at least 3 characters (A-Z, 0-9, -, _).');
      return;
    }
    if (cleanTitle.length < 2) {
      setErrorMsg('Please enter an offer title.');
      return;
    }
    if (!cpnValid) {
      setErrorMsg('Please select an expiry date for this coupon.');
      return;
    }

    const parsedMinDist = Number(minDistanceKm);
    const parsedMaxDist = Number(maxDistanceKm);
    if (
      minDistanceKm.trim() &&
      maxDistanceKm.trim() &&
      Number.isFinite(parsedMinDist) &&
      Number.isFinite(parsedMaxDist) &&
      parsedMaxDist > 0 &&
      parsedMinDist > parsedMaxDist
    ) {
      setErrorMsg('Min distance cannot be greater than Max distance.');
      return;
    }

    const parsedMinQty = Math.floor(Number(minQty));
    const parsedMaxUses = Math.floor(Number(maxTotalUses));
    const parsedMinCustOrders = Math.max(1, Math.floor(Number(minCustomerOrders) || 1));

    const payload = stripUndefinedFields<Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>>({
      code: cleanCode,
      title: cleanTitle,
      discountType: cpnType,
      discountValue: Math.max(0, Number(cpnVal) || 0),
      minOrderAmount: Math.max(0, Number(cpnMin) || 0),
      maxDiscount: Math.max(0, Number(cpnMax) || 0),
      validUntil: cpnValid,
      isActive: editingCoupon ? editingCoupon.isActive : true,
      minQuantity: Number.isFinite(parsedMinQty) && parsedMinQty > 0 ? parsedMinQty : undefined,
      allowedQuantities: parsedQtyList.length > 0 ? parsedQtyList : undefined,
      applicableProductIds:
        selectedProductIds.length > 0 ? selectedProductIds.slice(0, 200) : undefined,
      allowedPincodes: parsedPincodes.length > 0 ? parsedPincodes.slice(0, 200) : undefined,
      allowedStates: selectedStates.length > 0 ? selectedStates.slice(0, 50) : undefined,
      minDistanceKm:
        minDistanceKm.trim() && Number.isFinite(parsedMinDist) && parsedMinDist > 0
          ? parsedMinDist
          : undefined,
      maxDistanceKm:
        maxDistanceKm.trim() && Number.isFinite(parsedMaxDist) && parsedMaxDist > 0
          ? parsedMaxDist
          : undefined,
      customerOrderMode: customerOrderMode !== 'all' ? customerOrderMode : undefined,
      allowedOrderNumbers:
        customerOrderMode === 'exact_orders' && parsedOrderNums.length > 0
          ? parsedOrderNums
          : undefined,
      minCustomerOrders: customerOrderMode === 'repeat' ? parsedMinCustOrders : undefined,
      allowedCustomerIds:
        selectedCustomerIds.length > 0 ? selectedCustomerIds.slice(0, 200) : undefined,
      maxTotalUses: Number.isFinite(parsedMaxUses) && parsedMaxUses > 0 ? parsedMaxUses : undefined,
    });

    setSaving(true);
    try {
      if (editingCoupon && onUpdateCoupon) {
        await onUpdateCoupon(editingCoupon.id, payload);
        setFeedback(`Coupon ${cleanCode} updated.`);
        onCancelEdit();
      } else {
        await onCreateCoupon(payload);
        setFeedback(`Coupon ${cleanCode} created.`);
        resetForm();
      }
      window.setTimeout(() => setFeedback(''), 3000);
    } catch {
      setErrorMsg('Could not save coupon. Please check fields and try again.');
    } finally {
      setSaving(false);
    }
  };

  const qtySummary =
    parsedQtyList.length > 0
      ? `Exact: ${parsedQtyList.join(', ')}`
      : Number(minQty) > 0
        ? `Min ${minQty}`
        : 'Any qty';

  const locParts: string[] = [];
  if (parsedPincodes.length > 0) locParts.push(`${parsedPincodes.length} pin`);
  if (selectedStates.length > 0) locParts.push(`${selectedStates.length} state`);
  if (minDistanceKm.trim() || maxDistanceKm.trim()) {
    locParts.push(`${minDistanceKm || 0}–${maxDistanceKm || '∞'} km`);
  }

  const custParts: string[] = [];
  if (customerOrderMode === 'first_order') custParts.push('1st order');
  else if (customerOrderMode === 'exact_orders' && parsedOrderNums.length > 0) {
    custParts.push(parsedOrderNums.map(getOrdinalLabel).join(', '));
  } else if (customerOrderMode === 'repeat') custParts.push(`${minCustomerOrders || 1}+ prev`);
  if (selectedCustomerIds.length > 0) custParts.push(`${selectedCustomerIds.length} selected`);
  if (Number(maxTotalUses) > 0) custParts.push(`max ${maxTotalUses} uses`);

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-900">
          {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create Coupon / Offer'}
        </h3>
        {editingCoupon && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-stone-600 border border-stone-200 rounded-lg hover:bg-stone-50"
          >
            <X className="w-3 h-3" />
            Cancel Edit
          </button>
        )}
      </div>

      {/* Core fields */}
      <div className="space-y-2.5 text-xs">
        <input
          required
          maxLength={30}
          disabled={Boolean(editingCoupon && onUpdateCoupon)}
          value={cpnCode}
          onChange={(e) => setCpnCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
          placeholder="Code (e.g. QTY2SAVE, FIRST10)"
          className="w-full px-3 py-2 text-xs font-mono uppercase border border-stone-200 rounded-lg disabled:bg-stone-50 disabled:text-stone-500"
        />
        <input
          required
          maxLength={100}
          value={cpnTitle}
          onChange={(e) => setCpnTitle(e.target.value)}
          placeholder="Offer Title (e.g. Buy 2/4/6 & Save 20%)"
          className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={cpnType}
            onChange={(e) => setCpnType(e.target.value as 'percent' | 'flat')}
            className="px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white"
          >
            <option value="percent">Percentage (%)</option>
            <option value="flat">Flat INR (₹)</option>
          </select>
          <input
            type="number"
            min={0}
            step="any"
            value={cpnVal}
            onChange={(e) => setCpnVal(e.target.value)}
            placeholder={cpnType === 'percent' ? 'Discount %' : 'Flat ₹ Off'}
            className="px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg tabular-nums"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-stone-500 mb-0.5">Min Order (₹)</label>
            <input
              type="number"
              min={0}
              value={cpnMin}
              onChange={(e) => setCpnMin(e.target.value)}
              placeholder="0 = No min"
              className="w-full px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] text-stone-500 mb-0.5">Max Discount (₹)</label>
            <input
              type="number"
              min={0}
              value={cpnMax}
              onChange={(e) => setCpnMax(e.target.value)}
              placeholder="0 = No cap"
              className="w-full px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg tabular-nums"
            />
          </div>
        </div>

        {/* Expiry Date + Quick Presets */}
        <div className="space-y-1.5">
          <label className="flex items-center gap-1 text-[11px] font-semibold text-stone-700">
            <CalendarClock className="w-3.5 h-3.5 text-emerald-800" />
            Expiry Date *
          </label>
          <input
            required
            type="date"
            value={cpnValid}
            onChange={(e) => setCpnValid(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg font-mono"
          />
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: '+7 Days', val: addDaysIsoDate(7) },
              { label: '+30 Days', val: addDaysIsoDate(30) },
              { label: '+90 Days', val: addDaysIsoDate(90) },
              { label: '31 Dec', val: `${new Date().getFullYear()}-12-31` },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setCpnValid(preset.val)}
                className={`px-2 py-1 text-[10px] font-semibold rounded-md border ${
                  cpnValid === preset.val
                    ? 'bg-emerald-900 text-white border-emerald-900'
                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible Rule Group 1: Quantity Rules */}
      <CollapsibleGroup
        title="Quantity Rules"
        subtitle={qtySummary}
        defaultOpen={false}
        badge={parsedQtyList.length > 0 || Number(minQty) > 0 ? qtySummary : undefined}
        icon={Plus}
      >
        <div className="space-y-2.5 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Minimum Quantity (optional)
            </label>
            <input
              type="number"
              min={1}
              value={minQty}
              onChange={(e) => setMinQty(e.target.value)}
              placeholder="e.g. 2 (2 or more items)"
              className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Exact Allowed Quantities (e.g. 2, 4, 5, 6)
            </label>
            <input
              type="text"
              value={allowedQtyText}
              onChange={(e) => setAllowedQtyText(e.target.value)}
              placeholder="2, 4, 5, 6"
              className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono"
            />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {QUICK_QTY_OPTIONS.map((q) => {
                const active = parsedQtyList.includes(q);
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => toggleNumberInText(parsedQtyList, q, setAllowedQtyText)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold border tabular-nums ${
                      active
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    Qty {q}
                  </button>
                );
              })}
              {parsedQtyList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAllowedQtyText('')}
                  className="px-2 py-1 rounded-md text-[11px] text-stone-500 hover:text-stone-800 underline"
                >
                  Clear
                </button>
              )}
            </div>
            <p className="text-[10px] text-stone-500 mt-1">
              Leave blank to allow any quantity (or set Minimum Quantity above).
            </p>
          </div>
        </div>
      </CollapsibleGroup>

      {/* Collapsible Rule Group 2: Product Targeting */}
      <CollapsibleGroup
        title="Product-Specific Offer"
        subtitle={
          selectedProductIds.length > 0
            ? `${selectedProductIds.length} product(s) selected`
            : 'All products eligible'
        }
        badge={selectedProductIds.length > 0 ? `${selectedProductIds.length}` : undefined}
        defaultOpen={false}
        icon={Package}
      >
        <div className="space-y-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Search product or SKU..."
              className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-lg"
            />
          </div>
          {selectedProductIds.length > 0 && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-emerald-900">
                {selectedProductIds.length} selected (discount applies only on these)
              </span>
              <button
                type="button"
                onClick={() => setSelectedProductIds([])}
                className="text-stone-500 hover:text-red-700 font-semibold"
              >
                Clear All
              </button>
            </div>
          )}
          <div className="max-h-44 overflow-y-auto border border-stone-200 rounded-lg divide-y divide-stone-100 bg-white">
            {filteredProducts.length === 0 ? (
              <p className="p-3 text-center text-stone-400">No products match search.</p>
            ) : (
              filteredProducts.map((p) => {
                const checked = selectedProductIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center gap-2 px-2.5 py-2 cursor-pointer hover:bg-stone-50 ${
                      checked ? 'bg-emerald-50/60' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedProductIds((prev) => toggleInList(prev, p.id))
                      }
                      className="w-3.5 h-3.5 accent-emerald-900 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-stone-900 truncate">{p.name}</p>
                      <p className="text-[10px] text-stone-500 truncate font-mono">
                        {p.sku || p.id} · ₹{p.price}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </CollapsibleGroup>

      {/* Collapsible Rule Group 3: Location (Pincode, State, Distance) */}
      <CollapsibleGroup
        title="Pincode, State & Distance"
        subtitle={locParts.length > 0 ? locParts.join(' · ') : 'All India / any distance'}
        badge={locParts.length > 0 ? `${locParts.length} active` : undefined}
        defaultOpen={false}
        icon={MapPin}
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Allowed Pincodes (comma separated)
            </label>
            <textarea
              rows={2}
              value={pincodeText}
              onChange={(e) => setPincodeText(e.target.value)}
              placeholder="e.g. 110001, 110020, 201301"
              className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono text-[11px]"
            />
            {parsedPincodes.length > 0 && (
              <p className="text-[10px] text-emerald-800 mt-0.5">
                {parsedPincodes.length} valid 6-digit pincode(s) added.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Min Distance (km)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={minDistanceKm}
                onChange={(e) => setMinDistanceKm(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Max Distance (km)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(e.target.value)}
                placeholder="e.g. 15"
                className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-stone-700">
                Allowed States ({selectedStates.length || 'All'})
              </label>
              {selectedStates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedStates([])}
                  className="text-[10px] text-stone-500 hover:text-red-700 font-semibold"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="text"
              value={stateSearch}
              onChange={(e) => setStateSearch(e.target.value)}
              placeholder="Filter state..."
              className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg mb-1.5 text-[11px]"
            />
            <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 p-2 border border-stone-200 rounded-lg bg-white">
              {filteredStates.map((st) => {
                const active = selectedStates.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStates((prev) => toggleInList(prev, st))}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold border ${
                      active
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </CollapsibleGroup>

      {/* Collapsible Rule Group 4: Customer Rules */}
      <CollapsibleGroup
        title="Customer Rules"
        subtitle={custParts.length > 0 ? custParts.join(' · ') : 'All customers'}
        badge={custParts.length > 0 ? `${custParts.length} active` : undefined}
        defaultOpen={false}
        icon={Users}
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Customer Eligibility (Order Count)
            </label>
            <select
              value={customerOrderMode}
              onChange={(e) => setCustomerOrderMode(e.target.value as CouponCustomerOrderMode)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
            >
              <option value="all">All Customers</option>
              <option value="first_order">First-Time Customer (1st Order Only)</option>
              <option value="exact_orders">Specific Order Numbers (1st, 2nd, 3rd, 4th, 5th, 6th…)</option>
              <option value="repeat">Repeat Customers (Min Previous Orders)</option>
            </select>
          </div>

          {customerOrderMode === 'exact_orders' && (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-stone-700">
                Order Numbers Allowed (e.g. 2, 3, 4, 5, 6)
              </label>
              <input
                type="text"
                value={orderNumbersText}
                onChange={(e) => setOrderNumbersText(e.target.value)}
                placeholder="1, 2, 3, 4, 5, 6"
                className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ORDER_NUM_OPTIONS.map((num) => {
                  const active = parsedOrderNums.includes(num);
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => toggleNumberInText(parsedOrderNums, num, setOrderNumbersText)}
                      className={`px-2 py-1 rounded-md text-[10px] font-semibold border ${
                        active
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      {getOrdinalLabel(num)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {customerOrderMode === 'repeat' && (
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                Minimum Previous Orders Required
              </label>
              <input
                type="number"
                min={1}
                value={minCustomerOrders}
                onChange={(e) => setMinCustomerOrders(e.target.value)}
                placeholder="e.g. 2"
                className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono tabular-nums"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Max Total Customers / Uses (optional)
            </label>
            <input
              type="number"
              min={1}
              value={maxTotalUses}
              onChange={(e) => setMaxTotalUses(e.target.value)}
              placeholder="e.g. 5 (only first 5 orders can use)"
              className="w-full px-3 py-1.5 border border-stone-200 rounded-lg font-mono tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-stone-700">
                Specific Customers ({selectedCustomerIds.length || 'All'})
              </label>
              {selectedCustomerIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCustomerIds([])}
                  className="text-[10px] text-stone-500 hover:text-red-700 font-semibold"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search customer name or phone..."
              className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg mb-1.5 text-[11px]"
            />
            <div className="max-h-36 overflow-y-auto border border-stone-200 rounded-lg divide-y divide-stone-100 bg-white">
              {filteredCustomers.length === 0 ? (
                <p className="p-2.5 text-center text-stone-400">No customers found.</p>
              ) : (
                filteredCustomers.map((c) => {
                  const keyId = c.id;
                  const checked = selectedCustomerIds.includes(keyId);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 cursor-pointer hover:bg-stone-50 ${
                        checked ? 'bg-emerald-50/60' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedCustomerIds((prev) => toggleInList(prev, keyId))
                        }
                        className="w-3.5 h-3.5 accent-emerald-900 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-stone-900 truncate">{c.name}</p>
                        <p className="text-[10px] text-stone-500 font-mono truncate">
                          {c.phone || c.email || c.id}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </CollapsibleGroup>

      {errorMsg && (
        <p className="text-[11px] font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}
      {feedback && (
        <p className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          {feedback}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
      >
        <Save className="w-3.5 h-3.5" />
        {saving ? 'Saving...' : editingCoupon ? 'Update Coupon' : 'Save Coupon'}
      </button>
    </form>
  );
};

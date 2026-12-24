import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MapPin,
  Package,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { COURIER_PARTNERS, INDIAN_STATES } from '../data/starterData';
import { DeliveryBoy, Order, PaymentMethod } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import {
  BrowserGeoPoint,
  buildGoogleMapsPinUrl,
  captureBrowserLocation,
  isValidLatLng,
  resolveOrderOrBookingLocation,
} from '../utils/locationHelpers';

export interface ExternalDeliveryOrderInput {
  externalProductUrl: string;
  pickupSourceName: string;
  pickupAddress: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  dropFormattedAddress?: string;
  locationSource?: 'browser_gps' | 'geocoded_address' | 'pincode_fallback';
  productName: string;
  sku: string;
  hsnCode: string;
  gstRate: number;
  qty: number;
  unitPrice: number;
  shippingFee: number;
  customerName: string;
  customerPhone: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  paymentMethod: PaymentMethod;
  deliveryBoyId?: string;
  courierPartner?: string;
  deliveryNote?: string;
}

interface ExternalWebsiteDeliveryModalProps {
  isAdmin: boolean;
  defaultPickupAddress: string;
  defaultCity?: string;
  defaultState?: string;
  defaultCustomerName?: string;
  defaultCustomerPhone?: string;
  deliveryBoys: DeliveryBoy[];
  activeCouriers: string[];
  onCreateExternalDeliveryOrder: (
    payload: ExternalDeliveryOrderInput,
  ) => Promise<Order | null>;
  onClose: () => void;
}

export const ExternalWebsiteDeliveryModal: React.FC<ExternalWebsiteDeliveryModalProps> = ({
  isAdmin,
  defaultPickupAddress,
  defaultCity = 'New Delhi',
  defaultState = 'Delhi',
  defaultCustomerName = '',
  defaultCustomerPhone = '',
  deliveryBoys,
  activeCouriers,
  onCreateExternalDeliveryOrder,
  onClose,
}) => {
  const [externalProductUrl, setExternalProductUrl] = useState('');
  const [pickupSourceName, setPickupSourceName] = useState('');
  const [pickupAddress, setPickupAddress] = useState(defaultPickupAddress);
  const [productName, setProductName] = useState('');
  const [sku, setSku] = useState('EXT-ITEM');
  const [hsnCode, setHsnCode] = useState('999999');
  const [gstRate, setGstRate] = useState('0');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('499');
  const [shippingFee, setShippingFee] = useState('60');

  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [customerPhone, setCustomerPhone] = useState(defaultCustomerPhone);
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState(defaultCity);
  const [stateName, setStateName] = useState(defaultState);
  const [pincode, setPincode] = useState('110020');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [deliveryBoyId, setDeliveryBoyId] = useState('');
  const [courierPartner, setCourierPartner] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');

  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchInfo, setFetchInfo] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [browserDropPoint, setBrowserDropPoint] = useState<BrowserGeoPoint | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);

  useEffect(() => {
    let active = true;
    setDetectingGps(true);
    captureBrowserLocation(6000)
      .then((pt) => {
        if (active && pt) setBrowserDropPoint(pt);
      })
      .finally(() => {
        if (active) setDetectingGps(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const courierOptions =
    activeCouriers.length > 0 ? activeCouriers : COURIER_PARTNERS;

  const qtyNum = Math.max(1, Number(qty) || 1);
  const priceNum = Math.max(0, Number(unitPrice) || 0);
  const feeNum = Math.max(0, Number(shippingFee) || 0);
  const totalCollectible = Math.round((qtyNum * priceNum + feeNum) * 100) / 100;

  const handleAutoFetchFromWebsite = async () => {
    const trimmed = externalProductUrl.trim();
    if (!trimmed) {
      setErrorMsg('Paste any website product link first (Amazon, Flipkart, Meesho, Shopify, etc.).');
      return;
    }
    setErrorMsg('');
    setFetchInfo('');
    setFetchingUrl(true);

    try {
      const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      setExternalProductUrl(normalizedUrl);
      try {
        const host = new URL(normalizedUrl).hostname.replace(/^www\./, '');
        if (!pickupSourceName.trim()) {
          setPickupSourceName(host);
        }
      } catch {
        // ignore URL parse error
      }

      const resp = await fetch('/api/products/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'url', url: normalizedUrl }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not auto-fetch link details.');
      }

      if (data.name) setProductName(String(data.name).slice(0, 140));
      if (typeof data.price === 'number' && data.price > 0) {
        setUnitPrice(String(data.price));
      }
      if (data.sku) setSku(String(data.sku).slice(0, 40));
      if (data.hsnCode) setHsnCode(String(data.hsnCode).slice(0, 20));
      if (typeof data.gstRate === 'number') setGstRate(String(data.gstRate));
      setFetchInfo(
        `Product details fetched from link${data.name ? `: ${data.name}` : ''}. Review and schedule delivery below.`,
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message} You can still fill the product name and value manually below.`
          : 'Could not auto-fetch link. Please fill details manually below.',
      );
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (productName.trim().length < 2) {
      setErrorMsg('Enter the product name to deliver.');
      return;
    }
    if (customerName.trim().length < 2 || customerPhone.trim().length < 10) {
      setErrorMsg('Enter valid customer name and 10-digit mobile number.');
      return;
    }
    if (address.trim().length < 4 || !/^[0-9]{6}$/.test(pincode.trim())) {
      setErrorMsg('Enter complete drop-off address and 6-digit pincode.');
      return;
    }

    setSubmitting(true);
    try {
      const resolvedDrop = await resolveOrderOrBookingLocation({
        addressText: address.trim(),
        area: area.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        knownBrowserCoords: browserDropPoint,
        preferBrowserGps: true,
        mode: 'drop',
      });
      const resolvedPickup = await resolveOrderOrBookingLocation({
        addressText: pickupAddress.trim() || defaultPickupAddress,
        preferBrowserGps: false,
        mode: 'pickup',
      });

      const order = await onCreateExternalDeliveryOrder({
        externalProductUrl: externalProductUrl.trim().slice(0, 500),
        pickupSourceName: pickupSourceName.trim().slice(0, 100) || 'External Website',
        pickupAddress: pickupAddress.trim().slice(0, 300) || defaultPickupAddress.slice(0, 300),
        pickupLat: resolvedPickup && isValidLatLng(resolvedPickup.lat, resolvedPickup.lng) ? resolvedPickup.lat : undefined,
        pickupLng: resolvedPickup && isValidLatLng(resolvedPickup.lat, resolvedPickup.lng) ? resolvedPickup.lng : undefined,
        dropLat: resolvedDrop && isValidLatLng(resolvedDrop.lat, resolvedDrop.lng) ? resolvedDrop.lat : undefined,
        dropLng: resolvedDrop && isValidLatLng(resolvedDrop.lat, resolvedDrop.lng) ? resolvedDrop.lng : undefined,
        dropFormattedAddress: resolvedDrop?.formattedAddress?.slice(0, 320),
        locationSource: resolvedDrop?.source,
        productName: productName.trim().slice(0, 140),
        sku: sku.trim().slice(0, 40) || 'EXT-ITEM',
        hsnCode: hsnCode.trim().slice(0, 20) || '999999',
        gstRate: Number(gstRate) || 0,
        qty: qtyNum,
        unitPrice: priceNum,
        shippingFee: feeNum,
        customerName: customerName.trim().slice(0, 100),
        customerPhone: customerPhone.trim().slice(0, 20),
        address: address.trim().slice(0, 300),
        area: area.trim().slice(0, 100),
        city: city.trim().slice(0, 80),
        state: stateName,
        pincode: pincode.trim(),
        paymentMethod,
        deliveryBoyId: isAdmin ? deliveryBoyId : '',
        courierPartner: isAdmin ? courierPartner : '',
        deliveryNote: deliveryNote.trim().slice(0, 300),
      });
      if (order) {
        setCreatedOrder(order);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create delivery order right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Deliver Product from Any Website"
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-stone-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-800 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4 text-emerald-100" />
            </div>
            <div>
              <h3 className="text-base font-bold leading-snug">
                Deliver Product from Any Website
              </h3>
              <p className="text-[11px] text-stone-300">
                Paste any Amazon, Flipkart, Meesho, Shopify, or seller link to pick up &amp; deliver.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close external website delivery modal"
            className="p-1.5 text-stone-300 hover:text-white rounded-lg hover:bg-stone-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {createdOrder ? (
          <div className="p-6 space-y-4 bg-[#F9F9F8]">
            <div className="bg-white border border-emerald-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                External Website Delivery Order Created!
              </div>
              <p className="text-xs text-stone-600">
                Order <strong className="font-mono text-stone-900">{createdOrder.orderNumber}</strong>{' '}
                for <strong>{createdOrder.items[0]?.name}</strong> is live
                {createdOrder.deliveryBoyName
                  ? ` and assigned to Rider ${createdOrder.deliveryBoyName}.`
                  : ' and ready for dispatch.'}
              </p>
              <div className="grid grid-cols-2 gap-2 pt-2 text-xs tabular-nums">
                <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">Delivery OTP</span>
                  <strong className="font-mono text-stone-900">{createdOrder.deliveryOtp}</strong>
                </div>
                <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">Grand Total / COD</span>
                  <strong className="text-stone-900">
                    {formatINR(createdOrder.grandTotal)} (
                    {createdOrder.balanceDue > 0
                      ? `COD ${formatINR(createdOrder.balanceDue)}`
                      : 'Prepaid'}
                    )
                  </strong>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950"
            >
              Done &amp; View in Deliveries
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 bg-[#F9F9F8] max-h-[82vh] overflow-y-auto">
            {/* Step 1: Website Product Link Auto-Fetch */}
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
              <label className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-emerald-800" />
                Step 1: Paste Website Product URL (Optional Auto-Fetch)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={externalProductUrl}
                  onChange={(e) => setExternalProductUrl(e.target.value)}
                  placeholder="https://www.amazon.in/... or any store product URL"
                  className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:border-emerald-900"
                />
                <button
                  type="button"
                  disabled={fetchingUrl || !externalProductUrl.trim()}
                  onClick={handleAutoFetchFromWebsite}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                >
                  {fetchingUrl ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {fetchingUrl ? 'Fetching...' : 'Auto-Fetch Link'}
                </button>
              </div>
              {fetchInfo && (
                <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {fetchInfo}
                </p>
              )}
              {externalProductUrl.trim().startsWith('http') && (
                <a
                  href={externalProductUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open product page in new tab
                </a>
              )}
            </div>

            {/* Step 2: Product & Pickup Details */}
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3 text-xs">
              <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-emerald-800" />
                Step 2: Product, Value &amp; Pickup Website / Hub
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-stone-500 mb-1">Product Name *</label>
                  <input
                    required
                    maxLength={140}
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="e.g. Prestige Electric Kettle 1.5L / Order Parcel"
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Source Website / Seller Name</label>
                  <input
                    maxLength={100}
                    value={pickupSourceName}
                    onChange={(e) => setPickupSourceName(e.target.value)}
                    placeholder="e.g. Amazon.in / Flipkart / Meesho / Local Shop"
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">SKU / Reference</label>
                  <input
                    maxLength={40}
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="EXT-ITEM"
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-stone-500 mb-1">Pickup Address / Seller Location</label>
                  <input
                    maxLength={300}
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder="Seller warehouse, shop, or hub address"
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <div>
                    <label className="block text-stone-500 mb-1">Qty</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-500 mb-1">Product Price (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-500 mb-1">Delivery Fee (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={shippingFee}
                      onChange={(e) => setShippingFee(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3: Drop-off Customer Address */}
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-800" />
                  Step 3: Customer Drop-off Address (Auto-Exact GPS Enabled)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={detectingGps}
                    onClick={async () => {
                      setDetectingGps(true);
                      const pt = await captureBrowserLocation(7000);
                      if (pt) setBrowserDropPoint(pt);
                      setDetectingGps(false);
                    }}
                    className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-900 font-semibold hover:bg-emerald-100 text-[11px]"
                  >
                    {detectingGps
                      ? 'Detecting GPS...'
                      : browserDropPoint
                        ? `Exact GPS: ${browserDropPoint.lat.toFixed(4)}, ${browserDropPoint.lng.toFixed(4)}`
                        : 'Detect Exact Browser GPS'}
                  </button>
                  {browserDropPoint && (
                    <a
                      href={buildGoogleMapsPinUrl({ lat: browserDropPoint.lat, lng: browserDropPoint.lng })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-emerald-800 underline"
                    >
                      Verify Pin
                    </a>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer Full Name *"
                  className="px-3 py-2 border border-stone-200 rounded-lg"
                />
                <input
                  required
                  maxLength={20}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="10-digit Mobile / WhatsApp *"
                  className="px-3 py-2 border border-stone-200 rounded-lg"
                />
                <input
                  required
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Complete Drop-off Address (House, Street, Landmark) *"
                  className="sm:col-span-2 px-3 py-2 border border-stone-200 rounded-lg"
                />
                <input
                  maxLength={100}
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Area / Sector"
                  className="px-3 py-2 border border-stone-200 rounded-lg"
                />
                <input
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="px-3 py-2 border border-stone-200 rounded-lg"
                />
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  required
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit Pincode *"
                  className="px-3 py-2 font-mono border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            {/* Step 4: Payment Collection & Rider/Courier Dispatch */}
            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3 text-xs">
              <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-emerald-800" />
                Step 4: Payment &amp; Delivery Assignment
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-500 mb-1">Payment Collection</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                  >
                    <option value="cod">COD (Collect {formatINR(totalCollectible)})</option>
                    <option value="online">Prepaid Parcel (₹0 Due)</option>
                    <option value="partial">Advance + COD Balance</option>
                  </select>
                </div>

                {isAdmin && (
                  <>
                    <div>
                      <label className="block text-stone-500 mb-1">Assign Delivery Boy</label>
                      <select
                        value={deliveryBoyId}
                        onChange={(e) => {
                          setDeliveryBoyId(e.target.value);
                          if (e.target.value) setCourierPartner('In-House Rider');
                        }}
                        className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                      >
                        <option value="">-- Optional: Select Rider --</option>
                        {deliveryBoys.map((boy) => (
                          <option key={boy.id} value={boy.id}>
                            {boy.name} ({boy.zone})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-stone-500 mb-1">Or Courier Partner</label>
                      <select
                        value={courierPartner}
                        onChange={(e) => {
                          setCourierPartner(e.target.value);
                          if (e.target.value !== 'In-House Rider') setDeliveryBoyId('');
                        }}
                        className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                      >
                        <option value="">-- Select Courier --</option>
                        {courierOptions.map((cp) => (
                          <option key={cp} value={cp}>
                            {cp}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>

              <input
                maxLength={300}
                value={deliveryNote}
                onChange={(e) => setDeliveryNote(e.target.value)}
                placeholder="Instructions for rider (e.g. Collect parcel from seller / fragile item)"
                className="w-full px-3 py-2 border border-stone-200 rounded-lg"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-stone-600 tabular-nums">
                Total Order Value:{' '}
                <strong className="text-sm text-stone-900">{formatINR(totalCollectible)}</strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-stone-300 bg-white text-stone-700 text-xs font-semibold rounded-lg hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
                >
                  <Truck className="w-3.5 h-3.5" />
                  {submitting
                    ? 'Creating Delivery...'
                    : isAdmin
                      ? 'Create & Dispatch Delivery'
                      : 'Request Website Product Delivery'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

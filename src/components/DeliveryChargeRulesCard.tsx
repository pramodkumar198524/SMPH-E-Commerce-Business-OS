import React, { useMemo, useState } from 'react';
import {
  Box,
  Calculator,
  Check,
  MapPin,
  Plus,
  RotateCcw,
  Route,
  Scale,
  Trash2,
  Truck,
} from 'lucide-react';
import { INDIAN_STATES } from '../data/starterData';
import { PublicStoreSettings } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import {
  calculateDeliveryCharge,
  DEFAULT_DELIVERY_CHARGE_RULES,
  DeliveryChargeRules,
  loadDeliveryChargeRules,
  saveDeliveryChargeRules,
} from '../utils/deliveryChargeRules';
import { CollapsibleGroup } from './CollapsibleGroup';

interface DeliveryChargeRulesCardProps {
  settings: PublicStoreSettings;
  onSaveToCloud?: (rules: DeliveryChargeRules) => Promise<void>;
  onClose?: () => void;
}

export const DeliveryChargeRulesCard: React.FC<DeliveryChargeRulesCardProps> = ({
  settings,
  onSaveToCloud,
  onClose,
}) => {
  const [rules, setRules] = useState<DeliveryChargeRules>(() =>
    settings.deliveryChargeRules
      ? saveDeliveryChargeRules(settings.deliveryChargeRules)
      : loadDeliveryChargeRules(),
  );
  const [savedNotice, setSavedNotice] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick-add form states
  const [newDist, setNewDist] = useState({ minKm: '0', maxKm: '50', flatCharge: '40', perKmRate: '0' });
  const [newPin, setNewPin] = useState({ pincodeOrPrefix: '', charge: '60', label: '' });
  const [newState, setNewState] = useState({ state: INDIAN_STATES[0] || 'Maharashtra', charge: '80' });
  const [newWt, setNewWt] = useState({ minKg: '10', maxKg: '20', charge: '180' });
  const [newDim, setNewDim] = useState({ minVolumetricKg: '5', maxVolumetricKg: '15', surcharge: '80' });

  // Live simulator inputs
  const [testPin, setTestPin] = useState(settings.storePincode || '400001');
  const [testState, setTestState] = useState(settings.storeState || 'Maharashtra');
  const [testDistance, setTestDistance] = useState('');
  const [testWeight, setTestWeight] = useState('1.5');
  const [testL, setTestL] = useState('25');
  const [testW, setTestW] = useState('20');
  const [testH, setTestH] = useState('15');
  const [testSubtotal, setTestSubtotal] = useState('500');

  const simResult = useMemo(
    () =>
      calculateDeliveryCharge({
        settings,
        rules,
        pincode: testPin,
        state: testState,
        subtotal: Math.max(0, Number(testSubtotal) || 0),
        explicitDistanceKm: Number(testDistance) > 0 ? Number(testDistance) : undefined,
        actualWeightKgOverride: Number(testWeight) > 0 ? Number(testWeight) : undefined,
        lengthCmOverride: Number(testL) > 0 ? Number(testL) : undefined,
        widthCmOverride: Number(testW) > 0 ? Number(testW) : undefined,
        heightCmOverride: Number(testH) > 0 ? Number(testH) : undefined,
      }),
    [settings, rules, testPin, testState, testSubtotal, testDistance, testWeight, testL, testW, testH],
  );

  const handleSave = async () => {
    const normalized = saveDeliveryChargeRules(rules);
    setSaving(true);
    try {
      if (onSaveToCloud) {
        await onSaveToCloud(normalized);
        setSavedNotice('सभी कस्टमर डिवाइस के लिए डिलीवरी नियम क्लाउड पर सेव हो गए!');
      } else {
        setSavedNotice('डिलीवरी चार्ज नियम सेव हो गए! चेकआउट और ऑर्डर कैलकुलेटर अपडेट हो गए।');
      }
    } catch {
      setSavedNotice('लोकल में सेव हुआ — क्लाउड सिंक के लिए इंटरनेट जाँचें।');
    } finally {
      setSaving(false);
      window.setTimeout(() => setSavedNotice(''), 3200);
    }
  };

  const handleResetDefaults = async () => {
    setRules(DEFAULT_DELIVERY_CHARGE_RULES);
    const normalized = saveDeliveryChargeRules(DEFAULT_DELIVERY_CHARGE_RULES);
    if (onSaveToCloud) {
      setSaving(true);
      try {
        await onSaveToCloud(normalized);
      } finally {
        setSaving(false);
      }
    }
    setSavedNotice('डिफ़ॉल्ट डिलीवरी स्लैब लागू हो गए।');
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  return (
    <div className="bg-emerald-50/40 border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-900 text-white shrink-0">
              <Truck className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-stone-900">
                Delivery Charge Rules (डिलीवरी चार्ज नियम)
              </h3>
              <p className="text-[11px] text-stone-600">
                Configure charges by Distance, Pincode, State, Weight (kg), and Box Dimensions (L×W×H cm).
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-stone-300 bg-white text-stone-700 rounded-lg hover:bg-stone-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'सेव हो रहा है...' : 'क्लाउड पर सेव करें'}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 text-xs font-medium border border-stone-300 bg-white text-stone-700 rounded-lg hover:bg-stone-50"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {savedNotice && (
        <div className="px-3 py-2 rounded-lg bg-emerald-100 border border-emerald-300 text-xs font-medium text-emerald-950">
          {savedNotice}
        </div>
      )}

      {/* Master controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-stone-200 rounded-xl p-3.5 text-xs">
        <label className="flex items-center gap-2 sm:col-span-2 lg:col-span-2 cursor-pointer">
          <input
            type="checkbox"
            checked={rules.enabled}
            onChange={(e) => setRules((r) => ({ ...r, enabled: e.target.checked }))}
            className="rounded border-stone-300 text-emerald-900 focus:ring-emerald-900"
          />
          <span className="font-semibold text-stone-900">
            Enable Custom Delivery Rules (कस्टम नियम चालू करें)
          </span>
        </label>
        <label className="flex items-center gap-2 sm:col-span-2 lg:col-span-2 cursor-pointer">
          <input
            type="checkbox"
            checked={rules.useFreeAboveWithRules}
            onChange={(e) => setRules((r) => ({ ...r, useFreeAboveWithRules: e.target.checked }))}
            className="rounded border-stone-300 text-emerald-900 focus:ring-emerald-900"
          />
          <span className="text-stone-700">
            Free Delivery above order value (मुफ़्त डिलीवरी सीमा लागू करें)
          </span>
        </label>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Base Charge (₹)</label>
          <input
            type="number"
            min={0}
            value={rules.baseCharge}
            onChange={(e) => setRules((r) => ({ ...r, baseCharge: Math.max(0, Number(e.target.value) || 0) }))}
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Free Above Subtotal (₹)</label>
          <input
            type="number"
            min={0}
            value={rules.freeAboveSubtotal}
            onChange={(e) =>
              setRules((r) => ({ ...r, freeAboveSubtotal: Math.max(0, Number(e.target.value) || 0) }))
            }
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Volumetric Divisor (L×W×H / div)</label>
          <input
            type="number"
            min={500}
            step={500}
            value={rules.volumetricDivisor}
            onChange={(e) =>
              setRules((r) => ({ ...r, volumetricDivisor: Math.max(500, Number(e.target.value) || 5000) }))
            }
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Extra Rate / kg (₹)</label>
          <input
            type="number"
            min={0}
            value={rules.perExtraKgRate}
            onChange={(e) =>
              setRules((r) => ({ ...r, perExtraKgRate: Math.max(0, Number(e.target.value) || 0) }))
            }
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Default Item Weight (kg)</label>
          <input
            type="number"
            min={0.05}
            step={0.1}
            value={rules.defaultItemWeightKg}
            onChange={(e) =>
              setRules((r) => ({ ...r, defaultItemWeightKg: Math.max(0.05, Number(e.target.value) || 0.5) }))
            }
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Default Length (cm)</label>
          <input
            type="number"
            min={1}
            value={rules.defaultLengthCm}
            onChange={(e) =>
              setRules((r) => ({ ...r, defaultLengthCm: Math.max(1, Number(e.target.value) || 15) }))
            }
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Default Width (cm)</label>
          <input
            type="number"
            min={1}
            value={rules.defaultWidthCm}
            onChange={(e) =>
              setRules((r) => ({ ...r, defaultWidthCm: Math.max(1, Number(e.target.value) || 12) }))
            }
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-stone-500 mb-1">Default Height (cm)</label>
          <input
            type="number"
            min={1}
            value={rules.defaultHeightCm}
            onChange={(e) =>
              setRules((r) => ({ ...r, defaultHeightCm: Math.max(1, Number(e.target.value) || 8) }))
            }
            className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
          />
        </div>
      </div>

      <div className="space-y-3">
        {/* 1. Distance Slabs */}
        <CollapsibleGroup
          title="Distance Rules (डिस्टेंस स्लैब — km)"
          subtitle="Flat charge + optional per-km rate by distance range"
          badge={`${rules.distanceSlabs.length} slabs`}
          badgeTone="emerald"
          icon={Route}
          compact
        >
          <div className="space-y-2.5 text-xs">
            {rules.distanceSlabs.map((slab) => (
              <div
                key={slab.id}
                className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center bg-stone-50 border border-stone-200 rounded-lg p-2"
              >
                <span className="font-mono text-stone-700 col-span-2 sm:col-span-1">
                  {slab.minKm}–{slab.maxKm} km
                </span>
                <label className="flex items-center gap-1">
                  <span className="text-[10px] text-stone-500">Flat ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={slab.flatCharge}
                    onChange={(e) =>
                      setRules((r) => ({
                        ...r,
                        distanceSlabs: r.distanceSlabs.map((s) =>
                          s.id === slab.id ? { ...s, flatCharge: Math.max(0, Number(e.target.value) || 0) } : s,
                        ),
                      }))
                    }
                    className="w-full px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-[10px] text-stone-500">/km ₹</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={slab.perKmRate}
                    onChange={(e) =>
                      setRules((r) => ({
                        ...r,
                        distanceSlabs: r.distanceSlabs.map((s) =>
                          s.id === slab.id ? { ...s, perKmRate: Math.max(0, Number(e.target.value) || 0) } : s,
                        ),
                      }))
                    }
                    className="w-full px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                  />
                </label>
                <div className="col-span-2 sm:col-span-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({
                        ...r,
                        distanceSlabs: r.distanceSlabs.filter((s) => s.id !== slab.id),
                      }))
                    }
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                    aria-label="Delete distance slab"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-stone-100">
              <input
                type="number"
                min={0}
                placeholder="Min km"
                value={newDist.minKm}
                onChange={(e) => setNewDist((d) => ({ ...d, minKm: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                placeholder="Max km"
                value={newDist.maxKm}
                onChange={(e) => setNewDist((d) => ({ ...d, maxKm: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                placeholder="Flat ₹"
                value={newDist.flatCharge}
                onChange={(e) => setNewDist((d) => ({ ...d, flatCharge: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="₹/km"
                value={newDist.perKmRate}
                onChange={(e) => setNewDist((d) => ({ ...d, perKmRate: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const minKm = Math.max(0, Number(newDist.minKm) || 0);
                  const maxKm = Math.max(minKm, Number(newDist.maxKm) || minKm);
                  setRules((r) => ({
                    ...r,
                    distanceSlabs: [
                      ...r.distanceSlabs,
                      {
                        id: `dist_${Date.now()}`,
                        minKm,
                        maxKm,
                        flatCharge: Math.max(0, Number(newDist.flatCharge) || 0),
                        perKmRate: Math.max(0, Number(newDist.perKmRate) || 0),
                      },
                    ],
                  }));
                }}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>
        </CollapsibleGroup>

        {/* 2. Pincode Rules */}
        <CollapsibleGroup
          title="Pincode Rules (पिन कोड के हिसाब से)"
          subtitle="Overrides Base Charge for matching 6-digit pincode or 3–5 digit prefix"
          badge={`${rules.pincodeRules.length} rules`}
          badgeTone={rules.pincodeRules.length ? 'emerald' : 'stone'}
          icon={MapPin}
          compact
        >
          <div className="space-y-2.5 text-xs">
            {rules.pincodeRules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-stone-900">{rule.pincodeOrPrefix}</span>
                  {rule.label && <span className="text-stone-500">({rule.label})</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-emerald-900">{formatINR(rule.charge)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({
                        ...r,
                        pincodeRules: r.pincodeRules.filter((p) => p.id !== rule.id),
                      }))
                    }
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    aria-label="Delete pincode rule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-stone-100">
              <input
                type="text"
                maxLength={6}
                placeholder="Pincode or prefix (e.g. 400001 / 400)"
                value={newPin.pincodeOrPrefix}
                onChange={(e) =>
                  setNewPin((p) => ({ ...p, pincodeOrPrefix: e.target.value.replace(/\D/g, '').slice(0, 6) }))
                }
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="text"
                placeholder="Area Label (optional)"
                value={newPin.label}
                onChange={(e) => setNewPin((p) => ({ ...p, label: e.target.value }))}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg"
              />
              <input
                type="number"
                min={0}
                placeholder="Charge ₹"
                value={newPin.charge}
                onChange={(e) => setNewPin((p) => ({ ...p, charge: e.target.value }))}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newPin.pincodeOrPrefix.replace(/\D/g, '');
                  if (clean.length < 3) return;
                  setRules((r) => ({
                    ...r,
                    pincodeRules: [
                      ...r.pincodeRules.filter((p) => p.pincodeOrPrefix !== clean),
                      {
                        id: `pin_${Date.now()}`,
                        pincodeOrPrefix: clean,
                        charge: Math.max(0, Number(newPin.charge) || 0),
                        label: newPin.label.trim() || undefined,
                      },
                    ],
                  }));
                  setNewPin({ pincodeOrPrefix: '', charge: '60', label: '' });
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950"
              >
                <Plus className="w-3.5 h-3.5" /> Add Pincode
              </button>
            </div>
          </div>
        </CollapsibleGroup>

        {/* 3. State Rules */}
        <CollapsibleGroup
          title="State Rules (स्टेट के हिसाब से)"
          subtitle="Applied when no matching Pincode rule overrides Base Charge"
          badge={`${rules.stateRules.length} states`}
          badgeTone={rules.stateRules.length ? 'emerald' : 'stone'}
          icon={MapPin}
          compact
        >
          <div className="space-y-2.5 text-xs">
            {rules.stateRules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2"
              >
                <span className="font-medium text-stone-900">{rule.state}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-emerald-900">{formatINR(rule.charge)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({
                        ...r,
                        stateRules: r.stateRules.filter((s) => s.id !== rule.id),
                      }))
                    }
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    aria-label="Delete state rule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-stone-100">
              <select
                value={newState.state}
                onChange={(e) => setNewState((s) => ({ ...s, state: e.target.value }))}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                placeholder="Charge ₹"
                value={newState.charge}
                onChange={(e) => setNewState((s) => ({ ...s, charge: e.target.value }))}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  setRules((r) => ({
                    ...r,
                    stateRules: [
                      ...r.stateRules.filter((s) => s.state !== newState.state),
                      {
                        id: `st_${Date.now()}`,
                        state: newState.state,
                        charge: Math.max(0, Number(newState.charge) || 0),
                      },
                    ],
                  }));
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950"
              >
                <Plus className="w-3.5 h-3.5" /> Add State
              </button>
            </div>
          </div>
        </CollapsibleGroup>

        {/* 4. Weight Slabs */}
        <CollapsibleGroup
          title="Weight Rules (वजन के हिसाब से — kg)"
          subtitle="Uses chargeable weight = max(Actual Weight, Volumetric Weight)"
          badge={`${rules.weightSlabs.length} slabs`}
          badgeTone="emerald"
          icon={Scale}
          compact
        >
          <div className="space-y-2.5 text-xs">
            {rules.weightSlabs.map((slab) => (
              <div
                key={slab.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2"
              >
                <span className="font-mono text-stone-800">
                  {slab.minKg} – {slab.maxKg} kg
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={slab.charge}
                    onChange={(e) =>
                      setRules((r) => ({
                        ...r,
                        weightSlabs: r.weightSlabs.map((w) =>
                          w.id === slab.id ? { ...w, charge: Math.max(0, Number(e.target.value) || 0) } : w,
                        ),
                      }))
                    }
                    className="w-24 px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({
                        ...r,
                        weightSlabs: r.weightSlabs.filter((w) => w.id !== slab.id),
                      }))
                    }
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    aria-label="Delete weight slab"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-stone-100">
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="Min kg"
                value={newWt.minKg}
                onChange={(e) => setNewWt((w) => ({ ...w, minKg: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="Max kg"
                value={newWt.maxKg}
                onChange={(e) => setNewWt((w) => ({ ...w, maxKg: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                placeholder="Charge ₹"
                value={newWt.charge}
                onChange={(e) => setNewWt((w) => ({ ...w, charge: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const minKg = Math.max(0, Number(newWt.minKg) || 0);
                  const maxKg = Math.max(minKg, Number(newWt.maxKg) || minKg);
                  setRules((r) => ({
                    ...r,
                    weightSlabs: [
                      ...r.weightSlabs,
                      {
                        id: `wt_${Date.now()}`,
                        minKg,
                        maxKg,
                        charge: Math.max(0, Number(newWt.charge) || 0),
                      },
                    ],
                  }));
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950"
              >
                <Plus className="w-3.5 h-3.5" /> Add Slab
              </button>
            </div>
          </div>
        </CollapsibleGroup>

        {/* 5. Dimension / Volumetric Rules */}
        <CollapsibleGroup
          title="Dimension / Volumetric Rules (डाइमेंशन L×W×H cm)"
          subtitle={`Volumetric kg = (L × W × H) ÷ ${rules.volumetricDivisor}`}
          badge={`${rules.dimensionRules.length} slabs`}
          badgeTone="amber"
          icon={Box}
          compact
        >
          <div className="space-y-2.5 text-xs">
            {rules.dimensionRules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2"
              >
                <span className="font-mono text-stone-800">
                  {rule.minVolumetricKg} – {rule.maxVolumetricKg} vol. kg
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-stone-500">Surcharge ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={rule.surcharge}
                    onChange={(e) =>
                      setRules((r) => ({
                        ...r,
                        dimensionRules: r.dimensionRules.map((d) =>
                          d.id === rule.id ? { ...d, surcharge: Math.max(0, Number(e.target.value) || 0) } : d,
                        ),
                      }))
                    }
                    className="w-24 px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({
                        ...r,
                        dimensionRules: r.dimensionRules.filter((d) => d.id !== rule.id),
                      }))
                    }
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    aria-label="Delete dimension rule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-stone-100">
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="Min vol. kg"
                value={newDim.minVolumetricKg}
                onChange={(e) => setNewDim((d) => ({ ...d, minVolumetricKg: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder="Max vol. kg"
                value={newDim.maxVolumetricKg}
                onChange={(e) => setNewDim((d) => ({ ...d, maxVolumetricKg: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                placeholder="Surcharge ₹"
                value={newDim.surcharge}
                onChange={(e) => setNewDim((d) => ({ ...d, surcharge: e.target.value }))}
                className="px-2 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const minV = Math.max(0, Number(newDim.minVolumetricKg) || 0);
                  const maxV = Math.max(minV, Number(newDim.maxVolumetricKg) || minV);
                  setRules((r) => ({
                    ...r,
                    dimensionRules: [
                      ...r.dimensionRules,
                      {
                        id: `dim_${Date.now()}`,
                        minVolumetricKg: minV,
                        maxVolumetricKg: maxV,
                        surcharge: Math.max(0, Number(newDim.surcharge) || 0),
                      },
                    ],
                  }));
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950"
              >
                <Plus className="w-3.5 h-3.5" /> Add Slab
              </button>
            </div>
          </div>
        </CollapsibleGroup>

        {/* Live Test Calculator */}
        <CollapsibleGroup
          title="Live Test Calculator (टेस्ट करें)"
          subtitle="Check exact charge for any pincode, state, distance, weight & box size"
          badge={formatINR(simResult.totalFee)}
          badgeTone="emerald"
          icon={Calculator}
          compact
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input
                type="text"
                maxLength={6}
                placeholder="Pincode"
                value={testPin}
                onChange={(e) => setTestPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <select
                value={testState}
                onChange={(e) => setTestState(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                placeholder="Dist km (auto)"
                value={testDistance}
                onChange={(e) => setTestDistance(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                placeholder="Order ₹"
                value={testSubtotal}
                onChange={(e) => setTestSubtotal(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0.1}
                step={0.1}
                placeholder="Weight kg"
                value={testWeight}
                onChange={(e) => setTestWeight(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={1}
                placeholder="L (cm)"
                value={testL}
                onChange={(e) => setTestL(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={1}
                placeholder="W (cm)"
                value={testW}
                onChange={(e) => setTestW(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={1}
                placeholder="H (cm)"
                value={testH}
                onChange={(e) => setTestH(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg font-mono"
              />
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-emerald-950">
                <span>Calculated Delivery Charge</span>
                <span className="font-mono text-sm">{formatINR(simResult.totalFee)}</span>
              </div>
              <p className="text-[11px] text-emerald-900">
                Distance: {simResult.distanceKm} km · Actual: {simResult.actualWeightKg} kg · Volumetric:{' '}
                {simResult.volumetricWeightKg} kg · Chargeable: {simResult.chargeableWeightKg} kg
              </p>
              {simResult.breakdownLines.map((line, idx) => (
                <p key={idx} className="text-[11px] text-stone-700">
                  • {line}
                </p>
              ))}
            </div>
          </div>
        </CollapsibleGroup>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  MapPin,
  Plus,
  Route,
  ShieldCheck,
  Tag,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  Customer,
  CustomerPaymentOverride,
  PaymentCustomizationRules,
  PaymentVisibilityPolicy,
  PublicStoreSettings,
} from '../types/commerce';
import {
  estimateDistanceKm,
  evaluatePaymentOptions,
  formatINR,
  normalizePaymentRules,
} from '../utils/commerceHelpers';

interface PaymentRulesPanelProps {
  settings: PublicStoreSettings;
  categories: string[];
  customers: Customer[];
  isAdmin: boolean;
  onChangeRules: (nextRules: PaymentCustomizationRules) => void;
  onUpdateCustomerPaymentPolicy: (
    customer: Customer,
    policy: CustomerPaymentOverride,
  ) => Promise<void>;
}

const POLICY_OPTIONS: { value: PaymentVisibilityPolicy; label: string }[] = [
  { value: 'both', label: 'Both (COD + Online)' },
  { value: 'online_only', label: 'Online Only (No COD)' },
  { value: 'cod_only', label: 'COD Only (No Online)' },
];

const CUSTOMER_OVERRIDE_OPTIONS: { value: CustomerPaymentOverride; label: string }[] = [
  { value: 'default', label: 'Default (Follow Store Rules)' },
  { value: 'both', label: 'Always Both (COD + Online)' },
  { value: 'online_only', label: 'Online Only (Block COD)' },
  { value: 'cod_only', label: 'COD Only (Block Online)' },
];

export function PaymentRulesPanel({
  settings,
  categories,
  customers,
  isAdmin,
  onChangeRules,
  onUpdateCustomerPaymentPolicy,
}: PaymentRulesPanelProps) {
  const rules = useMemo(() => normalizePaymentRules(settings.paymentRules), [settings.paymentRules]);

  const [newPin, setNewPin] = useState('');
  const [newPinPolicy, setNewPinPolicy] = useState<PaymentVisibilityPolicy>('online_only');
  const [pinError, setPinError] = useState('');
  const [updatingCustId, setUpdatingCustId] = useState<string | null>(null);

  // Live Rule Simulator State
  const [simCategory, setSimCategory] = useState<string>(categories[0] || '');
  const [simPincode, setSimPincode] = useState<string>(settings.storePincode || '110020');
  const [simDistanceOverride, setSimDistanceOverride] = useState<string>('');
  const [simBuyerMode, setSimBuyerMode] = useState<string>('newBuyer');

  const pincodeEntries = useMemo(
    () => Object.entries(rules.pincodePolicies).sort(([a], [b]) => a.localeCompare(b)),
    [rules.pincodePolicies],
  );

  const activeCategoryRuleCount = useMemo(
    () => Object.values(rules.categoryPolicies).filter((v) => v && v !== 'both').length,
    [rules.categoryPolicies],
  );

  const updateCategoryPolicy = (category: string, policy: PaymentVisibilityPolicy) => {
    const nextMap = { ...rules.categoryPolicies };
    if (policy === 'both') {
      delete nextMap[category];
    } else {
      nextMap[category] = policy;
    }
    onChangeRules({ ...rules, categoryPolicies: nextMap });
  };

  const handleAddPincodeRule = () => {
    setPinError('');
    const cleaned = newPin.replace(/\D/g, '').slice(0, 6);
    if (!/^[0-9]{6}$/.test(cleaned)) {
      setPinError('Enter a valid 6-digit Indian pincode.');
      return;
    }
    onChangeRules({
      ...rules,
      pincodePolicies: {
        ...rules.pincodePolicies,
        [cleaned]: newPinPolicy,
      },
    });
    setNewPin('');
  };

  const handleUpdatePincodePolicy = (pin: string, policy: PaymentVisibilityPolicy) => {
    onChangeRules({
      ...rules,
      pincodePolicies: {
        ...rules.pincodePolicies,
        [pin]: policy,
      },
    });
  };

  const handleRemovePincodeRule = (pin: string) => {
    const nextMap = { ...rules.pincodePolicies };
    delete nextMap[pin];
    onChangeRules({ ...rules, pincodePolicies: nextMap });
  };

  const updateBuyerPolicy = (
    tier: 'guest' | 'newBuyer' | 'repeatBuyer' | 'vipBuyer',
    policy: PaymentVisibilityPolicy,
  ) => {
    onChangeRules({
      ...rules,
      buyerPolicies: {
        ...rules.buyerPolicies,
        [tier]: policy,
      },
    });
  };

  const handleCustomerOverrideChange = async (
    customer: Customer,
    policy: CustomerPaymentOverride,
  ) => {
    setUpdatingCustId(customer.id);
    try {
      await onUpdateCustomerPaymentPolicy(customer, policy);
    } finally {
      setUpdatingCustId(null);
    }
  };

  // Simulator calculation
  const simEstimatedDistance = useMemo(() => {
    const parsedOverride = Number(simDistanceOverride);
    if (simDistanceOverride.trim() !== '' && Number.isFinite(parsedOverride) && parsedOverride >= 0) {
      return parsedOverride;
    }
    return estimateDistanceKm(settings.storePincode || '110001', simPincode || '110020');
  }, [simDistanceOverride, settings.storePincode, simPincode]);

  const simResult = useMemo(() => {
    const matchedCustomer = simBuyerMode.startsWith('cust:')
      ? customers.find((c) => c.id === simBuyerMode.slice(5)) || null
      : null;

    const buyerTierOverride = !matchedCustomer
      ? (simBuyerMode as 'guest' | 'newBuyer' | 'repeatBuyer' | 'vipBuyer')
      : undefined;

    return evaluatePaymentOptions(
      { ...settings, paymentRules: rules },
      {
        categories: simCategory ? [simCategory] : [],
        pincode: simPincode,
        distanceKm: simEstimatedDistance,
        isSignedIn: simBuyerMode !== 'guest',
        previousOrdersCount:
          simBuyerMode === 'repeatBuyer' || simBuyerMode === 'vipBuyer' ? 3 : 0,
        lifetimeSpend: simBuyerMode === 'vipBuyer' ? rules.buyerPolicies.vipMinSpend + 1000 : 0,
        matchedCustomer,
        buyerTierOverride,
      },
    );
  }, [
    settings,
    rules,
    simCategory,
    simPincode,
    simEstimatedDistance,
    simBuyerMode,
    customers,
  ]);

  return (
    <div className="w-full min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-stone-100">
        <div>
          <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-800" />
            Smart Payment Visibility Rules (COD vs Online)
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Decide who sees Online Payment and who sees Cash on Delivery (COD) by Category, Pincode, Distance, and Buyer Profile. Click &ldquo;Save All Settings&rdquo; above after editing rules.
          </p>
        </div>
        <div className="text-[11px] font-medium text-stone-600 tabular-nums">
          {activeCategoryRuleCount} category · {pincodeEntries.length} pincode ·{' '}
          {rules.codMaxDistanceKm > 0 ? `COD ≤ ${rules.codMaxDistanceKm} km` : 'No COD distance cap'}
        </div>
      </div>

      {/* 4-Way Rule Customization Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Category-Based Rules */}
        <div className="border border-stone-200 rounded-xl p-4 space-y-3 bg-stone-50/40">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-emerald-800" />
              1. Category-Wise Payment Rules
            </h4>
            <span className="text-[11px] text-stone-500">Applies to cart items</span>
          </div>
          {categories.length === 0 ? (
            <p className="text-xs text-stone-500 py-3">Add products to configure category payment rules.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {categories.map((cat) => {
                const current = rules.categoryPolicies[cat] || 'both';
                return (
                  <div
                    key={cat}
                    className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-stone-800 truncate">{cat}</span>
                    <select
                      disabled={!isAdmin}
                      value={current}
                      onChange={(e) =>
                        updateCategoryPolicy(cat, e.target.value as PaymentVisibilityPolicy)
                      }
                      aria-label={`Payment policy for ${cat}`}
                      className={`px-2.5 py-1 text-[11px] font-medium border rounded-md bg-white shrink-0 ${
                        current === 'online_only'
                          ? 'border-indigo-300 text-indigo-900 bg-indigo-50/50'
                          : current === 'cod_only'
                            ? 'border-amber-300 text-amber-900 bg-amber-50/50'
                            : 'border-stone-200 text-stone-700'
                      }`}
                    >
                      {POLICY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Pincode-Based Rules */}
        <div className="border border-stone-200 rounded-xl p-4 space-y-3 bg-stone-50/40">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-800" />
              2. Pincode-Wise Payment Rules
            </h4>
            <span className="text-[11px] text-stone-500">Restrict COD or Online per PIN</span>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              maxLength={6}
              disabled={!isAdmin}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              placeholder="6-digit Pincode"
              className="w-32 px-2.5 py-1.5 text-xs font-mono bg-white border border-stone-200 rounded-lg"
            />
            <select
              disabled={!isAdmin}
              value={newPinPolicy}
              onChange={(e) => setNewPinPolicy(e.target.value as PaymentVisibilityPolicy)}
              className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-lg"
            >
              {POLICY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!isAdmin}
              onClick={handleAddPincodeRule}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-emerald-900 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add PIN
            </button>
          </div>
          {pinError && <p className="text-[11px] text-red-600">{pinError}</p>}

          {pincodeEntries.length === 0 ? (
            <p className="text-[11px] text-stone-500 py-3">
              No pincode-specific overrides yet. Example: Add <span className="font-mono">400001</span> as Online Only to hide COD for outstation high-RTO areas.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {pincodeEntries.map(([pin, policy]) => (
                <div
                  key={pin}
                  className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 py-1.5 text-xs"
                >
                  <span className="font-mono font-semibold text-stone-900">{pin}</span>
                  <div className="flex items-center gap-1.5">
                    <select
                      disabled={!isAdmin}
                      value={policy}
                      onChange={(e) =>
                        handleUpdatePincodePolicy(pin, e.target.value as PaymentVisibilityPolicy)
                      }
                      className="px-2 py-1 text-[11px] border border-stone-200 rounded-md bg-white"
                    >
                      {POLICY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => handleRemovePincodeRule(pin)}
                      aria-label={`Remove rule for ${pin}`}
                      className="p-1 text-stone-400 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Distance-Based Rules */}
        <div className="border border-stone-200 rounded-xl p-4 space-y-3 bg-stone-50/40">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <Route className="w-3.5 h-3.5 text-emerald-800" />
              3. Distance-Wise Payment Rules
            </h4>
            <span className="text-[11px] text-stone-500">From store PIN {settings.storePincode}</span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="bg-white border border-stone-200 rounded-lg p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-stone-800">Max Distance for COD (km)</p>
                  <p className="text-[11px] text-stone-500">
                    Set 0 for unlimited. Beyond this km, COD is hidden &amp; Online is shown.
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  disabled={!isAdmin}
                  value={rules.codMaxDistanceKm}
                  onChange={(e) =>
                    onChangeRules({
                      ...rules,
                      codMaxDistanceKm: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-24 px-2.5 py-1.5 font-mono text-right border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-lg p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-stone-800">Min Distance for Online Payment (km)</p>
                  <p className="text-[11px] text-stone-500">
                    Set 0 to show Online everywhere. Above 0, nearby buyers see COD only.
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  disabled={!isAdmin}
                  value={rules.onlineMinDistanceKm}
                  onChange={(e) =>
                    onChangeRules({
                      ...rules,
                      onlineMinDistanceKm: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-24 px-2.5 py-1.5 font-mono text-right border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-lg p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-stone-800">Max Distance for Online Payment (km)</p>
                  <p className="text-[11px] text-stone-500">
                    Set 0 for unlimited. Optional upper distance cap for Online Payment.
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  disabled={!isAdmin}
                  value={rules.onlineMaxDistanceKm}
                  onChange={(e) =>
                    onChangeRules({
                      ...rules,
                      onlineMaxDistanceKm: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-24 px-2.5 py-1.5 font-mono text-right border border-stone-200 rounded-lg"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 4. Buyer / Customer-Based Rules */}
        <div className="border border-stone-200 rounded-xl p-4 space-y-3 bg-stone-50/40">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-800" />
              4. Buyer / Customer-Wise Payment Rules
            </h4>
            <span className="text-[11px] text-stone-500">Tier + Individual CRM</span>
          </div>

          <div className="space-y-2 text-xs">
            {(
              [
                { key: 'guest', label: 'Guest Buyer (Not Signed In)' },
                { key: 'newBuyer', label: 'First-Time Buyer (0 Past Orders)' },
                { key: 'repeatBuyer', label: 'Repeat Buyer (1+ Past Orders)' },
                { key: 'vipBuyer', label: 'VIP / Wholesale Buyer' },
              ] as const
            ).map(({ key, label }) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 py-2"
              >
                <span className="font-medium text-stone-800">{label}</span>
                <select
                  disabled={!isAdmin}
                  value={rules.buyerPolicies[key]}
                  onChange={(e) =>
                    updateBuyerPolicy(key, e.target.value as PaymentVisibilityPolicy)
                  }
                  className="px-2.5 py-1 text-[11px] font-medium border border-stone-200 rounded-md bg-white shrink-0"
                >
                  {POLICY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}

            <div className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 py-2">
              <span className="text-stone-600">VIP Threshold (Lifetime Spend ₹)</span>
              <input
                type="number"
                min={0}
                step={500}
                disabled={!isAdmin}
                value={rules.buyerPolicies.vipMinSpend}
                onChange={(e) =>
                  onChangeRules({
                    ...rules,
                    buyerPolicies: {
                      ...rules.buyerPolicies,
                      vipMinSpend: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-28 px-2.5 py-1 font-mono text-right border border-stone-200 rounded-md"
              />
            </div>
          </div>

          {/* Individual CRM Buyer Overrides */}
          {customers.length > 0 && (
            <div className="pt-2 border-t border-stone-200 space-y-2">
              <p className="text-[11px] font-semibold text-stone-700">
                Specific Buyer Overrides (Saves Instantly to CRM)
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {customers.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-stone-900 truncate">{c.name}</p>
                      <p className="text-[10px] font-mono text-stone-500">
                        {c.phone} · {formatINR(c.totalSpent)}
                      </p>
                    </div>
                    <select
                      disabled={!isAdmin || updatingCustId === c.id}
                      value={c.paymentPolicy || 'default'}
                      onChange={(e) =>
                        handleCustomerOverrideChange(c, e.target.value as CustomerPaymentOverride)
                      }
                      className="px-2 py-1 text-[11px] border border-stone-200 rounded-md bg-white shrink-0"
                    >
                      {CUSTOMER_OVERRIDE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Live Rule Simulator */}
      <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-800" />
            Live Checkout Payment Preview Simulator
          </h4>
          <span className="text-[11px] text-emerald-900 tabular-nums">
            Simulated Distance: <strong>{simEstimatedDistance} km</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div>
            <label className="block text-[11px] text-stone-600 mb-1">Test Category</label>
            <select
              value={simCategory}
              onChange={(e) => setSimCategory(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg"
            >
              <option value="">Any Category</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-stone-600 mb-1">Test Pincode</label>
            <input
              type="text"
              maxLength={6}
              value={simPincode}
              onChange={(e) => setSimPincode(e.target.value.replace(/\D/g, ''))}
              placeholder="110020"
              className="w-full px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] text-stone-600 mb-1">Custom Distance km (opt)</label>
            <input
              type="number"
              min={0}
              value={simDistanceOverride}
              onChange={(e) => setSimDistanceOverride(e.target.value)}
              placeholder={`Auto (${estimateDistanceKm(settings.storePincode || '110001', simPincode || '110020')} km)`}
              className="w-full px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] text-stone-600 mb-1">Test Buyer / Customer</label>
            <select
              value={simBuyerMode}
              onChange={(e) => setSimBuyerMode(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg"
            >
              <option value="guest">Guest Buyer</option>
              <option value="newBuyer">First-Time Buyer</option>
              <option value="repeatBuyer">Repeat Buyer</option>
              <option value="vipBuyer">VIP Buyer</option>
              {customers.map((c) => (
                <option key={c.id} value={`cust:${c.id}`}>
                  CRM: {c.name} ({c.paymentPolicy || 'default'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
          <span
            className={`px-2.5 py-1 rounded-md font-semibold border ${
              simResult.allowCod
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-stone-100 text-stone-400 border-stone-200 line-through'
            }`}
          >
            COD: {simResult.allowCod ? 'Visible' : 'Hidden'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-md font-semibold border ${
              simResult.allowOnline
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-stone-100 text-stone-400 border-stone-200 line-through'
            }`}
          >
            Online Payment: {simResult.allowOnline ? 'Visible' : 'Hidden'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-md font-semibold border ${
              simResult.allowPartial
                ? 'bg-white text-emerald-900 border-emerald-300'
                : 'bg-stone-100 text-stone-400 border-stone-200 line-through'
            }`}
          >
            Partial Pay: {simResult.allowPartial ? 'Visible' : 'Hidden'}
          </span>
          <span className="text-[11px] text-stone-600">
            Active Tier: <strong>{simResult.buyerTierLabel}</strong>
          </span>
        </div>

        {simResult.reasons.length > 0 && (
          <div className="text-[11px] text-emerald-950 bg-white/80 border border-emerald-200 rounded-lg px-3 py-2 space-y-0.5">
            {simResult.reasons.map((r, idx) => (
              <p key={idx}>• {r}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

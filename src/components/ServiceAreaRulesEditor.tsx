import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Power,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { INDIAN_STATES } from '../data/starterData';
import type {
  ServiceAreaChargeMode,
  ServiceAreaMode,
  ServiceAreaRule,
  ServiceAreaRuleType,
  ServiceOffering,
} from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import {
  evaluateServiceArea,
  MAX_SERVICE_AREA_RULES,
  parseCityInputList,
  parsePincodeInputList,
} from '../utils/servicePricing';
import { notifyError, notifySuccess } from '../utils/feedbackToast';

interface ServiceAreaRulesEditorProps {
  lang: 'hi' | 'en';
  serviceBasePrice: number;
  areaRestrictionEnabled: boolean;
  areaMode: ServiceAreaMode;
  areaRules: ServiceAreaRule[];
  onChangeEnabled: (next: boolean) => void;
  onChangeMode: (next: ServiceAreaMode) => void;
  onChangeRules: (next: ServiceAreaRule[]) => void;
}

const AREA_MODE_OPTIONS: {
  id: ServiceAreaMode;
  hi: string;
  en: string;
  descHi: string;
  descEn: string;
}[] = [
  {
    id: 'all',
    hi: 'सभी एरिया',
    en: 'All Areas',
    descHi: 'सभी जगह ऑर्डर लें, मैच होने पर चार्ज लगाएं',
    descEn: 'Accept everywhere; apply variable charge when matched',
  },
  {
    id: 'distance',
    hi: 'केवल दूरी',
    en: 'Distance',
    descHi: 'केवल तय km रेंज के अंदर ऑर्डर लें',
    descEn: 'Accept only within active km ranges',
  },
  {
    id: 'pincode',
    hi: 'केवल पिनकोड',
    en: 'Pincode',
    descHi: 'केवल चुने हुए पिनकोड से ऑर्डर लें',
    descEn: 'Accept only from active pincode rules',
  },
  {
    id: 'state_city',
    hi: 'स्टेट / सिटी',
    en: 'State / City',
    descHi: 'केवल चुने हुए राज्य/शहर से ऑर्डर लें',
    descEn: 'Accept only from active state/city rules',
  },
  {
    id: 'any_match',
    hi: 'कोई भी एक मैच',
    en: 'Any Match',
    descHi: 'दूरी, पिनकोड या स्टेट/सिटी में से कोई एक भी मैच हो तो ऑर्डर लें',
    descEn: 'Accept if distance, pincode, OR state/city matches',
  },
];

const CHARGE_MODE_LABELS: Record<ServiceAreaChargeMode, { hi: string; en: string }> = {
  flat: { hi: 'फिक्स अतिरिक्त (₹)', en: 'Flat Extra (₹)' },
  per_km: { hi: 'प्रति km वेरिएबल (₹/km)', en: 'Variable per km (₹/km)' },
  percent: { hi: 'प्रतिशत चार्ज (%)', en: 'Percent Surcharge (%)' },
  replace_visit: { hi: 'अलग विजिट फीस (₹)', en: 'Custom Visit Fee (₹)' },
};

export function ServiceAreaRulesEditor({
  lang,
  serviceBasePrice,
  areaRestrictionEnabled,
  areaMode,
  areaRules,
  onChangeEnabled,
  onChangeMode,
  onChangeRules,
}: ServiceAreaRulesEditorProps) {
  const hi = lang === 'hi';

  // Inline rule builder state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [rLabel, setRLabel] = useState('');
  const [rType, setRType] = useState<ServiceAreaRuleType>('pincode');
  const [rMinKm, setRMinKm] = useState('0');
  const [rMaxKm, setRMaxKm] = useState('10');
  const [rPincodes, setRPincodes] = useState('');
  const [rState, setRState] = useState('Delhi');
  const [rCities, setRCities] = useState('');
  const [rChargeMode, setRChargeMode] = useState<ServiceAreaChargeMode>('flat');
  const [rChargeValue, setRChargeValue] = useState('0');
  const [rExtraPerKm, setRExtraPerKm] = useState('0');
  const [rAllowCod, setRAllowCod] = useState(true);
  const [rEnabled, setREnabled] = useState(true);
  const [builderError, setBuilderError] = useState('');

  // Quick live simulator state
  const [testOpen, setTestOpen] = useState(false);
  const [testKm, setTestKm] = useState('8');
  const [testPin, setTestPin] = useState('110020');
  const [testState, setTestState] = useState('Delhi');
  const [testCity, setTestCity] = useState('New Delhi');

  const openNewRule = (presetType?: ServiceAreaRuleType) => {
    const t = presetType || (areaMode === 'distance' || areaMode === 'pincode' || areaMode === 'state_city' ? areaMode : 'pincode');
    setEditingRuleId(null);
    setRType(t);
    setRLabel('');
    setRMinKm('0');
    setRMaxKm('15');
    setRPincodes('');
    setRState('Delhi');
    setRCities('');
    setRChargeMode('flat');
    setRChargeValue('0');
    setRExtraPerKm('0');
    setRAllowCod(true);
    setREnabled(true);
    setBuilderError('');
    setBuilderOpen(true);
  };

  const openEditRule = (rule: ServiceAreaRule) => {
    setEditingRuleId(rule.id);
    setRLabel(rule.label || '');
    setRType(rule.type);
    setRMinKm(String(rule.minKm ?? 0));
    setRMaxKm(String(rule.maxKm ?? 10));
    setRPincodes((rule.pincodes || []).join(', '));
    setRState(rule.state || '');
    setRCities((rule.cities || []).join(', '));
    setRChargeMode(rule.chargeMode || 'flat');
    setRChargeValue(String(rule.chargeValue ?? 0));
    setRExtraPerKm(String(rule.extraPerKm ?? 0));
    setRAllowCod(rule.allowCod !== false);
    setREnabled(rule.enabled !== false);
    setBuilderError('');
    setBuilderOpen(true);
  };

  const handleSaveRule = () => {
    setBuilderError('');
    const cleanLabel =
      rLabel.trim().slice(0, 80) ||
      (rType === 'distance'
        ? `${Number(rMinKm) || 0}-${Number(rMaxKm) || 0} km Zone`
        : rType === 'pincode'
          ? 'Pincode Zone'
          : `${rState || 'State'} Zone`);

    const rule: ServiceAreaRule = {
      id: editingRuleId || `ar_${Date.now().toString(36)}`,
      label: cleanLabel,
      type: rType,
      enabled: rEnabled,
      chargeMode: rChargeMode,
      chargeValue: Math.max(0, Math.min(500000, Number(rChargeValue) || 0)),
      allowCod: rAllowCod,
    };

    const extraKm = Math.max(0, Math.min(10000, Number(rExtraPerKm) || 0));
    if (extraKm > 0) rule.extraPerKm = Math.round(extraKm * 10) / 10;

    if (rType === 'distance') {
      const minK = Math.max(0, Math.min(5000, Number(rMinKm) || 0));
      const maxK = Math.max(0, Math.min(5000, Number(rMaxKm) || 0));
      if (maxK < minK || maxK === 0) {
        const msg = hi
          ? 'कृपया सही दूरी रेंज (अधिकतम > न्यूनतम) दर्ज करें।'
          : 'Please enter a valid km range (max >= min, > 0).';
        setBuilderError(msg);
        notifyError(msg, hi ? 'अमान्य दूरी' : 'Invalid Range');
        return;
      }
      rule.minKm = Math.round(minK * 10) / 10;
      rule.maxKm = Math.round(maxK * 10) / 10;
    } else if (rType === 'pincode') {
      const pins = parsePincodeInputList(rPincodes);
      if (pins.length === 0) {
        const msg = hi
          ? 'कृपया कम से कम एक पिनकोड दर्ज करें (जैसे: 110020, 110019 या 110*)।'
          : 'Please enter at least one pincode (e.g. 110020, 110019 or 110*).';
        setBuilderError(msg);
        notifyError(msg, hi ? 'पिनकोड आवश्यक है' : 'Pincode Required');
        return;
      }
      rule.pincodes = pins;
    } else {
      const cities = parseCityInputList(rCities);
      if (!rState.trim() && cities.length === 0) {
        const msg = hi
          ? 'कृपया राज्य चुनें या कम से कम एक शहर लिखें।'
          : 'Please select a state or enter at least one city.';
        setBuilderError(msg);
        notifyError(msg, hi ? 'स्टेट/सिटी आवश्यक है' : 'Area Required');
        return;
      }
      rule.state = rState.trim().slice(0, 60);
      rule.cities = cities;
    }

    if (editingRuleId) {
      onChangeRules(areaRules.map((item) => (item.id === editingRuleId ? rule : item)));
      notifySuccess(
        hi ? `एरिया नियम "${rule.label}" अपडेट हो गया।` : `Area rule "${rule.label}" updated.`,
        hi ? 'नियम अपडेट' : 'Rule Updated',
      );
    } else {
      if (areaRules.length >= MAX_SERVICE_AREA_RULES) {
        const msg = hi
          ? `अधिकतम ${MAX_SERVICE_AREA_RULES} एरिया नियम जोड़े जा सकते हैं।`
          : `Maximum ${MAX_SERVICE_AREA_RULES} area rules allowed.`;
        setBuilderError(msg);
        notifyError(msg, hi ? 'लिमिट पूरी' : 'Limit Reached');
        return;
      }
      onChangeRules([...areaRules, rule]);
      notifySuccess(
        hi ? `एरिया नियम "${rule.label}" जोड़ा गया।` : `Area rule "${rule.label}" added.`,
        hi ? 'नियम जोड़ा गया' : 'Rule Added',
      );
    }
    setBuilderOpen(false);
    setEditingRuleId(null);
  };

  const toggleRuleEnabled = (id: string) => {
    const target = areaRules.find((r) => r.id === id);
    onChangeRules(
      areaRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    );
    if (target) {
      const nextOn = !target.enabled;
      notifySuccess(
        hi
          ? `"${target.label}" नियम अब ${nextOn ? 'चालू (ON)' : 'बंद (OFF)'} है।`
          : `"${target.label}" rule turned ${nextOn ? 'ON' : 'OFF'}.`,
        hi ? 'नियम अपडेट' : 'Rule Updated',
      );
    }
  };

  const deleteRule = (id: string) => {
    const target = areaRules.find((r) => r.id === id);
    onChangeRules(areaRules.filter((r) => r.id !== id));
    if (editingRuleId === id) {
      setBuilderOpen(false);
      setEditingRuleId(null);
    }
    if (target) {
      notifySuccess(
        hi ? `एरिया नियम "${target.label}" हटाया गया।` : `Area rule "${target.label}" removed.`,
        hi ? 'नियम हटाया गया' : 'Rule Deleted',
      );
    }
  };

  const formatChargeBadge = (rule: ServiceAreaRule): string => {
    const base =
      rule.chargeMode === 'per_km'
        ? `₹${rule.chargeValue}/km`
        : rule.chargeMode === 'percent'
          ? `+${rule.chargeValue}%`
          : rule.chargeMode === 'replace_visit'
            ? `${hi ? 'विजिट' : 'Visit'} ${formatINR(rule.chargeValue)}`
            : rule.chargeValue > 0
              ? `+${formatINR(rule.chargeValue)}`
              : hi
                ? '₹0 (फ्री)'
                : '₹0 (Free)';
    if ((rule.extraPerKm || 0) > 0) {
      return `${base} + ₹${rule.extraPerKm}/km`;
    }
    return base;
  };

  const simulation = useMemo(() => {
    const mockService: ServiceOffering = {
      id: 'preview',
      name: 'Preview',
      category: 'Preview',
      price: serviceBasePrice,
      gstRate: 18,
      durationMins: 60,
      isActive: true,
      areaRestrictionEnabled,
      areaMode,
      areaRules,
    };
    return evaluateServiceArea({
      service: mockService,
      distanceKm: Math.max(0, Number(testKm) || 0),
      pincode: testPin,
      state: testState,
      city: testCity,
      baseAmountForPercent: serviceBasePrice,
    });
  }, [serviceBasePrice, areaRestrictionEnabled, areaMode, areaRules, testKm, testPin, testState, testCity]);

  const activeCount = areaRules.filter((r) => r.enabled).length;
  const activeModeObj = AREA_MODE_OPTIONS.find((m) => m.id === areaMode) || AREA_MODE_OPTIONS[0];

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-3 ${
        areaRestrictionEnabled
          ? 'border-violet-200 bg-violet-50/40'
          : 'border-stone-200 bg-stone-50/50'
      }`}
    >
      {/* Header + Master ON/OFF Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-bold text-stone-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-violet-700" />
            {hi
              ? 'सर्विस एरिया सेटिंग और वेरिएबल चार्ज'
              : 'Service Area & Variable Charge Rules'}
          </h4>
          <p className="text-[10px] text-stone-600 mt-0.5">
            {hi
              ? 'दूरी (km), पिनकोड, या स्टेट/सिटी के हिसाब से बुकिंग सीमित करें और अलग-अलग चार्ज जोड़ें।'
              : 'Restrict bookings and apply variable surcharges by distance, pincode, or state/city.'}
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={areaRestrictionEnabled}
            onChange={(e) => {
              const next = e.target.checked;
              onChangeEnabled(next);
              if (next && areaMode === 'all') {
                onChangeMode('any_match');
              }
            }}
            className="w-4 h-4 accent-violet-700"
          />
          <span className="text-[11px] font-bold text-stone-900">
            {areaRestrictionEnabled
              ? hi
                ? 'एरिया लिमिट ON'
                : 'Restrict ON'
              : hi
                ? 'एरिया लिमिट OFF'
                : 'Restrict OFF'}
          </span>
        </label>
      </div>

      {/* Mode Selector (Pick ANY ONE) */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-stone-700">
          {hi ? 'एरिया नियम मोड चुनें (कोई एक या All Match):' : 'Select Area Rule Mode:'}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {AREA_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChangeMode(opt.id);
                if (opt.id !== 'all' && !areaRestrictionEnabled) {
                  onChangeEnabled(true);
                }
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors text-center ${
                areaMode === opt.id
                  ? 'border-violet-700 bg-violet-700 text-white shadow-xs'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              {hi ? opt.hi : opt.en}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-violet-900">
          {hi ? activeModeObj.descHi : activeModeObj.descEn}
        </p>
      </div>

      {/* Action Row: Add Rule Buttons + Test */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openNewRule('distance')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-900 text-[11px] font-semibold hover:bg-sky-100"
          >
            <Navigation className="w-3 h-3" />
            {hi ? '+ दूरी नियम' : '+ Distance Rule'}
          </button>
          <button
            type="button"
            onClick={() => openNewRule('pincode')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-[11px] font-semibold hover:bg-emerald-100"
          >
            <MapPin className="w-3 h-3" />
            {hi ? '+ पिनकोड नियम' : '+ Pincode Rule'}
          </button>
          <button
            type="button"
            onClick={() => openNewRule('state_city')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-[11px] font-semibold hover:bg-amber-100"
          >
            <Globe className="w-3 h-3" />
            {hi ? '+ स्टेट/सिटी नियम' : '+ State/City Rule'}
          </button>
        </div>

        {areaRules.length > 0 && (
          <button
            type="button"
            onClick={() => setTestOpen((o) => !o)}
            className="text-[11px] font-semibold text-violet-800 hover:underline"
          >
            {testOpen
              ? hi
                ? 'टेस्टर छुपाएं'
                : 'Hide Tester'
              : hi
                ? `एरिया टेस्ट करें (${activeCount} चालू)`
                : `Test Area (${activeCount} ON)`}
          </button>
        )}
      </div>

      {/* Inline Add / Edit Area Rule Form */}
      {builderOpen && (
        <div className="rounded-xl border border-violet-300 bg-white p-3 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
            <h5 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-violet-700" />
              {editingRuleId
                ? hi
                  ? 'एरिया नियम एडिट करें'
                  : 'Edit Area Rule'
                : hi
                  ? 'नया एरिया नियम जोड़ें'
                  : 'Add Area Rule'}
            </h5>
            <button
              type="button"
              onClick={() => {
                setBuilderOpen(false);
                setEditingRuleId(null);
              }}
              className="text-stone-400 hover:text-stone-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                {hi ? 'एरिया का नाम (Label)' : 'Zone Label'}
              </label>
              <input
                value={rLabel}
                onChange={(e) => setRLabel(e.target.value)}
                maxLength={80}
                placeholder={
                  hi ? 'जैसे: लोकल ज़ोन / साउथ दिल्ली' : 'e.g. Local Zone / South Delhi'
                }
                className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                {hi ? 'नियम प्रकार' : 'Rule Type'}
              </label>
              <select
                value={rType}
                onChange={(e) => setRType(e.target.value as ServiceAreaRuleType)}
                className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg text-xs bg-white"
              >
                <option value="distance">{hi ? 'दूरी के हिसाब से (km)' : 'Distance Range (km)'}</option>
                <option value="pincode">{hi ? 'पिनकोड के हिसाब से' : 'Pincode List'}</option>
                <option value="state_city">{hi ? 'स्टेट / सिटी के हिसाब से' : 'State / City'}</option>
              </select>
            </div>
          </div>

          {rType === 'distance' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                  {hi ? 'न्यूनतम दूरी (Min km)' : 'Min Distance (km)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  step="0.5"
                  value={rMinKm}
                  onChange={(e) => setRMinKm(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono border border-stone-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                  {hi ? 'अधिकतम दूरी (Max km)' : 'Max Distance (km)'}
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={5000}
                  step="0.5"
                  value={rMaxKm}
                  onChange={(e) => setRMaxKm(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono border border-stone-200 rounded-lg text-xs"
                />
              </div>
            </div>
          )}

          {rType === 'pincode' && (
            <div>
              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                {hi
                  ? 'पिनकोड कॉमा से अलग करके डालें (उदा: 110020, 110019, 110*)'
                  : 'Pincodes (comma-separated, prefix allowed e.g. 110020, 110019, 110*)'}
              </label>
              <input
                value={rPincodes}
                onChange={(e) => setRPincodes(e.target.value)}
                placeholder="110020, 110019, 110025, 2013*"
                className="w-full px-2.5 py-1.5 font-mono border border-stone-200 rounded-lg text-xs"
              />
            </div>
          )}

          {rType === 'state_city' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                  {hi ? 'राज्य चुनें (State)' : 'Select State'}
                </label>
                <select
                  value={rState}
                  onChange={(e) => setRState(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg text-xs bg-white"
                >
                  <option value="">{hi ? 'सभी राज्य (All States)' : 'All States'}</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                  {hi ? 'शहर (वैकल्पिक, कॉमा से अलग)' : 'Cities (optional, comma-separated)'}
                </label>
                <input
                  value={rCities}
                  onChange={(e) => setRCities(e.target.value)}
                  placeholder={hi ? 'खाली = पूरा राज्य' : 'Blank = entire state'}
                  className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg text-xs"
                />
              </div>
            </div>
          )}

          {/* Variable Charge Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-stone-100">
            <div>
              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                {hi ? 'एरिया चार्ज टाइप (Variable)' : 'Charge Type (Variable)'}
              </label>
              <select
                value={rChargeMode}
                onChange={(e) => setRChargeMode(e.target.value as ServiceAreaChargeMode)}
                className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg text-xs bg-white"
              >
                {(Object.keys(CHARGE_MODE_LABELS) as ServiceAreaChargeMode[]).map((cm) => (
                  <option key={cm} value={cm}>
                    {hi ? CHARGE_MODE_LABELS[cm].hi : CHARGE_MODE_LABELS[cm].en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                {rChargeMode === 'percent'
                  ? hi
                    ? 'प्रतिशत (%)'
                    : 'Percent (%)'
                  : rChargeMode === 'per_km'
                    ? hi
                      ? 'रेट (₹/km)'
                      : 'Rate (₹/km)'
                    : hi
                      ? 'राशि (₹)'
                      : 'Amount (₹)'}
              </label>
              <input
                type="number"
                min={0}
                max={500000}
                step={rChargeMode === 'percent' ? '0.5' : '1'}
                value={rChargeValue}
                onChange={(e) => setRChargeValue(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono border border-stone-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                {hi ? 'अतिरिक्त ₹/km (वैकल्पिक)' : 'Extra ₹/km (optional)'}
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                step="0.5"
                value={rExtraPerKm}
                onChange={(e) => setRExtraPerKm(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono border border-stone-200 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rAllowCod}
                  onChange={(e) => setRAllowCod(e.target.checked)}
                  className="accent-emerald-800"
                />
                {hi ? 'इस एरिया में COD चालू' : 'Allow COD in zone'}
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rEnabled}
                  onChange={(e) => setREnabled(e.target.checked)}
                  className="accent-violet-700"
                />
                {hi ? 'नियम चालू (ON)' : 'Rule Active (ON)'}
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setBuilderOpen(false);
                  setEditingRuleId(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-[11px] font-semibold text-stone-700 bg-white hover:bg-stone-50"
              >
                {hi ? 'रद्द' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleSaveRule}
                className="px-3.5 py-1.5 rounded-lg bg-violet-700 text-white text-[11px] font-semibold hover:bg-violet-800"
              >
                {editingRuleId
                  ? hi
                    ? 'अपडेट करें'
                    : 'Update Rule'
                  : hi
                    ? 'नियम जोड़ें'
                    : 'Add Rule'}
              </button>
            </div>
          </div>

          {builderError && (
            <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              {builderError}
            </p>
          )}
        </div>
      )}

      {/* Configured Area Rules List (ON/OFF, Edit, Delete) */}
      {areaRules.length === 0 ? (
        <p className="text-[11px] text-stone-500 border border-dashed border-stone-300 rounded-lg px-3 py-3 text-center bg-white/60">
          {hi
            ? 'अभी कोई एरिया नियम नहीं जोड़ा गया है। ऊपर "+ दूरी नियम", "+ पिनकोड नियम" या "+ स्टेट/सिटी नियम" से नियम जोड़ें।'
            : 'No area rules yet. Use "+ Distance Rule", "+ Pincode Rule", or "+ State/City Rule" above.'}
        </p>
      ) : (
        <div className="space-y-1.5">
          {areaRules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                rule.enabled ? 'bg-white border-stone-200' : 'bg-stone-100/80 border-stone-200 opacity-75'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                      rule.type === 'distance'
                        ? 'bg-sky-100 text-sky-900'
                        : rule.type === 'pincode'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {rule.type === 'distance'
                      ? hi
                        ? 'दूरी'
                        : 'KM'
                      : rule.type === 'pincode'
                        ? hi
                          ? 'पिनकोड'
                          : 'PIN'
                        : hi
                          ? 'स्टेट/सिटी'
                          : 'STATE'}
                  </span>
                  <span className="font-bold text-stone-900 text-xs">{rule.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-900 font-mono text-[10px] font-semibold">
                    {formatChargeBadge(rule)}
                  </span>
                  {rule.allowCod === false && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-[9px] font-bold">
                      {hi ? 'COD बंद' : 'No COD'}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-stone-500 mt-0.5 truncate">
                  {rule.type === 'distance'
                    ? `${rule.minKm ?? 0} km – ${rule.maxKm ?? 0} km`
                    : rule.type === 'pincode'
                      ? (rule.pincodes || []).join(', ')
                      : `${rule.state || (hi ? 'सभी राज्य' : 'All States')}${
                          rule.cities && rule.cities.length > 0 ? ` · ${rule.cities.join(', ')}` : ''
                        }`}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleRuleEnabled(rule.id)}
                  title={rule.enabled ? (hi ? 'बंद करें' : 'Turn OFF') : hi ? 'चालू करें' : 'Turn ON'}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-bold ${
                    rule.enabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-stone-300 bg-white text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <Power className="w-2.5 h-2.5" />
                  {rule.enabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditRule(rule)}
                  title={hi ? 'एडिट करें' : 'Edit'}
                  className="p-1.5 rounded-md border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteRule(rule.id)}
                  title={hi ? 'डिलीट करें' : 'Delete'}
                  className="p-1.5 rounded-md border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Live Area & Variable Charge Tester */}
      {testOpen && areaRules.length > 0 && (
        <div className="rounded-lg border border-stone-200 bg-white p-3 space-y-2">
          <p className="text-[11px] font-bold text-stone-800">
            {hi ? 'लाइव एरिया और चार्ज टेस्टर' : 'Live Area & Charge Tester'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <input
              type="number"
              min={0}
              step="0.5"
              value={testKm}
              onChange={(e) => setTestKm(e.target.value)}
              placeholder="km"
              className="px-2 py-1 border border-stone-200 rounded font-mono"
            />
            <input
              maxLength={6}
              value={testPin}
              onChange={(e) => setTestPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Pincode"
              className="px-2 py-1 border border-stone-200 rounded font-mono"
            />
            <select
              value={testState}
              onChange={(e) => setTestState(e.target.value)}
              className="px-2 py-1 border border-stone-200 rounded bg-white"
            >
              <option value="">State...</option>
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              value={testCity}
              onChange={(e) => setTestCity(e.target.value)}
              placeholder="City"
              className="px-2 py-1 border border-stone-200 rounded"
            />
          </div>
          <div
            className={`rounded-lg px-2.5 py-2 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 ${
              simulation.serviceable
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border border-rose-200 text-rose-900'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {simulation.serviceable ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              )}
              {hi ? simulation.reasonHi : simulation.reasonEn}
            </span>
            {simulation.serviceable && (
              <span className="font-mono font-bold">
                {typeof simulation.visitChargeOverride === 'number'
                  ? `${hi ? 'विजिट' : 'Visit'}: ${formatINR(simulation.visitChargeOverride)}`
                  : ''}
                {simulation.areaCharge > 0
                  ? `${typeof simulation.visitChargeOverride === 'number' ? ' · ' : ''}${hi ? 'एरिया चार्ज' : 'Area'}: +${formatINR(simulation.areaCharge)}`
                  : typeof simulation.visitChargeOverride !== 'number'
                    ? hi
                      ? 'एरिया चार्ज: ₹0'
                      : 'Area: ₹0'
                    : ''}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

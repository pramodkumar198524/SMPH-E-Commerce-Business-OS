import React, { useMemo, useState } from 'react';
import { Award, Check, Gift, Plus, Save, Wallet } from 'lucide-react';
import { Customer, Order, PublicStoreSettings } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';

interface LoyaltyWalletOffersCardProps {
  settings: PublicStoreSettings;
  customers: Customer[];
  orders: Order[];
  onSaveLoyaltySettings?: (patch: {
    loyaltyEnabled: boolean;
    loyaltyPointsPer100: number;
  }) => Promise<void>;
  onAdjustWallet?: (payload: {
    customer: Customer;
    type: 'credit' | 'debit';
    amount: number;
    note: string;
  }) => Promise<boolean>;
}

export const LoyaltyWalletOffersCard: React.FC<LoyaltyWalletOffersCardProps> = ({
  settings,
  customers,
  orders,
  onSaveLoyaltySettings,
  onAdjustWallet,
}) => {
  const [enabled, setEnabled] = useState<boolean>(settings.loyaltyEnabled !== false);
  const [ptsPer100, setPtsPer100] = useState<string>(
    String(settings.loyaltyPointsPer100 ?? 5),
  );
  const [savingRule, setSavingRule] = useState(false);
  const [ruleNotice, setRuleNotice] = useState('');

  const [selectedCustId, setSelectedCustId] = useState('');
  const [bonusAmount, setBonusAmount] = useState('50');
  const [bonusNote, setBonusNote] = useState('लॉयल्टी बोनस कैशबैक');
  const [crediting, setCrediting] = useState(false);
  const [walletNotice, setWalletNotice] = useState('');

  const stats = useMemo(() => {
    const rate = Math.max(0, Number(settings.loyaltyPointsPer100 ?? 5));
    const totalWallet = customers.reduce(
      (sum, c) => sum + Math.max(0, Number(c.walletBalance) || 0),
      0,
    );
    const totalEarned = orders
      .filter((o) => o.status === 'delivered')
      .reduce((sum, o) => sum + Math.floor((o.grandTotal || 0) / 100) * rate, 0);
    const totalRedeemed = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + Math.max(0, Number(o.loyaltyPointsRedeemed) || 0), 0);
    return {
      totalWallet,
      totalEarned,
      totalRedeemed,
      netPoints: Math.max(0, totalEarned - totalRedeemed),
      walletHolders: customers.filter((c) => Number(c.walletBalance) > 0).length,
    };
  }, [customers, orders, settings.loyaltyPointsPer100]);

  const handleSaveRule = async () => {
    if (!onSaveLoyaltySettings) return;
    const rate = Math.min(50, Math.max(0, Math.round(Number(ptsPer100) || 0)));
    setSavingRule(true);
    setRuleNotice('');
    try {
      await onSaveLoyaltySettings({ loyaltyEnabled: enabled, loyaltyPointsPer100: rate });
      setPtsPer100(String(rate));
      setRuleNotice('लॉयल्टी नियम सभी डिवाइस के लिए क्लाउड पर सेव हो गए!');
      window.setTimeout(() => setRuleNotice(''), 3000);
    } finally {
      setSavingRule(false);
    }
  };

  const handleCreditBonus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAdjustWallet || !selectedCustId) return;
    const cust = customers.find((c) => c.id === selectedCustId);
    const amt = Math.max(0, Number(bonusAmount) || 0);
    if (!cust || amt <= 0) return;

    setCrediting(true);
    setWalletNotice('');
    try {
      const ok = await onAdjustWallet({
        customer: cust,
        type: 'credit',
        amount: amt,
        note: bonusNote.trim() || 'लॉयल्टी बोनस कैशबैक',
      });
      if (ok) {
        setWalletNotice(`${cust.name} के वॉलेट में ${formatINR(amt)} जोड़ दिए गए!`);
        setBonusAmount('50');
        window.setTimeout(() => setWalletNotice(''), 3000);
      }
    } finally {
      setCrediting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
          <Award className="w-4 h-4 text-emerald-800" />
          लॉयल्टी पॉइंट्स और कस्टमर वॉलेट ऑफर
        </h3>
        <p className="text-xs text-stone-500 mt-0.5">
          हर ₹100 की खरीदारी पर मिलने वाले पॉइंट्स तय करें और ग्राहकों को तुरंत वॉलेट कैशबैक ऑफर भेजें।
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
          <p className="text-emerald-900">कुल दिए गए पॉइंट्स</p>
          <p className="text-lg font-bold text-emerald-950 mt-0.5">{stats.totalEarned}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3">
          <p className="text-stone-500">इस्तेमाल हुए पॉइंट्स</p>
          <p className="text-lg font-bold text-stone-900 mt-0.5">{stats.totalRedeemed}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
          <p className="text-amber-900">बचे हुए पॉइंट्स</p>
          <p className="text-lg font-bold text-amber-950 mt-0.5">{stats.netPoints}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3">
          <p className="text-stone-500">कुल वॉलेट बैलेंस ({stats.walletHolders})</p>
          <p className="text-lg font-bold text-stone-900 mt-0.5">
            {formatINR(stats.totalWallet)}
          </p>
        </div>
      </div>

      {/* Loyalty Rule Settings */}
      <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => setEnabled((v) => !v)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                enabled ? 'bg-emerald-700' : 'bg-stone-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  enabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="font-semibold text-stone-900">
              {enabled ? 'लॉयल्टी पॉइंट्स सिस्टम चालू है' : 'लॉयल्टी पॉइंट्स सिस्टम बंद है'}
            </span>
          </label>
          <span className="text-[11px] text-stone-500">1 पॉइंट = ₹1 की छूट (चेकआउट पर)</span>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              हर ₹100 ऑर्डर पर कितने पॉइंट्स मिलें? (0–50)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={ptsPer100}
              onChange={(e) => setPtsPer100(e.target.value)}
              className="w-28 px-3 py-1.5 rounded-lg border border-stone-300 bg-white font-mono font-semibold text-stone-900"
            />
          </div>
          {onSaveLoyaltySettings && (
            <button
              type="button"
              disabled={savingRule}
              onClick={() => void handleSaveRule()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {savingRule ? 'सेव हो रहा है...' : 'क्लाउड पर सेव करें'}
            </button>
          )}
        </div>

        {ruleNotice && (
          <p className="text-emerald-800 font-semibold flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            {ruleNotice}
          </p>
        )}
      </div>

      {/* Quick Wallet Bonus Cashback Form */}
      {onAdjustWallet && (
        <form
          onSubmit={handleCreditBonus}
          className="rounded-xl border border-stone-200 bg-white p-4 space-y-3 text-xs"
        >
          <p className="font-semibold text-stone-900 flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-emerald-800" />
            ग्राहक के वॉलेट में तुरंत बोनस / कैशबैक जोड़ें
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              required
              value={selectedCustId}
              onChange={(e) => setSelectedCustId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900"
            >
              <option value="">ग्राहक चुनें...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone}) · वॉलेट {formatINR(Number(c.walletBalance) || 0)}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              min={1}
              max={50000}
              value={bonusAmount}
              onChange={(e) => setBonusAmount(e.target.value)}
              placeholder="बोनस राशि (₹)"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white font-mono"
            />
            <input
              type="text"
              value={bonusNote}
              onChange={(e) => setBonusNote(e.target.value)}
              placeholder="कारण (उदा: दिवाली कैशबैक)"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {walletNotice ? (
              <span className="text-emerald-800 font-semibold inline-flex items-center gap-1">
                <Gift className="w-3.5 h-3.5" />
                {walletNotice}
              </span>
            ) : (
              <span className="text-[11px] text-stone-500">
                जोड़ने के बाद ग्राहक अगले ऑर्डर पर चेकआउट में इसका तुरंत उपयोग कर सकेगा।
              </span>
            )}
            <button
              type="submit"
              disabled={crediting || !selectedCustId}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {crediting ? 'जोड़ रहे हैं...' : 'कैशबैक जोड़ें'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Landmark,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { DirectBankAccount, DirectBankConfig } from '../types/commerce';
import {
  cleanBankRefInput,
  getActiveBankAccounts,
  isValidBankTransferRef,
  maskBankAccountNumber,
} from '../utils/directBankPayment';
import { buildUpiPayUri, isValidUpiId } from '../utils/upiPayment';
import { formatINR } from '../utils/commerceCore';

interface DirectBankCheckoutBoxProps {
  config: DirectBankConfig;
  storeName: string;
  amount: number;
  lang: 'en' | 'hi';
  selectedAccountId: string;
  onSelectAccountId: (id: string) => void;
  transferRef: string;
  onChangeTransferRef: (val: string) => void;
  paymentConfirmed: boolean;
  onChangePaymentConfirmed: (checked: boolean) => void;
}

export function DirectBankCheckoutBox({
  config,
  storeName,
  amount,
  lang,
  selectedAccountId,
  onSelectAccountId,
  transferRef,
  onChangeTransferRef,
  paymentConfirmed,
  onChangePaymentConfirmed,
}: DirectBankCheckoutBoxProps) {
  const activeAccounts = useMemo(() => getActiveBankAccounts(config), [config]);
  const [copiedKey, setCopiedKey] = useState('');
  const [linkedQrDataUrl, setLinkedQrDataUrl] = useState('');

  const selectedAccount: DirectBankAccount | undefined = useMemo(() => {
    if (activeAccounts.length === 0) return undefined;
    return activeAccounts.find((a) => a.id === selectedAccountId) || activeAccounts[0];
  }, [activeAccounts, selectedAccountId]);

  useEffect(() => {
    if (selectedAccount && selectedAccount.id !== selectedAccountId) {
      onSelectAccountId(selectedAccount.id);
    }
  }, [selectedAccount, selectedAccountId, onSelectAccountId]);

  const linkedUpiUri = useMemo(() => {
    if (!selectedAccount?.linkedUpiId || !isValidUpiId(selectedAccount.linkedUpiId)) {
      return '';
    }
    return buildUpiPayUri({
      upiId: selectedAccount.linkedUpiId,
      payeeName: selectedAccount.accountHolderName || storeName || 'Merchant',
      amount,
      note: `Bank Order ${storeName || ''}`.trim(),
    });
  }, [selectedAccount, storeName, amount]);

  useEffect(() => {
    let alive = true;
    if (!linkedUpiUri) {
      setLinkedQrDataUrl('');
      return;
    }
    QRCode.toDataURL(linkedUpiUri, {
      width: 180,
      margin: 1,
      color: { dark: '#0c0a09', light: '#ffffff' },
    })
      .then((url) => {
        if (alive) setLinkedQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setLinkedQrDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [linkedUpiUri]);

  if (!selectedAccount) return null;

  const refOk = isValidBankTransferRef(transferRef);
  const gateReady = !config.requireReferenceConfirmation || (refOk && paymentConfirmed);

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1700);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  return (
    <div className="mt-2.5 border-2 border-stone-800/20 bg-stone-50/80 rounded-xl p-3.5 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Landmark className="w-4 h-4 text-emerald-900 shrink-0" />
          <p className="font-bold text-stone-900">
            {lang === 'hi'
              ? 'सीधे बैंक खाते में पेमेंट करें (IMPS / NEFT / RTGS)'
              : 'Direct Bank Transfer (IMPS / NEFT / RTGS)'}
          </p>
        </div>
        <span className="font-mono font-bold text-emerald-950 bg-white border border-emerald-200 px-2 py-0.5 rounded-md tabular-nums">
          {formatINR(amount)}
        </span>
      </div>

      {/* Bank Selector if multiple accounts are enabled */}
      {activeAccounts.length > 1 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-stone-600">
            {lang === 'hi' ? 'बैंक खाता चुनें:' : 'Select Bank Account:'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {activeAccounts.map((acc) => {
              const chosen = acc.id === selectedAccount.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onSelectAccountId(acc.id)}
                  className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                    chosen
                      ? 'border-emerald-900 bg-emerald-50/70 text-emerald-950 font-semibold'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <p className="truncate text-[11px] font-bold">{acc.bankName}</p>
                  <p className="font-mono text-[10px] text-stone-500">
                    {maskBankAccountNumber(acc.accountNumber)} · {acc.ifscCode}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Bank Account Details */}
      <div className="bg-white border border-stone-200 rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-100">
          <span className="font-bold text-stone-900 text-xs">{selectedAccount.bankName}</span>
          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
            {selectedAccount.accountType === 'savings'
              ? lang === 'hi'
                ? 'बचत खाता (Savings)'
                : 'Savings Account'
              : lang === 'hi'
                ? 'चालू खाता (Current)'
                : 'Current Account'}
          </span>
        </div>

        {(
          [
            {
              key: 'holder',
              label: lang === 'hi' ? 'खाता धारक का नाम' : 'Account Holder Name',
              value: selectedAccount.accountHolderName,
              mono: false,
            },
            {
              key: 'number',
              label: lang === 'hi' ? 'खाता संख्या (Account No.)' : 'Account Number',
              value: selectedAccount.accountNumber,
              mono: true,
            },
            {
              key: 'ifsc',
              label: 'IFSC Code',
              value: selectedAccount.ifscCode,
              mono: true,
            },
          ] as const
        ).map((row) => (
          <div
            key={row.key}
            className="flex items-center justify-between gap-2 bg-stone-50 border border-stone-200/80 rounded-lg px-2.5 py-1.5"
          >
            <div className="min-w-0">
              <p className="text-[10px] text-stone-500">{row.label}</p>
              <p
                className={`text-xs font-bold text-stone-900 truncate ${
                  row.mono ? 'font-mono tracking-wide' : ''
                }`}
              >
                {row.value}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(row.key, row.value)}
              className="px-2 py-1 rounded border border-stone-300 bg-white hover:bg-stone-100 text-[10px] font-semibold text-stone-800 inline-flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3 h-3" />
              {copiedKey === row.key
                ? lang === 'hi'
                  ? 'कॉपी हुआ'
                  : 'Copied'
                : lang === 'hi'
                  ? 'कॉपी'
                  : 'Copy'}
            </button>
          </div>
        ))}

        {selectedAccount.branchName && (
          <p className="text-[10px] text-stone-500 pt-0.5">
            {lang === 'hi' ? 'ब्रांच:' : 'Branch:'} {selectedAccount.branchName}
          </p>
        )}

        {selectedAccount.note && (
          <p className="text-[11px] text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-md px-2 py-1">
            {selectedAccount.note}
          </p>
        )}

        {/* Optional linked UPI QR straight into this bank account */}
        {linkedUpiUri && (
          <div className="pt-2 border-t border-stone-100 flex flex-col sm:flex-row items-center gap-3">
            {linkedQrDataUrl && (
              <img
                src={linkedQrDataUrl}
                alt="Bank Linked UPI QR"
                className="w-24 h-24 rounded border border-stone-200 p-1 bg-white shrink-0"
              />
            )}
            <div className="flex-1 w-full space-y-1.5">
              <p className="text-[10px] text-stone-500">
                {lang === 'hi'
                  ? 'या सीधे इस बैंक से जुड़े UPI से भुगतान करें:'
                  : 'Or pay instantly via this bank’s linked UPI ID:'}
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono text-[11px] font-bold text-stone-900 bg-stone-100 px-2 py-0.5 rounded">
                  {selectedAccount.linkedUpiId}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy('upi', selectedAccount.linkedUpiId || '')}
                  className="text-[10px] font-semibold text-emerald-900 underline"
                >
                  {copiedKey === 'upi' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <a
                href={linkedUpiUri}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-[11px] font-semibold"
              >
                <Smartphone className="w-3.5 h-3.5" />
                {lang === 'hi'
                  ? `UPI ऐप से ${formatINR(amount)} पे करें`
                  : `Pay ${formatINR(amount)} via UPI App`}
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            </div>
          </div>
        )}
      </div>

      {config.instructions && (
        <p className="text-[11px] text-stone-600 leading-relaxed">{config.instructions}</p>
      )}

      {config.requireReferenceConfirmation && (
        <div className="pt-2 border-t border-stone-200 space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-stone-800 mb-1">
              {lang === 'hi'
                ? 'बैंक ट्रांज़ैक्शन रेफरेंस / UTR नंबर दर्ज करें *'
                : 'Enter Bank Transaction Reference / UTR Number *'}
            </label>
            <input
              type="text"
              maxLength={22}
              value={transferRef}
              onChange={(e) => onChangeTransferRef(cleanBankRefInput(e.target.value))}
              placeholder="e.g. HDFC435612345678 / IMPS Ref"
              className={`w-full px-3 py-2 font-mono text-sm uppercase tracking-wider bg-white border rounded-lg focus:outline-none focus:ring-2 ${
                transferRef.length > 0 && !refOk
                  ? 'border-amber-400 focus:ring-amber-200'
                  : refOk
                    ? 'border-emerald-600 focus:ring-emerald-200'
                    : 'border-stone-300 focus:ring-emerald-900/20'
              }`}
            />
            {transferRef.length > 0 && !refOk && (
              <p className="text-[10px] text-amber-800 mt-0.5">
                {lang === 'hi'
                  ? `कम से कम 6 अक्षर/अंक का UTR या Ref नंबर डालें (${transferRef.length}/6+)`
                  : `Enter 6 to 22 alphanumeric characters (${transferRef.length}/6+)`}
              </p>
            )}
          </div>

          <label className="flex items-start gap-2 cursor-pointer select-none bg-white border border-stone-200 rounded-lg p-2.5">
            <input
              type="checkbox"
              checked={paymentConfirmed}
              onChange={(e) => onChangePaymentConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-[11px] text-stone-800 leading-snug">
              {lang === 'hi'
                ? `मैंने ${selectedAccount.bankName} (${maskBankAccountNumber(selectedAccount.accountNumber)}) में सीधे ${formatINR(amount)} ट्रांसफर कर दिया है और सही UTR / Ref नंबर दर्ज किया है।`
                : `I have transferred ${formatINR(amount)} directly to ${selectedAccount.bankName} (${maskBankAccountNumber(selectedAccount.accountNumber)}) and entered the correct UTR / reference number.`}
            </span>
          </label>
        </div>
      )}

      <div
        className={`flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border ${
          gateReady
            ? 'bg-emerald-100/70 border-emerald-300 text-emerald-950'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        {gateReady ? (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-800" />
        ) : (
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-amber-700" />
        )}
        <span>
          {gateReady
            ? lang === 'hi'
              ? 'बैंक पेमेंट विवरण तैयार — अब आप ऑर्डर सबमिट कर सकते हैं (बैंक वेरिफिकेशन के बाद Paid होगा)।'
              : 'Ready — you can now submit your order (marked Paid after bank verification).'
            : lang === 'hi'
              ? 'ऑर्डर लगाने से पहले बैंक ट्रांसफर करें, UTR / Ref नंबर डालें और पुष्टि चेकबॉक्स टिक करें।'
              : 'Transfer to the bank account, enter the UTR / Ref number, and tick confirmation to unlock Place Order.'}
        </span>
      </div>
    </div>
  );
}

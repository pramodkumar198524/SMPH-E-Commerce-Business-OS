import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Landmark,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ChequeDirection,
  ChequeRecord,
  ChequeStatus,
  PublicStoreSettings,
} from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface ChequeRegisterCardProps {
  cheques: ChequeRecord[];
  settings: PublicStoreSettings;
  isAdmin: boolean;
  onCreateCheque: (payload: {
    chequeNumber: string;
    direction: ChequeDirection;
    partyName: string;
    partyPhone?: string;
    bankName: string;
    amount: number;
    chequeDate: string;
    maturityDate: string;
    note?: string;
  }) => Promise<void>;
  onUpdateChequeStatus: (cheque: ChequeRecord, status: ChequeStatus) => Promise<void>;
  onDeleteCheque: (chequeId: string) => Promise<void>;
}

const STATUS_CLS: Record<ChequeStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  deposited: 'bg-sky-50 text-sky-800 border-sky-200',
  cleared: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  bounced: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const ChequeRegisterCard: React.FC<ChequeRegisterCardProps> = ({
  cheques,
  settings,
  isAdmin,
  onCreateCheque,
  onUpdateChequeStatus,
  onDeleteCheque,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [showForm, setShowForm] = useState(false);
  const [chequeNumber, setChequeNumber] = useState('');
  const [direction, setDirection] = useState<ChequeDirection>('received');
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [bankName, setBankName] = useState('');
  const [amount, setAmount] = useState('');
  const [chequeDate, setChequeDate] = useState(todayStr);
  const [maturityDate, setMaturityDate] = useState(todayStr);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const summary = useMemo(() => {
    const dueSoon = cheques.filter(
      (c) => (c.status === 'pending' || c.status === 'deposited') && c.maturityDate <= todayStr,
    );
    const receivedPending = cheques
      .filter((c) => c.direction === 'received' && c.status !== 'cleared' && c.status !== 'bounced')
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const bounced = cheques.filter((c) => c.status === 'bounced').length;
    return { dueSoonCount: dueSoon.length, receivedPending, bounced };
  }, [cheques, todayStr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const amt = Number(amount);
    if (chequeNumber.trim().length < 3 || !partyName.trim() || !bankName.trim() || !Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Enter cheque number, party, bank, and valid amount.');
      return;
    }
    setSaving(true);
    try {
      await onCreateCheque({
        chequeNumber: chequeNumber.trim(),
        direction,
        partyName: partyName.trim(),
        partyPhone: partyPhone.trim() || undefined,
        bankName: bankName.trim(),
        amount: Number(amt.toFixed(2)),
        chequeDate,
        maturityDate,
        note: note.trim() || undefined,
      });
      setChequeNumber('');
      setPartyName('');
      setPartyPhone('');
      setBankName('');
      setAmount('');
      setNote('');
      setShowForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save cheque.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Post-Dated Cheque (PDC) Register ({cheques.length})
            </h3>
            <p className="text-[11px] text-stone-500 tabular-nums">
              Pending Inward: {formatINR(summary.receivedPending)}
              {summary.dueSoonCount > 0 ? ` · ${summary.dueSoonCount} due today/overdue` : ''}
              {summary.bounced > 0 ? ` · ${summary.bounced} bounced` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Close' : 'Add Cheque'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="p-4 bg-stone-50 border-b border-stone-200 space-y-3 text-xs">
          {errorMsg && (
            <p className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
              {errorMsg}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              value={chequeNumber}
              onChange={(e) => setChequeNumber(e.target.value)}
              placeholder="Cheque No. *"
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
            />
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as ChequeDirection)}
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="received">Received (From Buyer)</option>
              <option value="issued">Issued (To Supplier)</option>
            </select>
            <input
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="Party Name *"
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <input
              value={partyPhone}
              onChange={(e) => setPartyPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <input
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Bank Name *"
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <input
              type="number"
              min={1}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (INR) *"
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
            />
            <div>
              <label className="block text-[10px] text-stone-500 mb-0.5">Cheque Date</label>
              <input
                type="date"
                value={chequeDate}
                onChange={(e) => setChequeDate(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] text-stone-500 mb-0.5">Maturity / Deposit Date</label>
              <input
                type="date"
                value={maturityDate}
                onChange={(e) => setMaturityDate(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note / bill reference"
              className="flex-1 min-w-[200px] px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white font-semibold disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? 'Saving...' : 'Save Cheque'}
            </button>
          </div>
        </form>
      )}

      <div className="divide-y divide-stone-100">
        {cheques.length === 0 ? (
          <p className="p-6 text-center text-xs text-stone-500">
            No post-dated cheques tracked yet. Click Add Cheque to monitor B2B cheque maturity dates.
          </p>
        ) : (
          cheques.map((ch) => {
            const isDue = (ch.status === 'pending' || ch.status === 'deposited') && ch.maturityDate <= todayStr;
            const waText = `Namaste ${ch.partyName}, friendly reminder from ${settings.storeName}: Cheque #${ch.chequeNumber} (${ch.bankName}) for ${formatINR(ch.amount)} has maturity date ${ch.maturityDate} (Status: ${ch.status}).`;
            return (
              <div key={ch.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-stone-900">#{ch.chequeNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${STATUS_CLS[ch.status]}`}>
                      {ch.status}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-semibold uppercase">
                      {ch.direction}
                    </span>
                    {isDue && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3" /> Due
                      </span>
                    )}
                  </div>
                  <p className="text-stone-700 truncate">
                    {ch.partyName} · {ch.bankName} · Matures {ch.maturityDate}
                    {ch.note ? ` · ${ch.note}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="font-mono font-bold text-stone-900">{formatINR(ch.amount)}</span>
                  <select
                    value={ch.status}
                    onChange={(e) => onUpdateChequeStatus(ch, e.target.value as ChequeStatus)}
                    className="px-2 py-1 border border-stone-300 rounded-lg bg-white text-[11px]"
                  >
                    <option value="pending">Pending</option>
                    <option value="deposited">Deposited</option>
                    <option value="cleared">Cleared</option>
                    <option value="bounced">Bounced</option>
                  </select>
                  {ch.partyPhone && (
                    <a
                      href={buildWhatsAppLink(ch.partyPhone, waText)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-[11px] font-semibold whitespace-nowrap"
                    >
                      <MessageCircle className="w-3 h-3" /> Remind
                    </a>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteCheque(ch.id)}
                      aria-label={`Delete cheque ${ch.chequeNumber}`}
                      className="p-1 text-stone-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

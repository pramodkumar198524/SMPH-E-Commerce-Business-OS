import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { Order, WarrantyRecord } from '../types/commerce';

interface WarrantyLookupModalProps {
  open: boolean;
  onClose: () => void;
  warrantyRecords: WarrantyRecord[];
  orders: Order[];
  signedInUid?: string | null;
  onRequestClaim?: (record: WarrantyRecord, claimNote: string) => Promise<boolean>;
}

const STATUS_BADGE: Record<WarrantyRecord['status'], { label: string; cls: string }> = {
  active: { label: 'Covered (Active)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  claim_open: { label: 'Claim Open', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  repaired: { label: 'Repaired', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  replaced: { label: 'Replaced', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  expired: { label: 'Expired', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export function WarrantyLookupModal({
  open,
  onClose,
  warrantyRecords,
  orders,
  signedInUid,
  onRequestClaim,
}: WarrantyLookupModalProps) {
  const [query, setQuery] = useState('');
  const [claimRecordId, setClaimRecordId] = useState<string | null>(null);
  const [claimNote, setClaimNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  const today = new Date().toISOString().slice(0, 10);

  const matchedRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return warrantyRecords.slice(0, 6);
    return warrantyRecords.filter(
      (r) =>
        r.serialNumber.toLowerCase().includes(q) ||
        (r.orderNumber || '').toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q),
    );
  }, [warrantyRecords, query]);

  const matchedOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.length < 3) return [];
    return orders
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.items.some((it) => it.name.toLowerCase().includes(q)),
      )
      .slice(0, 4);
  }, [orders, query]);

  if (!open) return null;

  const handleSubmitClaim = async (record: WarrantyRecord) => {
    if (!onRequestClaim || !claimNote.trim()) return;
    setSubmitting(true);
    const ok = await onRequestClaim(record, claimNote.trim());
    setSubmitting(false);
    if (ok) {
      setClaimRecordId(null);
      setClaimNote('');
      setNotice(`Warranty claim opened for ${record.serialNumber}. Our team will contact you soon.`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-950 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold">Warranty &amp; Serial / IMEI Lookup</h2>
              <p className="text-[11px] text-zinc-400">
                Check coverage expiry or submit a repair / replacement claim
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setNotice('');
              }}
              placeholder="Enter Serial / IMEI, Order #, or Product Name..."
              className="w-full rounded-xl border border-zinc-300 py-2.5 pr-3 pl-9 text-xs"
            />
          </div>

          {notice && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {notice}
            </div>
          )}

          {matchedRecords.length > 0 ? (
            <div className="space-y-2.5">
              {matchedRecords.map((rec) => {
                const isExpired = rec.expiryDate < today && rec.status === 'active';
                const effectiveStatus: WarrantyRecord['status'] = isExpired ? 'expired' : rec.status;
                const badge = STATUS_BADGE[effectiveStatus];
                const canClaim =
                  Boolean(onRequestClaim) &&
                  Boolean(signedInUid) &&
                  rec.ownerUid === signedInUid &&
                  effectiveStatus === 'active';

                return (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-zinc-900">{rec.productName}</p>
                        <p className="font-mono text-[11px] text-zinc-600">
                          Serial / IMEI: <strong>{rec.serialNumber}</strong>
                          {rec.orderNumber ? ` · Order ${rec.orderNumber}` : ''}
                        </p>
                      </div>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-500 tabular-nums">
                      <span>Purchased: {rec.purchaseDate}</span>
                      <span>
                        Valid Until:{' '}
                        <strong className={isExpired ? 'text-rose-600' : 'text-emerald-700'}>
                          {rec.expiryDate}
                        </strong>
                      </span>
                    </div>

                    {rec.claimNote && (
                      <p className="mt-1.5 rounded-md bg-white px-2 py-1 text-[11px] text-zinc-600 border border-zinc-100">
                        Claim Note: {rec.claimNote}
                      </p>
                    )}

                    {canClaim && claimRecordId !== rec.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setClaimRecordId(rec.id);
                          setClaimNote('');
                        }}
                        className="mt-2.5 inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Raise Warranty Claim
                      </button>
                    )}

                    {claimRecordId === rec.id && (
                      <div className="mt-2.5 space-y-2 border-t border-zinc-200 pt-2">
                        <textarea
                          rows={2}
                          maxLength={360}
                          value={claimNote}
                          onChange={(e) => setClaimNote(e.target.value)}
                          placeholder="Describe the issue (e.g. battery draining, display flicker)..."
                          className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setClaimRecordId(null)}
                            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={submitting || !claimNote.trim()}
                            onClick={() => void handleSubmitClaim(rec)}
                            className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {submitting ? 'Submitting...' : 'Submit Claim'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-500">
              {signedInUid
                ? 'No matching serial / IMEI warranty records found in your account.'
                : 'Sign in with your buyer account to view registered warranty records and raise claims.'}
            </div>
          )}

          {matchedOrders.length > 0 && (
            <div className="space-y-1.5 border-t border-zinc-100 pt-3">
              <p className="text-[11px] font-semibold text-zinc-500">Matching Orders (Invoice Coverage)</p>
              {matchedOrders.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-zinc-800">{o.orderNumber}</p>
                    <p className="text-[11px] text-zinc-500">
                      {o.items.map((i) => i.name).slice(0, 2).join(', ')}
                    </p>
                  </div>
                  <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

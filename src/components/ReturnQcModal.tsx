import React, { useState } from 'react';
import { ClipboardCheck, X } from 'lucide-react';
import { Order } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface ReturnQcModalProps {
  order: Order | null;
  inspectorName: string;
  onClose: () => void;
  onConfirm: (payload: {
    order: Order;
    decision: 'restock' | 'damaged_writeoff' | 'rejected';
    checks: string[];
    note: string;
    inspectorName: string;
    refundAmount: number;
  }) => Promise<void>;
}

const QC_ITEMS = [
  'Outer packaging intact',
  'Original seal / tags present',
  'No physical damage or leakage',
  'All items & accessories verified',
  'Serial / batch number matched',
];

export const ReturnQcModal: React.FC<ReturnQcModalProps> = ({
  order,
  inspectorName,
  onClose,
  onConfirm,
}) => {
  const [checks, setChecks] = useState<string[]>([QC_ITEMS[0], QC_ITEMS[3]]);
  const [decision, setDecision] = useState<'restock' | 'damaged_writeoff' | 'rejected'>('restock');
  const [refundAmount, setRefundAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  if (!order) return null;

  const toggle = (item: string) => {
    setChecks((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedRefund =
      decision === 'rejected'
        ? 0
        : refundAmount.trim() !== ''
          ? Math.max(0, Number(refundAmount) || 0)
          : order.grandTotal;
    setSaving(true);
    try {
      await onConfirm({
        order,
        decision,
        checks,
        note: note.trim(),
        inspectorName: inspectorName || 'Admin',
        refundAmount: resolvedRefund,
      });
      setNote('');
      setRefundAmount('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-900 text-white">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">Return QC Inspection Checklist</h3>
              <p className="text-[11px] text-stone-300">
                {order.orderNumber} · {order.customerName} ({formatINR(order.grandTotal)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="space-y-2">
            <p className="font-semibold text-stone-700">Inspection Checks</p>
            {QC_ITEMS.map((item) => (
              <label
                key={item}
                className="flex items-center gap-2.5 p-2 rounded-lg border border-stone-200 bg-stone-50 cursor-pointer hover:bg-stone-100"
              >
                <input
                  type="checkbox"
                  checked={checks.includes(item)}
                  onChange={() => toggle(item)}
                  className="accent-emerald-800"
                />
                <span className="text-stone-800">{item}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">QC Decision</label>
              <select
                value={decision}
                onChange={(e) =>
                  setDecision(e.target.value as 'restock' | 'damaged_writeoff' | 'rejected')
                }
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="restock">Approve & Restock</option>
                <option value="damaged_writeoff">Damaged (No Restock)</option>
                <option value="rejected">Reject Return</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Refund Amount (₹)
              </label>
              <input
                type="number"
                min="0"
                max={order.grandTotal}
                disabled={decision === 'rejected'}
                value={decision === 'rejected' ? '0' : refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder={String(order.grandTotal)}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg tabular-nums disabled:bg-stone-100"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">
              Inspector Note (Optional)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Minor box dent, product unused and sealed"
              className="w-full px-2.5 py-2 border border-stone-300 rounded-lg"
            />
          </div>

          <div className="pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? 'Processing...' : 'Complete QC & Update Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { CheckCircle2, PackageCheck, X } from 'lucide-react';

interface BulkInquiryModalProps {
  open: boolean;
  user: User | null;
  storeName: string;
  onClose: () => void;
  onSignIn: () => void;
  onSubmit: (payload: {
    customerName: string;
    customerPhone: string;
    companyName?: string;
    occasion: string;
    itemSummary: string;
    estimatedBudget: number;
    neededByDate: string;
    city?: string;
    note?: string;
  }) => Promise<boolean>;
}

const OCCASIONS = [
  'Diwali / Festival Hamper',
  'Wedding / Event Bulk',
  'Corporate Gifting',
  'Monthly Wholesale Stock',
  'Catering / Restaurant',
  'Other Bulk Order',
];

export const BulkInquiryModal: React.FC<BulkInquiryModalProps> = ({
  open,
  user,
  storeName,
  onClose,
  onSignIn,
  onSubmit,
}) => {
  const defaultDate = () => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().slice(0, 10);
  };

  const [customerName, setCustomerName] = useState(() => user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [occasion, setOccasion] = useState(OCCASIONS[0]);
  const [itemSummary, setItemSummary] = useState('');
  const [estimatedBudget, setEstimatedBudget] = useState('');
  const [neededByDate, setNeededByDate] = useState(defaultDate);
  const [city, setCity] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!user) {
      onSignIn();
      return;
    }
    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (customerName.trim().length < 2) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (cleanPhone.length < 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (itemSummary.trim().length < 5) {
      setErrorMsg('Please describe the items and approximate quantities.');
      return;
    }
    const budget = Math.max(0, Number(estimatedBudget) || 0);
    if (budget <= 0) {
      setErrorMsg('Please enter an estimated budget.');
      return;
    }

    setSubmitting(true);
    try {
      const ok = await onSubmit({
        customerName: customerName.trim(),
        customerPhone: cleanPhone.slice(-10),
        companyName: companyName.trim() || undefined,
        occasion,
        itemSummary: itemSummary.trim(),
        estimatedBudget: budget,
        neededByDate,
        city: city.trim() || undefined,
        note: note.trim() || undefined,
      });
      if (ok) {
        setSubmitted(true);
        setItemSummary('');
        setEstimatedBudget('');
        setNote('');
      } else {
        setErrorMsg('Could not submit inquiry right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setSubmitted(false);
    setErrorMsg('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-emerald-950 text-white">
          <div className="flex items-center gap-2.5">
            <PackageCheck className="w-5 h-5 text-emerald-300" />
            <div>
              <h2 className="text-sm font-bold">Bulk & Festival Order Inquiry</h2>
              <p className="text-[11px] text-emerald-200">
                Get a custom wholesale quotation from {storeName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          {submitted ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-stone-900">Inquiry Received!</h3>
              <p className="text-xs text-stone-600 max-w-sm mx-auto">
                Our wholesale team will review your requirements and share a formal GST
                quotation on WhatsApp or call shortly.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800"
              >
                Back to Store
              </button>
            </div>
          ) : !user ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm font-semibold text-stone-800">
                Sign in to submit a bulk or festival order inquiry
              </p>
              <p className="text-xs text-stone-500">
                Signing in lets us link your quotation and send timely updates.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-5 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                Sign in with Google
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Mobile / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Company / Family (Optional)
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Firm or organization"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Occasion *</label>
                  <select
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
                  >
                    {OCCASIONS.map((occ) => (
                      <option key={occ} value={occ}>
                        {occ}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Items & Approx. Quantities *
                </label>
                <textarea
                  rows={3}
                  required
                  value={itemSummary}
                  onChange={(e) => setItemSummary(e.target.value)}
                  placeholder="e.g., 50x Copper Bottles, 100x Festive Dry Fruit Boxes, custom ribbon packaging"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Est. Budget (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={estimatedBudget}
                    onChange={(e) => setEstimatedBudget(e.target.value)}
                    placeholder="25000"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Needed By *
                  </label>
                  <input
                    type="date"
                    required
                    value={neededByDate}
                    onChange={(e) => setNeededByDate(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Delivery city"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Additional Note (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="GST billing required, gift wrapping, staggered delivery, etc."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Bulk Inquiry'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Building2, Check, Plus, Trash2, X } from 'lucide-react';

export interface SavedGstBranch {
  id: string;
  label: string;
  companyName: string;
  gstin: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

interface CustomerBranchesCardProps {
  userKey: string;
  onUseBranchInCheckout?: (branch: SavedGstBranch) => void;
}

const STORAGE_PREFIX = 'vb_buyer_branches_v1_';

export function CustomerBranchesCard({
  userKey,
  onUseBranchInCheckout,
}: CustomerBranchesCardProps) {
  const storageKey = `${STORAGE_PREFIX}${userKey}`;
  const [branches, setBranches] = useState<SavedGstBranch[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [showForm, setShowForm] = useState(false);
  const [label, setLabel] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [error, setError] = useState('');
  const [appliedId, setAppliedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(branches));
    } catch {
      // ignore storage errors
    }
  }, [storageKey, branches]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGstin = gstin.trim().toUpperCase();
    if (!label.trim() || !companyName.trim() || !address.trim()) {
      setError('Enter branch label, company name, and billing address.');
      return;
    }
    if (cleanGstin && !/^[0-9A-Z]{15}$/.test(cleanGstin)) {
      setError('GSTIN should be 15 alphanumeric characters (or leave blank).');
      return;
    }
    setError('');
    const next: SavedGstBranch = {
      id: `br_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: label.trim().slice(0, 40),
      companyName: companyName.trim().slice(0, 80),
      gstin: cleanGstin,
      address: address.trim().slice(0, 180),
      city: city.trim().slice(0, 60),
      state: state.trim().slice(0, 60),
      pincode: pincode.trim().replace(/\D/g, '').slice(0, 6),
    };
    setBranches((prev) => [next, ...prev]);
    setLabel('');
    setCompanyName('');
    setGstin('');
    setAddress('');
    setCity('');
    setState('');
    setPincode('');
    setShowForm(false);
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Multi-Branch GSTIN &amp; Address Book
            </h3>
            <p className="text-xs text-zinc-500">
              Save multiple billing GSTINs, godowns, and branches for 1-tap checkout fill
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? 'Cancel' : 'Add Branch'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="mt-3 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Branch Label (e.g. Jaipur HQ) *"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Company / Firm Name *"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <input
            value={gstin}
            onChange={(e) => setGstin(e.target.value.toUpperCase())}
            maxLength={15}
            placeholder="15-character GSTIN (optional)"
            className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono"
          />
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Full billing / godown street address *"
            className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
            <input
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder="State"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
            <input
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Pincode"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 tabular-nums"
            />
          </div>
          {error && <p className="font-medium text-rose-600">{error}</p>}
          <div className="flex justify-end">
            <button
              type="submit"
              className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
            >
              Save Branch
            </button>
          </div>
        </form>
      )}

      {branches.length === 0 ? (
        <p className="py-5 text-center text-xs text-zinc-500">
          No saved B2B branches yet. Add a branch to auto-fill billing GSTIN &amp; address at checkout.
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {branches.map((br) => (
            <div
              key={br.id}
              className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-zinc-900">{br.label}</p>
                    <p className="text-[11px] font-medium text-zinc-700">{br.companyName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBranches((prev) => prev.filter((x) => x.id !== br.id))}
                    className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete branch"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {br.gstin && (
                  <p className="mt-1 font-mono text-[11px] font-semibold text-emerald-800">
                    GSTIN: {br.gstin}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-zinc-500">
                  {br.address}
                  {br.city ? `, ${br.city}` : ''}
                  {br.state ? `, ${br.state}` : ''}
                  {br.pincode ? ` - ${br.pincode}` : ''}
                </p>
              </div>
              {onUseBranchInCheckout && (
                <button
                  type="button"
                  onClick={() => {
                    onUseBranchInCheckout(br);
                    setAppliedId(br.id);
                    window.setTimeout(() => setAppliedId(null), 2000);
                  }}
                  className="mt-2.5 inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800"
                >
                  {appliedId === br.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Applied to Checkout
                    </>
                  ) : (
                    'Use in Checkout'
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

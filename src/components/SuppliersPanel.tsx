import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  DebitNote,
  DebitNoteReason,
  DebitNoteStatus,
  ExpenseEntry,
  Order,
  Product,
  PublicStoreSettings,
  PurchaseOrder,
  StockInGrn,
  StockInGrnItem,
  Supplier,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  downloadPurchaseOrderPdf,
  exportSuppliersExcel,
  formatINR,
} from '../utils/commerceHelpers';
import { DebitNotesAndCaPanel } from './DebitNotesPanel';
import { SupplierRateCompareCard } from './SupplierRateCompareCard';

interface SuppliersPanelProps {
  suppliers: Supplier[];
  expenses: ExpenseEntry[];
  products?: Product[];
  orders?: Order[];
  grns?: StockInGrn[];
  purchaseOrders?: PurchaseOrder[];
  debitNotes?: DebitNote[];
  settings: PublicStoreSettings;
  onSaveSupplier: (payload: {
    id?: string;
    name: string;
    contactName: string;
    phone: string;
    gstin: string;
    city: string;
    category: string;
    openingBalance: number;
    notes: string;
  }) => Promise<boolean>;
  onRecordPayment: (supplier: Supplier, amount: number) => Promise<boolean>;
  onDeleteSupplier: (supplierId: string) => Promise<void>;
  onCreateDebitNote?: (payload: {
    supplierId?: string;
    supplierName: string;
    supplierGstin?: string;
    billNumber?: string;
    dateStr: string;
    reason: DebitNoteReason;
    items: StockInGrnItem[];
    taxableAmount: number;
    gstAmount: number;
    totalAmount: number;
    deductStock: boolean;
    note?: string;
  }) => Promise<void>;
  onUpdateDebitNoteStatus?: (note: DebitNote, status: DebitNoteStatus) => Promise<void>;
}

export function SuppliersPanel({
  suppliers,
  expenses,
  products = [],
  orders = [],
  grns = [],
  purchaseOrders = [],
  debitNotes = [],
  settings,
  onSaveSupplier,
  onRecordPayment,
  onDeleteSupplier,
  onCreateDebitNote,
  onUpdateDebitNoteStatus,
}: SuppliersPanelProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [payingId, setPayingId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Purchase Order (PO) Builder state
  const [poSupplier, setPoSupplier] = useState<Supplier | null>(null);
  const [poExpectedDate, setPoExpectedDate] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [poItems, setPoItems] = useState<
    { name: string; sku: string; qty: number; unit: string; rate: number }[]
  >([]);
  const [poPickProdId, setPoPickProdId] = useState('');

  const openPoBuilder = (s: Supplier) => {
    setPoSupplier(s);
    setPoExpectedDate('');
    setPoNotes('');
    const lowStock = products.filter((p) => p.stock <= 10).slice(0, 5);
    setPoItems(
      lowStock.length > 0
        ? lowStock.map((p) => ({
            name: p.name,
            sku: p.sku,
            qty: Math.max(10, 20 - p.stock),
            unit: p.unit || 'pcs',
            rate: Math.round(p.price * 0.7),
          }))
        : [{ name: '', sku: '', qty: 10, unit: 'pcs', rate: 0 }],
    );
  };

  const enrichedSuppliers = useMemo(() => {
    return suppliers
      .map((s) => {
        const key = s.name.trim().toLowerCase();
        const linkedBills = expenses.filter(
          (e) =>
            e.category === 'purchase_bill' &&
            (e.vendorName || '').trim().toLowerCase() === key,
        );
        const purchaseBillsTotal = linkedBills.reduce((sum, e) => sum + e.amount, 0);
        const payableBalance = Number(
          ((s.openingBalance || 0) + purchaseBillsTotal - (s.totalPaid || 0)).toFixed(2),
        );
        return {
          supplier: s,
          billsCount: linkedBills.length,
          purchaseBillsTotal,
          payableBalance,
        };
      })
      .sort((a, b) => b.payableBalance - a.payableBalance);
  }, [suppliers, expenses]);

  const totals = useMemo(
    () =>
      enrichedSuppliers.reduce(
        (acc, row) => ({
          bills: acc.bills + row.purchaseBillsTotal,
          paid: acc.paid + (row.supplier.totalPaid || 0),
          payable: acc.payable + Math.max(0, row.payableBalance),
        }),
        { bills: 0, paid: 0, payable: 0 },
      ),
    [enrichedSuppliers],
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setContactName('');
    setPhone('');
    setGstin('');
    setCity('');
    setCategory('');
    setOpeningBalance('');
    setNotes('');
    setFormError('');
  };

  const handleEdit = (s: Supplier) => {
    setEditingId(s.id);
    setName(s.name);
    setContactName(s.contactName || '');
    setPhone(s.phone);
    setGstin(s.gstin || '');
    setCity(s.city || '');
    setCategory(s.category || '');
    setOpeningBalance(String(s.openingBalance || 0));
    setNotes(s.notes || '');
    setFormError('');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (name.trim().length < 2) {
      setFormError('Enter a valid supplier / vendor name.');
      return;
    }
    if (phone.trim().length < 6) {
      setFormError('Enter a valid supplier phone number.');
      return;
    }
    const opBal = Number(openingBalance || 0);
    if (!Number.isFinite(opBal) || opBal < 0) {
      setFormError('Opening balance must be 0 or greater.');
      return;
    }
    setSaving(true);
    try {
      const ok = await onSaveSupplier({
        id: editingId || undefined,
        name: name.trim(),
        contactName: contactName.trim(),
        phone: phone.trim(),
        gstin: gstin.trim().toUpperCase(),
        city: city.trim(),
        category: category.trim(),
        openingBalance: Number(opBal.toFixed(2)),
        notes: notes.trim(),
      });
      if (ok) {
        resetForm();
        setShowForm(false);
      } else {
        setFormError('Could not save supplier record.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePaymentSubmit = async (supplier: Supplier) => {
    const amt = Number(paymentAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setSaving(true);
    try {
      const ok = await onRecordPayment(supplier, Number(amt.toFixed(2)));
      if (ok) {
        setPayingId(null);
        setPaymentAmount('');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportSuppliersExcel(
      enrichedSuppliers.map((r) => ({
        name: r.supplier.name,
        contactName: r.supplier.contactName || '',
        phone: r.supplier.phone,
        gstin: r.supplier.gstin || '',
        city: r.supplier.city || '',
        category: r.supplier.category || '',
        openingBalance: r.supplier.openingBalance || 0,
        purchaseBillsTotal: r.purchaseBillsTotal,
        totalPaid: r.supplier.totalPaid || 0,
        payableBalance: r.payableBalance,
      })),
      settings,
    );
  };

  return (
    <div className="space-y-0">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-stone-100 border-b border-stone-200 tabular-nums">
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Total Suppliers</p>
          <p className="text-lg font-bold text-stone-900 mt-0.5">{suppliers.length}</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Linked Purchase Bills</p>
          <p className="text-lg font-bold text-amber-800 mt-0.5">{formatINR(totals.bills)}</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Total Paid to Vendors</p>
          <p className="text-lg font-bold text-emerald-900 mt-0.5">{formatINR(totals.paid)}</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Net Payable Due</p>
          <p className={`text-lg font-bold mt-0.5 ${totals.payable > 0 ? 'text-rose-700' : 'text-emerald-900'}`}>
            {formatINR(totals.payable)}
          </p>
        </div>
      </div>

      {/* Action toolbar */}
      <div className="px-4 py-2.5 bg-stone-50/60 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="text-stone-500">
          Payable = Opening Balance + Purchase Bills (matching vendor name) − Total Paid.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 bg-white text-stone-800 font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                setShowForm(false);
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {showForm ? 'Close' : 'Add Supplier'}
          </button>
        </div>
      </div>

      {/* Add / Edit Supplier Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="p-4 bg-stone-50 border-b border-stone-200 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-stone-500 mb-1">Supplier / Firm Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Agrawal Traders"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Contact Person</label>
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Rajesh Ji"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Phone *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">GSTIN</label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27ABCDE1234F1Z5"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-2">
              <label className="block text-stone-500 mb-1">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Jaipur"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-stone-500 mb-1">Supply Category</label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="FMCG / Brassware"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-stone-500 mb-1">Opening Balance (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                placeholder="0"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-stone-500 mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Payment terms, bank/UPI details..."
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? 'Saving...' : editingId ? 'Update' : 'Save Supplier'}
              </button>
            </div>
          </div>

          {formError && (
            <p className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
              {formError}
            </p>
          )}
        </form>
      )}

      {/* Table */}
      {enrichedSuppliers.length === 0 ? (
        <p className="p-6 text-center text-xs text-stone-400">
          No suppliers added yet. Click &ldquo;Add Supplier&rdquo; to track vendor contacts, GSTIN, purchase bills, and payments.
        </p>
      ) : (
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left sticky top-0">
                <th className="py-2 px-4 font-medium">Supplier / Vendor</th>
                <th className="py-2 px-3 font-medium">Contact</th>
                <th className="py-2 px-3 font-medium text-right">Opening</th>
                <th className="py-2 px-3 font-medium text-right">Bills</th>
                <th className="py-2 px-3 font-medium text-right">Paid</th>
                <th className="py-2 px-3 font-medium text-right">Payable</th>
                <th className="py-2 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {enrichedSuppliers.map(({ supplier, billsCount, purchaseBillsTotal, payableBalance }) => (
                <tr key={supplier.id}>
                  <td className="py-2.5 px-4">
                    <p className="font-semibold text-stone-900">{supplier.name}</p>
                    <p className="text-[11px] text-stone-500">
                      {[supplier.category, supplier.city, supplier.gstin].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </td>
                  <td className="py-2.5 px-3 text-stone-600 whitespace-nowrap">
                    <p>{supplier.contactName || '—'}</p>
                    <a
                      href={`tel:${supplier.phone}`}
                      className="inline-flex items-center gap-1 text-[11px] text-emerald-800 hover:underline font-mono"
                    >
                      <Phone className="w-3 h-3" />
                      {supplier.phone}
                    </a>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-stone-600 whitespace-nowrap">
                    {formatINR(supplier.openingBalance || 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-800 whitespace-nowrap">
                    {formatINR(purchaseBillsTotal)}
                    {billsCount > 0 && (
                      <span className="block text-[10px] text-stone-400">{billsCount} bills</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-900 whitespace-nowrap">
                    {formatINR(supplier.totalPaid || 0)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap ${
                      payableBalance > 0 ? 'text-rose-700' : 'text-emerald-800'
                    }`}
                  >
                    {payableBalance > 0 ? (
                      formatINR(payableBalance)
                    ) : payableBalance < 0 ? (
                      `Adv ${formatINR(Math.abs(payableBalance))}`
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Clear
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    {payingId === supplier.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          step="0.01"
                          value={paymentAmount}
                          onChange={(e) => setPaymentAmount(e.target.value)}
                          placeholder="₹ amt"
                          className="w-20 px-2 py-1 border border-stone-300 rounded font-mono text-xs bg-white"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handlePaymentSubmit(supplier)}
                          className="px-2 py-1 bg-emerald-900 text-white font-semibold rounded hover:bg-emerald-950 whitespace-nowrap"
                        >
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPayingId(null);
                            setPaymentAmount('');
                          }}
                          className="text-stone-500 hover:underline"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : confirmDeleteId === supplier.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteSupplier(supplier.id);
                            setConfirmDeleteId(null);
                          }}
                          className="text-rose-700 font-semibold hover:underline"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-stone-500 hover:underline"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openPoBuilder(supplier)}
                          title="Create Purchase Order PDF & send on WhatsApp"
                          className="inline-flex items-center gap-1 px-2 py-1 border border-stone-200 bg-white text-stone-800 font-semibold rounded hover:bg-stone-50 whitespace-nowrap"
                        >
                          <FileText className="w-3 h-3 text-emerald-800" />
                          PO
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPayingId(supplier.id);
                            setPaymentAmount(
                              payableBalance > 0 ? String(Math.round(payableBalance * 100) / 100) : '',
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-emerald-200 bg-emerald-50 text-emerald-900 font-semibold rounded hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <Wallet className="w-3 h-3" />
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(supplier)}
                          aria-label={`Edit supplier ${supplier.name}`}
                          className="p-1 text-stone-400 hover:text-stone-900"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(supplier.id)}
                          aria-label={`Delete supplier ${supplier.name}`}
                          className="p-1 text-stone-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Purchase Order (PO) PDF & WhatsApp Builder */}
      {poSupplier && (() => {
        const cleanItems = poItems.filter((it) => it.name.trim() && it.qty > 0);
        const poTotal = cleanItems.reduce((s, it) => s + it.qty * it.rate, 0);
        const poNum = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${poSupplier.id.slice(-3).toUpperCase()}`;
        const waText = [
          `Namaste ${poSupplier.contactName || poSupplier.name},`,
          `Purchase Order *${poNum}* from *${settings.storeName}*:`,
          '',
          ...cleanItems.map(
            (it, idx) =>
              `${idx + 1}. ${it.name} — Qty: ${it.qty} ${it.unit}${it.rate > 0 ? ` @ Rs.${it.rate}` : ''}`,
          ),
          '',
          poTotal > 0 ? `Est. Total: Rs.${poTotal.toFixed(2)}` : '',
          poExpectedDate ? `Expected Delivery: ${poExpectedDate}` : '',
          poNotes.trim() ? `Note: ${poNotes.trim()}` : '',
          'Please confirm availability & dispatch timeline.',
        ]
          .filter((l) => l !== '')
          .join('\n');

        return (
          <div className="p-4 border-t border-emerald-200 bg-emerald-50/40 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-stone-900">
                  Purchase Order Builder — {poSupplier.name} ({poNum})
                </h4>
                <p className="text-[11px] text-stone-500">
                  Pre-filled with low-stock items when available. Download PDF and share via WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPoSupplier(null)}
                aria-label="Close PO builder"
                className="p-1 text-stone-500 hover:text-stone-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {products.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={poPickProdId}
                  onChange={(e) => setPoPickProdId(e.target.value)}
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">Add product from catalog...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stock: {p.stock} · {formatINR(p.price)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const p = products.find((x) => x.id === poPickProdId);
                    if (!p) return;
                    setPoItems((prev) => [
                      ...prev,
                      {
                        name: p.name,
                        sku: p.sku,
                        qty: 10,
                        unit: p.unit || 'pcs',
                        rate: Math.round(p.price * 0.7),
                      },
                    ]);
                    setPoPickProdId('');
                  }}
                  className="px-3 py-1.5 bg-white border border-stone-300 font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
                >
                  + Add Product
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPoItems((prev) => [
                      ...prev,
                      { name: '', sku: '', qty: 10, unit: 'pcs', rate: 0 },
                    ])
                  }
                  className="px-2.5 py-1.5 text-emerald-900 font-semibold hover:underline whitespace-nowrap"
                >
                  + Blank Line
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {poItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    value={it.name}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)),
                      )
                    }
                    placeholder="Item name"
                    className="col-span-5 px-2 py-1 border border-stone-300 rounded bg-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={it.qty}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, qty: Math.max(1, Number(e.target.value) || 1) } : row,
                        ),
                      )
                    }
                    placeholder="Qty"
                    className="col-span-2 px-2 py-1 border border-stone-300 rounded bg-white font-mono"
                  />
                  <input
                    value={it.unit}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row)),
                      )
                    }
                    placeholder="Unit"
                    className="col-span-2 px-2 py-1 border border-stone-300 rounded bg-white"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={it.rate}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, rate: Math.max(0, Number(e.target.value) || 0) } : row,
                        ),
                      )
                    }
                    placeholder="Rate ₹"
                    className="col-span-2 px-2 py-1 border border-stone-300 rounded bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setPoItems((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove PO row ${idx + 1}`}
                    className="col-span-1 flex justify-center text-stone-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-1">
              <input
                type="date"
                value={poExpectedDate}
                onChange={(e) => setPoExpectedDate(e.target.value)}
                aria-label="Expected delivery date"
                className="sm:col-span-3 px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white font-mono"
              />
              <input
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="Instructions (e.g. send GST invoice, dispatch via transport)"
                className="sm:col-span-5 px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
              />
              <div className="sm:col-span-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={cleanItems.length === 0}
                  onClick={() =>
                    downloadPurchaseOrderPdf({
                      settings,
                      poNumber: poNum,
                      supplierName: poSupplier.name,
                      supplierPhone: poSupplier.phone,
                      supplierGstin: poSupplier.gstin,
                      supplierCity: poSupplier.city,
                      expectedDate: poExpectedDate || undefined,
                      notes: poNotes,
                      items: cleanItems,
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-stone-900 text-white font-semibold rounded-lg hover:bg-stone-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  PO PDF ({formatINR(poTotal)})
                </button>
                <a
                  href={buildWhatsAppLink(poSupplier.phone, waText)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp PO
                </a>
              </div>
            </div>
          </div>
        );
      })()}

      {onCreateDebitNote && onUpdateDebitNoteStatus && (
        <DebitNotesAndCaPanel
          suppliers={suppliers}
          products={products}
          orders={orders}
          expenses={expenses}
          grns={grns}
          debitNotes={debitNotes}
          settings={settings}
          onCreateDebitNote={onCreateDebitNote}
          onUpdateDebitNoteStatus={onUpdateDebitNoteStatus}
        />
      )}

      <SupplierRateCompareCard grns={grns} purchaseOrders={purchaseOrders} />
    </div>
  );
}

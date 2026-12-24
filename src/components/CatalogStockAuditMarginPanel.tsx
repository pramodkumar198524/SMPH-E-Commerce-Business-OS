import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  TrendingDown,
  Warehouse,
} from 'lucide-react';
import {
  Order,
  Product,
  PublicStoreSettings,
  StockAdjustment,
  StockAdjustmentReason,
  StockLocation,
  StockTransfer,
} from '../types/commerce';
import { GodownTransferPanel } from './GodownTransferPanel';
import {
  downloadMarginAgingPdf,
  exportMarginAgingExcel,
  exportStockAuditExcel,
  formatINR,
  MarginAgingRow,
  parseOrderDate,
} from '../utils/commerceHelpers';

interface CatalogStockAuditMarginPanelProps {
  products: Product[];
  orders: Order[];
  adjustments: StockAdjustment[];
  stockTransfers?: StockTransfer[];
  settings: PublicStoreSettings;
  onCreateStockAdjustment: (payload: {
    product: Product;
    newQty: number;
    reason: StockAdjustmentReason;
    note?: string;
  }) => Promise<boolean>;
  onCreateStockTransfer?: (payload: {
    productId: string;
    fromLocation: StockLocation;
    toLocation: StockLocation;
    qty: number;
    dateStr: string;
    note?: string;
  }) => Promise<void>;
}

const REASON_LABELS: Record<StockAdjustmentReason, string> = {
  physical_count: 'Physical Count Reconciliation',
  damage: 'Damaged / Broken',
  expiry_writeoff: 'Expired Write-Off',
  theft_loss: 'Shrinkage / Loss',
  manual_add: 'Manual Found / Addition',
  return_restock: 'Return Restock',
};

const BUCKET_BADGE: Record<MarginAgingRow['agingBucket'], string> = {
  active: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  slow: 'bg-amber-50 text-amber-900 border-amber-200',
  stale: 'bg-orange-50 text-orange-900 border-orange-200',
  dead: 'bg-rose-50 text-rose-900 border-rose-200',
};

export function CatalogStockAuditMarginPanel({
  products,
  orders,
  adjustments,
  stockTransfers = [],
  settings,
  onCreateStockAdjustment,
  onCreateStockTransfer,
}: CatalogStockAuditMarginPanelProps) {
  const [innerTab, setInnerTab] = useState<'audit' | 'margin' | 'godown'>('audit');

  // Stock Audit Form
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [mode, setMode] = useState<'set_count' | 'delta'>('set_count');
  const [qtyInput, setQtyInput] = useState('');
  const [reason, setReason] = useState<StockAdjustmentReason>('physical_count');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [reasonFilter, setReasonFilter] = useState<'all' | StockAdjustmentReason>('all');
  const [savedMsg, setSavedMsg] = useState('');

  // Margin & Aging Filter
  const [bucketFilter, setBucketFilter] = useState<'all' | MarginAgingRow['agingBucket']>('all');

  const selectedProduct = products.find((p) => p.id === selectedProdId) || products[0];

  const previewNewQty = useMemo(() => {
    if (!selectedProduct) return 0;
    const raw = Number(qtyInput);
    if (!Number.isFinite(raw)) return selectedProduct.stock;
    if (mode === 'set_count') return Math.max(0, Math.round(raw));
    const isSubtract =
      reason === 'damage' || reason === 'expiry_writeoff' || reason === 'theft_loss';
    const signed = isSubtract ? -Math.abs(raw) : raw;
    return Math.max(0, Math.round(selectedProduct.stock + signed));
  }, [selectedProduct, qtyInput, mode, reason]);

  const handleSubmitAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || qtyInput.trim() === '') return;
    setSaving(true);
    setSavedMsg('');
    try {
      const ok = await onCreateStockAdjustment({
        product: selectedProduct,
        newQty: previewNewQty,
        reason,
        note: note.trim(),
      });
      if (ok) {
        setQtyInput('');
        setNote('');
        setSavedMsg(`Stock updated for ${selectedProduct.name} → ${previewNewQty} units.`);
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredAdjustments = useMemo(() => {
    return adjustments.filter((a) => reasonFilter === 'all' || a.reason === reasonFilter);
  }, [adjustments, reasonFilter]);

  const totalLossLogged = useMemo(
    () =>
      adjustments
        .filter((a) => a.deltaQty < 0)
        .reduce((sum, a) => sum + (a.estimatedLoss || 0), 0),
    [adjustments],
  );

  // Item Margin & Dead-Stock Aging Computation
  const marginRows = useMemo<MarginAgingRow[]>(() => {
    const nowMs = Date.now();
    const soldMap = new Map<string, { qty: number; lastDateMs: number; lastDateStr: string }>();

    orders.forEach((o) => {
      if (o.status === 'cancelled' || o.status === 'returned' || o.status === 'refunded') return;
      const d = parseOrderDate(o.createdAt);
      const ms = d.getTime();
      const dateStr = Number.isNaN(ms) ? '' : d.toISOString().slice(0, 10);
      o.items.forEach((it) => {
        const key = it.productId || it.sku;
        const prev = soldMap.get(key) || { qty: 0, lastDateMs: 0, lastDateStr: '' };
        const nextMs = ms > prev.lastDateMs ? ms : prev.lastDateMs;
        const nextStr = ms > prev.lastDateMs ? dateStr : prev.lastDateStr;
        soldMap.set(key, { qty: prev.qty + it.qty, lastDateMs: nextMs, lastDateStr: nextStr });
      });
    });

    return products.map((p) => {
      const hit = soldMap.get(p.id) || soldMap.get(p.sku);
      const cost = Math.round(p.price * 0.72 * 100) / 100;
      const unitMargin = p.price - cost;
      const marginPercent = p.price > 0 ? (unitMargin / p.price) * 100 : 0;
      const daysIdle =
        hit && hit.lastDateMs > 0
          ? Math.max(0, Math.floor((nowMs - hit.lastDateMs) / 86400000))
          : null;
      let agingBucket: MarginAgingRow['agingBucket'] = 'active';
      if (daysIdle === null || daysIdle >= 90) agingBucket = 'dead';
      else if (daysIdle >= 60) agingBucket = 'stale';
      else if (daysIdle >= 30) agingBucket = 'slow';

      return {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        stockQty: p.stock,
        purchaseCost: cost,
        sellingPrice: p.price,
        unitMargin,
        marginPercent,
        stockValueAtCost: cost * p.stock,
        stockValueAtRetail: p.price * p.stock,
        soldQty: hit?.qty || 0,
        lastSoldDate: hit?.lastDateStr || '',
        daysSinceLastSale: daysIdle,
        agingBucket,
      };
    });
  }, [products, orders]);

  const filteredMarginRows = useMemo(() => {
    return marginRows
      .filter((r) => bucketFilter === 'all' || r.agingBucket === bucketFilter)
      .sort((a, b) => b.stockValueAtCost - a.stockValueAtCost);
  }, [marginRows, bucketFilter]);

  const summary = useMemo(() => {
    const invCost = marginRows.reduce((s, r) => s + r.stockValueAtCost, 0);
    const invRetail = marginRows.reduce((s, r) => s + r.stockValueAtRetail, 0);
    const avgMargin =
      marginRows.length > 0
        ? marginRows.reduce((s, r) => s + r.marginPercent, 0) / marginRows.length
        : 0;
    const deadCost = marginRows
      .filter((r) => r.agingBucket === 'dead' || r.agingBucket === 'stale')
      .reduce((s, r) => s + r.stockValueAtCost, 0);
    return { invCost, invRetail, avgMargin, deadCost };
  }, [marginRows]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setInnerTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap ${
              innerTab === 'audit'
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Stock Count &amp; Damage Audit
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('margin')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap ${
              innerTab === 'margin'
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            Margin &amp; Dead-Stock Aging
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('godown')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap ${
              innerTab === 'godown'
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <Warehouse className="w-3.5 h-3.5" />
            Main Shop &amp; Godown
          </button>
        </div>

        {innerTab === 'godown' ? null : innerTab === 'audit' ? (
          <button
            type="button"
            disabled={adjustments.length === 0}
            onClick={() => exportStockAuditExcel(adjustments, settings)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 text-stone-700 text-xs font-semibold hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
            Export Audit Excel
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => exportMarginAgingExcel(filteredMarginRows, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 text-stone-700 text-xs font-semibold hover:bg-stone-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-800" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => downloadMarginAgingPdf(filteredMarginRows, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF Report
            </button>
          </div>
        )}
      </div>

      {innerTab === 'audit' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleSubmitAudit}
            className="bg-white border border-stone-200 rounded-xl p-5 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-900">Record Physical Stock Adjustment</h3>
                <p className="text-[11px] text-stone-500">
                  Atomically updates product stock and logs an immutable audit record.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold tabular-nums">
                Est. Shrinkage Logged: {formatINR(totalLossLogged)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="space-y-1 lg:col-span-2">
                <span className="font-semibold text-stone-700">Product</span>
                <select
                  value={selectedProduct?.id || ''}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — Stock: {p.stock}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-stone-700">Reason</span>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as StockAdjustmentReason)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  {(Object.keys(REASON_LABELS) as StockAdjustmentReason[]).map((k) => (
                    <option key={k} value={k}>
                      {REASON_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-stone-700">Entry Mode</span>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'set_count' | 'delta')}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  <option value="set_count">Set Counted Qty</option>
                  <option value="delta">Adjust By (+/- Qty)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-stone-700">
                  {mode === 'set_count' ? 'Physical Count' : 'Units'}
                </span>
                <input
                  type="number"
                  required
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder={mode === 'set_count' ? String(selectedProduct?.stock ?? 0) : 'e.g. 2'}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note (e.g., broken bottle during unloading, rack #3 count)"
                className="flex-1 px-3 py-2 border border-stone-200 rounded-lg"
                maxLength={300}
              />
              <div className="flex items-center gap-3 shrink-0">
                {selectedProduct && qtyInput.trim() !== '' && (
                  <span className="text-[11px] font-semibold text-stone-600 tabular-nums">
                    {selectedProduct.stock} →{' '}
                    <strong className="text-stone-900">{previewNewQty}</strong> (
                    {previewNewQty - selectedProduct.stock >= 0 ? '+' : ''}
                    {previewNewQty - selectedProduct.stock})
                  </span>
                )}
                <button
                  type="submit"
                  disabled={saving || !selectedProduct || qtyInput.trim() === ''}
                  className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                >
                  {saving ? 'Saving...' : 'Commit Adjustment'}
                </button>
              </div>
            </div>

            {savedMsg && (
              <p className="text-emerald-800 font-semibold">{savedMsg}</p>
            )}
          </form>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-stone-900">
                Audit Log ({filteredAdjustments.length})
              </h4>
              <select
                value={reasonFilter}
                onChange={(e) =>
                  setReasonFilter(e.target.value as 'all' | StockAdjustmentReason)
                }
                aria-label="Filter audit reason"
                className="px-2.5 py-1.5 border border-stone-200 rounded-lg text-xs bg-white"
              >
                <option value="all">All Reasons</option>
                {(Object.keys(REASON_LABELS) as StockAdjustmentReason[]).map((k) => (
                  <option key={k} value={k}>
                    {REASON_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Date</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Product</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Reason</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Prev</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Delta</th>
                    <th className="text-right px-4 py-2.5 font-semibold">New</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Est. Loss</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {filteredAdjustments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-stone-500">
                        No stock adjustments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredAdjustments.map((adj) => (
                      <tr key={adj.id}>
                        <td className="px-4 py-2.5 whitespace-nowrap font-mono">{adj.dateStr}</td>
                        <td className="px-4 py-2.5 font-medium text-stone-900">
                          {adj.productName}{' '}
                          <span className="text-stone-400 font-mono text-[10px]">{adj.sku}</span>
                        </td>
                        <td className="px-4 py-2.5">{REASON_LABELS[adj.reason]}</td>
                        <td className="px-4 py-2.5 text-right">{adj.previousQty}</td>
                        <td
                          className={`px-4 py-2.5 text-right font-bold ${
                            adj.deltaQty < 0 ? 'text-rose-700' : 'text-emerald-800'
                          }`}
                        >
                          {adj.deltaQty > 0 ? '+' : ''}
                          {adj.deltaQty}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold">{adj.newQty}</td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {adj.estimatedLoss ? formatINR(adj.estimatedLoss) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-stone-500 max-w-[200px] truncate">
                          {adj.note || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-[11px] font-medium text-stone-500">Stock Value (Cost)</p>
              <p className="text-xl font-bold text-stone-900 font-mono tabular-nums mt-1">
                {formatINR(summary.invCost)}
              </p>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-[11px] font-medium text-stone-500">Stock Value (Retail)</p>
              <p className="text-xl font-bold text-emerald-900 font-mono tabular-nums mt-1">
                {formatINR(summary.invRetail)}
              </p>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-[11px] font-medium text-stone-500">Avg. Gross Margin</p>
              <p className="text-xl font-bold text-stone-900 tabular-nums mt-1">
                {summary.avgMargin.toFixed(1)}%
              </p>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-[11px] font-medium text-stone-500">Stale / Dead Stock (60d+)</p>
              <p className="text-xl font-bold text-rose-800 font-mono tabular-nums mt-1">
                {formatINR(summary.deadCost)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-stone-900">
                Item Margin &amp; Aging ({filteredMarginRows.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'All'],
                    ['active', 'Active (<30d)'],
                    ['slow', 'Slow (30–59d)'],
                    ['stale', 'Stale (60–89d)'],
                    ['dead', 'Dead (90d+ / Never)'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBucketFilter(k)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${
                      bucketFilter === k
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Product</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Stock</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Cost</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Sell Price</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Margin %</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Capital Tied</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Sold</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Idle Days</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {filteredMarginRows.map((r) => (
                    <tr key={r.productId}>
                      <td className="px-4 py-2.5 font-medium text-stone-900">
                        {r.name}{' '}
                        <span className="text-stone-400 font-mono text-[10px]">{r.sku}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right">{r.stockQty}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatINR(r.purchaseCost)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatINR(r.sellingPrice)}</td>
                      <td
                        className={`px-4 py-2.5 text-right font-bold ${
                          r.marginPercent < 12 ? 'text-rose-700' : 'text-emerald-800'
                        }`}
                      >
                        {r.marginPercent.toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatINR(r.stockValueAtCost)}
                      </td>
                      <td className="px-4 py-2.5 text-right">{r.soldQty}</td>
                      <td className="px-4 py-2.5 text-right">
                        {r.daysSinceLastSale === null ? 'Never' : `${r.daysSinceLastSale}d`}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${BUCKET_BADGE[r.agingBucket]}`}
                        >
                          {r.agingBucket}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {innerTab === 'godown' && (
        <GodownTransferPanel
          products={products}
          stockTransfers={stockTransfers}
          settings={settings}
          onCreateStockTransfer={onCreateStockTransfer || (async () => {})}
        />
      )}
    </div>
  );
}

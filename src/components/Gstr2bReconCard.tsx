import React, { useMemo, useState } from 'react';
import { Download, FileCheck2, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { ExpenseEntry, StockInGrn } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface Gstr2bReconCardProps {
  expenses: ExpenseEntry[];
  grns: StockInGrn[];
}

interface ReconRow {
  invoiceNo: string;
  vendor: string;
  portalAmount: number;
  booksAmount: number;
  diff: number;
  status: 'matched' | 'mismatch' | 'missing_in_books';
}

export function Gstr2bReconCard({ expenses, grns }: Gstr2bReconCardProps) {
  const [rows, setRows] = useState<ReconRow[]>([]);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');

  const booksByInvoice = useMemo(() => {
    const map = new Map<string, { amount: number; vendor: string }>();
    for (const e of expenses) {
      if (e.category !== 'purchase_bill') continue;
      const key = (e.billNumber || '').trim().toUpperCase();
      if (!key) continue;
      const prev = map.get(key);
      map.set(key, {
        amount: (prev?.amount || 0) + Number(e.amount || 0),
        vendor: e.vendorName || e.title,
      });
    }
    for (const g of grns) {
      const key = (g.billNumber || g.grnNumber || '').trim().toUpperCase();
      if (!key || map.has(key)) continue;
      map.set(key, {
        amount: Number(g.totalAmount || 0),
        vendor: g.supplierName,
      });
    }
    return map;
  }, [expenses, grns]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setFileName(file.name);
    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

      const parsed: ReconRow[] = json
        .map((r) => {
          const getCol = (keys: string[]) => {
            for (const [k, v] of Object.entries(r)) {
              const norm = k.toLowerCase().replace(/[^a-z0-9]/g, '');
              if (keys.some((want) => norm.includes(want))) return v;
            }
            return '';
          };
          const invoiceNo = String(
            getCol(['invoiceno', 'invoicenumber', 'billno', 'docno', 'invno']) || '',
          )
            .trim()
            .toUpperCase();
          if (!invoiceNo) return null;
          const vendor = String(
            getCol(['trade', 'supplier', 'vendor', 'party', 'name', 'gstin']) || '-',
          ).trim();
          const portalAmount =
            Number(
              String(getCol(['invoicevalue', 'totalvalue', 'amount', 'taxablevalue', 'total']) || 0).replace(
                /[^0-9.-]/g,
                '',
              ),
            ) || 0;
          const book = booksByInvoice.get(invoiceNo);
          const booksAmount = book ? Number(book.amount.toFixed(2)) : 0;
          const diff = Number((portalAmount - booksAmount).toFixed(2));
          const status: ReconRow['status'] = !book
            ? 'missing_in_books'
            : Math.abs(diff) <= 2
              ? 'matched'
              : 'mismatch';
          return { invoiceNo, vendor, portalAmount, booksAmount, diff, status };
        })
        .filter((x): x is ReconRow => x !== null);

      if (parsed.length === 0) {
        setError('Could not detect invoice columns. Include columns like Invoice No, Supplier, and Total Amount.');
        setRows([]);
      } else {
        setRows(parsed);
      }
    } catch {
      setError('Could not read this file. Upload a standard .xlsx or .csv file.');
      setRows([]);
    }
    e.target.value = '';
  };

  const handleExport = () => {
    if (rows.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(
      rows.map((r) => ({
        'Invoice No': r.invoiceNo,
        Supplier: r.vendor,
        'GSTR-2B Value': r.portalAmount,
        'Books Value': r.booksAmount,
        Difference: r.diff,
        Status: r.status.replace(/_/g, ' ').toUpperCase(),
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'GSTR2B_Recon');
    XLSX.writeFile(wb, `GSTR-2B-Reconciliation-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const stats = useMemo(() => {
    let matched = 0;
    let mismatch = 0;
    let missing = 0;
    for (const r of rows) {
      if (r.status === 'matched') matched += 1;
      else if (r.status === 'mismatch') mismatch += 1;
      else missing += 1;
    }
    return { matched, mismatch, missing };
  }, [rows]);

  return (
    <section className="mt-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
            <FileCheck2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              GSTR-2B Purchase Bill Reconciliation
            </h3>
            <p className="text-xs text-zinc-500">
              Upload your GST portal GSTR-2B Excel/CSV to match against {booksByInvoice.size} recorded purchase bill{booksByInvoice.size === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800">
            <Upload className="h-3.5 w-3.5" />
            Upload GSTR-2B
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="hidden" />
          </label>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export Report
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {rows.length > 0 ? (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <span className="rounded bg-zinc-100 px-2 py-1 text-zinc-700">File: {fileName}</span>
            <span className="rounded bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">
              Matched: {stats.matched}
            </span>
            <span className="rounded bg-amber-50 px-2 py-1 font-semibold text-amber-800">
              Mismatch: {stats.mismatch}
            </span>
            <span className="rounded bg-rose-50 px-2 py-1 font-semibold text-rose-700">
              Missing in Books: {stats.missing}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-600">
                  <th className="px-3 py-2">Invoice #</th>
                  <th className="px-3 py-2">Supplier</th>
                  <th className="px-3 py-2 text-right">GSTR-2B</th>
                  <th className="px-3 py-2 text-right">Books</th>
                  <th className="px-3 py-2 text-right">Diff</th>
                  <th className="px-3 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.slice(0, 40).map((r) => (
                  <tr key={`${r.invoiceNo}-${r.portalAmount}`}>
                    <td className="px-3 py-2 font-mono font-semibold text-zinc-900">{r.invoiceNo}</td>
                    <td className="px-3 py-2 text-zinc-700">{r.vendor}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatINR(r.portalAmount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatINR(r.booksAmount)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{formatINR(r.diff)}</td>
                    <td className="px-3 py-2 text-right">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          r.status === 'matched'
                            ? 'bg-emerald-50 text-emerald-700'
                            : r.status === 'mismatch'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {r.status === 'missing_in_books'
                          ? 'Missing'
                          : r.status === 'mismatch'
                            ? 'Mismatch'
                            : 'Matched'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-zinc-500">
          Expects Excel/CSV columns like <strong>Invoice No</strong>, <strong>Supplier / Trade Name</strong>, and <strong>Invoice Value / Total</strong>. Runs fully in your browser.
        </p>
      )}
    </section>
  );
}

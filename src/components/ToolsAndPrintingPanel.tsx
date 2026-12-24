import React, { useState } from 'react';
import { Banknote, Printer, Sparkles, Tag, TrendingUp, Truck, Wrench } from 'lucide-react';
import {
  Coupon,
  Customer,
  DebitNote,
  ExpenseEntry,
  Order,
  PettyCashDirection,
  PettyCashVoucher,
  Product,
  PurchaseOrder,
  StockInGrn,
  Supplier,
} from '../types/commerce';
import { BirthdayVipCouponsCard } from './BirthdayVipCouponsCard';
import { CampaignRoiCard } from './CampaignRoiCard';
import { PettyCashBookCard } from './PettyCashBookCard';
import { PrintableShelfTagModal } from './PrintableShelfTagModal';
import { ShelfTalkerPngCard } from './ShelfTalkerPngCard';
import { SupplierScorecardCard } from './SupplierScorecardCard';

type ToolTab = 'shelf_tags' | 'campaign_roi' | 'supplier_score' | 'petty_cash' | 'vip_coupons';

interface ToolsAndPrintingPanelProps {
  storeName: string;
  isAdmin: boolean;
  products: Product[];
  orders: Order[];
  coupons: Coupon[];
  expenses: ExpenseEntry[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  grns: StockInGrn[];
  debitNotes: DebitNote[];
  customers: Customer[];
  pettyCashVouchers: PettyCashVoucher[];
  onCreatePettyCash?: (payload: {
    dateStr: string;
    direction: PettyCashDirection;
    category: string;
    amount: number;
    paidTo: string;
    reference?: string;
    note?: string;
  }) => Promise<boolean>;
  onDeletePettyCash?: (id: string) => Promise<void>;
  onAddCoupon: (coupon: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}

const TOOL_TABS: { id: ToolTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'shelf_tags', label: 'Shelf Tags (PNG)', icon: Tag },
  { id: 'campaign_roi', label: 'Campaign ROI', icon: TrendingUp },
  { id: 'supplier_score', label: 'Supplier Scorecard', icon: Truck },
  { id: 'petty_cash', label: 'Petty Cash Book', icon: Banknote },
  { id: 'vip_coupons', label: 'Birthday / VIP Coupons', icon: Sparkles },
];

export function ToolsAndPrintingPanel({
  storeName,
  isAdmin,
  products,
  orders,
  coupons,
  expenses,
  suppliers,
  purchaseOrders,
  grns,
  debitNotes,
  customers,
  pettyCashVouchers,
  onCreatePettyCash,
  onDeletePettyCash,
  onAddCoupon,
}: ToolsAndPrintingPanelProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>('shelf_tags');
  const [sheetModalOpen, setSheetModalOpen] = useState(false);

  return (
    <section className="w-full min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
            <Wrench className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-stone-900">Quick Tools &amp; Printing</h3>
            <p className="text-xs text-stone-500">
              Shelf-edge PNG tags, printable QR sheets, ROI, supplier scores, petty cash &amp; VIP coupons
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSheetModalOpen(true)}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Printable QR &amp; Shelf Sheet
        </button>
      </div>

      <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-1">
        {TOOL_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-emerald-900 text-white'
                  : 'bg-stone-50 text-stone-700 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="pt-1">
        {activeTab === 'shelf_tags' && (
          <ShelfTalkerPngCard products={products} storeName={storeName} />
        )}
        {activeTab === 'campaign_roi' && (
          <CampaignRoiCard orders={orders} coupons={coupons} expenses={expenses} />
        )}
        {activeTab === 'supplier_score' && (
          <SupplierScorecardCard
            suppliers={suppliers}
            purchaseOrders={purchaseOrders}
            grns={grns}
            debitNotes={debitNotes}
          />
        )}
        {activeTab === 'petty_cash' && onCreatePettyCash && onDeletePettyCash && (
          <PettyCashBookCard
            vouchers={pettyCashVouchers}
            isAdmin={isAdmin}
            onCreateVoucher={onCreatePettyCash}
            onDeleteVoucher={onDeletePettyCash}
          />
        )}
        {activeTab === 'vip_coupons' && (
          <BirthdayVipCouponsCard
            customers={customers}
            storeName={storeName}
            onAddCoupon={onAddCoupon}
          />
        )}
      </div>

      <PrintableShelfTagModal
        open={sheetModalOpen}
        onClose={() => setSheetModalOpen(false)}
        products={products}
        storeName={storeName}
      />
    </section>
  );
}

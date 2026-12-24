import React, { useState } from 'react';
import {
  Award,
  BellRing,
  CalendarCheck2,
  Fuel,
  Layers,
  PackageX,
  X,
} from 'lucide-react';
import {
  AmcContract,
  AmcContractStatus,
  Customer,
  DeliveryBoy,
  KhataEntry,
  Order,
  Product,
  StaffMember,
  StaffSalesTarget,
} from '../types/commerce';
import { AmcTrackerCard } from './AmcTrackerCard';
import { DeadStockReportCard } from './DeadStockReportCard';
import { KhataReminderQueueCard } from './KhataReminderQueueCard';
import { RiderFuelIncentiveCard } from './RiderFuelIncentiveCard';
import { StaffTargetsCard } from './StaffTargetsCard';
import { WholesaleTiersCard } from './WholesaleTiersCard';

export type AnalyticsDrawerTab =
  | 'dead_stock'
  | 'khata_queue'
  | 'wholesale_tiers'
  | 'amc'
  | 'staff_targets'
  | 'rider_payouts';

interface AnalyticsOpsDrawerProps {
  open: boolean;
  onClose: () => void;
  storeName: string;
  isAdmin: boolean;
  products: Product[];
  orders: Order[];
  customers: Customer[];
  khataEntries: KhataEntry[];
  deliveryBoys: DeliveryBoy[];
  staffMembers: StaffMember[];
  amcContracts: AmcContract[];
  staffTargets: StaffSalesTarget[];
  onCreateAmcContract?: (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    itemName: string;
    serialNumber?: string;
    startDate: string;
    renewalDate: string;
    visitsIncluded: number;
    fee: number;
    note?: string;
  }) => Promise<boolean>;
  onUpdateAmcContract?: (
    contract: AmcContract,
    patch: { status?: AmcContractStatus; visitsDone?: number },
  ) => Promise<void>;
  onDeleteAmcContract?: (id: string) => Promise<void>;
  onCreateStaffTarget?: (payload: {
    staffId?: string;
    staffName: string;
    monthStr: string;
    targetAmount: number;
    commissionPercent: number;
    manualAchieved?: number;
    note?: string;
  }) => Promise<boolean>;
  onUpdateStaffAchieved?: (target: StaffSalesTarget, manualAchieved: number) => Promise<void>;
  onDeleteStaffTarget?: (id: string) => Promise<void>;
}

const TABS: { id: AnalyticsDrawerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dead_stock', label: 'Dead Stock', icon: PackageX },
  { id: 'khata_queue', label: 'Khata Queue', icon: BellRing },
  { id: 'wholesale_tiers', label: 'Wholesale Tiers', icon: Layers },
  { id: 'amc', label: 'AMC Renewals', icon: CalendarCheck2 },
  { id: 'staff_targets', label: 'Staff Targets', icon: Award },
  { id: 'rider_payouts', label: 'Rider Payouts', icon: Fuel },
];

export function AnalyticsOpsDrawer({
  open,
  onClose,
  storeName,
  isAdmin,
  products,
  orders,
  customers,
  khataEntries,
  deliveryBoys,
  staffMembers,
  amcContracts,
  staffTargets,
  onCreateAmcContract,
  onUpdateAmcContract,
  onDeleteAmcContract,
  onCreateStaffTarget,
  onUpdateStaffAchieved,
  onDeleteStaffTarget,
}: AnalyticsOpsDrawerProps) {
  const [tab, setTab] = useState<AnalyticsDrawerTab>('dead_stock');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div
        className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl border-l border-stone-200"
        role="dialog"
        aria-label="Analytics and Operations Drawer"
      >
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 bg-stone-950 px-5 py-3.5 text-white shrink-0">
          <div>
            <h2 className="text-sm font-bold tracking-tight">Analytics &amp; Operations Drawer</h2>
            <p className="text-[11px] text-stone-400">
              Dead-stock flags, Khata reminders, wholesale slabs, AMC renewals, staff commissions &amp; rider payouts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
            aria-label="Close Analytics Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-stone-200 bg-stone-50 px-4 py-2 shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-900 text-white'
                    : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'dead_stock' && (
            <DeadStockReportCard products={products} orders={orders} />
          )}
          {tab === 'khata_queue' && (
            <KhataReminderQueueCard
              customers={customers}
              khataEntries={khataEntries}
              orders={orders}
              storeName={storeName}
            />
          )}
          {tab === 'wholesale_tiers' && <WholesaleTiersCard />}
          {tab === 'amc' && onCreateAmcContract && onUpdateAmcContract && onDeleteAmcContract && (
            <AmcTrackerCard
              contracts={amcContracts}
              customers={customers}
              storeName={storeName}
              isAdmin={isAdmin}
              onCreateContract={onCreateAmcContract}
              onUpdateContract={onUpdateAmcContract}
              onDeleteContract={onDeleteAmcContract}
            />
          )}
          {tab === 'staff_targets' &&
            onCreateStaffTarget &&
            onUpdateStaffAchieved &&
            onDeleteStaffTarget && (
              <StaffTargetsCard
                targets={staffTargets}
                staffMembers={staffMembers}
                orders={orders}
                isAdmin={isAdmin}
                onCreateTarget={onCreateStaffTarget}
                onUpdateAchieved={onUpdateStaffAchieved}
                onDeleteTarget={onDeleteStaffTarget}
              />
            )}
          {tab === 'rider_payouts' && (
            <RiderFuelIncentiveCard deliveryBoys={deliveryBoys} orders={orders} />
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  Calculator,
  ClipboardCheck,
  Gift,
  MessageCircle,
  QrCode,
  ReceiptText,
  Wrench,
} from 'lucide-react';
import { Coupon, Customer, Order, Product, PublicStoreSettings } from '../types/commerce';
import { useAppLang } from '../utils/i18n';
import { BogoOfferBuilderCard } from './BogoOfferBuilderCard';
import { CouponAnalyticsCard } from './CouponAnalyticsCard';
import { GstProfitReportCard } from './GstProfitReportCard';
import { HindiWhatsAppTemplatesCard } from './HindiWhatsAppTemplatesCard';
import { LoyaltyWalletOffersCard } from './LoyaltyWalletOffersCard';
import { MobileStocktakeAuditCard } from './MobileStocktakeAuditCard';
import { ProfitMarginSimulatorCard } from './ProfitMarginSimulatorCard';
import { UpiPaymentLinkCard } from './UpiPaymentLinkCard';

type QuickToolKey =
  | 'gst_profit'
  | 'loyalty_wallet'
  | 'coupon_analytics'
  | 'bogo'
  | 'upi_qr'
  | 'margin_sim'
  | 'wa_hindi'
  | 'stocktake';

interface QuickToolsPanelProps {
  settings: PublicStoreSettings;
  products: Product[];
  customers: Customer[];
  orders: Order[];
  coupons: Coupon[];
  onSaveProduct: (product: Omit<Product, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onSaveLoyaltySettings?: (patch: {
    loyaltyEnabled: boolean;
    loyaltyPointsPer100: number;
  }) => Promise<void>;
  onAdjustWallet?: (payload: {
    customer: Customer;
    entryType: 'credit' | 'debit';
    amount: number;
    reason: string;
    referenceOrder?: string;
  }) => Promise<boolean>;
}

const TOOL_TABS: {
  id: QuickToolKey;
  label: string;
  labelHi: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'gst_profit', label: 'GST & Profit Report', labelHi: 'GST व लाभ रिपोर्ट', icon: ReceiptText },
  { id: 'loyalty_wallet', label: 'Loyalty & Wallet Offers', labelHi: 'लॉयल्टी व वॉलेट ऑफर', icon: Award },
  { id: 'coupon_analytics', label: 'Coupon Analytics', labelHi: 'कूपन एनालिटिक्स', icon: BarChart3 },
  { id: 'bogo', label: 'BOGO & Gift Offers', labelHi: 'BOGO व गिफ्ट ऑफर', icon: Gift },
  { id: 'upi_qr', label: 'UPI QR Payment Link', labelHi: 'UPI QR पेमेंट लिंक', icon: QrCode },
  { id: 'margin_sim', label: 'Margin & Profit Calculator', labelHi: 'मार्जिन व लाभ कैलकुलेटर', icon: Calculator },
  { id: 'wa_hindi', label: 'WhatsApp Templates', labelHi: 'व्हाट्सऐप टेम्पलेट', icon: MessageCircle },
  { id: 'stocktake', label: 'Stocktake Audit', labelHi: 'स्टॉक मिलान (ऑडिट)', icon: ClipboardCheck },
];

export const QuickToolsPanel: React.FC<QuickToolsPanelProps> = ({
  settings,
  products,
  customers,
  orders,
  coupons,
  onSaveProduct,
  onSaveLoyaltySettings,
  onAdjustWallet,
}) => {
  const [activeTool, setActiveTool] = useState<QuickToolKey>('gst_profit');
  const [lang] = useAppLang();

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-950 text-emerald-300 flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                {lang === 'hi' ? 'त्वरित बिज़नेस टूल्स हब' : 'Quick Business Tools Hub'}
              </h2>
              <p className="text-xs text-stone-500">
                {lang === 'hi'
                  ? 'GST व मुनाफा रिपोर्ट, लॉयल्टी पॉइंट्स, वॉलेट ऑफर, कूपन रिपोर्ट, UPI QR लिंक, व्हाट्सऐप टेम्पलेट और स्टॉक ऑडिट।'
                  : 'GST & profit reports, loyalty points, wallet offers, coupon analytics, UPI QR links, WhatsApp templates, and stock audit.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex overflow-x-auto gap-1.5 pb-1 border-b border-stone-200">
          {TOOL_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTool === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTool(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-emerald-900 text-emerald-950 bg-emerald-50/70'
                    : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {lang === 'hi' ? tab.labelHi : tab.label}
              </button>
            );
          })}
        </div>

        <div className="pt-1">
          {activeTool === 'gst_profit' && (
            <GstProfitReportCard
              orders={orders}
              products={products}
              settings={settings}
            />
          )}
          {activeTool === 'loyalty_wallet' && (
            <LoyaltyWalletOffersCard
              settings={settings}
              customers={customers}
              orders={orders}
              onSaveLoyaltySettings={onSaveLoyaltySettings}
              onAdjustWallet={
                onAdjustWallet
                  ? ({ customer, type, amount, note }) =>
                      onAdjustWallet({
                        customer,
                        entryType: type,
                        amount,
                        reason: note,
                      })
                  : undefined
              }
            />
          )}
          {activeTool === 'coupon_analytics' && (
            <CouponAnalyticsCard coupons={coupons} orders={orders} />
          )}
          {activeTool === 'bogo' && <BogoOfferBuilderCard products={products} />}
          {activeTool === 'upi_qr' && (
            <UpiPaymentLinkCard
              settings={settings}
              customers={customers}
              orders={orders}
            />
          )}
          {activeTool === 'margin_sim' && (
            <ProfitMarginSimulatorCard products={products} />
          )}
          {activeTool === 'wa_hindi' && (
            <HindiWhatsAppTemplatesCard settings={settings} orders={orders} />
          )}
          {activeTool === 'stocktake' && (
            <MobileStocktakeAuditCard
              products={products}
              onSaveProduct={onSaveProduct}
            />
          )}
        </div>
      </div>
    </div>
  );
};

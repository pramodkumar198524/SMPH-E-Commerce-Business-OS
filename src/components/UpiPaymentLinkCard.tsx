import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, MessageCircle, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { Customer, Order, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';
import {
  loadWhatsAppTemplates,
  renderWhatsAppTemplate,
  WA_TEMPLATES_EVENT,
} from '../utils/whatsappTemplates';

interface UpiPaymentLinkCardProps {
  settings: PublicStoreSettings;
  customers: Customer[];
  orders: Order[];
}

const POS_UPI_STORAGE_KEY = 'vyaparbazaar_pos_upi_v1';

export const UpiPaymentLinkCard: React.FC<UpiPaymentLinkCardProps> = ({
  settings,
  customers,
  orders,
}) => {
  const [upiId, setUpiId] = useState<string>(() => {
    try {
      return localStorage.getItem(POS_UPI_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [sourceType, setSourceType] = useState<'khata' | 'order' | 'custom'>('khata');
  const [selectedId, setSelectedId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [templates, setTemplates] = useState(() => loadWhatsAppTemplates());

  useEffect(() => {
    const syncTpl = () => setTemplates(loadWhatsAppTemplates());
    window.addEventListener(WA_TEMPLATES_EVENT, syncTpl);
    return () => window.removeEventListener(WA_TEMPLATES_EVENT, syncTpl);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(POS_UPI_STORAGE_KEY, upiId.trim());
    } catch {
      // ignore
    }
  }, [upiId]);

  const dueCustomers = useMemo(
    () => customers.filter((c) => c.khataBalance > 0),
    [customers],
  );
  const dueOrders = useMemo(
    () => orders.filter((o) => o.balanceDue > 0 && o.status !== 'cancelled'),
    [orders],
  );

  const handleSelectPreset = (id: string) => {
    setSelectedId(id);
    if (sourceType === 'khata') {
      const cust = dueCustomers.find((c) => c.id === id);
      if (cust) {
        setPayeeName(cust.name);
        setPhone(cust.phone);
        setAmount(String(cust.khataBalance));
        setNote(`खाता बकाया - ${cust.name}`);
      }
    } else if (sourceType === 'order') {
      const ord = dueOrders.find((o) => o.id === id);
      if (ord) {
        setPayeeName(ord.customerName);
        setPhone(ord.customerPhone);
        setAmount(String(ord.balanceDue));
        setNote(ord.orderNumber);
      }
    }
  };

  const numAmount = Math.max(0, Number(amount) || 0);
  const cleanVpa = upiId.trim();
  const upiUri = useMemo(() => {
    if (!cleanVpa.includes('@') || numAmount <= 0) return '';
    return `upi://pay?pa=${encodeURIComponent(cleanVpa)}&pn=${encodeURIComponent(
      settings.storeName,
    )}&am=${numAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note.trim() || 'Payment')}`;
  }, [cleanVpa, numAmount, note, settings.storeName]);

  useEffect(() => {
    if (!upiUri) {
      setQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(upiUri, { width: 220, margin: 2 })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  const hindiMessage = useMemo(() => {
    const dueTpl = templates.find((t) => t.key === 'payment_due')?.body || '';
    return renderWhatsAppTemplate(dueTpl, {
      customer: payeeName.trim() || 'ग्राहक',
      order: note.trim() || 'खाता बकाया',
      amount: numAmount.toFixed(2),
      store: settings.storeName,
      upi: upiUri || `UPI ID: ${cleanVpa || '—'}`,
      date: new Date().toLocaleDateString('hi-IN'),
    });
  }, [templates, payeeName, note, numAmount, settings.storeName, upiUri, cleanVpa]);

  const handleCopy = async () => {
    if (!upiUri) return;
    try {
      await navigator.clipboard.writeText(upiUri);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadQr = () => {
    if (!qrUrl) return;
    const link = document.createElement('a');
    link.download = `UPI-QR-${(payeeName || 'payment').replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
    link.href = qrUrl;
    link.click();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
      <div className="lg:col-span-7 space-y-3 bg-stone-50/70 border border-stone-200 rounded-xl p-4">
        <div>
          <label className="block font-semibold text-stone-700 mb-1">
            Store UPI ID (VPA) *
          </label>
          <input
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="e.g. myshop@okicici"
            className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'khata' as const, label: `Khata Due (${dueCustomers.length})` },
            { id: 'order' as const, label: `Order Due (${dueOrders.length})` },
            { id: 'custom' as const, label: 'Custom Amount' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSourceType(tab.id);
                setSelectedId('');
              }}
              className={`py-2 px-2 rounded-lg border font-semibold whitespace-nowrap ${
                sourceType === tab.id
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {sourceType === 'khata' && (
          <select
            value={selectedId}
            onChange={(e) => handleSelectPreset(e.target.value)}
            className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
          >
            <option value="">-- बकाया वाला ग्राहक चुनें --</option>
            {dueCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.phone}) — बकाया {formatINR(c.khataBalance)}
              </option>
            ))}
          </select>
        )}

        {sourceType === 'order' && (
          <select
            value={selectedId}
            onChange={(e) => handleSelectPreset(e.target.value)}
            className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
          >
            <option value="">-- बकाया ऑर्डर चुनें --</option>
            {dueOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} · {o.customerName} — बकाया {formatINR(o.balanceDue)}
              </option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-stone-600 mb-1">Customer Name</label>
            <input
              value={payeeName}
              onChange={(e) => setPayeeName(e.target.value)}
              placeholder="ग्राहक का नाम"
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-stone-600 mb-1">WhatsApp Number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-stone-600 mb-1">Amount (₹) *</label>
            <input
              type="number"
              min={0}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-stone-600 mb-1">Order / Note</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. VB-1024 / खाता बकाया"
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-lg p-3 space-y-1.5">
          <p className="font-semibold text-stone-700">हिंदी WhatsApp संदेश प्रीव्यू:</p>
          <p className="whitespace-pre-line text-stone-600 leading-relaxed">{hindiMessage}</p>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 flex flex-col items-center text-center space-y-3">
        {qrUrl ? (
          <>
            <img
              src={qrUrl}
              alt="UPI Payment QR"
              className="w-52 h-52 rounded-xl border border-stone-200 p-2 bg-white"
            />
            <div>
              <p className="text-base font-bold text-stone-900 tabular-nums">
                {formatINR(numAmount)}
              </p>
              <p className="font-mono text-[11px] text-stone-500">{cleanVpa}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 font-semibold text-stone-800 hover:bg-stone-50"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy UPI Link'}
              </button>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                <Download className="w-3.5 h-3.5" />
                Save QR PNG
              </button>
              {phone.replace(/\D/g, '').length >= 10 && (
                <a
                  href={buildWhatsAppLink(phone, hindiMessage)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp पर भेजें
                </a>
              )}
            </div>
          </>
        ) : (
          <div className="py-12 text-stone-400 space-y-2">
            <QrCode className="w-10 h-10 mx-auto opacity-40" />
            <p className="text-xs">
              Enter a valid Store UPI ID (with @) and amount above to generate a scannable payment QR and link.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

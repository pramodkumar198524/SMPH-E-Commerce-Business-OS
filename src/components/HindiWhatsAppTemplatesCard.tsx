import React, { useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, RotateCcw, Save } from 'lucide-react';
import { Order, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink } from '../utils/commerceHelpers';
import {
  loadWhatsAppTemplates,
  renderWhatsAppTemplate,
  resetWhatsAppTemplates,
  saveWhatsAppTemplates,
  WA_TEMPLATE_PLACEHOLDERS,
  WaTemplateEntry,
} from '../utils/whatsappTemplates';

interface HindiWhatsAppTemplatesCardProps {
  settings: PublicStoreSettings;
  orders: Order[];
}

export const HindiWhatsAppTemplatesCard: React.FC<HindiWhatsAppTemplatesCardProps> = ({
  settings,
  orders,
}) => {
  const [templates, setTemplates] = useState<WaTemplateEntry[]>(() => loadWhatsAppTemplates());
  const [activeKey, setActiveKey] = useState(templates[0].key);
  const [testPhone, setTestPhone] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [copied, setCopied] = useState(false);

  const activeTemplate = templates.find((t) => t.key === activeKey) || templates[0];
  const sampleOrder = orders[0];

  const previewText = useMemo(
    () =>
      renderWhatsAppTemplate(activeTemplate.body, {
        customer: sampleOrder?.customerName || 'रमेश कुमार',
        order: sampleOrder?.orderNumber || 'VB-1042',
        amount: sampleOrder ? String(sampleOrder.grandTotal) : '1250',
        awb: sampleOrder?.awbNumber || 'DEL9823412',
        rider: sampleOrder?.deliveryBoyName || 'अमित वर्मा',
        store: settings.storeName,
        upi: 'upi://pay?pa=myshop@upi&am=1250',
        date: new Date().toLocaleDateString('hi-IN'),
      }),
    [activeTemplate.body, sampleOrder, settings.storeName],
  );

  const updateActiveBody = (body: string) => {
    setTemplates((prev) => prev.map((t) => (t.key === activeKey ? { ...t, body } : t)));
  };

  const insertPlaceholder = (token: string) => {
    updateActiveBody(`${activeTemplate.body}${activeTemplate.body.endsWith(' ') ? '' : ' '}${token}`);
  };

  const handleSave = () => {
    saveWhatsAppTemplates(templates);
    setSavedNotice('सभी हिंदी WhatsApp टेम्पलेट सेव हो गए हैं।');
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleReset = () => {
    const defaults = resetWhatsAppTemplates();
    setTemplates(defaults);
    setSavedNotice('डिफ़ॉल्ट हिंदी टेम्पलेट वापस सेट कर दिए गए हैं।');
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
      <div className="lg:col-span-4 space-y-1.5">
        <p className="font-semibold text-stone-700 mb-2">हिंदी संदेश टेम्पलेट चुनें</p>
        {templates.map((tpl) => (
          <button
            key={tpl.key}
            type="button"
            onClick={() => setActiveKey(tpl.key)}
            className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
              tpl.key === activeKey
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
            }`}
          >
            <p className="font-semibold">{tpl.title}</p>
            <p
              className={`text-[10px] truncate mt-0.5 ${
                tpl.key === activeKey ? 'text-emerald-200' : 'text-stone-500'
              }`}
            >
              {tpl.body.replace(/\n/g, ' ')}
            </p>
          </button>
        ))}

        <button
          type="button"
          onClick={handleReset}
          className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 font-semibold"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          डिफ़ॉल्ट हिंदी रीसेट करें
        </button>
      </div>

      <div className="lg:col-span-8 space-y-3 bg-stone-50/70 border border-stone-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold text-stone-900 text-sm">{activeTemplate.title}</h4>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950"
          >
            <Save className="w-3.5 h-3.5" />
            टेम्पलेट सेव करें
          </button>
        </div>

        <div>
          <p className="text-[11px] text-stone-600 mb-1">
            वेरिएबल जोड़ने के लिए क्लिक करें:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {WA_TEMPLATE_PLACEHOLDERS.map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => insertPlaceholder(tok)}
                className="px-2 py-1 rounded border border-emerald-200 bg-white text-emerald-900 font-mono text-[10px] font-semibold hover:bg-emerald-50"
              >
                {tok}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={5}
          value={activeTemplate.body}
          onChange={(e) => updateActiveBody(e.target.value)}
          className="w-full px-3 py-2.5 border border-stone-200 rounded-lg bg-white leading-relaxed"
        />

        {savedNotice && (
          <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {savedNotice}
          </p>
        )}

        <div className="bg-white border border-stone-200 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-stone-800">लाइव प्रीव्यू</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 text-stone-700 font-semibold hover:bg-stone-50"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
              {copied ? 'कॉपी हुआ' : 'कॉपी करें'}
            </button>
          </div>
          <p className="whitespace-pre-line text-stone-700 leading-relaxed">{previewText}</p>
          <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center gap-2">
            <input
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="टेस्ट मोबाइल नंबर (10 अंक)"
              className="flex-1 min-w-[160px] px-3 py-1.5 border border-stone-200 rounded-lg font-mono"
            />
            <a
              href={buildWhatsAppLink(testPhone || settings.whatsappNumber, previewText)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp टेस्ट भेजें
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export type WaTemplateKey =
  | 'order_confirmed'
  | 'order_packed'
  | 'out_for_delivery'
  | 'delivered_pod'
  | 'payment_due';

export interface WaTemplateEntry {
  key: WaTemplateKey;
  title: string;
  body: string;
}

const STORAGE_KEY = 'vb_wa_hindi_templates_v1';
export const WA_TEMPLATES_EVENT = 'vb-wa-templates-updated';

export const WA_TEMPLATE_PLACEHOLDERS = [
  '{customer}',
  '{order}',
  '{amount}',
  '{awb}',
  '{rider}',
  '{store}',
  '{upi}',
  '{date}',
];

export const DEFAULT_HINDI_WA_TEMPLATES: WaTemplateEntry[] = [
  {
    key: 'order_confirmed',
    title: 'ऑर्डर कन्फर्म संदेश',
    body: 'नमस्ते {customer} जी,\n{store} पर आपका ऑर्डर {order} (₹{amount}) सफलतापूर्वक कन्फर्म हो गया है। हम जल्द ही इसे पैक करके भेजेंगे।\nधन्यवाद!',
  },
  {
    key: 'order_packed',
    title: 'ऑर्डर पैक व तैयार',
    body: 'नमस्ते {customer} जी,\nआपका ऑर्डर {order} पैक होकर डिस्पैच के लिए तैयार है। AWB / ट्रैकिंग नंबर: {awb}।\nकुल राशि: ₹{amount} — {store}',
  },
  {
    key: 'out_for_delivery',
    title: 'डिलीवरी के लिए निकला',
    body: 'नमस्ते {customer} जी,\nआपका ऑर्डर {order} डिलीवरी के लिए निकल चुका है।\nडिलीवरी पार्टनर: {rider}\nकृपया ₹{amount} या OTP तैयार रखें। — {store}',
  },
  {
    key: 'delivered_pod',
    title: 'डिलीवरी पूर्ण (POD)',
    body: 'नमस्ते {customer} जी,\nआपका ऑर्डर {order} दिनांक {date} को सफलतापूर्वक डिलीवर कर दिया गया है और डिजिटल हस्ताक्षर (POD) सुरक्षित कर लिया गया है।\nखरीदारी के लिए धन्यवाद! — {store}',
  },
  {
    key: 'payment_due',
    title: 'बकाया भुगतान (UPI रिमाइंडर)',
    body: 'नमस्ते {customer} जी,\n{store} के खाते / ऑर्डर {order} में आपकी बकाया राशि ₹{amount} है।\nकृपया इस UPI लिंक से आसान भुगतान करें:\n{upi}\nधन्यवाद!',
  },
];

export function loadWhatsAppTemplates(): WaTemplateEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_HINDI_WA_TEMPLATES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_HINDI_WA_TEMPLATES;
    return DEFAULT_HINDI_WA_TEMPLATES.map((def) => {
      const found = parsed.find((x) => x && x.key === def.key);
      if (!found || typeof found.body !== 'string' || !found.body.trim()) return def;
      return {
        key: def.key,
        title: typeof found.title === 'string' && found.title.trim() ? found.title : def.title,
        body: found.body.slice(0, 1200),
      };
    });
  } catch {
    return DEFAULT_HINDI_WA_TEMPLATES;
  }
}

export function saveWhatsAppTemplates(templates: WaTemplateEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
    window.dispatchEvent(new CustomEvent(WA_TEMPLATES_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function resetWhatsAppTemplates(): WaTemplateEntry[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(WA_TEMPLATES_EVENT));
  } catch {
    // ignore
  }
  return DEFAULT_HINDI_WA_TEMPLATES;
}

export function renderWhatsAppTemplate(
  templateBody: string,
  vars: Partial<Record<'customer' | 'order' | 'amount' | 'awb' | 'rider' | 'store' | 'upi' | 'date', string>>,
): string {
  return templateBody
    .replace(/\{customer\}/g, vars.customer || 'ग्राहक')
    .replace(/\{order\}/g, vars.order || '—')
    .replace(/\{amount\}/g, vars.amount || '0')
    .replace(/\{awb\}/g, vars.awb || 'जल्द अपडेट होगा')
    .replace(/\{rider\}/g, vars.rider || 'डिलीवरी पार्टनर')
    .replace(/\{store\}/g, vars.store || 'हमारी दुकान')
    .replace(/\{upi\}/g, vars.upi || '')
    .replace(/\{date\}/g, vars.date || new Date().toLocaleDateString('hi-IN'));
}

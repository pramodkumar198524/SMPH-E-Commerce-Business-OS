export type AdminLang = 'en' | 'hi';

export interface AdminCopy {
  langToggleLabel: string;
  businessOs: string;
  storefront: string;
  signOut: string;
  back: string;
  forward: string;
  overviewTitle: string;
  ordersTitle: string;
  posTitle: string;
  catalogTitle: string;
  merchantsTitle: string;
  crmTitle: string;
  servicesTitle: string;
  couponsTitle: string;
  deliveryTitle: string;
  riderLedgerTitle: string;
  staffTitle: string;
  subscriptionsTitle: string;
  supportTitle: string;
  settingsTitle: string;
  navLabels: {
    overview: string;
    orders: string;
    pos: string;
    catalog: string;
    merchants: string;
    crm: string;
    services: string;
    coupons: string;
    delivery: string;
    rider_ledger: string;
    staff: string;
    subscriptions: string;
    support: string;
    quick_tools: string;
    greeting_studio: string;
    smart_popups: string;
    link_sync: string;
    settings: string;
  };
  soundOn: string;
  soundMuted: string;
  testAlert: string;
  androidApp: string;
  backToStore: string;
  parkedBills: string;
  parkCurrentBill: string;
  splitTender: string;
  debitNotes: string;
  caPnlExport: string;
  itcSummary: string;
}

export const ADMIN_COPY: Record<AdminLang, AdminCopy> = {
  en: {
    langToggleLabel: 'हिं',
    businessOs: 'Business OS',
    storefront: 'Storefront',
    signOut: 'Sign Out',
    back: 'Back',
    forward: 'Forward',
    overviewTitle: 'Executive Overview',
    ordersTitle: 'Orders, GST Bills & Couriers',
    posTitle: 'POS Billing & Khata',
    catalogTitle: 'Products, Excel & PDF',
    merchantsTitle: 'Merchants & Access',
    crmTitle: 'CRM & Abandoned Carts',
    servicesTitle: 'Service Bookings',
    couponsTitle: 'Coupons & Offers',
    deliveryTitle: 'Delivery Boy App',
    riderLedgerTitle: 'Rider Ledger',
    staffTitle: 'Staff & Payroll',
    subscriptionsTitle: 'Subscriptions',
    supportTitle: 'Support Tickets',
    settingsTitle: 'Payment Rules & Zones',
    navLabels: {
      overview: 'Overview',
      orders: 'Orders & Couriers',
      pos: 'POS Billing & Khata',
      catalog: 'Products, Excel & PDF',
      merchants: 'Merchants & Access',
      crm: 'CRM & Abandoned Carts',
      services: 'Service Bookings',
      coupons: 'Coupons & Offers',
      delivery: 'Delivery Boy App',
      rider_ledger: 'Rider Ledger',
      staff: 'Staff & Payroll',
      subscriptions: 'Subscriptions',
      support: 'Support Tickets',
      quick_tools: 'Quick Tools',
      greeting_studio: 'Greeting Cards & Banners',
      smart_popups: 'Smart Popups',
      link_sync: 'Link Auto-Update',
      settings: 'Payment Rules & Zones',
    },
    soundOn: 'Sound On',
    soundMuted: 'Muted',
    testAlert: 'Test Alert',
    androidApp: 'Android App',
    backToStore: 'Storefront',
    parkedBills: 'Parked Bills',
    parkCurrentBill: 'Park Bill',
    splitTender: 'Split Cash + UPI',
    debitNotes: 'Debit Notes & Returns',
    caPnlExport: 'CA P&L Export',
    itcSummary: 'ITC & Net GST',
  },
  hi: {
    langToggleLabel: 'EN',
    businessOs: 'बिज़नेस OS',
    storefront: 'स्टोरफ्रंट',
    signOut: 'साइन आउट',
    back: 'पीछे',
    forward: 'आगे',
    overviewTitle: 'व्यापार सारांश',
    ordersTitle: 'ऑर्डर, GST बिल और कूरियर',
    posTitle: 'POS बिलिंग और खाता',
    catalogTitle: 'प्रोडक्ट्स, Excel और PDF',
    merchantsTitle: 'मर्चेंट्स और एक्सेस',
    crmTitle: 'CRM और छोड़े गए कार्ट',
    servicesTitle: 'सर्विस बुकिंग',
    couponsTitle: 'कूपन और ऑफर्स',
    deliveryTitle: 'डिलीवरी बॉय ऐप',
    riderLedgerTitle: 'राइडर लेज़र',
    staffTitle: 'स्टाफ और वेतन',
    subscriptionsTitle: 'सब्सक्रिप्शन',
    supportTitle: 'सपोर्ट टिकट',
    settingsTitle: 'पेमेंट नियम और ज़ोन',
    navLabels: {
      overview: 'सारांश',
      orders: 'ऑर्डर और कूरियर',
      pos: 'POS बिलिंग और खाता',
      catalog: 'प्रोडक्ट्स, Excel और PDF',
      merchants: 'मर्चेंट्स और एक्सेस',
      crm: 'CRM और छोड़े गए कार्ट',
      services: 'सर्विस बुकिंग',
      coupons: 'कूपन और ऑफर्स',
      delivery: 'डिलीवरी बॉय ऐप',
      rider_ledger: 'राइडर लेज़र',
      staff: 'स्टाफ और वेतन',
      subscriptions: 'सब्सक्रिप्शन',
      support: 'सपोर्ट टिकट',
      quick_tools: 'क्विक टूल्स',
      greeting_studio: 'ग्रीटिंग कार्ड व बैनर',
      smart_popups: 'स्मार्ट पॉपअप बॉक्स',
      link_sync: 'लिंक ऑटो-अपडेट',
      settings: 'पेमेंट नियम और ज़ोन',
    },
    soundOn: 'आवाज़ चालू',
    soundMuted: 'म्यूट',
    testAlert: 'अलर्ट जांचें',
    androidApp: 'एंड्रॉइड ऐप',
    backToStore: 'दुकान पर लौटें',
    parkedBills: 'होल्ड बिल',
    parkCurrentBill: 'बिल होल्ड करें',
    splitTender: 'कैश + UPI विभाजन',
    debitNotes: 'डेबिट नोट और रिटर्न',
    caPnlExport: 'CA लाभ-हानि रिपोर्ट',
    itcSummary: 'ITC और शुद्ध GST',
  },
};

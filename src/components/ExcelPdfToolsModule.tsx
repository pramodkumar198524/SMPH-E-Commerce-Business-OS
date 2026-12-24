import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  Hash,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  MessageCircle,
  PackagePlus,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Rows3,
  Save,
  Scissors,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  Merchant,
  Order,
  Product,
  ProductBundle,
  ProductVariant,
  PublicStoreSettings,
  PurchaseOrder,
  PurchaseOrderStatus,
  StockAdjustment,
  StockAdjustmentReason,
  StockInGrn,
  StockInGrnItem,
  StockLocation,
  StockTransfer,
  StockWaitlistEntry,
  Supplier,
  WholesaleSlab,
} from '../types/commerce';
import { CatalogBundlesBulkPanel } from './CatalogBundlesBulkPanel';
import { CatalogGrnTaxPanel } from './CatalogGrnTaxPanel';
import { CatalogStockAuditMarginPanel } from './CatalogStockAuditMarginPanel';
import { CollapsibleGroup } from './CollapsibleGroup';
import { ProductPhotoEditorModal } from './ProductPhotoEditorModal';
import {
  buildWhatsAppLink,
  CataloguePdfCustomLink,
  CataloguePdfItem,
  downloadExcelTemplate,
  downloadProductCataloguePdf,
  exportProductsToExcel,
  sanitizeCatalogueLinkUrl,
  formatINR,
  parseExcelProducts,
  sanitizeId,
} from '../utils/commerceHelpers';
import {
  buildExistingCodeSets,
  fillMissingCodesForProducts,
  generateAsin,
  generateFullCodeBundle,
  generateProductId,
  generateSku,
  loadProductCodePrefs,
  ProductCodePrefs,
  saveProductCodePrefs,
} from '../utils/productCodeGenerator';
import { ProductImage } from './ProductImage';

export type CatalogSubTab = 'catalog' | 'excel' | 'pdf' | 'grn_tax' | 'bundles_bulk' | 'stock_audit';

interface ExcelPdfToolsModuleProps {
  products: Product[];
  bundles?: ProductBundle[];
  merchants?: Merchant[];
  orders?: Order[];
  suppliers?: Supplier[];
  grns?: StockInGrn[];
  purchaseOrders?: PurchaseOrder[];
  waitlist?: StockWaitlistEntry[];
  stockAdjustments?: StockAdjustment[];
  stockTransfers?: StockTransfer[];
  settings: PublicStoreSettings;
  subTab?: CatalogSubTab;
  onChangeSubTab?: (tab: CatalogSubTab) => void;
  onSaveProduct: (product: Omit<Product, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onBulkUpsertProducts: (items: Omit<Product, 'createdAt' | 'updatedAt'>[]) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSaveBundle?: (bundle: Omit<ProductBundle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<boolean>;
  onToggleBundle?: (bundle: ProductBundle) => Promise<void>;
  onDeleteBundle?: (bundleId: string) => Promise<void>;
  onCreateGrn?: (payload: {
    supplierId?: string;
    supplierName: string;
    billNumber: string;
    dateStr: string;
    note: string;
    logAsExpense: boolean;
    items: StockInGrnItem[];
  }) => Promise<boolean>;
  onCreatePurchaseOrder?: (payload: {
    supplierId?: string;
    supplierName: string;
    supplierPhone?: string;
    dateStr: string;
    expectedDate?: string;
    items: StockInGrnItem[];
    totalAmount: number;
    note?: string;
  }) => Promise<void>;
  onUpdatePurchaseOrderStatus?: (po: PurchaseOrder, status: PurchaseOrderStatus) => Promise<void>;
  onReceivePurchaseOrderToGrn?: (po: PurchaseOrder, logAsExpense: boolean) => Promise<void>;
  onMarkWaitlistNotified?: (entry: StockWaitlistEntry) => Promise<void>;
  onDeleteWaitlistEntry?: (entryId: string) => Promise<void>;
  onCreateStockAdjustment?: (payload: {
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

type ImportMode = 'url' | 'image' | 'search' | 'ai_builder';

interface GroundedSource {
  url: string;
  title?: string;
}

interface GeneratedInventoryDraft {
  sku: string;
  esinCode: string;
  name: string;
  category: string;
  description: string;
  price: number;
  mrp: number;
  gstRate: number;
  hsnCode: string;
  stock: number;
  unit: string;
  imageUrl: string;
  sourceUrl: string;
}

interface EditableCatalogueItem extends CataloguePdfItem {
  included: boolean;
  isCustom?: boolean;
}

const DEFAULT_IMAGE = '/src/assets/images/product_smart_kettle_1797095573705.jpg';

export function ExcelPdfToolsModule({
  products,
  bundles = [],
  merchants = [],
  orders = [],
  suppliers = [],
  grns = [],
  purchaseOrders = [],
  waitlist = [],
  stockAdjustments = [],
  stockTransfers = [],
  settings,
  subTab: controlledSubTab,
  onChangeSubTab,
  onSaveProduct,
  onBulkUpsertProducts,
  onDeleteProduct,
  onSaveBundle,
  onToggleBundle,
  onDeleteBundle,
  onCreateGrn,
  onCreatePurchaseOrder,
  onUpdatePurchaseOrderStatus,
  onReceivePurchaseOrderToGrn,
  onMarkWaitlistNotified,
  onDeleteWaitlistEntry,
  onCreateStockAdjustment,
  onCreateStockTransfer,
}: ExcelPdfToolsModuleProps) {
  const [internalSubTab, setInternalSubTab] = useState<CatalogSubTab>('catalog');
  const subTab = controlledSubTab ?? internalSubTab;
  const setSubTab = (tab: CatalogSubTab) => {
    if (onChangeSubTab) {
      onChangeSubTab(tab);
    } else {
      setInternalSubTab(tab);
    }
  };
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lookupImageInputRef = useRef<HTMLInputElement | null>(null);
  const formPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfBannerInputRef = useRef<HTMLInputElement | null>(null);
  const pdfItemPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPdfPhotoItemIdRef = useRef<string | null>(null);

  // Smart Auto-Import & AI Inventory Builder state
  const [importMode, setImportMode] = useState<ImportMode>('url');
  const [importUrl, setImportUrl] = useState('');
  const [importQuery, setImportQuery] = useState('');
  const [importImageUrl, setImportImageUrl] = useState('');
  const [importImageBase64, setImportImageBase64] = useState('');
  const [importImageMime, setImportImageMime] = useState('image/jpeg');
  const [importImagePreview, setImportImagePreview] = useState('');
  const [importHint, setImportHint] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupNote, setLookupNote] = useState('');
  const [lookupSources, setLookupSources] = useState<GroundedSource[]>([]);

  // AI Inventory Batch Builder state
  const [aiInventoryPrompt, setAiInventoryPrompt] = useState('');
  const [aiInventoryCount, setAiInventoryCount] = useState(5);
  const [aiGeneratedItems, setAiGeneratedItems] = useState<GeneratedInventoryDraft[]>([]);
  const [savingAiBatch, setSavingAiBatch] = useState(false);
  const [fillingSingleAi, setFillingSingleAi] = useState(false);

  // Direct Photo Editor & Background Remover Modal state
  const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
  const [photoEditorTarget, setPhotoEditorTarget] = useState<'form' | 'lookup' | 'pdf_banner' | 'pdf_item'>('form');
  const [photoEditorSource, setPhotoEditorSource] = useState('');
  const [editingPdfPhotoItemId, setEditingPdfPhotoItemId] = useState<string | null>(null);

  // Add/Edit Product form
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productId, setProductId] = useState('');
  const [sku, setSku] = useState('');
  const [esinCode, setEsinCode] = useState('');
  const [codePrefs, setCodePrefs] = useState<ProductCodePrefs>(() => loadProductCodePrefs());
  const [fillingMissingCodes, setFillingMissingCodes] = useState(false);
  const [bulkCodeNotice, setBulkCodeNotice] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Kitchen Appliances');
  const [price, setPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [hsnCode, setHsnCode] = useState('85167100');
  const [stock, setStock] = useState('25');
  const [unit, setUnit] = useState('Piece');
  const [imageUrl, setImageUrl] = useState('');
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [selectedMerchantId, setSelectedMerchantId] = useState('');
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [wholesaleSlabs, setWholesaleSlabs] = useState<WholesaleSlab[]>([]);
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [widthCm, setWidthCm] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');

  // Inventory table search filter
  const [catalogSearch, setCatalogSearch] = useState('');

  // Excel inline editor rows (seeded with current products or uploaded Excel rows)
  const [sheetRows, setSheetRows] = useState<Omit<Product, 'createdAt' | 'updatedAt'>[]>([]);
  const [excelStatus, setExcelStatus] = useState('');
  const [committingExcel, setCommittingExcel] = useState(false);

  // PDF Catalogue config & per-item customization
  const [pdfTitle, setPdfTitle] = useState(`${settings.storeName} Official Catalogue`);
  const [pdfSubtitle, setPdfSubtitle] = useState('Direct Retail & B2B GST Price List');
  const [pdfSellerName, setPdfSellerName] = useState(settings.storeName);
  const [pdfSellerPhone, setPdfSellerPhone] = useState(`+${settings.whatsappNumber}`);
  const [pdfExtraNote, setPdfExtraNote] = useState(
    'Bulk orders & GST billing available. Prices valid for current stock.',
  );
  const [pdfBannerImageUrl, setPdfBannerImageUrl] = useState('');
  const [pdfCategory, setPdfCategory] = useState('All');
  const [includeImages, setIncludeImages] = useState(true);
  const [includeQuantity, setIncludeQuantity] = useState(true);
  const [includeSellerColumn, setIncludeSellerColumn] = useState(true);
  const [includeExtraInfo, setIncludeExtraInfo] = useState(true);
  const [includeMrp, setIncludeMrp] = useState(true);
  const [includeGst, setIncludeGst] = useState(true);
  const [includeSku, setIncludeSku] = useState(true);
  const PDF_PREFS_KEY = 'vb_pdf_catalogue_prefs_v1';
  const loadPdfPrefs = () => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PDF_PREFS_KEY) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const savedPdfPrefs = useMemo(() => loadPdfPrefs(), []);
  const defaultStoreHref = (() => {
    const d = (settings.customDomain || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return d ? `https://${d}` : 'https://example.com';
  })();
  const [includeBuyButton, setIncludeBuyButton] = useState<boolean>(
    savedPdfPrefs?.includeBuyButton ?? true,
  );
  const [buyButtonLabel, setBuyButtonLabel] = useState<string>(
    typeof savedPdfPrefs?.buyButtonLabel === 'string' && savedPdfPrefs.buyButtonLabel.trim()
      ? savedPdfPrefs.buyButtonLabel
      : 'अभी खरीदें',
  );
  const [pdfLayoutMode, setPdfLayoutMode] = useState<'box' | 'table'>(
    savedPdfPrefs?.layoutMode === 'table' ? 'table' : 'box',
  );
  const [pdfPageOrientation, setPdfPageOrientation] = useState<'portrait' | 'landscape'>(
    savedPdfPrefs?.pageOrientation === 'landscape' ? 'landscape' : 'portrait',
  );
  const [pdfCardDirection, setPdfCardDirection] = useState<'vertical' | 'horizontal'>(
    savedPdfPrefs?.cardDirection === 'horizontal' ? 'horizontal' : 'vertical',
  );
  const [pdfCustomLinks, setPdfCustomLinks] = useState<CataloguePdfCustomLink[]>(() => {
    if (Array.isArray(savedPdfPrefs?.customLinks)) return savedPdfPrefs.customLinks;
    return [
      {
        id: 'pdf-link-buy',
        label: 'स्टोर से खरीदें',
        url: defaultStoreHref,
        enabled: true,
        style: 'buy',
      },
      {
        id: 'pdf-link-wa',
        label: 'WhatsApp पर ऑर्डर करें',
        url: buildWhatsAppLink(settings.whatsappNumber, `नमस्ते ${settings.storeName}, मुझे कैटलॉग से ऑर्डर करना है।`),
        enabled: true,
        style: 'whatsapp',
      },
    ];
  });
  const [newPdfLinkLabel, setNewPdfLinkLabel] = useState('');
  const [newPdfLinkUrl, setNewPdfLinkUrl] = useState('');
  const [newPdfLinkStyle, setNewPdfLinkStyle] = useState<'buy' | 'whatsapp' | 'link'>('buy');
  const [editingPdfLinkId, setEditingPdfLinkId] = useState<string | null>(null);
  const [editPdfLinkDraft, setEditPdfLinkDraft] = useState<{
    label: string;
    url: string;
    style: 'buy' | 'whatsapp' | 'link';
  }>({ label: '', url: '', style: 'link' });
  const [catalogueViewMode, setCatalogueViewMode] = useState<'edit' | 'preview'>('preview');
  const [catalogueOverrides, setCatalogueOverrides] = useState<Record<string, Partial<EditableCatalogueItem>>>({});
  const [customCatalogueItems, setCustomCatalogueItems] = useState<EditableCatalogueItem[]>([]);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfStatusMessage, setPdfStatusMessage] = useState('');

  const persistPdfPrefs = (patch: Partial<{
    includeBuyButton: boolean;
    buyButtonLabel: string;
    layoutMode: 'box' | 'table';
    pageOrientation: 'portrait' | 'landscape';
    cardDirection: 'vertical' | 'horizontal';
    customLinks: CataloguePdfCustomLink[];
  }>) => {
    try {
      const next = {
        includeBuyButton: patch.includeBuyButton ?? includeBuyButton,
        buyButtonLabel: patch.buyButtonLabel ?? buyButtonLabel,
        layoutMode: patch.layoutMode ?? pdfLayoutMode,
        pageOrientation: patch.pageOrientation ?? pdfPageOrientation,
        cardDirection: patch.cardDirection ?? pdfCardDirection,
        customLinks: patch.customLinks ?? pdfCustomLinks,
      };
      window.localStorage.setItem(PDF_PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleAddPdfCustomLink = () => {
    const label = newPdfLinkLabel.trim().slice(0, 40);
    const safeUrl = sanitizeCatalogueLinkUrl(newPdfLinkUrl);
    if (!label || !safeUrl) {
      setPdfStatusMessage('कृपया सही बटन नाम और http:// या https:// लिंक दर्ज करें।');
      return;
    }
    const created: CataloguePdfCustomLink = {
      id: `pdf-link-${Date.now().toString(36)}`,
      label,
      url: safeUrl,
      enabled: true,
      style: newPdfLinkStyle,
    };
    const next = [...pdfCustomLinks, created];
    setPdfCustomLinks(next);
    persistPdfPrefs({ customLinks: next });
    setNewPdfLinkLabel('');
    setNewPdfLinkUrl('');
    setPdfStatusMessage(`कस्टम लिंक "${label}" जोड़ा गया!`);
  };

  const handleTogglePdfCustomLink = (id: string) => {
    const next = pdfCustomLinks.map((l) => (l.id === id ? { ...l, enabled: !l.enabled } : l));
    setPdfCustomLinks(next);
    persistPdfPrefs({ customLinks: next });
  };

  const handleDeletePdfCustomLink = (id: string) => {
    const next = pdfCustomLinks.filter((l) => l.id !== id);
    setPdfCustomLinks(next);
    persistPdfPrefs({ customLinks: next });
    if (editingPdfLinkId === id) setEditingPdfLinkId(null);
  };

  const handleSavePdfCustomLinkEdit = (id: string) => {
    const label = editPdfLinkDraft.label.trim().slice(0, 40);
    const safeUrl = sanitizeCatalogueLinkUrl(editPdfLinkDraft.url);
    if (!label || !safeUrl) {
      setPdfStatusMessage('कृपया सही बटन नाम और http:// या https:// लिंक दर्ज करें।');
      return;
    }
    const next = pdfCustomLinks.map((l) =>
      l.id === id ? { ...l, label, url: safeUrl, style: editPdfLinkDraft.style } : l,
    );
    setPdfCustomLinks(next);
    persistPdfPrefs({ customLinks: next });
    setEditingPdfLinkId(null);
    setPdfStatusMessage('कस्टम लिंक अपडेट हो गया!');
  };

  const categories = useMemo(() => {
    const s = new Set<string>(['All']);
    products.forEach((p) => s.add(p.category));
    return Array.from(s);
  }, [products]);

  const filteredInventory = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.esinCode && p.esinCode.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q),
    );
  }, [products, catalogSearch]);

  const missingCodesCount = useMemo(
    () =>
      products.filter(
        (p) => !p.sku?.trim() || !p.esinCode?.trim() || !p.id?.trim(),
      ).length,
    [products],
  );

  const updateCodePrefs = (patch: Partial<ProductCodePrefs>) => {
    setCodePrefs((prev) => {
      const next = { ...prev, ...patch };
      saveProductCodePrefs(next);
      return next;
    });
  };

  const handleGenerateSingleSku = () => {
    const sets = buildExistingCodeSets(products);
    setSku(generateSku(sets.skus, { category, prefs: codePrefs }));
  };

  const handleGenerateSingleAsin = () => {
    const sets = buildExistingCodeSets(products);
    setEsinCode(generateAsin(sets.asins));
  };

  const handleGenerateSingleId = () => {
    if (editingProductId) return;
    const sets = buildExistingCodeSets(products);
    setProductId(generateProductId(sets.ids, { sku, category, prefs: codePrefs }));
  };

  const handleGenerateAllCodes = (overwriteAll = false) => {
    const bundle = generateFullCodeBundle(products, {
      category,
      prefs: codePrefs,
      currentId: editingProductId || productId,
      currentSku: sku,
      currentAsin: esinCode,
      overwriteAll: overwriteAll && !editingProductId,
    });
    if (!editingProductId) setProductId(bundle.id);
    if (overwriteAll || !sku.trim()) setSku(bundle.sku);
    if (overwriteAll || !esinCode.trim()) setEsinCode(bundle.asin);
  };

  const handleBackfillInventoryCodes = async () => {
    setFillingMissingCodes(true);
    setBulkCodeNotice('');
    try {
      const baseRows = products.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest);
      const { changedItems, counts } = fillMissingCodesForProducts(
        baseRows,
        products,
        codePrefs,
      );
      if (changedItems.length === 0) {
        setBulkCodeNotice('All products already have Product IDs, SKUs, and ASINs.');
        return;
      }
      for (let i = 0; i < changedItems.length; i += 40) {
        await onBulkUpsertProducts(changedItems.slice(i, i + 40));
      }
      setBulkCodeNotice(
        `Auto-generated codes for ${changedItems.length} product(s) (${counts.sku} SKU, ${counts.asin} ASIN, ${counts.id} ID).`,
      );
    } finally {
      setFillingMissingCodes(false);
    }
  };

  const handleAutoFillSheetCodes = () => {
    if (sheetRows.length === 0) return;
    const { updated, counts } = fillMissingCodesForProducts(sheetRows, products, codePrefs);
    setSheetRows(updated);
    const total = counts.id + counts.sku + counts.asin;
    setExcelStatus(
      total > 0
        ? `Auto-generated ${counts.id} Product ID(s), ${counts.sku} SKU(s), and ${counts.asin} ASIN(s). Click Save All to apply.`
        : 'Every row in the sheet already has a Product ID, SKU, and ASIN.',
    );
  };

  const resetForm = () => {
    setEditingProductId(null);
    setProductId('');
    setSku('');
    setEsinCode('');
    setName('');
    setCategory('Kitchen Appliances');
    setPrice('');
    setMrp('');
    setGstRate('18');
    setHsnCode('85167100');
    setStock('25');
    setUnit('Piece');
    setImageUrl('');
    setGalleryUrls([]);
    setSourceUrl('');
    setDescription('');
    setIsPublished(true);
    setSelectedMerchantId('');
    setVariants([]);
    setWholesaleSlabs([]);
    setBatchNo('');
    setExpiryDate('');
    setWeightKg('');
    setLengthCm('');
    setWidthCm('');
    setHeightCm('');
    setLookupNote('');
    setLookupError('');
    setLookupSources([]);
  };

  const handleLoadProductForEdit = (p: Product) => {
    setEditingProductId(p.id);
    setProductId(p.id);
    setSku(p.sku);
    setEsinCode(p.esinCode || '');
    setName(p.name);
    setCategory(p.category);
    setPrice(String(p.price));
    setMrp(String(p.mrp));
    setGstRate(String(p.gstRate));
    setHsnCode(p.hsnCode);
    setStock(String(p.stock));
    setUnit(p.unit);
    setImageUrl(p.imageUrl || '');
    setGalleryUrls(Array.isArray(p.galleryUrls) ? p.galleryUrls : []);
    setSourceUrl(p.sourceUrl || '');
    setDescription(p.description || '');
    setIsPublished(p.isPublished);
    setSelectedMerchantId(p.merchantId || '');
    setVariants(Array.isArray(p.variants) ? p.variants : []);
    setWholesaleSlabs(Array.isArray(p.wholesaleSlabs) ? p.wholesaleSlabs : []);
    setBatchNo(p.batchNo || '');
    setExpiryDate(p.expiryDate || '');
    setWeightKg(p.weightKg && p.weightKg > 0 ? String(p.weightKg) : '');
    setLengthCm(p.lengthCm && p.lengthCm > 0 ? String(p.lengthCm) : '');
    setWidthCm(p.widthCm && p.widthCm > 0 ? String(p.widthCm) : '');
    setHeightCm(p.heightCm && p.heightCm > 0 ? String(p.heightCm) : '');
    setLookupNote(`Editing "${p.name}" — make corrections below and click Update Product.`);
    setLookupError('');
    setSaveSuccess('');
  };

  const handlePickLookupImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setLookupError('Image is larger than 4.5 MB. Please choose a smaller image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setImportImagePreview(dataUrl);
      setImportImageBase64(dataUrl);
      setImportImageMime(file.type || 'image/jpeg');
      setLookupError('');
    };
    reader.readAsDataURL(file);
    if (lookupImageInputRef.current) lookupImageInputRef.current.value = '';
  };

  const handleSmartLookup = async () => {
    setLookupError('');
    setLookupNote('');
    setLookupSources([]);
    setSaveSuccess('');

    if (importMode === 'url' && !importUrl.trim()) {
      setLookupError('Paste a product or website URL first.');
      return;
    }
    if (importMode === 'image' && !importImageBase64 && !importImageUrl.trim()) {
      setLookupError('Upload a product image or paste an image link first.');
      return;
    }
    if (importMode === 'search' && importQuery.trim().length < 2) {
      setLookupError('Enter a product name, SKU code, or ASIN / ESIN number.');
      return;
    }

    setLookingUp(true);
    try {
      const res = await fetch('/api/products/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: importMode,
          url: importMode === 'url' ? importUrl.trim() : undefined,
          query: importMode === 'search' ? importQuery.trim() : undefined,
          imageBase64: importMode === 'image' ? importImageBase64 : undefined,
          mimeType: importMode === 'image' ? importImageMime : undefined,
          imageUrl: importMode === 'image' ? importImageUrl.trim() : undefined,
          hint: importHint.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error(
            'Rate limit reached temporarily. Please wait a few seconds and try again, or verify your Gemini API tier in Settings > Secrets.',
          );
        }
        throw new Error(data?.error || 'Could not extract product details.');
      }

      const found = data.product;
      setEditingProductId(null);
      setSku(found.sku || '');
      setEsinCode(found.esinCode || '');
      setName(found.name || '');
      setCategory(found.category || 'General');
      setDescription(found.description || '');
      setPrice(found.price ? String(found.price) : '');
      setMrp(found.mrp ? String(found.mrp) : '');
      setGstRate(String(found.gstRate ?? 18));
      setHsnCode(found.hsnCode || '85000000');
      setStock(String(found.stock ?? 25));
      setUnit(found.unit || 'Piece');
      setImageUrl(found.imageUrl || (importMode === 'image' ? importImageUrl.trim() : ''));
      setSourceUrl(found.sourceUrl || (importMode === 'url' ? importUrl.trim() : ''));
      setIsPublished(true);
      setLookupSources(Array.isArray(data.sources) ? data.sources : []);
      setLookupNote(
        found.confidenceNote ||
          'Product details loaded! Edit/correct any field below and click Save to Inventory.',
      );
    } catch (err: unknown) {
      setLookupError(
        err instanceof Error ? err.message : 'Unable to fetch product details right now.',
      );
    } finally {
      setLookingUp(false);
    }
  };

  const handleGenerateAiInventory = async () => {
    setLookupError('');
    setLookupNote('');
    setSaveSuccess('');
    if (aiInventoryPrompt.trim().length < 3) {
      setLookupError('Describe what inventory items AI should generate (e.g., 5 Kitchen Appliances or Kirana staples).');
      return;
    }

    setLookingUp(true);
    try {
      const res = await fetch('/api/products/generate-inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiInventoryPrompt.trim(),
          count: aiInventoryCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error('Rate limit reached temporarily. Please wait a few seconds and try again.');
        }
        throw new Error(data?.error || 'Could not generate AI inventory items.');
      }

      const items = Array.isArray(data?.items) ? (data.items as GeneratedInventoryDraft[]) : [];
      setAiGeneratedItems(items);
      setLookupNote(
        `AI created ${items.length} inventory items! Review/edit prices or stock below and click Add All to Inventory.`,
      );
    } catch (err: unknown) {
      setLookupError(
        err instanceof Error ? err.message : 'Failed to generate AI inventory items.',
      );
    } finally {
      setLookingUp(false);
    }
  };

  const handleAddAllAiInventory = async () => {
    if (aiGeneratedItems.length === 0) return;
    setSavingAiBatch(true);
    setLookupError('');
    try {
      const matchedMerchant = merchants.find((m) => m.id === selectedMerchantId);
      const formatted: Omit<Product, 'createdAt' | 'updatedAt'>[] = aiGeneratedItems.map((item) => {
        const cleanSku = item.sku
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '-')
          .replace(/-+/g, '-')
          .toUpperCase()
          .slice(0, 40);
        return {
          id: sanitizeId(`prod_${cleanSku.toLowerCase()}`),
          sku: cleanSku,
          esinCode: (item.esinCode || '').trim().toUpperCase().slice(0, 40),
          name: item.name.trim().slice(0, 140),
          category: (item.category.trim() || 'General').slice(0, 60),
          description: (item.description || '').trim().slice(0, 1000),
          price: Number(item.price) || 0,
          mrp: Number(item.mrp) || Number(item.price) || 0,
          gstRate: Number(item.gstRate) || 18,
          hsnCode: (item.hsnCode || '85000000').slice(0, 20),
          stock: Math.max(0, Number(item.stock) || 25),
          unit: (item.unit || 'Piece').slice(0, 30),
          imageUrl: item.imageUrl || DEFAULT_IMAGE,
          sourceUrl: item.sourceUrl || '',
          isPublished: true,
          merchantId: matchedMerchant ? matchedMerchant.id : '',
          merchantName: matchedMerchant ? matchedMerchant.businessName : '',
        };
      });
      await onBulkUpsertProducts(formatted);
      setSaveSuccess(`Added ${formatted.length} AI-generated products to your live Storefront & POS!`);
      setAiGeneratedItems([]);
      setAiInventoryPrompt('');
    } catch (err: unknown) {
      setLookupError(err instanceof Error ? err.message : 'Could not save AI inventory batch.');
    } finally {
      setSavingAiBatch(false);
    }
  };

  const handleLoadDraftIntoForm = (draft: GeneratedInventoryDraft) => {
    setEditingProductId(null);
    setSku(draft.sku);
    setEsinCode(draft.esinCode || '');
    setName(draft.name);
    setCategory(draft.category);
    setPrice(String(draft.price));
    setMrp(String(draft.mrp));
    setGstRate(String(draft.gstRate));
    setHsnCode(draft.hsnCode);
    setStock(String(draft.stock));
    setUnit(draft.unit);
    setDescription(draft.description);
    setImageUrl(draft.imageUrl || '');
    setSourceUrl(draft.sourceUrl || '');
    setIsPublished(true);
    setSaveSuccess('');
    setLookupNote(`Loaded "${draft.name}" into the form — upload/edit a photo or save directly.`);
  };

  const handleAiAutoFillFormFields = async () => {
    const queryHint = name.trim() || sku.trim() || esinCode.trim();
    if (queryHint.length < 2) {
      setLookupError('Type a Product Name, SKU, or ESIN first, then click AI Fill Details.');
      return;
    }
    setFillingSingleAi(true);
    setLookupError('');
    try {
      const res = await fetch('/api/products/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'search',
          query: queryHint,
          hint: category ? `Category: ${category}${price ? `, Target Price: ${price}` : ''}` : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not AI-fill product details.');
      }
      const found = data.product;
      if (!sku.trim()) setSku(found.sku || '');
      if (!esinCode.trim() && found.esinCode) setEsinCode(found.esinCode);
      if (!name.trim()) setName(found.name || '');
      setCategory(found.category || category || 'General');
      if (!description.trim()) setDescription(found.description || '');
      if (!price.trim()) setPrice(found.price ? String(found.price) : '');
      if (!mrp.trim()) setMrp(found.mrp ? String(found.mrp) : '');
      setGstRate(String(found.gstRate ?? 18));
      setHsnCode(found.hsnCode || hsnCode || '85000000');
      if (!unit.trim()) setUnit(found.unit || 'Piece');
      if (!imageUrl.trim() && found.imageUrl) setImageUrl(found.imageUrl);
      setLookupNote('AI auto-completed GST, HSN, pricing, SKU & description. Review and save!');
    } catch (err: unknown) {
      setLookupError(err instanceof Error ? err.message : 'AI Fill failed.');
    } finally {
      setFillingSingleAi(false);
    }
  };

  const openPhotoEditor = (target: 'form' | 'lookup', src: string) => {
    setPhotoEditorTarget(target);
    setPhotoEditorSource(src || DEFAULT_IMAGE);
    setPhotoEditorOpen(true);
  };

  const handlePickFormPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setLookupError('Photo must be smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        openPhotoEditor('form', reader.result);
      }
    };
    reader.readAsDataURL(file);
    if (formPhotoInputRef.current) formPhotoInputRef.current.value = '';
  };

  const handleAddSingleProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    if (!codePrefs.autoGenerateOnSave && sku.trim().length < 2) return;
    setSavingSingle(true);
    setSaveSuccess('');
    try {
      const sets = buildExistingCodeSets(products);
      const rawSku = sku.trim().length >= 2
        ? sku.trim()
        : generateSku(sets.skus, { category, prefs: codePrefs });
      const cleanSku = rawSku
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .replace(/-+/g, '-')
        .toUpperCase()
        .slice(0, 40);
      sets.skus.add(cleanSku);

      const rawEsin =
        esinCode.trim().length >= 2
          ? esinCode.trim()
          : codePrefs.autoGenerateOnSave
            ? generateAsin(sets.asins)
            : '';
      const cleanEsin = rawEsin
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .toUpperCase()
        .slice(0, 40);

      const matchedMerchant = merchants.find((m) => m.id === selectedMerchantId);
      const targetId = editingProductId
        ? editingProductId
        : productId.trim().length >= 3
          ? sanitizeId(productId.trim())
          : generateProductId(sets.ids, { sku: cleanSku, category, prefs: codePrefs });
      const safeImg = imageUrl.trim().slice(0, 500) || DEFAULT_IMAGE;

      await onSaveProduct({
        id: targetId,
        sku: cleanSku,
        esinCode: cleanEsin,
        name: name.trim().slice(0, 140),
        category: (category.trim() || 'General').slice(0, 60),
        description: description.trim().slice(0, 1000),
        price: Number(price) || 0,
        mrp: Number(mrp) || Number(price) || 0,
        gstRate: Number(gstRate) || 18,
        hsnCode: (hsnCode.trim() || '999999').slice(0, 20),
        stock: Number(stock) || 0,
        unit: (unit.trim() || 'Piece').slice(0, 30),
        imageUrl: safeImg,
        galleryUrls: Array.from(
          new Set(galleryUrls.map((u) => u.trim()).filter(Boolean)),
        ).slice(0, 8),
        sourceUrl: sourceUrl.trim().slice(0, 500),
        isPublished,
        merchantId: matchedMerchant ? matchedMerchant.id : '',
        merchantName: matchedMerchant ? matchedMerchant.businessName : '',
        variants: variants.filter((v) => v.label.trim() && Number(v.price) > 0),
        wholesaleSlabs: wholesaleSlabs
          .filter((s) => Number(s.minQty) >= 2 && Number(s.price) > 0)
          .sort((a, b) => Number(a.minQty) - Number(b.minQty)),
        batchNo: batchNo.trim().slice(0, 40),
        expiryDate: expiryDate.trim().slice(0, 10),
        ...(Number(weightKg) > 0 ? { weightKg: Math.min(5000, Math.round(Number(weightKg) * 1000) / 1000) } : {}),
        ...(Number(lengthCm) > 0 ? { lengthCm: Math.min(1000, Math.round(Number(lengthCm) * 10) / 10) } : {}),
        ...(Number(widthCm) > 0 ? { widthCm: Math.min(1000, Math.round(Number(widthCm) * 10) / 10) } : {}),
        ...(Number(heightCm) > 0 ? { heightCm: Math.min(1000, Math.round(Number(heightCm) * 10) / 10) } : {}),
      });

      const savedName = name.trim();
      const wasEdit = Boolean(editingProductId);
      resetForm();
      setSaveSuccess(
        wasEdit
          ? `Updated "${savedName}" in inventory.`
          : `Saved "${savedName}" to inventory & storefront.`,
      );
    } finally {
      setSavingSingle(false);
    }
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelStatus('Reading Excel file...');
    try {
      const parsed = await parseExcelProducts(file);
      setSheetRows(parsed);
      setExcelStatus(`Loaded ${parsed.length} rows from ${file.name}. Edit inline below, then click Save to Cloud.`);
    } catch {
      setExcelStatus('Could not parse file. Please upload a valid .xlsx, .xls, or .csv sheet.');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const loadCurrentIntoSpreadsheet = () => {
    setSheetRows(
      products.map((p) => ({
        id: p.id,
        sku: p.sku,
        esinCode: p.esinCode || '',
        name: p.name,
        category: p.category,
        description: p.description || '',
        price: p.price,
        mrp: p.mrp,
        gstRate: p.gstRate,
        hsnCode: p.hsnCode,
        stock: p.stock,
        unit: p.unit,
        imageUrl: p.imageUrl || '',
        sourceUrl: p.sourceUrl || '',
        isPublished: p.isPublished,
      })),
    );
    setExcelStatus(`Loaded ${products.length} live products into the bulk editor.`);
  };

  const updateSheetCell = (
    idx: number,
    field: keyof Omit<Product, 'createdAt' | 'updatedAt'>,
    value: string | number | boolean,
  ) => {
    setSheetRows((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleCommitSheet = async () => {
    if (sheetRows.length === 0) return;
    setCommittingExcel(true);
    try {
      const rowsToSave = codePrefs.autoGenerateOnSave
        ? fillMissingCodesForProducts(sheetRows, products, codePrefs).updated
        : sheetRows;
      setSheetRows(rowsToSave);
      await onBulkUpsertProducts(rowsToSave);
      setExcelStatus(`Saved ${rowsToSave.length} products to your live cloud storefront & POS!`);
    } finally {
      setCommittingExcel(false);
    }
  };

  const pdfProducts = useMemo(
    () =>
      products.filter(
        (p) => p.isPublished && (pdfCategory === 'All' || p.category === pdfCategory),
      ),
    [products, pdfCategory],
  );

  const editableCatalogueItems = useMemo<EditableCatalogueItem[]>(() => {
    const baseItems: EditableCatalogueItem[] = pdfProducts.map((p) => {
      const override = catalogueOverrides[p.id] || {};
      return {
        id: p.id,
        name: override.name ?? p.name,
        category: override.category ?? p.category,
        description: override.description ?? p.description,
        sku: override.sku ?? p.sku,
        hsnCode: override.hsnCode ?? p.hsnCode,
        price: override.price ?? p.price,
        mrp: override.mrp ?? p.mrp,
        gstRate: override.gstRate ?? p.gstRate,
        quantity: override.quantity ?? String(p.stock),
        unit: override.unit ?? p.unit,
        sellerName: override.sellerName ?? (p.merchantName || pdfSellerName || settings.storeName),
        extraInfo: override.extraInfo ?? (p.description || ''),
        imageUrl: override.imageUrl ?? p.imageUrl ?? DEFAULT_IMAGE,
        buyUrl: override.buyUrl ?? p.sourceUrl ?? `${defaultStoreHref}/#/shop?o=product%3A${encodeURIComponent(p.id)}`,
        included: override.included ?? true,
      };
    });
    return [...customCatalogueItems, ...baseItems];
  }, [pdfProducts, catalogueOverrides, customCatalogueItems, pdfSellerName, settings.storeName, defaultStoreHref]);

  const selectedCatalogueItems = useMemo(
    () => editableCatalogueItems.filter((it) => it.included),
    [editableCatalogueItems],
  );

  const hasCatalogueCustomizations =
    Object.keys(catalogueOverrides).length > 0 ||
    customCatalogueItems.length > 0 ||
    Boolean(pdfBannerImageUrl) ||
    pdfSellerName !== settings.storeName;

  const updateCatalogueItem = (id: string, patch: Partial<EditableCatalogueItem>) => {
    const isCustom = customCatalogueItems.some((item) => item.id === id);
    if (isCustom) {
      setCustomCatalogueItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
      return;
    }
    setCatalogueOverrides((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), ...patch },
    }));
  };

  const handleAddCustomCatalogueItem = () => {
    const id = `custom-cat-${Date.now()}`;
    const newItem: EditableCatalogueItem = {
      id,
      name: 'Custom Wholesale Product',
      category: pdfCategory === 'All' ? 'General' : pdfCategory,
      sku: `VB-CUST-${String(customCatalogueItems.length + 1).padStart(2, '0')}`,
      hsnCode: '85000000',
      price: 499,
      mrp: 699,
      gstRate: 18,
      quantity: '10',
      unit: 'Piece',
      sellerName: pdfSellerName || settings.storeName,
      extraInfo: 'Custom rate & bulk dispatch available',
      imageUrl: DEFAULT_IMAGE,
      included: true,
      isCustom: true,
    };
    setCustomCatalogueItems((prev) => [newItem, ...prev]);
    setCatalogueViewMode('edit');
    setPdfStatusMessage('New custom item added. Customize its photo, price, qty, seller, and extra notes.');
  };

  const handleRemoveCustomCatalogueItem = (id: string) => {
    setCustomCatalogueItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetCatalogueCustomizations = () => {
    setCatalogueOverrides({});
    setCustomCatalogueItems([]);
    setPdfBannerImageUrl('');
    setPdfSellerName(settings.storeName);
    setPdfSellerPhone(`+${settings.whatsappNumber}`);
    setPdfExtraNote('Bulk orders & GST billing available. Prices valid for current stock.');
    setPdfStatusMessage('Catalogue customizations reset to storefront defaults.');
  };

  const handlePickPdfBannerImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setPdfStatusMessage('Logo/Banner image must be smaller than 4.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        setPdfBannerImageUrl(dataUrl);
        setPdfStatusMessage('Catalogue logo/banner image added.');
      }
    };
    reader.readAsDataURL(file);
    if (pdfBannerInputRef.current) pdfBannerInputRef.current.value = '';
  };

  const handlePickPdfItemImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetItemId = pendingPdfPhotoItemIdRef.current;
    if (!file || !targetItemId) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setPdfStatusMessage('Product image must be smaller than 4.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        updateCatalogueItem(targetItemId, { imageUrl: dataUrl });
        setPdfStatusMessage('Updated item photo for PDF catalogue.');
      }
    };
    reader.readAsDataURL(file);
    if (pdfItemPhotoInputRef.current) pdfItemPhotoInputRef.current.value = '';
  };

  const handleDownloadCustomPdf = async () => {
    if (selectedCatalogueItems.length === 0) return;
    setGeneratingPdf(true);
    setPdfStatusMessage('');
    try {
      await downloadProductCataloguePdf(selectedCatalogueItems, settings, {
        title: pdfTitle,
        subtitle: pdfSubtitle,
        sellerName: pdfSellerName,
        sellerPhone: pdfSellerPhone,
        extraHeaderNote: pdfExtraNote,
        bannerImageUrl: pdfBannerImageUrl,
        includeImages,
        includeQuantity,
        includeSellerColumn,
        includeExtraInfo,
        includeMrp,
        includeGst,
        includeSku,
        includeBuyButton,
        buyButtonLabel,
        customLinks: pdfCustomLinks,
        layoutMode: pdfLayoutMode,
        pageOrientation: pdfPageOrientation,
        cardDirection: pdfCardDirection,
      });
      setPdfStatusMessage(`Downloaded PDF catalogue with ${selectedCatalogueItems.length} customized items.`);
    } catch (err) {
      setPdfStatusMessage(
        err instanceof Error ? err.message : 'Failed to generate PDF catalogue.',
      );
    } finally {
      setGeneratingPdf(false);
    }
  };

  const browserSearchHref = `https://www.google.com/search?q=${encodeURIComponent(
    importQuery.trim() || name.trim() || sku.trim() || esinCode.trim() || 'Indian kitchen product price',
  )}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900">
            Products, Smart Link/Image/SKU Import &amp; PDF Catalogue
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Import products from any website URL, image, or Name/SKU/ESIN search, edit &amp; correct details, or manage bulk Excel sheets.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
          <button
            onClick={() => setSubTab('catalog')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'catalog' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            Catalog ({products.length})
          </button>
          <button
            onClick={() => {
              setSubTab('excel');
              if (sheetRows.length === 0 && products.length > 0) loadCurrentIntoSpreadsheet();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'excel' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel Upload &amp; Edit
          </button>
          <button
            onClick={() => setSubTab('pdf')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'pdf' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            PDF Catalogue Generator
          </button>
          <button
            onClick={() => setSubTab('grn_tax')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'grn_tax' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            <PackagePlus className="w-3.5 h-3.5" />
            GRN, Waitlist &amp; GSTR-1
          </button>
          <button
            onClick={() => setSubTab('bundles_bulk')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'bundles_bulk' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Bundles &amp; Bulk Pricing
          </button>
          <button
            onClick={() => setSubTab('stock_audit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'stock_audit' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Stock Audit &amp; Margins
          </button>
        </div>
      </div>

      {subTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Smart Auto-Importer + Editable Add/Correct Form */}
          <div className="lg:col-span-5 space-y-4">
            {/* Smart Auto-Import Box */}
            <div className="bg-white border border-emerald-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-700" />
                  Smart Auto-Fill (Link / Image / Search / SKU / ESIN)
                </h3>
                <a
                  href={browserSearchHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline"
                >
                  <Globe className="w-3 h-3" />
                  Open Browser Search
                </a>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-stone-100 rounded-lg text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setImportMode('url');
                    setLookupError('');
                  }}
                  className={`py-1.5 px-2 rounded-md inline-flex items-center justify-center gap-1 transition-colors ${
                    importMode === 'url' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  Website Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportMode('image');
                    setLookupError('');
                  }}
                  className={`py-1.5 px-2 rounded-md inline-flex items-center justify-center gap-1 transition-colors ${
                    importMode === 'image' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  <ImageIcon className="w-3 h-3" />
                  Photo / Image
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportMode('search');
                    setLookupError('');
                  }}
                  className={`py-1.5 px-2 rounded-md inline-flex items-center justify-center gap-1 transition-colors ${
                    importMode === 'search' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  <Search className="w-3 h-3" />
                  Name / SKU / ESIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportMode('ai_builder');
                    setLookupError('');
                  }}
                  className={`py-1.5 px-2 rounded-md inline-flex items-center justify-center gap-1 transition-colors ${
                    importMode === 'ai_builder'
                      ? 'bg-emerald-900 text-white shadow-xs'
                      : 'text-emerald-900 hover:bg-emerald-50'
                  }`}
                >
                  <Wand2 className="w-3 h-3" />
                  AI Inventory
                </button>
              </div>

              {importMode === 'url' && (
                <div className="space-y-2">
                  <input
                    type="url"
                    value={importUrl}
                    onChange={(e) => setImportUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSmartLookup();
                      }
                    }}
                    placeholder="Paste Amazon, Flipkart, Meesho, or any website product link..."
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                  <input
                    type="text"
                    value={importHint}
                    onChange={(e) => setImportHint(e.target.value)}
                    placeholder="Optional SKU / ESIN or price note..."
                    className="w-full px-3 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                </div>
              )}

              {importMode === 'image' && (
                <div className="space-y-2">
                  <input
                    ref={lookupImageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePickLookupImage}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => lookupImageInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-stone-100 border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-200 shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Image
                    </button>
                    <input
                      type="url"
                      value={importImageUrl}
                      onChange={(e) => {
                        setImportImageUrl(e.target.value);
                        if (e.target.value.trim().startsWith('http')) {
                          setImportImagePreview(e.target.value.trim());
                          setImportImageBase64('');
                        }
                      }}
                      placeholder="...or paste image URL (https://...)"
                      className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-800"
                    />
                  </div>
                  {importImagePreview && (
                    <div className="flex items-center gap-3 p-2 bg-stone-50 border border-stone-200 rounded-lg">
                      <img
                        src={importImagePreview}
                        alt="Uploaded product preview"
                        className="w-12 h-12 object-cover rounded border border-stone-200"
                      />
                      <div className="flex-1 min-w-0 text-[11px] text-stone-600">
                        Ready to scan photo or edit &amp; remove background directly.
                      </div>
                      <button
                        type="button"
                        onClick={() => openPhotoEditor('lookup', importImagePreview)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white text-[11px] font-semibold rounded-md hover:bg-emerald-950 shrink-0"
                      >
                        <Scissors className="w-3 h-3" />
                        Edit / Remove BG
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImportImagePreview('');
                          setImportImageBase64('');
                          setImportImageUrl('');
                        }}
                        className="text-[11px] text-stone-500 hover:text-red-700"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  <input
                    type="text"
                    value={importHint}
                    onChange={(e) => setImportHint(e.target.value)}
                    placeholder="Optional hint (e.g. brand name, weight, SKU)..."
                    className="w-full px-3 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                </div>
              )}

              {importMode === 'search' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={importQuery}
                    onChange={(e) => setImportQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSmartLookup();
                      }
                    }}
                    placeholder="Type Product Name, SKU Code, or ASIN / ESIN / Barcode..."
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                  <p className="text-[11px] text-stone-500">
                    Examples: <span className="font-mono">Prestige Electric Kettle 1.5L</span>,{' '}
                    <span className="font-mono">B08X6N5J9Y</span>, or SKU{' '}
                    <span className="font-mono">PHL-HL7756</span>
                  </p>
                </div>
              )}

              {importMode === 'ai_builder' && (
                <div className="space-y-2.5">
                  <textarea
                    rows={2}
                    value={aiInventoryPrompt}
                    onChange={(e) => setAiInventoryPrompt(e.target.value)}
                    placeholder="Describe products or paste a list (e.g. '5 Kirana grocery staples: Atta 5kg, Basmati Rice, Mustard Oil, Sugar, Tea' or '4 Mobile accessories')"
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-stone-600 font-medium">Number of items to create:</span>
                    <select
                      value={aiInventoryCount}
                      onChange={(e) => setAiInventoryCount(Number(e.target.value))}
                      className="px-2.5 py-1 border border-stone-200 rounded-md bg-white font-semibold"
                    >
                      <option value={3}>3 Products</option>
                      <option value={5}>5 Products</option>
                      <option value={8}>8 Products</option>
                      <option value={10}>10 Products</option>
                    </select>
                  </div>
                </div>
              )}

              {importMode === 'ai_builder' ? (
                <button
                  type="button"
                  disabled={lookingUp}
                  onClick={handleGenerateAiInventory}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
                >
                  {lookingUp ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Building AI Inventory...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      Generate {aiInventoryCount} Inventory Items with AI
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={lookingUp}
                  onClick={handleSmartLookup}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800 disabled:opacity-50"
                >
                  {lookingUp ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Fetching Product Details...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Fetch &amp; Fill Product Form
                    </>
                  )}
                </button>
              )}

              {aiGeneratedItems.length > 0 && (
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-900">
                      AI Draft Inventory ({aiGeneratedItems.length})
                    </span>
                    <button
                      type="button"
                      disabled={savingAiBatch}
                      onClick={handleAddAllAiInventory}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
                    >
                      <Save className="w-3 h-3" />
                      {savingAiBatch ? 'Saving...' : 'Add All to Inventory'}
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {aiGeneratedItems.map((item, idx) => (
                      <div
                        key={`${item.sku}-${idx}`}
                        className="p-2 bg-white border border-stone-200 rounded-lg flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-stone-900 truncate">{item.name}</p>
                          <p className="text-stone-500 font-mono truncate">
                            {item.sku} · {formatINR(item.price)} · GST {item.gstRate}% · HSN {item.hsnCode}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadDraftIntoForm(item)}
                            className="px-2 py-1 border border-stone-200 rounded text-[10px] font-semibold text-stone-700 hover:bg-stone-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAiGeneratedItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-stone-400 hover:text-red-700"
                            title="Remove draft"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lookupError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-800">
                  {lookupError}
                </div>
              )}

              {lookupNote && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-950 space-y-1.5">
                  <p>{lookupNote}</p>
                  {lookupSources.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1 border-t border-emerald-200/70">
                      {lookupSources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-900 underline"
                        >
                          <ExternalLink className="w-2.5 h-2.5" />
                          {src.title ? src.title.slice(0, 28) : new URL(src.url).hostname}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Editable & Correctable Product Form */}
            <form
              onSubmit={handleAddSingleProduct}
              className="bg-white border border-stone-200 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
                  {editingProductId ? (
                    <>
                      <Pencil className="w-4 h-4 text-emerald-800" />
                      Edit &amp; Correct Product
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 text-emerald-800" />
                      Add / Review Product
                    </>
                  )}
                </h3>
                {(editingProductId || name || sku || esinCode) && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-stone-900"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>

              {saveSuccess && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{saveSuccess}</span>
                </div>
              )}

              {/* Auto-ID Rules & 1-Click Generator */}
              <CollapsibleGroup
                title="Auto-Generate IDs, SKUs & ASINs"
                subtitle={`Format: ${codePrefs.idPrefix}_… · ${codePrefs.skuPrefix}-${codePrefs.includeCategoryInSku ? 'CAT-' : ''}001 · B0XXXXXXXX`}
                badge={codePrefs.autoGenerateOnSave ? 'Auto ON' : 'Manual'}
                badgeTone={codePrefs.autoGenerateOnSave ? 'emerald' : 'stone'}
                icon={Hash}
                compact
                defaultOpen={false}
              >
                <div className="space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="text-stone-600 font-medium">
                      SKU Prefix
                      <input
                        maxLength={6}
                        value={codePrefs.skuPrefix}
                        onChange={(e) =>
                          updateCodePrefs({
                            skuPrefix: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase(),
                          })
                        }
                        placeholder="VB"
                        className="mt-1 w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                    <label className="text-stone-600 font-medium">
                      Product ID Prefix
                      <input
                        maxLength={10}
                        value={codePrefs.idPrefix}
                        onChange={(e) =>
                          updateCodePrefs({
                            idPrefix: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toLowerCase(),
                          })
                        }
                        placeholder="prod"
                        className="mt-1 w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700">
                      <input
                        type="checkbox"
                        checked={codePrefs.includeCategoryInSku}
                        onChange={(e) =>
                          updateCodePrefs({ includeCategoryInSku: e.target.checked })
                        }
                      />
                      Include 3-letter category in SKU
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700">
                      <input
                        type="checkbox"
                        checked={codePrefs.autoGenerateOnSave}
                        onChange={(e) =>
                          updateCodePrefs({ autoGenerateOnSave: e.target.checked })
                        }
                      />
                      Auto-fill blank codes on Save
                    </label>
                  </div>
                </div>
              </CollapsibleGroup>

              <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-stone-700">
                    Product Identifiers
                  </span>
                  <button
                    type="button"
                    onClick={() => handleGenerateAllCodes(false)}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-900 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                    data-testid="auto-generate-all-ids-btn"
                  >
                    <Wand2 className="w-3 h-3" />
                    Auto-Generate All
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-medium text-stone-500">
                      Product ID {editingProductId ? '(locked on edit)' : '(auto if blank)'}
                    </label>
                    {!editingProductId && (
                      <button
                        type="button"
                        onClick={handleGenerateSingleId}
                        className="text-[10px] font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                      >
                        Auto ID
                      </button>
                    )}
                  </div>
                  <input
                    value={productId}
                    disabled={Boolean(editingProductId)}
                    onChange={(e) =>
                      setProductId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
                    }
                    placeholder="e.g. prod_vb-kit-001"
                    className="w-full px-3 py-1.5 text-xs font-mono border border-stone-200 bg-white rounded-lg disabled:bg-stone-100 disabled:text-stone-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-medium text-stone-500">
                        SKU Code {!codePrefs.autoGenerateOnSave ? '*' : ''}
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateSingleSku}
                        className="text-[10px] font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                      >
                        Auto SKU
                      </button>
                    </div>
                    <input
                      required={!codePrefs.autoGenerateOnSave}
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="e.g. VB-KIT-001"
                      className="w-full px-3 py-1.5 text-xs font-mono border border-stone-200 bg-white rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-medium text-stone-500">
                        ASIN / ESIN / Barcode
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateSingleAsin}
                        className="text-[10px] font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                      >
                        Auto ASIN
                      </button>
                    </div>
                    <input
                      value={esinCode}
                      onChange={(e) => setEsinCode(e.target.value)}
                      placeholder="e.g. B0K7M4P9X2"
                      className="w-full px-3 py-1.5 text-xs font-mono border border-stone-200 bg-white rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-medium text-stone-500">Product Name *</label>
                  <button
                    type="button"
                    disabled={fillingSingleAi}
                    onClick={handleAiAutoFillFormFields}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-900 hover:underline disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    {fillingSingleAi ? 'Filling...' : 'AI Fill Details'}
                  </button>
                </div>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Product Name *"
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">Category *</label>
                  <input
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Category"
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">HSN Code</label>
                  <input
                    value={hsnCode}
                    onChange={(e) => setHsnCode(e.target.value)}
                    placeholder="HSN Code"
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">Price ₹ *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="Price ₹"
                    className="w-full px-2.5 py-2 text-xs font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">MRP ₹</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    placeholder="MRP ₹"
                    className="w-full px-2.5 py-2 text-xs font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">GST Rate</label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                    className="w-full px-2 py-2 text-xs border border-stone-200 rounded-lg bg-white"
                  >
                    <option value="0">0% GST</option>
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST</option>
                    <option value="28">28% GST</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    placeholder="Stock"
                    className="w-full px-2.5 py-2 text-xs font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">Unit</label>
                  <input
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="Unit (Piece / Pack / Kg)"
                    className="w-full px-2.5 py-2 text-xs border border-stone-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-2.5 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-12 h-12 rounded-lg overflow-hidden border border-stone-200 bg-white shrink-0">
                    <ProductImage
                      src={imageUrl || importImagePreview || DEFAULT_IMAGE}
                      alt={name || 'Preview'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="block text-[10px] font-medium text-stone-500 mb-1">
                      Product Image URL (or Upload / Edit / Remove BG)
                    </label>
                    <input
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://... or /uploads/..."
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
                <input
                  ref={formPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickFormPhoto}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => formPhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-stone-300 text-stone-800 text-[11px] font-semibold rounded-lg hover:bg-stone-100"
                  >
                    <Upload className="w-3 h-3" />
                    Upload &amp; Edit Photo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openPhotoEditor('form', imageUrl || importImagePreview || DEFAULT_IMAGE)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-950"
                  >
                    <Scissors className="w-3 h-3" />
                    Edit Photo &amp; Remove BG
                  </button>
                </div>

                {/* Additional Gallery Images (max 8) */}
                <div className="pt-2 border-t border-stone-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-stone-600">
                      Gallery Images ({galleryUrls.length}/8)
                    </span>
                    <button
                      type="button"
                      disabled={galleryUrls.length >= 8}
                      onClick={() => setGalleryUrls((prev) => [...prev, ''])}
                      className="text-[10px] font-semibold text-emerald-900 hover:underline disabled:opacity-40 whitespace-nowrap"
                    >
                      + Add Image URL
                    </button>
                  </div>
                  {galleryUrls.map((url, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        value={url}
                        onChange={(e) =>
                          setGalleryUrls((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item)),
                          )
                        }
                        placeholder={`Additional image ${idx + 1} URL (https://...)`}
                        className="flex-1 px-2.5 py-1 text-[11px] border border-stone-200 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryUrls((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove gallery image ${idx + 1}`}
                        className="p-1 text-stone-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-medium text-stone-500 mb-1">
                  Source Website Link (optional)
                </label>
                <input
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg"
                />
              </div>

              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Product description..."
                className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
              />

              {/* Variants Editor */}
              <div className="border border-stone-200 rounded-lg p-2.5 space-y-2 bg-stone-50/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-stone-800">
                    Variants (Size / Weight / Color)
                  </span>
                  <button
                    type="button"
                    disabled={variants.length >= 12}
                    onClick={() =>
                      setVariants((prev) => [
                        ...prev,
                        { label: '', price: Number(price) || 0, mrp: Number(mrp) || 0 },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-900 hover:underline disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                    Add Variant
                  </button>
                </div>
                {variants.length > 0 && (
                  <div className="space-y-1.5">
                    {variants.map((v, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center text-[11px]">
                        <input
                          placeholder="500g / L / Red"
                          value={v.label}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, label: e.target.value } : row,
                              ),
                            )
                          }
                          className="col-span-5 px-2 py-1 border border-stone-200 rounded bg-white"
                        />
                        <input
                          type="number"
                          min={1}
                          placeholder="Price"
                          value={v.price || ''}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, price: Number(e.target.value) } : row,
                              ),
                            )
                          }
                          className="col-span-3 px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                        />
                        <input
                          type="number"
                          min={0}
                          placeholder="MRP"
                          value={v.mrp || ''}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, mrp: Number(e.target.value) } : row,
                              ),
                            )
                          }
                          className="col-span-3 px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove variant"
                          className="col-span-1 p-1 text-stone-400 hover:text-rose-600 flex justify-center"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Wholesale Slabs Editor */}
              <div className="border border-stone-200 rounded-lg p-2.5 space-y-2 bg-stone-50/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-stone-800">
                    Wholesale Slab Pricing (Bulk Qty)
                  </span>
                  <button
                    type="button"
                    disabled={wholesaleSlabs.length >= 8}
                    onClick={() =>
                      setWholesaleSlabs((prev) => [
                        ...prev,
                        { minQty: 5, price: Math.max(1, Math.round((Number(price) || 100) * 0.9)) },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-900 hover:underline disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                    Add Slab
                  </button>
                </div>
                {wholesaleSlabs.length > 0 && (
                  <div className="space-y-1.5">
                    {wholesaleSlabs.map((s, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center text-[11px]">
                        <input
                          type="number"
                          min={2}
                          placeholder="Min Qty"
                          value={s.minQty || ''}
                          onChange={(e) =>
                            setWholesaleSlabs((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, minQty: Number(e.target.value) } : row,
                              ),
                            )
                          }
                          className="col-span-5 px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                        />
                        <input
                          type="number"
                          min={1}
                          placeholder="Unit Price ₹"
                          value={s.price || ''}
                          onChange={(e) =>
                            setWholesaleSlabs((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, price: Number(e.target.value) } : row,
                              ),
                            )
                          }
                          className="col-span-6 px-2 py-1 border border-stone-200 rounded bg-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setWholesaleSlabs((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove wholesale slab"
                          className="col-span-1 p-1 text-stone-400 hover:text-rose-600 flex justify-center"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Batch & Expiry Date (Tracked inside Overview Expiry Alerts card) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">
                    Batch No (Optional)
                  </label>
                  <input
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    placeholder="e.g. B-2026-04"
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-stone-500 mb-1">
                    Expiry Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg bg-white"
                  />
                </div>
              </div>

              {/* Optional Parcel Weight & Box Dimensions for Delivery Charge Calculation */}
              <div className="p-2.5 rounded-lg border border-stone-200 bg-stone-50/70 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-stone-800">
                    वज़न व बॉक्स डाइमेंशन (डिलीवरी चार्ज हेतु)
                  </span>
                  <span className="text-[10px] text-stone-500">
                    खाली = ऑटो अनुमान
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                      वज़न (kg)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="5000"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="0.5"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                      लंबाई (cm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1000"
                      value={lengthCm}
                      onChange={(e) => setLengthCm(e.target.value)}
                      placeholder="15"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                      चौड़ाई (cm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1000"
                      value={widthCm}
                      onChange={(e) => setWidthCm(e.target.value)}
                      placeholder="12"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                      ऊँचाई (cm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1000"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      placeholder="8"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {merchants.length > 0 && (
                <select
                  value={selectedMerchantId}
                  onChange={(e) => setSelectedMerchantId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white"
                >
                  <option value="">Owner: Main Store ({settings.storeName})</option>
                  {merchants.map((m) => (
                    <option key={m.id} value={m.id}>
                      Merchant: {m.businessName}
                    </option>
                  ))}
                </select>
              )}

              <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                Publish live on Storefront immediately
              </label>

              <button
                disabled={savingSingle}
                type="submit"
                className="w-full py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
              >
                {savingSingle
                  ? 'Saving...'
                  : editingProductId
                    ? 'Update Product in Inventory'
                    : 'Save Product to Storefront & POS'}
              </button>
            </form>
          </div>

          {/* Right Column: Searchable Inventory Table with Edit & Delete */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-stone-900">
                  Product Inventory ({filteredInventory.length})
                </h3>
                <p className="text-[11px] text-stone-500">
                  Click Edit on any product to update Product ID, SKU, ASIN, price, GST, or image.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={fillingMissingCodes || products.length === 0}
                  onClick={() => void handleBackfillInventoryCodes()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
                  data-testid="backfill-missing-codes-btn"
                >
                  {fillingMissingCodes ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {missingCodesCount > 0
                    ? `Fill Missing (${missingCodesCount})`
                    : 'Verify All IDs'}
                </button>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Filter Name, ID, SKU, ASIN..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-stone-200 rounded-lg w-48 sm:w-52 focus:outline-none focus:border-emerald-800"
                  />
                </div>
              </div>
            </div>
            {bulkCodeNotice && (
              <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-100 text-xs text-emerald-900 flex items-center gap-2">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{bulkCodeNotice}</span>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left">
                    <th className="py-3 px-4 font-medium">Product / SKU / ESIN</th>
                    <th className="py-3 px-3 font-medium">HSN / GST</th>
                    <th className="py-3 px-3 font-medium text-right">Price</th>
                    <th className="py-3 px-3 font-medium text-right">Stock</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {filteredInventory.map((p) => (
                    <tr
                      key={p.id}
                      className={`hover:bg-stone-50/70 ${
                        editingProductId === p.id ? 'bg-emerald-50/60' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-md overflow-hidden border border-stone-200 bg-stone-100 shrink-0">
                            <ProductImage
                              src={p.imageUrl}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-900 truncate max-w-[220px]">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              <span className="font-mono">{p.sku}</span>
                              {p.esinCode ? ` · ASIN: ${p.esinCode}` : ' · ASIN missing'}
                              {` · ${p.category}`}
                              {p.merchantName ? ` · ${p.merchantName}` : ''}
                            </p>
                            <p className="text-[10px] font-mono text-stone-400 truncate max-w-[240px]">
                              ID: {p.id}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-stone-600">
                        {p.hsnCode} · {p.gstRate}%
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-stone-900">
                        {formatINR(p.price)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {p.stock} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleLoadProductForEdit(p)}
                          className="p-1.5 text-stone-500 hover:text-emerald-900 mr-1"
                          title="Edit / Correct product"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(p.id)}
                          className="p-1.5 text-stone-400 hover:text-red-700"
                          title="Delete product"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'excel' && (
        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelUpload}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Excel (.xlsx / .csv)
              </button>
              <button
                onClick={downloadExcelTemplate}
                className="inline-flex items-center gap-2 px-3.5 py-2 border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample Template
              </button>
              <button
                onClick={() => exportProductsToExcel(products)}
                className="inline-flex items-center gap-2 px-3.5 py-2 border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export Catalog to Excel
              </button>
              <button
                onClick={loadCurrentIntoSpreadsheet}
                className="px-3 py-2 text-xs font-medium text-stone-600 hover:text-stone-900"
              >
                Load Live Catalog
              </button>
              <button
                type="button"
                disabled={sheetRows.length === 0}
                onClick={handleAutoFillSheetCodes}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-40 whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Auto-Fill IDs / SKUs / ASINs
              </button>
            </div>

            <button
              disabled={committingExcel || sheetRows.length === 0}
              onClick={handleCommitSheet}
              className="inline-flex items-center gap-2 px-4 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800 disabled:opacity-40"
            >
              <Save className="w-3.5 h-3.5" />
              {committingExcel ? 'Saving to Cloud...' : `Save All (${sheetRows.length}) to Cloud`}
            </button>
          </div>

          {excelStatus && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{excelStatus}</span>
            </div>
          )}

          <div className="overflow-x-auto border border-stone-200 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left">
                  <th className="py-2.5 px-3 font-medium">Product ID</th>
                  <th className="py-2.5 px-3 font-medium">SKU</th>
                  <th className="py-2.5 px-3 font-medium">ASIN / ESIN</th>
                  <th className="py-2.5 px-3 font-medium">Product Name</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Price ₹</th>
                  <th className="py-2.5 px-3 font-medium">MRP ₹</th>
                  <th className="py-2.5 px-3 font-medium">GST %</th>
                  <th className="py-2.5 px-3 font-medium">HSN</th>
                  <th className="py-2.5 px-3 font-medium">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {sheetRows.map((row, idx) => (
                  <tr key={row.id + idx}>
                    <td className="p-1.5">
                      <input
                        value={row.id}
                        onChange={(e) =>
                          updateSheetCell(idx, 'id', e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
                        }
                        className="w-28 px-2 py-1 font-mono text-[11px] border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        value={row.sku}
                        onChange={(e) => updateSheetCell(idx, 'sku', e.target.value)}
                        className="w-24 px-2 py-1 font-mono border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        value={row.esinCode || ''}
                        onChange={(e) => updateSheetCell(idx, 'esinCode', e.target.value)}
                        className="w-24 px-2 py-1 font-mono border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        value={row.name}
                        onChange={(e) => updateSheetCell(idx, 'name', e.target.value)}
                        className="w-48 px-2 py-1 border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        value={row.category}
                        onChange={(e) => updateSheetCell(idx, 'category', e.target.value)}
                        className="w-32 px-2 py-1 border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        value={row.price}
                        onChange={(e) => updateSheetCell(idx, 'price', Number(e.target.value) || 0)}
                        className="w-20 px-2 py-1 font-mono border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        value={row.mrp}
                        onChange={(e) => updateSheetCell(idx, 'mrp', Number(e.target.value) || 0)}
                        className="w-20 px-2 py-1 font-mono border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        value={row.gstRate}
                        onChange={(e) => updateSheetCell(idx, 'gstRate', Number(e.target.value) || 0)}
                        className="w-16 px-2 py-1 font-mono border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        value={row.hsnCode}
                        onChange={(e) => updateSheetCell(idx, 'hsnCode', e.target.value)}
                        className="w-24 px-2 py-1 font-mono border border-stone-200 rounded"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        value={row.stock}
                        onChange={(e) => updateSheetCell(idx, 'stock', Number(e.target.value) || 0)}
                        className="w-16 px-2 py-1 font-mono border border-stone-200 rounded"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'pdf' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Hidden local file inputs for catalogue logo and per-item images */}
          <input
            ref={pdfBannerInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickPdfBannerImage}
            className="hidden"
          />
          <input
            ref={pdfItemPhotoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickPdfItemImage}
            className="hidden"
          />

          {/* Left Column: Global Catalogue Settings, Logo/Image & Custom Columns */}
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-stone-900">PDF Catalogue Settings &amp; Branding</h3>
              {hasCatalogueCustomizations && (
                <button
                  type="button"
                  onClick={handleResetCatalogueCustomizations}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-stone-900"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            {/* Catalogue Header Logo / Image Upload + Photo Editor */}
            <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                  Catalogue Logo / Cover Image
                </span>
                {pdfBannerImageUrl && (
                  <button
                    type="button"
                    onClick={() => setPdfBannerImageUrl('')}
                    className="inline-flex items-center gap-0.5 text-[11px] text-rose-700 hover:underline"
                  >
                    <X className="w-3 h-3" />
                    Remove
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-lg border border-stone-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                  {pdfBannerImageUrl ? (
                    <ProductImage
                      src={pdfBannerImageUrl}
                      alt="Catalogue logo"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Store className="w-5 h-5 text-stone-300" />
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => pdfBannerInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-stone-300 text-stone-800 text-[11px] font-semibold rounded-md hover:bg-stone-100"
                    >
                      <Upload className="w-3 h-3" />
                      Upload Logo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoEditorTarget('pdf_banner');
                        setPhotoEditorSource(pdfBannerImageUrl || DEFAULT_IMAGE);
                        setPhotoEditorOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-semibold rounded-md hover:bg-emerald-100"
                    >
                      <Scissors className="w-3 h-3" />
                      Edit / Remove BG
                    </button>
                  </div>
                  <input
                    value={pdfBannerImageUrl}
                    onChange={(e) => setPdfBannerImageUrl(e.target.value)}
                    placeholder="Or paste logo / banner image URL..."
                    className="w-full px-2.5 py-1 text-[11px] border border-stone-200 rounded-md bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Catalogue Headline</label>
                <input
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Subtitle / Offer Tagline</label>
                <input
                  value={pdfSubtitle}
                  onChange={(e) => setPdfSubtitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Seller / Business Name</label>
                  <input
                    value={pdfSellerName}
                    onChange={(e) => setPdfSellerName(e.target.value)}
                    placeholder="Your shop or seller name"
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Seller Contact / WhatsApp</label>
                  <input
                    value={pdfSellerPhone}
                    onChange={(e) => setPdfSellerPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
                  />
                </div>
              </div>

              {merchants.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-stone-500">Quick Seller:</span>
                  <button
                    type="button"
                    onClick={() => setPdfSellerName(settings.storeName)}
                    className={`px-2 py-0.5 text-[11px] rounded border ${
                      pdfSellerName === settings.storeName
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200'
                    }`}
                  >
                    {settings.storeName}
                  </button>
                  {merchants.slice(0, 4).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setPdfSellerName(m.businessName);
                        if (m.phone) setPdfSellerPhone(m.phone);
                      }}
                      className={`px-2 py-0.5 text-[11px] rounded border ${
                        pdfSellerName === m.businessName
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-stone-50 text-stone-700 border-stone-200'
                      }`}
                    >
                      {m.businessName}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Extra Note / Payment &amp; Delivery Terms
                </label>
                <textarea
                  rows={2}
                  value={pdfExtraNote}
                  onChange={(e) => setPdfExtraNote(e.target.value)}
                  placeholder="MOQ, transport info, festival discount or payment terms..."
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Category Filter</label>
                <select
                  value={pdfCategory}
                  onChange={(e) => setPdfCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* PDF Columns & Display Options */}
            <div className="pt-2 border-t border-stone-100 space-y-3">
              <p className="text-[11px] font-semibold text-stone-600 uppercase tracking-wide">
                Columns &amp; Elements in PDF
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs text-stone-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeImages}
                    onChange={(e) => setIncludeImages(e.target.checked)}
                  />
                  Product Images
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeQuantity}
                    onChange={(e) => setIncludeQuantity(e.target.checked)}
                  />
                  Quantity / Pack
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSellerColumn}
                    onChange={(e) => setIncludeSellerColumn(e.target.checked)}
                  />
                  Seller Name
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeExtraInfo}
                    onChange={(e) => setIncludeExtraInfo(e.target.checked)}
                  />
                  Extra Specs / Notes
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={includeMrp} onChange={(e) => setIncludeMrp(e.target.checked)} />
                  MRP Column
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={includeGst} onChange={(e) => setIncludeGst(e.target.checked)} />
                  GST % Column
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={includeSku} onChange={(e) => setIncludeSku(e.target.checked)} />
                  SKU &amp; HSN Codes
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-emerald-900">
                  <input
                    type="checkbox"
                    checked={includeBuyButton}
                    onChange={(e) => {
                      setIncludeBuyButton(e.target.checked);
                      persistPdfPrefs({ includeBuyButton: e.target.checked });
                    }}
                  />
                  बाय बटन (Buy Button)
                </label>
              </div>

              {includeBuyButton && (
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    बाय बटन का नाम (Button Label)
                  </label>
                  <input
                    type="text"
                    value={buyButtonLabel}
                    maxLength={24}
                    onChange={(e) => {
                      setBuyButtonLabel(e.target.value);
                      persistPdfPrefs({ buyButtonLabel: e.target.value });
                    }}
                    placeholder="अभी खरीदें"
                    className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white"
                  />
                </div>
              )}

              {/* Product Layout Mode (Box Form vs Table) */}
              <div className="pt-2 border-t border-stone-100 space-y-2">
                <p className="text-[11px] font-semibold text-stone-600">
                  प्रोडक्ट लेआउट (पेज के ऊपर बॉक्स फॉर्म / टेबल)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPdfLayoutMode('box');
                      persistPdfPrefs({ layoutMode: 'box' });
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      pdfLayoutMode === 'box'
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    बॉक्स फॉर्म (Box)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfLayoutMode('table');
                      persistPdfPrefs({ layoutMode: 'table' });
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      pdfLayoutMode === 'table'
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <Rows3 className="w-3.5 h-3.5" />
                    टेबल लिस्ट (Table)
                  </button>
                </div>
              </div>

              {/* Page Orientation: Vertical (Portrait) vs Horizontal (Landscape) */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-stone-600">
                  पेज दिशा (वर्टिकल / होरिजेंटल)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPdfPageOrientation('portrait');
                      persistPdfPrefs({ pageOrientation: 'portrait' });
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      pdfPageOrientation === 'portrait'
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    वर्टिकल (Portrait)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfPageOrientation('landscape');
                      persistPdfPrefs({ pageOrientation: 'landscape' });
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      pdfPageOrientation === 'landscape'
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    होरिजेंटल (Landscape)
                  </button>
                </div>
              </div>

              {/* Product Card Direction (when Box Form is selected) */}
              {pdfLayoutMode === 'box' && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-stone-600">
                    प्रोडक्ट बॉक्स दिशा (Card Direction)
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPdfCardDirection('vertical');
                        persistPdfPrefs({ cardDirection: 'vertical' });
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        pdfCardDirection === 'vertical'
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      वर्टिकल कार्ड
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPdfCardDirection('horizontal');
                        persistPdfPrefs({ cardDirection: 'horizontal' });
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        pdfCardDirection === 'horizontal'
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      होरिजेंटल कार्ड
                    </button>
                  </div>
                </div>
              )}

              {/* Custom Links & Buy Buttons Manager (ON/OFF, Add, Edit, Delete) */}
              <div className="pt-2 border-t border-stone-100 space-y-2">
                <p className="text-[11px] font-semibold text-stone-600 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-emerald-800" />
                  कस्टम लिंक और बाय बटन ({pdfCustomLinks.length})
                </p>

                <div className="space-y-1.5">
                  {pdfCustomLinks.map((lnk) => {
                    const isEditing = editingPdfLinkId === lnk.id;
                    return (
                      <div
                        key={lnk.id}
                        className={`rounded-lg border p-2 text-[11px] space-y-1.5 ${
                          lnk.enabled ? 'border-emerald-200 bg-emerald-50/40' : 'border-stone-200 bg-stone-50 opacity-75'
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editPdfLinkDraft.label}
                              onChange={(e) => setEditPdfLinkDraft((d) => ({ ...d, label: e.target.value }))}
                              placeholder="बटन का नाम"
                              className="w-full px-2 py-1 text-[11px] border border-stone-300 rounded bg-white"
                            />
                            <input
                              type="url"
                              value={editPdfLinkDraft.url}
                              onChange={(e) => setEditPdfLinkDraft((d) => ({ ...d, url: e.target.value }))}
                              placeholder="https://..."
                              className="w-full px-2 py-1 text-[11px] border border-stone-300 rounded bg-white"
                            />
                            <div className="flex items-center justify-between gap-1.5">
                              <select
                                value={editPdfLinkDraft.style}
                                onChange={(e) =>
                                  setEditPdfLinkDraft((d) => ({
                                    ...d,
                                    style: e.target.value as 'buy' | 'whatsapp' | 'link',
                                  }))
                                }
                                className="px-2 py-1 text-[11px] border border-stone-300 rounded bg-white"
                              >
                                <option value="buy">बाय बटन (हरा)</option>
                                <option value="whatsapp">WhatsApp स्टाइल</option>
                                <option value="link">सामान्य लिंक</option>
                              </select>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingPdfLinkId(null)}
                                  className="px-2 py-1 rounded border border-stone-300 bg-white text-[10px] font-semibold"
                                >
                                  रद्द
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSavePdfCustomLinkEdit(lnk.id)}
                                  className="px-2 py-1 rounded bg-emerald-900 text-white text-[10px] font-semibold"
                                >
                                  सेव
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="min-w-0">
                              <p className="font-semibold text-stone-900 truncate flex items-center gap-1">
                                <span
                                  className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                                    lnk.enabled ? 'bg-emerald-600' : 'bg-stone-400'
                                  }`}
                                />
                                {lnk.label}
                              </p>
                              <p className="text-[10px] text-stone-500 truncate">{lnk.url}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleTogglePdfCustomLink(lnk.id)}
                                title={lnk.enabled ? 'बंद करें' : 'चालू करें'}
                                className={`p-1 rounded border ${
                                  lnk.enabled
                                    ? 'border-emerald-300 bg-white text-emerald-800'
                                    : 'border-stone-300 bg-white text-stone-400'
                                }`}
                              >
                                <Power className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPdfLinkId(lnk.id);
                                  setEditPdfLinkDraft({
                                    label: lnk.label,
                                    url: lnk.url,
                                    style: lnk.style || 'link',
                                  });
                                }}
                                title="एडिट करें"
                                className="p-1 rounded border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePdfCustomLink(lnk.id)}
                                title="डिलीट करें"
                                className="p-1 rounded border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-2 space-y-1.5">
                  <input
                    type="text"
                    value={newPdfLinkLabel}
                    onChange={(e) => setNewPdfLinkLabel(e.target.value)}
                    placeholder="नया लिंक/बटन नाम (जैसे: अभी खरीदें)"
                    className="w-full px-2 py-1 text-[11px] border border-stone-200 rounded bg-white"
                  />
                  <input
                    type="url"
                    value={newPdfLinkUrl}
                    onChange={(e) => setNewPdfLinkUrl(e.target.value)}
                    placeholder="https://example.com/order"
                    className="w-full px-2 py-1 text-[11px] border border-stone-200 rounded bg-white"
                  />
                  <div className="flex items-center gap-1.5">
                    <select
                      value={newPdfLinkStyle}
                      onChange={(e) => setNewPdfLinkStyle(e.target.value as 'buy' | 'whatsapp' | 'link')}
                      className="flex-1 px-2 py-1 text-[11px] border border-stone-200 rounded bg-white"
                    >
                      <option value="buy">बाय बटन</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="link">कस्टम लिंक</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddPdfCustomLink}
                      className="inline-flex items-center gap-1 rounded bg-emerald-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-950"
                    >
                      <Plus className="w-3 h-3" />
                      जोड़ें
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {pdfStatusMessage && (
              <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-900">
                {pdfStatusMessage}
              </div>
            )}

            <div className="pt-1 space-y-2">
              <button
                type="button"
                disabled={selectedCatalogueItems.length === 0 || generatingPdf}
                onClick={handleDownloadCustomPdf}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
              >
                {generatingPdf ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Rendering Images &amp; Building PDF...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Download PDF Catalogue ({selectedCatalogueItems.length} Items)
                  </>
                )}
              </button>
              <a
                href={buildWhatsAppLink(
                  settings.whatsappNumber,
                  `Namaste from ${pdfSellerName}! View our latest ${pdfTitle} (${selectedCatalogueItems.length} products) at https://${settings.customDomain}`,
                )}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-2 border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50"
              >
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                Share Catalogue Link on WhatsApp
              </a>
            </div>
          </div>

          {/* Right Column: Editable Customizer Cards & Live PDF Preview */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl overflow-hidden">
            {/* Live Branded PDF Banner Header */}
            <div className="bg-emerald-900 text-white p-5 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-lg font-bold truncate">{pdfTitle || `${pdfSellerName} Catalogue`}</h3>
                <p className="text-xs text-emerald-100 mt-0.5">{pdfSubtitle}</p>
                <p className="text-[11px] font-mono text-emerald-200 mt-2">
                  Seller: {pdfSellerName || settings.storeName} · {pdfSellerPhone} · GSTIN {settings.gstin}
                </p>
                {pdfExtraNote.trim() && (
                  <p className="text-[11px] text-emerald-100/90 mt-1">{pdfExtraNote}</p>
                )}
              </div>
              {pdfBannerImageUrl && (
                <div className="w-16 h-16 rounded-lg bg-white p-1 shrink-0 overflow-hidden shadow-xs">
                  <ProductImage
                    src={pdfBannerImageUrl}
                    alt={pdfSellerName}
                    className="w-full h-full object-cover rounded"
                  />
                </div>
              )}
            </div>

            {/* Enabled Custom Links & Buy Buttons Bar */}
            {pdfCustomLinks.some((l) => l.enabled && sanitizeCatalogueLinkUrl(l.url)) && (
              <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center gap-2">
                {pdfCustomLinks
                  .filter((l) => l.enabled)
                  .map((l) => {
                    const safeUrl = sanitizeCatalogueLinkUrl(l.url);
                    if (!safeUrl) return null;
                    const cls =
                      l.style === 'whatsapp'
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : l.style === 'buy'
                          ? 'bg-emerald-900 text-white hover:bg-emerald-950'
                          : 'bg-white text-stone-800 border border-stone-300 hover:bg-stone-50';
                    return (
                      <a
                        key={l.id}
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${cls}`}
                      >
                        {l.style === 'buy' ? (
                          <ShoppingBag className="w-3.5 h-3.5" />
                        ) : l.style === 'whatsapp' ? (
                          <MessageCircle className="w-3.5 h-3.5" />
                        ) : (
                          <ExternalLink className="w-3.5 h-3.5" />
                        )}
                        {l.label}
                      </a>
                    );
                  })}
              </div>
            )}

            {/* Editor vs Live Preview Switch + Add Custom Item */}
            <div className="px-4 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 bg-stone-200/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCatalogueViewMode('edit')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    catalogueViewMode === 'edit' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit &amp; Customize ({editableCatalogueItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogueViewMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    catalogueViewMode === 'preview' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Live PDF Preview ({selectedCatalogueItems.length})
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddCustomCatalogueItem}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Custom Item
              </button>
            </div>

            {/* Editable Items List */}
            {catalogueViewMode === 'edit' ? (
              <div className="p-4 space-y-3 max-h-[760px] overflow-y-auto">
                {editableCatalogueItems.length === 0 && (
                  <div className="py-10 text-center text-xs text-stone-500">
                    No items found in this category. Click <strong>Add Custom Item</strong> or select All categories.
                  </div>
                )}

                {editableCatalogueItems.map((item) => (
                  <div
                    key={item.id}
                    className={`border rounded-xl p-3.5 transition-colors ${
                      item.included
                        ? 'border-stone-200 bg-white'
                        : 'border-stone-200 bg-stone-50/80 opacity-70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-stone-100">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.included}
                          onChange={(e) => updateCatalogueItem(item.id, { included: e.target.checked })}
                        />
                        <span>Include in Catalogue</span>
                        {item.isCustom && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-100 text-amber-900">
                            Custom Item
                          </span>
                        )}
                      </label>
                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomCatalogueItem(item.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 hover:underline"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      {/* Product Photo + Upload / Edit / URL */}
                      <div className="sm:col-span-3 space-y-1.5">
                        <div className="w-full aspect-square max-w-[96px] rounded-lg border border-stone-200 bg-stone-50 overflow-hidden">
                          <ProductImage
                            src={item.imageUrl || DEFAULT_IMAGE}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              pendingPdfPhotoItemIdRef.current = item.id;
                              pdfItemPhotoInputRef.current?.click();
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 text-[10px] font-semibold rounded"
                          >
                            <Upload className="w-2.5 h-2.5" />
                            Upload
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPdfPhotoItemId(item.id);
                              setPhotoEditorTarget('pdf_item');
                              setPhotoEditorSource(item.imageUrl || DEFAULT_IMAGE);
                              setPhotoEditorOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[10px] font-semibold rounded"
                          >
                            <Scissors className="w-2.5 h-2.5" />
                            Edit
                          </button>
                        </div>
                        <input
                          value={item.imageUrl || ''}
                          onChange={(e) => updateCatalogueItem(item.id, { imageUrl: e.target.value })}
                          placeholder="Image URL..."
                          className="w-full px-2 py-1 text-[10px] border border-stone-200 rounded bg-white"
                        />
                      </div>

                      {/* Customizable Fields: Name, Price/Rate, MRP, Qty, Unit, Seller, Extra Specs */}
                      <div className="sm:col-span-9 grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                        <div className="col-span-2 sm:col-span-4">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Product Name
                          </label>
                          <input
                            value={item.name}
                            onChange={(e) => updateCatalogueItem(item.id, { name: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs font-medium border border-stone-200 rounded-md"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-2">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Category
                          </label>
                          <input
                            value={item.category}
                            onChange={(e) => updateCatalogueItem(item.id, { category: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-md"
                          />
                        </div>

                        <div className="col-span-1 sm:col-span-2">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Price / Rate (Rs.)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={item.price}
                            onChange={(e) =>
                              updateCatalogueItem(item.id, { price: Number(e.target.value) || 0 })
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-stone-200 rounded-md"
                          />
                        </div>
                        <div className="col-span-1 sm:col-span-1">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            MRP
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={item.mrp}
                            onChange={(e) =>
                              updateCatalogueItem(item.id, { mrp: Number(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1.5 text-xs font-mono border border-stone-200 rounded-md"
                          />
                        </div>
                        <div className="col-span-1 sm:col-span-1">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Quantity
                          </label>
                          <input
                            value={item.quantity}
                            onChange={(e) => updateCatalogueItem(item.id, { quantity: e.target.value })}
                            placeholder="e.g. 10"
                            className="w-full px-2 py-1.5 text-xs font-mono border border-stone-200 rounded-md"
                          />
                        </div>
                        <div className="col-span-1 sm:col-span-2">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Unit
                          </label>
                          <input
                            value={item.unit}
                            onChange={(e) => updateCatalogueItem(item.id, { unit: e.target.value })}
                            placeholder="Piece / Box / Kg"
                            className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-md"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-3">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Seller Name (Override)
                          </label>
                          <input
                            value={item.sellerName}
                            onChange={(e) => updateCatalogueItem(item.id, { sellerName: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-md"
                          />
                        </div>
                        <div className="col-span-1 sm:col-span-2">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            SKU / HSN
                          </label>
                          <input
                            value={item.sku}
                            onChange={(e) => updateCatalogueItem(item.id, { sku: e.target.value })}
                            className="w-full px-2 py-1.5 text-xs font-mono border border-stone-200 rounded-md"
                          />
                        </div>
                        <div className="col-span-1 sm:col-span-1">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            GST %
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={item.gstRate}
                            onChange={(e) =>
                              updateCatalogueItem(item.id, { gstRate: Number(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1.5 text-xs font-mono border border-stone-200 rounded-md"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-6">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Extra Details / Offer Specs (shown in PDF)
                          </label>
                          <input
                            value={item.extraInfo}
                            onChange={(e) => updateCatalogueItem(item.id, { extraInfo: e.target.value })}
                            placeholder="Size, warranty, minimum order qty, special scheme..."
                            className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-md"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-6">
                          <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                            Buy / Custom Link URL (बाय बटन लिंक)
                          </label>
                          <input
                            type="url"
                            value={item.buyUrl || ''}
                            onChange={(e) => updateCatalogueItem(item.id, { buyUrl: e.target.value })}
                            placeholder="https://example.com/product"
                            className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-md"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Live PDF Preview Mode (Box Form at Top or Table, Horizontal / Vertical Orientation) */
              <div className="p-4 sm:p-5 max-h-[760px] overflow-y-auto space-y-3 bg-stone-50/40">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
                  <span>
                    मोड: <strong className="text-stone-900">{pdfLayoutMode === 'box' ? 'बॉक्स फॉर्म (Box)' : 'टेबल लिस्ट'}</strong>
                    {' · '}
                    दिशा: <strong className="text-stone-900">{pdfPageOrientation === 'landscape' ? 'होरिजेंटल (Landscape)' : 'वर्टिकल (Portrait)'}</strong>
                    {pdfLayoutMode === 'box' && (
                      <>
                        {' · '}
                        कार्ड: <strong className="text-stone-900">{pdfCardDirection === 'horizontal' ? 'होरिजेंटल' : 'वर्टिकल'}</strong>
                      </>
                    )}
                  </span>
                </div>

                {selectedCatalogueItems.length === 0 ? (
                  <div className="py-10 text-center text-xs text-stone-500 bg-white rounded-xl border border-stone-200">
                    No items selected. Switch to Edit &amp; Customize and check at least one product.
                  </div>
                ) : pdfLayoutMode === 'box' ? (
                  <div
                    className={`grid gap-3 ${
                      pdfCardDirection === 'horizontal'
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : pdfPageOrientation === 'landscape'
                          ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4'
                          : 'grid-cols-2 sm:grid-cols-3'
                    }`}
                  >
                    {selectedCatalogueItems.map((p) => {
                      const buyHref =
                        sanitizeCatalogueLinkUrl(p.buyUrl) ||
                        pdfCustomLinks.find((l) => l.enabled && l.style === 'buy' && sanitizeCatalogueLinkUrl(l.url))?.url ||
                        defaultStoreHref;
                      return pdfCardDirection === 'horizontal' ? (
                        <div
                          key={p.id}
                          className="rounded-xl border border-stone-200 bg-white p-3 flex items-stretch gap-3 text-xs shadow-2xs"
                        >
                          {includeImages && (
                            <div className="w-20 h-20 rounded-lg border border-stone-200 bg-stone-50 overflow-hidden shrink-0 self-center">
                              <ProductImage
                                src={p.imageUrl || DEFAULT_IMAGE}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                            <div>
                              <p className="font-bold text-stone-900 line-clamp-2 leading-snug">{p.name}</p>
                              <p className="text-[10px] text-stone-500 mt-0.5 truncate">
                                {p.category}
                                {includeQuantity ? ` · Qty ${p.quantity} ${p.unit}` : ''}
                                {includeGst ? ` · ${p.gstRate}% GST` : ''}
                              </p>
                              {(includeSellerColumn || includeSku) && (
                                <p className="text-[10px] text-stone-500 truncate">
                                  {includeSellerColumn && p.sellerName ? p.sellerName : ''}
                                  {includeSellerColumn && includeSku ? ' · ' : ''}
                                  {includeSku ? p.sku : ''}
                                </p>
                              )}
                              {includeExtraInfo && p.extraInfo.trim() && (
                                <p className="text-[10px] text-emerald-800 truncate">{p.extraInfo}</p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-stone-100 tabular-nums">
                              <div>
                                <span className="font-bold text-emerald-950">{formatINR(p.price)}</span>
                                {includeMrp && p.mrp > p.price && (
                                  <span className="text-[10px] text-stone-400 line-through ml-1">
                                    {formatINR(p.mrp)}
                                  </span>
                                )}
                              </div>
                              {includeBuyButton && (
                                <a
                                  href={buyHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-900 hover:bg-emerald-950 text-white px-2.5 py-1 text-[10px] font-bold"
                                >
                                  <ShoppingBag className="w-3 h-3" />
                                  {buyButtonLabel || 'अभी खरीदें'}
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          key={p.id}
                          className="rounded-xl border border-stone-200 bg-white p-2.5 flex flex-col justify-between gap-2 text-xs shadow-2xs"
                        >
                          <div className="space-y-1.5">
                            {includeImages && (
                              <div className="w-full aspect-square rounded-lg border border-stone-200 bg-stone-50 overflow-hidden">
                                <ProductImage
                                  src={p.imageUrl || DEFAULT_IMAGE}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                            <div>
                              <p className="font-bold text-stone-900 line-clamp-2 leading-snug">{p.name}</p>
                              <p className="text-[10px] text-stone-500 truncate mt-0.5">
                                {p.category}
                                {includeQuantity ? ` · Qty ${p.quantity}` : ''}
                                {includeGst ? ` · ${p.gstRate}%` : ''}
                              </p>
                              {(includeSellerColumn || includeSku) && (
                                <p className="text-[10px] text-stone-500 truncate">
                                  {includeSellerColumn && p.sellerName ? p.sellerName : ''}
                                  {includeSellerColumn && includeSku ? ' · ' : ''}
                                  {includeSku ? p.sku : ''}
                                </p>
                              )}
                              {includeExtraInfo && p.extraInfo.trim() && (
                                <p className="text-[10px] text-emerald-800 truncate">{p.extraInfo}</p>
                              )}
                            </div>
                          </div>
                          <div className="space-y-1.5 pt-1 border-t border-stone-100 tabular-nums">
                            <div className="flex items-baseline justify-between gap-1">
                              <span className="font-bold text-emerald-950">{formatINR(p.price)}</span>
                              {includeMrp && p.mrp > p.price && (
                                <span className="text-[10px] text-stone-400 line-through">
                                  {formatINR(p.mrp)}
                                </span>
                              )}
                            </div>
                            {includeBuyButton && (
                              <a
                                href={buyHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full inline-flex items-center justify-center gap-1 rounded-md bg-emerald-900 hover:bg-emerald-950 text-white px-2 py-1.5 text-[10px] font-bold"
                              >
                                <ShoppingBag className="w-3 h-3" />
                                {buyButtonLabel || 'अभी खरीदें'}
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-100">
                    {selectedCatalogueItems.map((p) => {
                      const buyHref =
                        sanitizeCatalogueLinkUrl(p.buyUrl) ||
                        pdfCustomLinks.find((l) => l.enabled && l.style === 'buy' && sanitizeCatalogueLinkUrl(l.url))?.url ||
                        defaultStoreHref;
                      return (
                        <div key={p.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            {includeImages && (
                              <div className="w-12 h-12 rounded-lg border border-stone-200 bg-stone-50 overflow-hidden shrink-0">
                                <ProductImage
                                  src={p.imageUrl || DEFAULT_IMAGE}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-stone-900 truncate">{p.name}</p>
                              <p className="text-stone-500 text-[11px]">
                                {p.category}
                                {includeSellerColumn && p.sellerName ? ` · Seller: ${p.sellerName}` : ''}
                                {includeQuantity ? ` · Qty: ${p.quantity} ${p.unit}` : ''}
                                {includeSku ? ` · ${p.sku} (HSN ${p.hsnCode})` : ''}
                                {includeGst ? ` · ${p.gstRate}% GST` : ''}
                              </p>
                              {includeExtraInfo && p.extraInfo.trim() && (
                                <p className="text-[11px] text-emerald-800 mt-0.5 truncate">{p.extraInfo}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right tabular-nums">
                              <p className="font-bold text-stone-900">
                                {formatINR(p.price)}{' '}
                                <span className="text-[10px] font-normal text-stone-500">/ {p.unit}</span>
                              </p>
                              {includeMrp && p.mrp > p.price && (
                                <p className="text-[11px] text-stone-400 line-through">{formatINR(p.mrp)}</p>
                              )}
                            </div>
                            {includeBuyButton && (
                              <a
                                href={buyHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-900 hover:bg-emerald-950 text-white px-2.5 py-1.5 text-[10px] font-bold whitespace-nowrap"
                              >
                                <ShoppingBag className="w-3 h-3" />
                                {buyButtonLabel || 'अभी खरीदें'}
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {subTab === 'grn_tax' && (
        <CatalogGrnTaxPanel
          products={products}
          orders={orders}
          suppliers={suppliers}
          grns={grns}
          purchaseOrders={purchaseOrders}
          waitlist={waitlist}
          settings={settings}
          onCreateGrn={onCreateGrn}
          onCreatePurchaseOrder={onCreatePurchaseOrder}
          onUpdatePurchaseOrderStatus={onUpdatePurchaseOrderStatus}
          onReceivePurchaseOrderToGrn={onReceivePurchaseOrderToGrn}
          onMarkWaitlistNotified={onMarkWaitlistNotified}
          onDeleteWaitlistEntry={onDeleteWaitlistEntry}
        />
      )}
      {subTab === 'bundles_bulk' && (
        <CatalogBundlesBulkPanel
          products={products}
          bundles={bundles}
          onBulkUpsertProducts={onBulkUpsertProducts}
          onSaveBundle={onSaveBundle || (async () => false)}
          onToggleBundle={onToggleBundle || (async () => {})}
          onDeleteBundle={onDeleteBundle || (async () => {})}
        />
      )}
      {subTab === 'stock_audit' && (
        <CatalogStockAuditMarginPanel
          products={products}
          orders={orders}
          adjustments={stockAdjustments}
          stockTransfers={stockTransfers}
          settings={settings}
          onCreateStockAdjustment={onCreateStockAdjustment || (async () => false)}
          onCreateStockTransfer={onCreateStockTransfer}
        />
      )}

      <ProductPhotoEditorModal
        isOpen={photoEditorOpen}
        initialImageSrc={photoEditorSource}
        productName={name || importQuery || pdfTitle || 'product'}
        onClose={() => {
          setPhotoEditorOpen(false);
          setEditingPdfPhotoItemId(null);
        }}
        onApplyImageUrl={(savedUrl, previewDataUrl) => {
          const resolvedUrl = previewDataUrl || savedUrl;
          if (photoEditorTarget === 'pdf_banner') {
            setPdfBannerImageUrl(resolvedUrl);
            setPdfStatusMessage('Edited logo/banner photo applied to PDF catalogue!');
            return;
          }
          if (photoEditorTarget === 'pdf_item' && editingPdfPhotoItemId) {
            updateCatalogueItem(editingPdfPhotoItemId, { imageUrl: resolvedUrl });
            setPdfStatusMessage('Edited product photo applied to PDF catalogue item!');
            return;
          }
          setImageUrl(savedUrl);
          if (photoEditorTarget === 'lookup') {
            setImportImagePreview(previewDataUrl || savedUrl);
            if (previewDataUrl) {
              setImportImageBase64(previewDataUrl);
              setImportImageMime('image/png');
            }
          }
          setLookupNote('Edited photo & background changes applied directly to product!');
        }}
      />
    </div>
  );
}

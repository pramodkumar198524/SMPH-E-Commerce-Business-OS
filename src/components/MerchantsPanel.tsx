import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Link2,
  Lock,
  Package,
  Plus,
  Search,
  Shield,
  Store,
  Trash2,
  Unlock,
  Unlink,
  Wrench,
  X,
} from 'lucide-react';
import { INDIAN_STATES } from '../data/starterData';
import {
  Merchant,
  MerchantPermissions,
  Order,
  PartnerRole,
  Product,
  PublicStoreSettings,
  ServiceOffering,
} from '../types/commerce';
import {
  exportMerchantPayoutsExcel,
  formatINR,
  MerchantPayoutRow,
  sanitizeId,
} from '../utils/commerceHelpers';

interface MerchantsPanelProps {
  isAdmin: boolean;
  merchants: Merchant[];
  products: Product[];
  services: ServiceOffering[];
  orders?: Order[];
  settings?: PublicStoreSettings;
  onSaveMerchant: (merchant: Omit<Merchant, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteMerchant: (merchantId: string) => Promise<void>;
  onSaveProduct: (product: Omit<Product, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSaveService: (service: Omit<ServiceOffering, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteService: (serviceId: string) => Promise<void>;
}

const DEFAULT_PERMISSIONS: MerchantPermissions = {
  canManageProducts: true,
  canManageServices: true,
  canViewOrders: true,
  canManageCoupons: false,
  canEditProfile: false,
  canSeeBusinessOs: true,
  canOpenPosCrm: false,
  canDeliverAnyWebsite: false,
};

const FOOTER_WORKSPACE_PERMISSIONS: { key: keyof MerchantPermissions; label: string; desc: string }[] = [
  {
    key: 'canSeeBusinessOs',
    label: 'Business OS (Footer & Portal)',
    desc: 'Show "Business OS" in footer & grant portal access after Google sign-in',
  },
  {
    key: 'canOpenPosCrm',
    label: 'Open POS & CRM (Footer & Portal)',
    desc: 'Show "Open POS & CRM" in footer & allow POS billing, Khata & CRM',
  },
  {
    key: 'canDeliverAnyWebsite',
    label: 'Deliver Any Website Product (Footer)',
    desc: 'Show "Deliver Any Website Product" button in footer after Google sign-in',
  },
];

const PERMISSION_LABELS: { key: keyof MerchantPermissions; label: string; desc: string }[] = [
  { key: 'canManageProducts', label: 'Manage Products', desc: 'Catalog items, Excel & PDF pricing' },
  { key: 'canManageServices', label: 'Manage Services', desc: 'Bookable services & appointments' },
  { key: 'canViewOrders', label: 'View & Dispatch Orders', desc: 'Order list, couriers & rider app' },
  { key: 'canManageCoupons', label: 'Manage Coupons', desc: 'Offers & promo codes' },
  { key: 'canEditProfile', label: 'Edit Store Profile', desc: 'Storefront settings & rules' },
];

export function MerchantsPanel({
  isAdmin,
  merchants,
  products,
  services,
  orders = [],
  settings,
  onSaveMerchant,
  onDeleteMerchant,
  onSaveProduct,
  onDeleteProduct,
  onSaveService,
  onDeleteService,
}: MerchantsPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'suspended'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | PartnerRole>('all');
  const [selectedMerchantId, setSelectedMerchantId] = useState<string>(merchants[0]?.id || '');
  const [subSection, setSubSection] = useState<'access' | 'products' | 'services'>('access');

  // Merchant / Staff Add/Edit modal state
  const [merchantModalOpen, setMerchantModalOpen] = useState(false);
  const [editingMerchantId, setEditingMerchantId] = useState<string | null>(null);
  const [mRole, setMRole] = useState<PartnerRole>('merchant');
  const [mBusinessName, setMBusinessName] = useState('');
  const [mOwnerName, setMOwnerName] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mGstin, setMGstin] = useState('');
  const [mCity, setMCity] = useState('New Delhi');
  const [mState, setMState] = useState('Delhi');
  const [mPincode, setMPincode] = useState('110020');
  const [mCommission, setMCommission] = useState('10');
  const [mStatus, setMStatus] = useState<Merchant['status']>('active');
  const [mAccessEnabled, setMAccessEnabled] = useState(true);
  const [mPermissions, setMPermissions] = useState<MerchantPermissions>(DEFAULT_PERMISSIONS);
  const [mNotes, setMNotes] = useState('');
  const [savingMerchant, setSavingMerchant] = useState(false);
  const [confirmDeleteMerchantId, setConfirmDeleteMerchantId] = useState<string | null>(null);

  // Assign existing product / service dropdowns
  const [assignProductId, setAssignProductId] = useState('');
  const [assignServiceId, setAssignServiceId] = useState('');

  // Quick Add / Edit Product for selected merchant
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pSku, setPSku] = useState('');
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState('Kitchen Appliances');
  const [pPrice, setPPrice] = useState('');
  const [pMrp, setPMrp] = useState('');
  const [pGst, setPGst] = useState('18');
  const [pStock, setPStock] = useState('25');
  const [pDesc, setPDesc] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Quick Add / Edit Service for selected merchant
  const [serviceFormOpen, setServiceFormOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [sName, setSName] = useState('');
  const [sCategory, setSCategory] = useState('Installation');
  const [sPrice, setSPrice] = useState('599');
  const [sMins, setSMins] = useState('60');
  const [sDesc, setSDesc] = useState('');
  const [savingService, setSavingService] = useState(false);

  const [actionNotice, setActionNotice] = useState('');

  const filteredMerchants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return merchants.filter((m) => {
      const mRoleVal: PartnerRole = m.role === 'staff' ? 'staff' : 'merchant';
      const roleOk = roleFilter === 'all' || mRoleVal === roleFilter;
      const statusOk = statusFilter === 'all' || m.status === statusFilter;
      const queryOk =
        !q ||
        m.businessName.toLowerCase().includes(q) ||
        m.ownerName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.city || '').toLowerCase().includes(q);
      return roleOk && statusOk && queryOk;
    });
  }, [merchants, searchQuery, statusFilter, roleFilter]);

  const activeMerchant = useMemo(() => {
    if (selectedMerchantId) {
      const found = merchants.find((m) => m.id === selectedMerchantId);
      if (found) return found;
    }
    return filteredMerchants[0] || merchants[0] || null;
  }, [merchants, filteredMerchants, selectedMerchantId]);

  const merchantProducts = useMemo(() => {
    if (!activeMerchant) return [];
    return products.filter((p) => p.merchantId === activeMerchant.id);
  }, [products, activeMerchant]);

  const assignableProducts = useMemo(() => {
    if (!activeMerchant) return [];
    return products.filter((p) => p.merchantId !== activeMerchant.id);
  }, [products, activeMerchant]);

  const merchantServices = useMemo(() => {
    if (!activeMerchant) return [];
    return services.filter((s) => s.merchantId === activeMerchant.id);
  }, [services, activeMerchant]);

  const assignableServices = useMemo(() => {
    if (!activeMerchant) return [];
    return services.filter((s) => s.merchantId !== activeMerchant.id);
  }, [services, activeMerchant]);

  const stats = useMemo(() => {
    const activeCount = merchants.filter((m) => m.status === 'active' && m.accessEnabled).length;
    const assignedProdCount = products.filter((p) => Boolean(p.merchantId)).length;
    const assignedSrvCount = services.filter((s) => Boolean(s.merchantId)).length;
    return { activeCount, assignedProdCount, assignedSrvCount };
  }, [merchants, products, services]);

  const openAddMerchantModal = (presetRole: PartnerRole = 'merchant') => {
    setEditingMerchantId(null);
    setMRole(presetRole);
    setMBusinessName(presetRole === 'staff' ? 'Store Staff Desk' : '');
    setMOwnerName('');
    setMPhone('');
    setMEmail('');
    setMGstin('');
    setMCity('New Delhi');
    setMState('Delhi');
    setMPincode('110020');
    setMCommission(presetRole === 'staff' ? '0' : '10');
    setMStatus('active');
    setMAccessEnabled(true);
    setMPermissions({ ...DEFAULT_PERMISSIONS });
    setMNotes('');
    setMerchantModalOpen(true);
  };

  const openEditMerchantModal = (m: Merchant) => {
    setEditingMerchantId(m.id);
    setMRole(m.role === 'staff' ? 'staff' : 'merchant');
    setMBusinessName(m.businessName);
    setMOwnerName(m.ownerName);
    setMPhone(m.phone);
    setMEmail(m.email || '');
    setMGstin(m.gstin || '');
    setMCity(m.city || '');
    setMState(m.state || 'Delhi');
    setMPincode(m.pincode || '');
    setMCommission(String(m.commissionPercent ?? 10));
    setMStatus(m.status);
    setMAccessEnabled(Boolean(m.accessEnabled));
    setMPermissions({ ...DEFAULT_PERMISSIONS, ...(m.permissions || {}) });
    setMNotes(m.notes || '');
    setMerchantModalOpen(true);
  };

  const handleSaveMerchantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || mBusinessName.trim().length < 2 || mOwnerName.trim().length < 2 || mPhone.trim().length < 10) {
      return;
    }
    setSavingMerchant(true);
    try {
      const id = editingMerchantId || sanitizeId(`${mRole === 'staff' ? 'staff' : 'merch'}_${Date.now()}`);
      await onSaveMerchant({
        id,
        role: mRole,
        businessName: mBusinessName.trim().slice(0, 120),
        ownerName: mOwnerName.trim().slice(0, 100),
        phone: mPhone.trim().slice(0, 20),
        email: mEmail.trim().toLowerCase().slice(0, 120),
        gstin: mGstin.trim().toUpperCase().slice(0, 20),
        city: mCity.trim().slice(0, 80),
        state: mState.trim().slice(0, 60),
        pincode: mPincode.replace(/\D/g, '').slice(0, 6),
        commissionPercent: Math.min(100, Math.max(0, Number(mCommission) || 0)),
        status: mStatus,
        accessEnabled: mAccessEnabled,
        permissions: mPermissions,
        notes: mNotes.trim().slice(0, 400),
      });
      setSelectedMerchantId(id);
      setMerchantModalOpen(false);
      const roleLabel = mRole === 'staff' ? 'Staff member' : 'Merchant';
      setActionNotice(
        editingMerchantId
          ? `${roleLabel} "${mOwnerName.trim()}" updated.`
          : `${roleLabel} "${mOwnerName.trim()}" added under Admin access control.`,
      );
    } finally {
      setSavingMerchant(false);
    }
  };

  const handleQuickUpdateMerchant = async (merchant: Merchant, patch: Partial<Merchant>) => {
    if (!isAdmin) return;
    await onSaveMerchant({
      id: merchant.id,
      role: merchant.role === 'staff' ? 'staff' : 'merchant',
      businessName: merchant.businessName,
      ownerName: merchant.ownerName,
      phone: merchant.phone,
      email: (merchant.email || '').trim().toLowerCase(),
      gstin: merchant.gstin || '',
      city: merchant.city || '',
      state: merchant.state || '',
      pincode: merchant.pincode || '',
      commissionPercent: merchant.commissionPercent,
      status: merchant.status,
      accessEnabled: merchant.accessEnabled,
      permissions: merchant.permissions || DEFAULT_PERMISSIONS,
      notes: merchant.notes || '',
      ...patch,
    });
    setActionNotice(`Saved access changes for ${merchant.businessName}.`);
  };

  const handleDeleteMerchantConfirmed = async (merchant: Merchant) => {
    if (!isAdmin) return;
    await onDeleteMerchant(merchant.id);
    setConfirmDeleteMerchantId(null);
    if (selectedMerchantId === merchant.id) {
      setSelectedMerchantId('');
    }
    setActionNotice(`Removed merchant "${merchant.businessName}".`);
  };

  // Product Controls for Selected Merchant
  const handleAssignExistingProduct = async () => {
    if (!isAdmin || !activeMerchant || !assignProductId) return;
    const prod = products.find((p) => p.id === assignProductId);
    if (!prod) return;
    await onSaveProduct({
      id: prod.id,
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      description: prod.description || '',
      price: prod.price,
      mrp: prod.mrp,
      gstRate: prod.gstRate,
      hsnCode: prod.hsnCode,
      stock: prod.stock,
      unit: prod.unit,
      imageUrl: prod.imageUrl || '',
      isPublished: prod.isPublished,
      merchantId: activeMerchant.id,
      merchantName: activeMerchant.businessName,
    });
    setAssignProductId('');
    setActionNotice(`Assigned "${prod.name}" to ${activeMerchant.businessName}.`);
  };

  const handleDetachProduct = async (prod: Product) => {
    if (!isAdmin) return;
    await onSaveProduct({
      id: prod.id,
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      description: prod.description || '',
      price: prod.price,
      mrp: prod.mrp,
      gstRate: prod.gstRate,
      hsnCode: prod.hsnCode,
      stock: prod.stock,
      unit: prod.unit,
      imageUrl: prod.imageUrl || '',
      isPublished: prod.isPublished,
      merchantId: '',
      merchantName: '',
    });
    setActionNotice(`Detached "${prod.name}" back to Main Store.`);
  };

  const handleToggleProductPublish = async (prod: Product) => {
    if (!isAdmin) return;
    await onSaveProduct({
      id: prod.id,
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      description: prod.description || '',
      price: prod.price,
      mrp: prod.mrp,
      gstRate: prod.gstRate,
      hsnCode: prod.hsnCode,
      stock: prod.stock,
      unit: prod.unit,
      imageUrl: prod.imageUrl || '',
      isPublished: !prod.isPublished,
      merchantId: prod.merchantId || '',
      merchantName: prod.merchantName || '',
    });
    setActionNotice(
      `"${prod.name}" is now ${!prod.isPublished ? 'Published (Live)' : 'Hidden from Storefront'}.`,
    );
  };

  const openAddMerchantProduct = () => {
    setEditingProductId(null);
    setPSku('');
    setPName('');
    setPCategory('Kitchen Appliances');
    setPPrice('');
    setPMrp('');
    setPGst('18');
    setPStock('25');
    setPDesc('');
    setProductFormOpen(true);
  };

  const openEditMerchantProduct = (prod: Product) => {
    setEditingProductId(prod.id);
    setPSku(prod.sku);
    setPName(prod.name);
    setPCategory(prod.category);
    setPPrice(String(prod.price));
    setPMrp(String(prod.mrp));
    setPGst(String(prod.gstRate));
    setPStock(String(prod.stock));
    setPDesc(prod.description || '');
    setProductFormOpen(true);
  };

  const handleSaveMerchantProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !activeMerchant || pName.trim().length < 2 || pSku.trim().length < 2) return;
    setSavingProduct(true);
    try {
      const existing = editingProductId ? products.find((p) => p.id === editingProductId) : null;
      const cleanSku = pSku.trim().replace(/[^a-zA-Z0-9_-]/g, '-').toUpperCase();
      await onSaveProduct({
        id: existing ? existing.id : sanitizeId(`prod_${cleanSku.toLowerCase()}_${Date.now().toString().slice(-4)}`),
        sku: cleanSku,
        name: pName.trim().slice(0, 140),
        category: pCategory.trim() || 'General',
        description: pDesc.trim().slice(0, 1000),
        price: Math.max(0, Number(pPrice) || 0),
        mrp: Math.max(0, Number(pMrp) || Number(pPrice) || 0),
        gstRate: Math.min(28, Math.max(0, Number(pGst) || 0)),
        hsnCode: existing?.hsnCode || '85167100',
        stock: Math.max(0, Number(pStock) || 0),
        unit: existing?.unit || 'Piece',
        imageUrl: existing?.imageUrl || '/src/assets/images/product_smart_kettle_1797095573705.jpg',
        isPublished: existing ? existing.isPublished : true,
        merchantId: activeMerchant.id,
        merchantName: activeMerchant.businessName,
      });
      setProductFormOpen(false);
      setActionNotice(
        editingProductId
          ? `Updated product "${pName.trim()}" for ${activeMerchant.businessName}.`
          : `Added product "${pName.trim()}" under ${activeMerchant.businessName}.`,
      );
    } finally {
      setSavingProduct(false);
    }
  };

  // Service Controls for Selected Merchant
  const handleAssignExistingService = async () => {
    if (!isAdmin || !activeMerchant || !assignServiceId) return;
    const srv = services.find((s) => s.id === assignServiceId);
    if (!srv) return;
    await onSaveService({
      id: srv.id,
      name: srv.name,
      category: srv.category,
      description: srv.description || '',
      price: srv.price,
      gstRate: srv.gstRate,
      durationMins: srv.durationMins,
      isActive: srv.isActive,
      merchantId: activeMerchant.id,
      merchantName: activeMerchant.businessName,
    });
    setAssignServiceId('');
    setActionNotice(`Assigned service "${srv.name}" to ${activeMerchant.businessName}.`);
  };

  const handleDetachService = async (srv: ServiceOffering) => {
    if (!isAdmin) return;
    await onSaveService({
      ...srv,
      id: srv.id,
      merchantId: '',
      merchantName: '',
    });
    setActionNotice(`Detached service "${srv.name}" back to Main Store.`);
  };

  const handleToggleServiceActive = async (srv: ServiceOffering) => {
    if (!isAdmin) return;
    await onSaveService({
      ...srv,
      id: srv.id,
      isActive: !srv.isActive,
      merchantId: srv.merchantId || '',
      merchantName: srv.merchantName || '',
    });
    setActionNotice(
      `Service "${srv.name}" is now ${!srv.isActive ? 'Active (Live)' : 'Paused'}.`,
    );
  };

  const openAddMerchantService = () => {
    setEditingServiceId(null);
    setSName('');
    setSCategory('Installation');
    setSPrice('599');
    setSMins('60');
    setSDesc('');
    setServiceFormOpen(true);
  };

  const openEditMerchantService = (srv: ServiceOffering) => {
    setEditingServiceId(srv.id);
    setSName(srv.name);
    setSCategory(srv.category);
    setSPrice(String(srv.price));
    setSMins(String(srv.durationMins));
    setSDesc(srv.description || '');
    setServiceFormOpen(true);
  };

  const handleSaveMerchantService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !activeMerchant || sName.trim().length < 2) return;
    setSavingService(true);
    try {
      const existing = editingServiceId ? services.find((s) => s.id === editingServiceId) : null;
      await onSaveService({
        ...(existing || {}),
        id: existing ? existing.id : sanitizeId(`srv_${Date.now()}`),
        name: sName.trim().slice(0, 120),
        category: sCategory.trim() || 'Service',
        description: sDesc.trim().slice(0, 600),
        price: Math.max(0, Number(sPrice) || 0),
        gstRate: existing?.gstRate ?? 18,
        durationMins: Math.max(15, Number(sMins) || 60),
        isActive: existing ? existing.isActive : true,
        merchantId: activeMerchant.id,
        merchantName: activeMerchant.businessName,
      });
      setServiceFormOpen(false);
      setActionNotice(
        editingServiceId
          ? `Updated service "${sName.trim()}" for ${activeMerchant.businessName}.`
          : `Added service "${sName.trim()}" under ${activeMerchant.businessName}.`,
      );
    } finally {
      setSavingService(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-800" />
            Merchants &amp; Staff Access Control
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Add Merchants or Staff with their Google Sign-In email. Control whether they can see &amp; open Business OS, POS &amp; CRM, and Deliver Any Website Product from the Footer after signing in.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => openAddMerchantModal('staff')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Staff
          </button>
          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => openAddMerchantModal('merchant')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Merchant
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Total Merchants &amp; Staff</p>
          <p className="text-2xl font-bold text-stone-900 mt-1">{merchants.length}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Active &amp; Sign-In Enabled</p>
          <p className="text-2xl font-bold text-emerald-900 mt-1">{stats.activeCount}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Merchant Products</p>
          <p className="text-2xl font-bold text-stone-900 mt-1">{stats.assignedProdCount}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Merchant Services</p>
          <p className="text-2xl font-bold text-stone-900 mt-1">{stats.assignedSrvCount}</p>
        </div>
      </div>

      {actionNotice && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            className="text-emerald-800 hover:text-emerald-950 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Merchants & Staff Roster */}
        <div className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg text-[11px] font-medium">
            {(['all', 'merchant', 'staff'] as const).map((rf) => (
              <button
                key={rf}
                type="button"
                onClick={() => setRoleFilter(rf)}
                className={`flex-1 py-1 rounded-md capitalize transition-colors ${
                  roleFilter === rf
                    ? 'bg-white text-stone-900 shadow-xs font-semibold'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {rf === 'all' ? 'All Accounts' : rf === 'merchant' ? 'Merchants' : 'Staff'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, or phone..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-2 py-1.5 text-xs border border-stone-200 rounded-lg bg-white"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {filteredMerchants.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Store className="w-8 h-8 text-stone-300 mx-auto" />
              <p className="text-xs text-stone-500">
                {merchants.length === 0
                  ? 'No merchants added yet. Click "Add New Merchant" to onboard your first seller.'
                  : 'No merchants match your filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-0.5">
              {filteredMerchants.map((m) => {
                const isSelected = activeMerchant?.id === m.id;
                const pCount = products.filter((p) => p.merchantId === m.id).length;
                const sCount = services.filter((s) => s.merchantId === m.id).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMerchantId(m.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-emerald-900 bg-emerald-50/40'
                        : 'border-stone-200 bg-white hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-stone-900 truncate">
                            {m.role === 'staff' ? m.ownerName : m.businessName}
                          </p>
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 shrink-0">
                            {m.role === 'staff' ? 'Staff' : 'Merchant'}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 truncate">
                          {m.role === 'staff' ? m.businessName : m.ownerName} · {m.phone}
                        </p>
                        {m.email && (
                          <p className="text-[10px] font-mono text-emerald-800 truncate mt-0.5">
                            {m.email}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
                          m.status === 'active' && m.accessEnabled
                            ? 'text-emerald-800'
                            : m.status === 'suspended' || !m.accessEnabled
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {!m.accessEnabled ? 'Locked' : m.status}
                      </span>
                    </div>
                    <div className="mt-2 pt-2 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-600 tabular-nums">
                      <span>
                        {pCount} Products · {sCount} Services
                      </span>
                      <span className="font-mono">{m.commissionPercent}% fee</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Admin Full-Access Control Deck */}
        <div className="lg:col-span-8 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          {!activeMerchant ? (
            <div className="py-16 text-center space-y-3">
              <Shield className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-semibold text-stone-800">
                Select or Add a Merchant / Staff Member to Manage
              </p>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                As Admin, you hold master control over which Merchants and Staff can view and access Business OS, Open POS &amp; CRM, and Deliver Any Website Product in the Footer after Google Sign-In.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => openAddMerchantModal('merchant')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Merchant
                </button>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => openAddMerchantModal('staff')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Staff Member
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Merchant Commission & Payout Summary */}
              {(() => {
                const productMerchantMap = new Map<string, string>();
                products.forEach((p) => {
                  if (p.merchantId) {
                    productMerchantMap.set(p.id, p.merchantId);
                    productMerchantMap.set(p.sku.toLowerCase(), p.merchantId);
                  }
                });

                const validOrders = orders.filter(
                  (o) =>
                    o.status !== 'cancelled' &&
                    o.status !== 'returned' &&
                    o.status !== 'refunded',
                );

                const payoutRows: MerchantPayoutRow[] = merchants.map((m) => {
                  let unitsSold = 0;
                  let grossSales = 0;
                  const seenOrderIds = new Set<string>();
                  validOrders.forEach((o) => {
                    o.items.forEach((it) => {
                      const mappedId =
                        productMerchantMap.get(it.productId) ||
                        productMerchantMap.get((it.sku || '').toLowerCase());
                      if (mappedId === m.id) {
                        unitsSold += it.qty;
                        grossSales += it.lineTotal;
                        seenOrderIds.add(o.id);
                      }
                    });
                  });
                  const commissionAmount = (grossSales * (m.commissionPercent || 0)) / 100;
                  return {
                    merchantId: m.id,
                    businessName: m.businessName,
                    ownerName: m.ownerName,
                    role: m.role || 'merchant',
                    commissionPercent: m.commissionPercent || 0,
                    unitsSold,
                    ordersCount: seenOrderIds.size,
                    grossSales,
                    commissionAmount,
                    netPayout: Math.max(0, grossSales - commissionAmount),
                  };
                });

                const activePayout = payoutRows.find((r) => r.merchantId === activeMerchant.id);

                return (
                  activePayout && (
                    <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs tabular-nums flex-1 min-w-[240px]">
                        <div>
                          <p className="text-stone-500">Orders / Units</p>
                          <p className="font-bold text-stone-900 text-sm">
                            {activePayout.ordersCount} / {activePayout.unitsSold}
                          </p>
                        </div>
                        <div>
                          <p className="text-stone-500">Gross Sales</p>
                          <p className="font-bold text-stone-900 text-sm">
                            {formatINR(activePayout.grossSales)}
                          </p>
                        </div>
                        <div>
                          <p className="text-stone-500">Commission ({activePayout.commissionPercent}%)</p>
                          <p className="font-bold text-amber-800 text-sm">
                            {formatINR(activePayout.commissionAmount)}
                          </p>
                        </div>
                        <div>
                          <p className="text-stone-500">Net Payout Due</p>
                          <p className="font-bold text-emerald-900 text-sm">
                            {formatINR(activePayout.netPayout)}
                          </p>
                        </div>
                      </div>
                      {settings && (
                        <button
                          type="button"
                          onClick={() => exportMerchantPayoutsExcel(payoutRows, settings)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-100 whitespace-nowrap"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
                          Export Payouts (.xlsx)
                        </button>
                      )}
                    </div>
                  )
                );
              })()}

              {/* Selected Merchant / Staff Top Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-stone-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-stone-900">
                      {activeMerchant.role === 'staff'
                        ? activeMerchant.ownerName
                        : activeMerchant.businessName}
                    </h3>
                    <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                      {activeMerchant.role === 'staff' ? 'Staff' : 'Merchant'}
                    </span>
                    <span className="text-xs font-mono text-stone-500">
                      · {activeMerchant.commissionPercent}% Commission
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 mt-0.5">
                    {activeMerchant.role === 'staff' ? 'Team / Desk' : 'Owner'}:{' '}
                    {activeMerchant.role === 'staff'
                      ? activeMerchant.businessName
                      : activeMerchant.ownerName}{' '}
                    · {activeMerchant.phone}
                    {activeMerchant.email ? (
                      <span className="font-mono text-emerald-900 font-medium">
                        {' '}
                        · Sign-In: {activeMerchant.email}
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">
                        {' '}
                        · No Google Sign-In email set
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {activeMerchant.city || 'City N/A'}, {activeMerchant.state || 'State N/A'}
                    {activeMerchant.pincode ? ` (${activeMerchant.pincode})` : ''}
                    {activeMerchant.gstin ? ` · GSTIN ${activeMerchant.gstin}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => openEditMerchantModal(activeMerchant)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50 disabled:opacity-40"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Account
                  </button>
                  {confirmDeleteMerchantId === activeMerchant.id ? (
                    <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1 text-xs">
                      <span className="text-red-800 font-medium">Confirm delete?</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteMerchantConfirmed(activeMerchant)}
                        className="px-2 py-0.5 bg-red-700 text-white rounded font-semibold"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMerchantId(null)}
                        className="px-2 py-0.5 bg-white border border-stone-300 rounded text-stone-700"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => setConfirmDeleteMerchantId(activeMerchant.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-red-200 text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {/* Section Switcher */}
              <div className="flex flex-wrap items-center gap-2 p-1 bg-stone-100 rounded-xl w-fit text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setSubSection('access')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                    subSection === 'access'
                      ? 'bg-white text-stone-900 shadow-xs font-semibold'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  Admin Access &amp; Permissions
                </button>
                <button
                  type="button"
                  onClick={() => setSubSection('products')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                    subSection === 'products'
                      ? 'bg-white text-stone-900 shadow-xs font-semibold'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  Merchant Products ({merchantProducts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubSection('services')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                    subSection === 'services'
                      ? 'bg-white text-stone-900 shadow-xs font-semibold'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Merchant Services ({merchantServices.length})
                </button>
              </div>

              {/* SUB-TAB 1: ADMIN ACCESS & PERMISSIONS */}
              {subSection === 'access' && (
                <div className="space-y-4">
                  {/* Master Kill-Switch + Role + Status */}
                  <div className="p-4 rounded-xl border border-stone-200 bg-stone-50/70 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-stone-900">
                        Master Account Access &amp; Role (Admin Override)
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        When enabled and active, this {activeMerchant.role === 'staff' ? 'staff member' : 'merchant'} can sign in with Google ({activeMerchant.email || 'add email via Edit Account'}) to see permitted Footer tools &amp; Workspace tabs.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        disabled={!isAdmin}
                        value={activeMerchant.role === 'staff' ? 'staff' : 'merchant'}
                        onChange={(e) =>
                          handleQuickUpdateMerchant(activeMerchant, {
                            role: e.target.value as PartnerRole,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg bg-white"
                      >
                        <option value="merchant">Role: Merchant</option>
                        <option value="staff">Role: Staff</option>
                      </select>
                      <select
                        disabled={!isAdmin}
                        value={activeMerchant.status}
                        onChange={(e) =>
                          handleQuickUpdateMerchant(activeMerchant, {
                            status: e.target.value as Merchant['status'],
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-lg bg-white"
                      >
                        <option value="active">Status: Active</option>
                        <option value="pending">Status: Pending Approval</option>
                        <option value="suspended">Status: Suspended</option>
                      </select>
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() =>
                          handleQuickUpdateMerchant(activeMerchant, {
                            accessEnabled: !activeMerchant.accessEnabled,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          activeMerchant.accessEnabled
                            ? 'bg-emerald-900 text-white hover:bg-emerald-950'
                            : 'bg-red-700 text-white hover:bg-red-800'
                        }`}
                      >
                        {activeMerchant.accessEnabled ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            Access Enabled
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Access Locked
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {!activeMerchant.email && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Add a Google Sign-In Email to this account so they can sign in and unlock their allowed Footer &amp; Business OS controls.
                      </span>
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => openEditMerchantModal(activeMerchant)}
                        className="px-3 py-1 bg-amber-900 text-white rounded-md font-semibold text-[11px]"
                      >
                        Link Email Now
                      </button>
                    </div>
                  )}

                  {/* Footer & Workspace Visibility Controls */}
                  <div className="space-y-2.5 p-4 rounded-xl border border-emerald-200 bg-emerald-50/30">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-stone-900">
                          Footer Visibility &amp; Workspace Entry Controls (After Sign-In)
                        </p>
                        <p className="text-[11px] text-stone-600">
                          Choose which protected Footer buttons become visible &amp; accessible when this {activeMerchant.role === 'staff' ? 'staff user' : 'merchant'} signs in.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() =>
                            handleQuickUpdateMerchant(activeMerchant, {
                              accessEnabled: true,
                              status: 'active',
                              permissions: {
                                canManageProducts: true,
                                canManageServices: true,
                                canViewOrders: true,
                                canManageCoupons: true,
                                canEditProfile: true,
                                canSeeBusinessOs: true,
                                canOpenPosCrm: true,
                                canDeliverAnyWebsite: true,
                              },
                            })
                          }
                          className="text-emerald-900 font-semibold hover:underline"
                        >
                          Enable All
                        </button>
                        <span className="text-stone-300">·</span>
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() =>
                            handleQuickUpdateMerchant(activeMerchant, {
                              accessEnabled: false,
                              permissions: {
                                canManageProducts: false,
                                canManageServices: false,
                                canViewOrders: false,
                                canManageCoupons: false,
                                canEditProfile: false,
                                canSeeBusinessOs: false,
                                canOpenPosCrm: false,
                                canDeliverAnyWebsite: false,
                              },
                            })
                          }
                          className="text-red-700 font-semibold hover:underline"
                        >
                          Revoke All
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {FOOTER_WORKSPACE_PERMISSIONS.map(({ key, label, desc }) => {
                        const checked = Boolean(activeMerchant.permissions?.[key]);
                        return (
                          <label
                            key={key}
                            className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer text-xs transition-colors ${
                              checked
                                ? 'border-emerald-300 bg-white'
                                : 'border-stone-200 bg-white/70'
                            }`}
                          >
                            <div>
                              <p className="font-semibold text-stone-900">{label}</p>
                              <p className="text-[11px] text-stone-500">{desc}</p>
                            </div>
                            <input
                              type="checkbox"
                              disabled={!isAdmin}
                              checked={checked}
                              onChange={(e) =>
                                handleQuickUpdateMerchant(activeMerchant, {
                                  permissions: {
                                    ...DEFAULT_PERMISSIONS,
                                    ...(activeMerchant.permissions || {}),
                                    [key]: e.target.checked,
                                  },
                                })
                              }
                              className="w-4 h-4 accent-emerald-900 shrink-0"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Granular Operational Permissions */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-stone-800">
                      Granular Module Permissions
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {PERMISSION_LABELS.map(({ key, label, desc }) => {
                        const checked = Boolean(activeMerchant.permissions?.[key]);
                        return (
                          <label
                            key={key}
                            className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer text-xs transition-colors ${
                              checked
                                ? 'border-emerald-200 bg-emerald-50/40'
                                : 'border-stone-200 bg-white'
                            }`}
                          >
                            <div>
                              <p className="font-semibold text-stone-900">{label}</p>
                              <p className="text-[11px] text-stone-500">{desc}</p>
                            </div>
                            <input
                              type="checkbox"
                              disabled={!isAdmin}
                              checked={checked}
                              onChange={(e) =>
                                handleQuickUpdateMerchant(activeMerchant, {
                                  permissions: {
                                    ...DEFAULT_PERMISSIONS,
                                    ...(activeMerchant.permissions || {}),
                                    [key]: e.target.checked,
                                  },
                                })
                              }
                              className="w-4 h-4 accent-emerald-900 shrink-0"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {activeMerchant.notes && (
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-600">
                      <span className="font-semibold text-stone-800">Admin Note:</span>{' '}
                      {activeMerchant.notes}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-TAB 2: ADMIN CONTROL OVER MERCHANT PRODUCTS */}
              {subSection === 'products' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                      <select
                        disabled={!isAdmin}
                        value={assignProductId}
                        onChange={(e) => setAssignProductId(e.target.value)}
                        className="flex-1 min-w-[180px] px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white"
                      >
                        <option value="">Assign existing product to this merchant...</option>
                        {assignableProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku}) · {formatINR(p.price)}
                            {p.merchantName ? ` [Currently: ${p.merchantName}]` : ' [Main Store]'}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!isAdmin || !assignProductId}
                        onClick={handleAssignExistingProduct}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-emerald-900 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Assign
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={openAddMerchantProduct}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add New Product
                    </button>
                  </div>

                  {/* Inline Product Add/Edit Form */}
                  {productFormOpen && (
                    <form
                      onSubmit={handleSaveMerchantProduct}
                      className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-stone-900">
                          {editingProductId
                            ? `Edit Product for ${activeMerchant.businessName}`
                            : `Add Product under ${activeMerchant.businessName}`}
                        </p>
                        <button
                          type="button"
                          onClick={() => setProductFormOpen(false)}
                          className="text-stone-500 hover:text-stone-900"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          required
                          value={pSku}
                          onChange={(e) => setPSku(e.target.value)}
                          placeholder="SKU (e.g. MRC-101) *"
                          className="px-3 py-2 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          required
                          value={pName}
                          onChange={(e) => setPName(e.target.value)}
                          placeholder="Product Title *"
                          className="sm:col-span-2 px-3 py-2 bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          value={pCategory}
                          onChange={(e) => setPCategory(e.target.value)}
                          placeholder="Category"
                          className="px-3 py-2 bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          required
                          type="number"
                          value={pPrice}
                          onChange={(e) => setPPrice(e.target.value)}
                          placeholder="Selling Price ₹ *"
                          className="px-3 py-2 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          type="number"
                          value={pMrp}
                          onChange={(e) => setPMrp(e.target.value)}
                          placeholder="MRP ₹"
                          className="px-3 py-2 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          type="number"
                          value={pGst}
                          onChange={(e) => setPGst(e.target.value)}
                          placeholder="GST %"
                          className="px-3 py-2 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          type="number"
                          value={pStock}
                          onChange={(e) => setPStock(e.target.value)}
                          placeholder="Stock Qty"
                          className="px-3 py-2 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          value={pDesc}
                          onChange={(e) => setPDesc(e.target.value)}
                          placeholder="Short description"
                          className="px-3 py-2 bg-white border border-stone-200 rounded-lg"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setProductFormOpen(false)}
                          className="px-3 py-1.5 border border-stone-300 bg-white rounded-lg font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingProduct}
                          className="px-4 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950 disabled:opacity-40"
                        >
                          {savingProduct ? 'Saving...' : editingProductId ? 'Update Product' : 'Save Product'}
                        </button>
                      </div>
                    </form>
                  )}

                  {merchantProducts.length === 0 ? (
                    <p className="text-xs text-stone-500 py-8 text-center border border-dashed border-stone-200 rounded-xl">
                      No products assigned to {activeMerchant.businessName} yet. Assign an existing product above or add a new one.
                    </p>
                  ) : (
                    <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                      {merchantProducts.map((p) => (
                        <div
                          key={p.id}
                          className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-stone-900 truncate">{p.name}</p>
                              <span
                                className={`text-[10px] font-semibold uppercase ${
                                  p.isPublished ? 'text-emerald-800' : 'text-amber-700'
                                }`}
                              >
                                {p.isPublished ? 'Live' : 'Hidden'}
                              </span>
                            </div>
                            <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                              {p.sku} · {p.category} · {formatINR(p.price)} · Stock: {p.stock}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => openEditMerchantProduct(p)}
                              title="Edit product"
                              className="p-1.5 border border-stone-200 rounded-lg text-stone-700 hover:bg-stone-50"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => handleToggleProductPublish(p)}
                              title={p.isPublished ? 'Hide from storefront' : 'Publish to storefront'}
                              className="p-1.5 border border-stone-200 rounded-lg text-stone-700 hover:bg-stone-50"
                            >
                              {p.isPublished ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => handleDetachProduct(p)}
                              title="Detach back to Main Store"
                              className="p-1.5 border border-stone-200 rounded-lg text-amber-700 hover:bg-amber-50"
                            >
                              <Unlink className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => onDeleteProduct(p.id)}
                              title="Delete product permanently"
                              className="p-1.5 border border-red-200 rounded-lg text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-TAB 3: ADMIN CONTROL OVER MERCHANT SERVICES */}
              {subSection === 'services' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                      <select
                        disabled={!isAdmin}
                        value={assignServiceId}
                        onChange={(e) => setAssignServiceId(e.target.value)}
                        className="flex-1 min-w-[180px] px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white"
                      >
                        <option value="">Assign existing service to this merchant...</option>
                        {assignableServices.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} · {formatINR(s.price)}
                            {s.merchantName ? ` [Currently: ${s.merchantName}]` : ' [Main Store]'}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!isAdmin || !assignServiceId}
                        onClick={handleAssignExistingService}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-emerald-900 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Assign
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={openAddMerchantService}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add New Service
                    </button>
                  </div>

                  {/* Inline Service Add/Edit Form */}
                  {serviceFormOpen && (
                    <form
                      onSubmit={handleSaveMerchantService}
                      className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-stone-900">
                          {editingServiceId
                            ? `Edit Service for ${activeMerchant.businessName}`
                            : `Add Service under ${activeMerchant.businessName}`}
                        </p>
                        <button
                          type="button"
                          onClick={() => setServiceFormOpen(false)}
                          className="text-stone-500 hover:text-stone-900"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          required
                          value={sName}
                          onChange={(e) => setSName(e.target.value)}
                          placeholder="Service Title *"
                          className="sm:col-span-2 px-3 py-2 bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          value={sCategory}
                          onChange={(e) => setSCategory(e.target.value)}
                          placeholder="Category"
                          className="px-3 py-2 bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          required
                          type="number"
                          value={sPrice}
                          onChange={(e) => setSPrice(e.target.value)}
                          placeholder="Fee ₹ *"
                          className="px-3 py-2 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          type="number"
                          value={sMins}
                          onChange={(e) => setSMins(e.target.value)}
                          placeholder="Duration (mins)"
                          className="px-3 py-2 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                        <input
                          value={sDesc}
                          onChange={(e) => setSDesc(e.target.value)}
                          placeholder="Included details"
                          className="px-3 py-2 bg-white border border-stone-200 rounded-lg"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setServiceFormOpen(false)}
                          className="px-3 py-1.5 border border-stone-300 bg-white rounded-lg font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingService}
                          className="px-4 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950 disabled:opacity-40"
                        >
                          {savingService ? 'Saving...' : editingServiceId ? 'Update Service' : 'Save Service'}
                        </button>
                      </div>
                    </form>
                  )}

                  {merchantServices.length === 0 ? (
                    <p className="text-xs text-stone-500 py-8 text-center border border-dashed border-stone-200 rounded-xl">
                      No services assigned to {activeMerchant.businessName} yet. Assign an existing service above or create a new one.
                    </p>
                  ) : (
                    <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                      {merchantServices.map((s) => (
                        <div
                          key={s.id}
                          className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-stone-900 truncate">{s.name}</p>
                              <span
                                className={`text-[10px] font-semibold uppercase ${
                                  s.isActive ? 'text-emerald-800' : 'text-amber-700'
                                }`}
                              >
                                {s.isActive ? 'Active' : 'Paused'}
                              </span>
                            </div>
                            <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                              {s.category} · {formatINR(s.price)} · {s.durationMins} mins
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => openEditMerchantService(s)}
                              title="Edit service"
                              className="p-1.5 border border-stone-200 rounded-lg text-stone-700 hover:bg-stone-50"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => handleToggleServiceActive(s)}
                              title={s.isActive ? 'Pause service' : 'Activate service'}
                              className="p-1.5 border border-stone-200 rounded-lg text-stone-700 hover:bg-stone-50"
                            >
                              {s.isActive ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => handleDetachService(s)}
                              title="Detach back to Main Store"
                              className="p-1.5 border border-stone-200 rounded-lg text-amber-700 hover:bg-amber-50"
                            >
                              <Unlink className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => onDeleteService(s.id)}
                              title="Delete service permanently"
                              className="p-1.5 border border-red-200 rounded-lg text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Merchant Modal */}
      {merchantModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]"
          onClick={() => setMerchantModalOpen(false)}
        >
          <form
            onSubmit={handleSaveMerchantSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  {editingMerchantId
                    ? `Edit ${mRole === 'staff' ? 'Staff' : 'Merchant'} Account`
                    : `Add New ${mRole === 'staff' ? 'Staff Member' : 'Merchant'}`}
                </h3>
                <p className="text-[11px] text-stone-500">
                  Link a Google Sign-In email &amp; choose which Footer / Business OS tools Admin unlocks for this account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMerchantModalOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
              <div className="flex items-center gap-2 p-1 bg-stone-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMRole('merchant')}
                  className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                    mRole === 'merchant'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Merchant Partner
                </button>
                <button
                  type="button"
                  onClick={() => setMRole('staff')}
                  className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                    mRole === 'staff'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Store Staff
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-600 mb-1">
                    {mRole === 'staff' ? 'Department / Desk Name *' : 'Merchant Business Name *'}
                  </label>
                  <input
                    required
                    value={mBusinessName}
                    onChange={(e) => setMBusinessName(e.target.value)}
                    placeholder={mRole === 'staff' ? 'e.g. Store POS & Dispatch Desk' : 'e.g. Sharma Brass Works'}
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">
                    {mRole === 'staff' ? 'Staff Full Name *' : 'Owner / Contact Person *'}
                  </label>
                  <input
                    required
                    value={mOwnerName}
                    onChange={(e) => setMOwnerName(e.target.value)}
                    placeholder={mRole === 'staff' ? 'e.g. Amit Verma' : 'e.g. Rajesh Sharma'}
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">Mobile / WhatsApp *</label>
                  <input
                    required
                    value={mPhone}
                    onChange={(e) => setMPhone(e.target.value)}
                    placeholder="98110XXXXX"
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">
                    Google Sign-In Email (for Portal &amp; Footer Access)
                  </label>
                  <input
                    type="email"
                    value={mEmail}
                    onChange={(e) => setMEmail(e.target.value)}
                    placeholder="partner.or.staff@gmail.com"
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">GSTIN (Optional)</label>
                  <input
                    value={mGstin}
                    onChange={(e) => setMGstin(e.target.value.toUpperCase())}
                    placeholder="07AAAAA0000A1Z5"
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">Platform Commission (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={mCommission}
                    onChange={(e) => setMCommission(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">City</label>
                  <input
                    value={mCity}
                    onChange={(e) => setMCity(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">State</label>
                  <select
                    value={mState}
                    onChange={(e) => setMState(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">Pincode</label>
                  <input
                    maxLength={6}
                    value={mPincode}
                    onChange={(e) => setMPincode(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 mb-1">Account Status</label>
                  <select
                    value={mStatus}
                    onChange={(e) => setMStatus(e.target.value as Merchant['status'])}
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer font-medium text-stone-800">
                <input
                  type="checkbox"
                  checked={mAccessEnabled}
                  onChange={(e) => setMAccessEnabled(e.target.checked)}
                  className="accent-emerald-900"
                />
                Enable Sign-In Access (can be locked anytime by Admin)
              </label>

              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                <p className="font-semibold text-stone-800">
                  Footer Visibility &amp; Workspace Permissions
                </p>
                <div className="space-y-1.5">
                  {FOOTER_WORKSPACE_PERMISSIONS.map(({ key, label }) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer text-stone-700">
                      <input
                        type="checkbox"
                        checked={Boolean(mPermissions[key])}
                        onChange={(e) =>
                          setMPermissions((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-emerald-900"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-stone-600 mb-1">Admin Notes</label>
                <textarea
                  rows={2}
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Settlement terms, staff shift duties, or restrictions..."
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMerchantModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-stone-300 bg-white rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMerchant}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                {savingMerchant
                  ? 'Saving...'
                  : editingMerchantId
                    ? 'Save Changes'
                    : mRole === 'staff'
                      ? 'Add Staff'
                      : 'Add Merchant'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

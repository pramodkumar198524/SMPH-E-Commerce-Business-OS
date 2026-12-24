import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Image as ImageIcon,
  Lock,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Power,
  QrCode,
  Search,
  Sparkles,
  Store,
  Trash2,
  Upload,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  Merchant,
  ServiceAreaMode,
  ServiceAreaRule,
  ServiceBooking,
  ServiceOffering,
} from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import {
  compressServiceImageFile,
  getServiceDisplayImage,
  MAX_SERVICE_AREA_RULES,
  normalizeServiceAreaMode,
  sanitizeServiceAreaRules,
  sanitizeServiceImageUrl,
  summarizeServiceAreaRules,
} from '../utils/servicePricing';
import { isValidUpiId } from '../utils/upiPayment';
import { notifyError, notifySuccess, notifyWarning } from '../utils/feedbackToast';
import { ServiceAreaRulesEditor } from './ServiceAreaRulesEditor';

interface ServicesManagerPanelProps {
  lang: 'hi' | 'en';
  services: ServiceOffering[];
  bookings: ServiceBooking[];
  merchants: Merchant[];
  storeName: string;
  storeUpiId?: string;
  storeHasQr?: boolean;
  isAdmin: boolean;
  canManageServices: boolean;
  partnerAccess?: Merchant | null;
  onAddService: (srv: Omit<ServiceOffering, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onSaveService: (srv: Omit<ServiceOffering, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteService: (serviceId: string) => Promise<void>;
}

const SERVICE_CATEGORY_PRESETS = [
  { hi: 'इंस्टॉलेशन', en: 'Installation', value: 'Installation' },
  { hi: 'रिपेयरिंग', en: 'Repair', value: 'Repair' },
  { hi: 'मेंटेनेंस', en: 'Maintenance', value: 'Maintenance' },
  { hi: 'क्लीनिंग', en: 'Cleaning', value: 'Cleaning' },
  { hi: 'AMC सर्विस', en: 'AMC Service', value: 'AMC Service' },
  { hi: 'कंसल्टेशन', en: 'Consultation', value: 'Consultation' },
];

const GST_OPTIONS = [0, 5, 12, 18, 28];

export function ServicesManagerPanel({
  lang,
  services,
  bookings,
  merchants,
  storeName,
  storeUpiId,
  storeHasQr,
  isAdmin,
  canManageServices,
  partnerAccess,
  onAddService,
  onSaveService,
  onDeleteService,
}: ServicesManagerPanelProps) {
  const hi = lang === 'hi';
  const isMerchantRole = !isAdmin && partnerAccess?.role !== 'staff' && Boolean(partnerAccess?.id);
  const isStaffRole = !isAdmin && partnerAccess?.role === 'staff';
  const myMerchantId = isMerchantRole ? partnerAccess?.id || '' : '';
  const myMerchantName = isMerchantRole ? partnerAccess?.businessName || '' : '';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [providerFilter, setProviderFilter] = useState<string>('all');

  // Add / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceOffering | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Installation');
  const [price, setPrice] = useState('499');
  const [gstRate, setGstRate] = useState('18');
  const [durationMins, setDurationMins] = useState('60');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [merchantId, setMerchantId] = useState('');

  // Image & keyword auto-gen
  const [imageUrl, setImageUrl] = useState('');
  const [imageKeyword, setImageKeyword] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  // Distance visit charge
  const [visitChargeEnabled, setVisitChargeEnabled] = useState(false);
  const [visitBaseFee, setVisitBaseFee] = useState('99');
  const [visitPerKmRate, setVisitPerKmRate] = useState('10');
  const [visitFreeKm, setVisitFreeKm] = useState('2');

  // Time charge (per hour)
  const [timeChargeEnabled, setTimeChargeEnabled] = useState(false);
  const [timeRatePerHour, setTimeRatePerHour] = useState('199');

  // Per-day charge
  const [dayChargeEnabled, setDayChargeEnabled] = useState(false);
  const [dayRate, setDayRate] = useState('1200');

  // Payment options
  const [allowUpfrontVisitPay, setAllowUpfrontVisitPay] = useState(true);
  const [allowUpiPayment, setAllowUpiPayment] = useState(true);
  const [allowCodPayment, setAllowCodPayment] = useState(true);
  const [serviceUpiId, setServiceUpiId] = useState('');

  // Service area restrictions & variable charges
  const [areaRestrictionEnabled, setAreaRestrictionEnabled] = useState(false);
  const [areaMode, setAreaMode] = useState<ServiceAreaMode>('all');
  const [areaRules, setAreaRules] = useState<ServiceAreaRule[]>([]);

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Bulk area rules copy modal state
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copySourceId, setCopySourceId] = useState('');
  const [copyTargetIds, setCopyTargetIds] = useState<string[]>([]);
  const [copyMode, setCopyMode] = useState<'replace' | 'merge'>('replace');
  const [copyingRules, setCopyingRules] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!formOpen && !copyModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (copyModalOpen && !copyingRules) setCopyModalOpen(false);
        else if (formOpen && !saving) setFormOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen, copyModalOpen, copyingRules, saving]);

  const canModifyService = (srv: ServiceOffering): boolean => {
    if (!canManageServices) return false;
    if (isAdmin || isStaffRole) return true;
    const ownerId = (srv.merchantId || '').trim();
    return ownerId === '' || ownerId === myMerchantId;
  };

  const counts = useMemo(() => {
    const active = services.filter((s) => s.isActive).length;
    const paused = services.length - active;
    const mine = myMerchantId
      ? services.filter((s) => (s.merchantId || '') === myMerchantId).length
      : 0;
    return { total: services.length, active, paused, mine };
  }, [services, myMerchantId]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((s) => {
      const statusOk =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? s.isActive : !s.isActive);
      const providerOk =
        providerFilter === 'all' ||
        (providerFilter === 'main'
          ? !(s.merchantId || '').trim()
          : providerFilter === 'mine'
            ? (s.merchantId || '') === myMerchantId
            : (s.merchantId || '') === providerFilter);
      const queryOk =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        (s.merchantName || '').toLowerCase().includes(q);
      return statusOk && providerOk && queryOk;
    });
  }, [services, searchQuery, statusFilter, providerFilter, myMerchantId]);

  const openAddModal = () => {
    setEditingService(null);
    setName('');
    setCategory('Installation');
    setPrice('499');
    setGstRate('18');
    setDurationMins('60');
    setDescription('');
    setIsActive(true);
    setMerchantId(isMerchantRole ? myMerchantId : '');
    setImageUrl('');
    setImageKeyword('');
    setVisitChargeEnabled(false);
    setVisitBaseFee('99');
    setVisitPerKmRate('10');
    setVisitFreeKm('2');
    setTimeChargeEnabled(false);
    setTimeRatePerHour('199');
    setDayChargeEnabled(false);
    setDayRate('1200');
    setAllowUpfrontVisitPay(true);
    setAllowUpiPayment(true);
    setAllowCodPayment(true);
    setServiceUpiId('');
    setAreaRestrictionEnabled(false);
    setAreaMode('all');
    setAreaRules([]);
    setNotice(null);
    setFormOpen(true);
  };

  const openEditModal = (srv: ServiceOffering) => {
    if (!canModifyService(srv)) return;
    setEditingService(srv);
    setName(srv.name || '');
    setCategory(srv.category || 'Service');
    setPrice(String(srv.price ?? 0));
    setGstRate(String(srv.gstRate ?? 18));
    setDurationMins(String(srv.durationMins ?? 60));
    setDescription(srv.description || '');
    setIsActive(Boolean(srv.isActive));
    setMerchantId(isMerchantRole ? myMerchantId : srv.merchantId || '');
    setImageUrl(srv.imageUrl || '');
    setImageKeyword(srv.imageKeyword || '');
    setVisitChargeEnabled(Boolean(srv.visitChargeEnabled));
    setVisitBaseFee(String(srv.visitBaseFee ?? 99));
    setVisitPerKmRate(String(srv.visitPerKmRate ?? 10));
    setVisitFreeKm(String(srv.visitFreeKm ?? 0));
    setTimeChargeEnabled(Boolean(srv.timeChargeEnabled));
    setTimeRatePerHour(String(srv.timeRatePerHour ?? 199));
    setDayChargeEnabled(Boolean(srv.dayChargeEnabled));
    setDayRate(String(srv.dayRate ?? 1200));
    setAllowUpfrontVisitPay(srv.allowUpfrontVisitPay !== false);
    setAllowUpiPayment(srv.allowUpiPayment !== false);
    setAllowCodPayment(srv.allowCodPayment !== false);
    setServiceUpiId(srv.serviceUpiId || '');
    setAreaRestrictionEnabled(Boolean(srv.areaRestrictionEnabled));
    setAreaMode(normalizeServiceAreaMode(srv.areaMode));
    setAreaRules(sanitizeServiceAreaRules(srv.areaRules));
    setNotice(null);
    setFormOpen(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImg(true);
    try {
      const compressed = await compressServiceImageFile(file);
      setImageUrl(compressed);
      const okMsg = hi ? 'सर्विस फोटो अपलोड व ऑटो-कम्प्रेस हो गया।' : 'Service image uploaded & compressed.';
      setNotice({ type: 'ok', text: okMsg });
      notifySuccess(okMsg, hi ? 'फोटो अपलोड' : 'Image Ready');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to load image.';
      setNotice({ type: 'err', text: errMsg });
      notifyError(errMsg, hi ? 'फोटो त्रुटि' : 'Image Error');
    } finally {
      setUploadingImg(false);
    }
  };

  const previewImageInfo = useMemo(
    () =>
      getServiceDisplayImage({
        imageUrl,
        imageKeyword: imageKeyword || `${name} ${category}`.trim(),
        name: name || (hi ? 'सर्विस नाम' : 'Service Title'),
        category: category || 'Service',
      }),
    [imageUrl, imageKeyword, name, category, hi],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 120);
    const cleanCat = (category.trim() || 'Service').slice(0, 60);
    const cleanDesc = description.trim().slice(0, 600);
    const numPrice = Math.max(0, Math.min(10000000, Number(price)));
    const numGst = Math.max(0, Math.min(100, Number(gstRate)));
    const numMins = Math.max(5, Math.min(1440, Math.round(Number(durationMins) || 60)));

    if (cleanName.length < 2) {
      const msg = hi
        ? 'कृपया सर्विस का नाम कम से कम 2 अक्षरों में लिखें।'
        : 'Please enter a service name of at least 2 characters.';
      setNotice({ type: 'err', text: msg });
      notifyError(msg, hi ? 'नाम आवश्यक है' : 'Validation Error');
      return;
    }
    if (cleanCat.length < 2) {
      const msg = hi
        ? 'कृपया सर्विस की कैटेगरी कम से कम 2 अक्षरों में लिखें।'
        : 'Please enter a category of at least 2 characters.';
      setNotice({ type: 'err', text: msg });
      notifyError(msg, hi ? 'कैटेगरी आवश्यक है' : 'Validation Error');
      return;
    }
    if (!Number.isFinite(numPrice)) {
      const msg = hi ? 'कृपया सही सर्विस शुल्क दर्ज करें।' : 'Please enter a valid price.';
      setNotice({ type: 'err', text: msg });
      notifyError(msg, hi ? 'अमान्य शुल्क' : 'Validation Error');
      return;
    }

    let finalMerchantId = '';
    let finalMerchantName = '';
    if (isMerchantRole) {
      if (editingService && !(editingService.merchantId || '').trim()) {
        finalMerchantId = '';
        finalMerchantName = '';
      } else {
        finalMerchantId = myMerchantId;
        finalMerchantName = myMerchantName;
      }
    } else if (merchantId) {
      const matched = merchants.find((m) => m.id === merchantId);
      finalMerchantId = matched ? matched.id : merchantId;
      finalMerchantName = matched
        ? matched.businessName
        : editingService?.merchantId === merchantId
          ? editingService.merchantName || ''
          : '';
    }

    const cleanUpi = serviceUpiId.trim().slice(0, 80);
    if (cleanUpi && !isValidUpiId(cleanUpi)) {
      const msg = hi
        ? 'कृपया सही UPI ID दर्ज करें (जैसे: yourname@upi)।'
        : 'Please enter a valid UPI ID (e.g. yourname@upi).';
      setNotice({ type: 'err', text: msg });
      notifyError(msg, hi ? 'अमान्य UPI ID' : 'Invalid UPI ID');
      return;
    }

    const cleanImgUrl = sanitizeServiceImageUrl(imageUrl);
    if (imageUrl.trim() && !cleanImgUrl) {
      const msg = hi
        ? 'कृपया सही HTTPS इमेज URL डालें या छोटी फोटो अपलोड करें।'
        : 'Please enter a valid HTTPS image URL or upload a smaller photo.';
      setNotice({ type: 'err', text: msg });
      notifyError(msg, hi ? 'अमान्य इमेज URL' : 'Invalid Image');
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        name: cleanName,
        category: cleanCat,
        description: cleanDesc,
        price: numPrice,
        gstRate: Number.isFinite(numGst) ? numGst : 18,
        durationMins: numMins,
        isActive,
        merchantId: finalMerchantId,
        merchantName: finalMerchantName,
        imageUrl: cleanImgUrl,
        imageKeyword: (imageKeyword.trim() || `${cleanName} ${cleanCat}`).slice(0, 100),
        visitChargeEnabled,
        visitBaseFee: Math.max(0, Math.min(100000, Number(visitBaseFee) || 0)),
        visitPerKmRate: Math.max(0, Math.min(10000, Number(visitPerKmRate) || 0)),
        visitFreeKm: Math.max(0, Math.min(500, Number(visitFreeKm) || 0)),
        timeChargeEnabled,
        timeRatePerHour: Math.max(0, Math.min(100000, Number(timeRatePerHour) || 0)),
        dayChargeEnabled,
        dayRate: Math.max(0, Math.min(500000, Number(dayRate) || 0)),
        allowUpfrontVisitPay,
        allowUpiPayment,
        allowCodPayment: allowCodPayment || !allowUpiPayment,
        serviceUpiId: cleanUpi,
        areaRestrictionEnabled,
        areaMode: normalizeServiceAreaMode(areaMode),
        areaRules: sanitizeServiceAreaRules(areaRules),
      };
      if (editingService) {
        await onSaveService({ id: editingService.id, ...payload });
        const okMsg = hi
          ? `सर्विस "${cleanName}" अपडेट कर दी गई!`
          : `Service "${cleanName}" updated!`;
        setNotice({ type: 'ok', text: okMsg });
        notifySuccess(okMsg, hi ? 'अपडेट सफल' : 'Service Updated');
      } else {
        await onAddService(payload);
        const okMsg = hi
          ? `नई सर्विस "${cleanName}" जोड़ दी गई!`
          : `New service "${cleanName}" added!`;
        setNotice({ type: 'ok', text: okMsg });
        notifySuccess(okMsg, hi ? 'सर्विस जोड़ी गई' : 'Service Added');
      }
      setFormOpen(false);
      setEditingService(null);
    } catch {
      const errMsg = hi
        ? 'सर्विस सेव नहीं हो सकी। कृपया अपनी परमिशन या इंटरनेट चेक करें।'
        : 'Could not save service. Please check your permissions or connection.';
      setNotice({ type: 'err', text: errMsg });
      notifyError(errMsg, hi ? 'सेव त्रुटि' : 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const quickPatchService = async (
    srv: ServiceOffering,
    patch: Partial<Omit<ServiceOffering, 'id' | 'createdAt' | 'updatedAt'>>,
    okMsg: string,
  ) => {
    if (!canModifyService(srv) || busyId) return;
    setBusyId(srv.id);
    setNotice(null);
    try {
      await onSaveService({
        ...srv,
        id: srv.id,
        ...patch,
      });
      setNotice({ type: 'ok', text: okMsg });
      notifySuccess(okMsg, hi ? 'अपडेट सफल' : 'Service Updated');
    } catch {
      const errMsg = hi
        ? 'सर्विस अपडेट नहीं हो सकी।'
        : 'Could not update service option.';
      setNotice({ type: 'err', text: errMsg });
      notifyError(errMsg, hi ? 'अपडेट त्रुटि' : 'Update Failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (srv: ServiceOffering) => {
    const nextActive = !srv.isActive;
    await quickPatchService(
      srv,
      { isActive: nextActive },
      hi
        ? `"${srv.name}" अब ${nextActive ? 'चालू (लाइव)' : 'बंद (पॉज़्ड)'} है।`
        : `"${srv.name}" is now ${nextActive ? 'Active (Live)' : 'Paused (OFF)'}.`,
    );
  };

  const handleDeleteConfirmed = async (srv: ServiceOffering) => {
    if (!canModifyService(srv) || busyId) return;
    setBusyId(srv.id);
    setNotice(null);
    try {
      await onDeleteService(srv.id);
      setConfirmDeleteId(null);
      const okMsg = hi
        ? `सर्विस "${srv.name}" डिलीट कर दी गई।`
        : `Service "${srv.name}" deleted.`;
      setNotice({ type: 'ok', text: okMsg });
      notifySuccess(okMsg, hi ? 'डिलीट सफल' : 'Service Deleted');
    } catch {
      const errMsg = hi
        ? 'सर्विस डिलीट नहीं हो सकी। कृपया परमिशन जांचें।'
        : 'Could not delete service. Please check your permissions.';
      setNotice({ type: 'err', text: errMsg });
      notifyError(errMsg, hi ? 'डिलीट त्रुटि' : 'Delete Failed');
    } finally {
      setBusyId(null);
    }
  };

  const openCopyAreaModal = (presetSourceId?: string) => {
    const withRules = services.filter((s) => sanitizeServiceAreaRules(s.areaRules).length > 0);
    const defaultSource =
      presetSourceId ||
      withRules[0]?.id ||
      services[0]?.id ||
      '';
    setCopySourceId(defaultSource);
    setCopyTargetIds([]);
    setCopyMode('replace');
    setCopyModalOpen(true);
  };

  const handleBulkCopyAreaRules = async () => {
    const source = services.find((s) => s.id === copySourceId);
    if (!source) {
      notifyWarning(
        hi ? 'कृपया सोर्स सर्विस चुनें।' : 'Please select a source service.',
        hi ? 'सोर्स आवश्यक है' : 'Source Required',
      );
      return;
    }
    const sourceRules = sanitizeServiceAreaRules(source.areaRules);
    if (sourceRules.length === 0) {
      notifyWarning(
        hi ? 'चुनी हुई सोर्स सर्विस में कोई एरिया नियम नहीं है।' : 'The selected source service has no area rules to copy.',
        hi ? 'कोई नियम नहीं' : 'No Rules Found',
      );
      return;
    }
    const targets = services.filter(
      (s) => copyTargetIds.includes(s.id) && s.id !== source.id && canModifyService(s),
    );
    if (targets.length === 0) {
      notifyWarning(
        hi ? 'कृपया कम से कम एक टारगेट सर्विस चुनें।' : 'Please select at least one target service.',
        hi ? 'टारगेट आवश्यक है' : 'Target Required',
      );
      return;
    }

    setCopyingRules(true);
    let updatedCount = 0;
    try {
      for (const target of targets) {
        let nextRules: ServiceAreaRule[];
        if (copyMode === 'replace') {
          nextRules = sourceRules.map((r, idx) => ({
            ...r,
            id: `ar_${Date.now().toString(36)}_${idx}`,
          }));
        } else {
          const existing = sanitizeServiceAreaRules(target.areaRules);
          const existingKeys = new Set(existing.map((r) => `${r.type}:${r.label.toLowerCase()}`));
          const additions = sourceRules
            .filter((r) => !existingKeys.has(`${r.type}:${r.label.toLowerCase()}`))
            .map((r, idx) => ({
              ...r,
              id: `ar_${Date.now().toString(36)}_m${idx}`,
            }));
          nextRules = sanitizeServiceAreaRules([...existing, ...additions]).slice(0, MAX_SERVICE_AREA_RULES);
        }

        await onSaveService({
          ...target,
          id: target.id,
          areaRestrictionEnabled: Boolean(source.areaRestrictionEnabled),
          areaMode: normalizeServiceAreaMode(source.areaMode),
          areaRules: nextRules,
        });
        updatedCount += 1;
      }

      const okMsg = hi
        ? `"${source.name}" के एरिया नियम ${updatedCount} सर्विस में कॉपी कर दिए गए।`
        : `Copied area rules from "${source.name}" to ${updatedCount} service${updatedCount === 1 ? '' : 's'}.`;
      setNotice({ type: 'ok', text: okMsg });
      notifySuccess(okMsg, hi ? 'बल्क कॉपी सफल' : 'Area Rules Copied');
      setCopyModalOpen(false);
    } catch {
      const errMsg = hi
        ? `कॉपी पूरी नहीं हो सकी (${updatedCount}/${targets.length} अपडेट हुईं)।`
        : `Bulk copy stopped after ${updatedCount}/${targets.length} services. Please check permissions.`;
      setNotice({ type: 'err', text: errMsg });
      notifyError(errMsg, hi ? 'कॉपी त्रुटि' : 'Bulk Copy Failed');
    } finally {
      setCopyingRules(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Wrench className="w-5 h-5 text-emerald-800" />
            {hi ? 'सर्विस मैनेजमेंट डैशबोर्ड' : 'Services Management Dashboard'}
          </h2>
          <p className="text-xs text-stone-500">
            {hi
              ? isAdmin
                ? 'एडमिन के रूप में सभी सर्विस जोड़ें, एडिट करें, चालू/बंद करें या डिलीट करें।'
                : isMerchantRole
                  ? `${myMerchantName || 'मर्चेंट'} अकाउंट से अपनी नई सर्विस जोड़ें, एडिट, चालू/बंद या डिलीट करें।`
                  : 'सर्विस जोड़ें, एडिट करें, चालू/बंद करें या डिलीट करें।'
              : isAdmin
                ? 'Add, edit, turn ON/OFF, or delete all store and merchant services.'
                : isMerchantRole
                  ? `Add, edit, turn ON/OFF, or delete services from your ${myMerchantName || 'merchant'} account.`
                  : 'Add, edit, turn ON/OFF, or delete bookable services.'}
          </p>
        </div>
        {canManageServices && (
          <div className="flex flex-wrap items-center gap-2">
            {services.length >= 2 && (
              <button
                type="button"
                onClick={() => openCopyAreaModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-violet-50 border border-violet-200 text-violet-900 text-xs font-semibold rounded-lg hover:bg-violet-100 transition-colors whitespace-nowrap"
              >
                <Copy className="w-4 h-4" />
                {hi ? 'एरिया नियम कॉपी करें' : 'Copy Area Rules'}
              </button>
            )}
            <button
              type="button"
              id="add-new-service-btn"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {hi ? 'नई सर्विस जोड़ें' : 'Add New Service'}
            </button>
          </div>
        )}
      </div>

      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-stone-200 bg-stone-50/70 px-3.5 py-2.5">
          <p className="text-[11px] text-stone-500 font-medium">
            {hi ? 'कुल सर्विस' : 'Total Services'}
          </p>
          <p className="text-xl font-bold text-stone-900 tabular-nums mt-0.5">{counts.total}</p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
          <p className="text-[11px] text-emerald-800 font-medium">
            {hi ? 'चालू (लाइव)' : 'Active (ON)'}
          </p>
          <p className="text-xl font-bold text-emerald-900 tabular-nums mt-0.5">{counts.active}</p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3.5 py-2.5">
          <p className="text-[11px] text-amber-800 font-medium">
            {hi ? 'बंद (पॉज़्ड)' : 'Paused (OFF)'}
          </p>
          <p className="text-xl font-bold text-amber-900 tabular-nums mt-0.5">{counts.paused}</p>
        </div>
        <div className="rounded-lg border border-stone-200 bg-stone-50/70 px-3.5 py-2.5">
          <p className="text-[11px] text-stone-500 font-medium">
            {hi ? 'कुल बुकिंग' : 'Bookings'}
          </p>
          <p className="text-xl font-bold text-stone-900 tabular-nums mt-0.5">{bookings.length}</p>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100"
            aria-label="Close message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              hi ? 'सर्विस नाम, कैटेगरी या मर्चेंट खोजें...' : 'Search service name, category or merchant...'
            }
            className="w-full pl-8 pr-3 py-2 text-xs border border-stone-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
          />
        </div>

        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs">
          {(
            [
              { id: 'all', hi: 'सभी', en: 'All' },
              { id: 'active', hi: 'चालू', en: 'ON' },
              { id: 'paused', hi: 'बंद', en: 'OFF' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                statusFilter === f.id
                  ? 'bg-emerald-900 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {hi ? f.hi : f.en}
            </button>
          ))}
        </div>

        {isAdmin && merchants.length > 0 && (
          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white font-medium"
          >
            <option value="all">{hi ? 'सभी प्रोवाइडर' : 'All Providers'}</option>
            <option value="main">{hi ? `मेन स्टोर (${storeName})` : `Main Store (${storeName})`}</option>
            {merchants.map((m) => (
              <option key={m.id} value={m.id}>
                {m.businessName}
              </option>
            ))}
          </select>
        )}

        {isMerchantRole && (
          <button
            type="button"
            onClick={() => setProviderFilter((p) => (p === 'mine' ? 'all' : 'mine'))}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
              providerFilter === 'mine'
                ? 'border-emerald-900 bg-emerald-50 text-emerald-900'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            {hi ? `मेरी सर्विस (${counts.mine})` : `My Services (${counts.mine})`}
          </button>
        )}
      </div>

      {/* Services List */}
      {filteredServices.length === 0 ? (
        <div className="border border-dashed border-stone-300 rounded-xl py-10 px-4 text-center space-y-3">
          <p className="text-xs text-stone-500">
            {services.length === 0
              ? hi
                ? 'अभी कोई सर्विस नहीं जुड़ी है। ऊपर "नई सर्विस जोड़ें" बटन पर क्लिक करके अपनी पहली सर्विस बनाएं।'
                : 'No services added yet. Click "Add New Service" above to publish your first service.'
              : hi
                ? 'फ़िल्टर से कोई सर्विस नहीं मिली।'
                : 'No services match your current search or filter.'}
          </p>
          {services.length === 0 && canManageServices && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950"
            >
              <Plus className="w-3.5 h-3.5" />
              {hi ? 'पहली सर्विस जोड़ें' : 'Add First Service'}
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
          {filteredServices.map((srv) => {
            const editable = canModifyService(srv);
            const isBusy = busyId === srv.id;
            const confirmingDelete = confirmDeleteId === srv.id;
            const isOtherMerchant =
              isMerchantRole &&
              Boolean((srv.merchantId || '').trim()) &&
              srv.merchantId !== myMerchantId;

            const rowImg = getServiceDisplayImage(srv);
            return (
              <div
                key={srv.id}
                className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                  srv.isActive ? 'bg-white' : 'bg-stone-50/75'
                }`}
              >
                <div className="flex flex-col sm:flex-row gap-3.5 min-w-0 flex-1">
                  {/* Service Thumbnail (Manual or Keyword Auto-Generated) */}
                  <div className="relative w-full sm:w-28 h-24 sm:h-20 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 shrink-0">
                    <img
                      src={rowImg.src}
                      alt={srv.name}
                      className="w-full h-full object-cover"
                    />
                    {rowImg.isAutoGenerated && (
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-bold text-white uppercase tracking-wide">
                        Auto
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-stone-900">{srv.name}</h3>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          srv.isActive ? 'text-emerald-800' : 'text-amber-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            srv.isActive ? 'bg-emerald-600' : 'bg-amber-500'
                          }`}
                        />
                        {srv.isActive
                          ? hi
                            ? 'चालू (लाइव)'
                            : 'Active'
                          : hi
                            ? 'बंद'
                            : 'Paused'}
                      </span>
                      {isOtherMerchant && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500">
                          <Lock className="w-3 h-3" />
                          {hi ? 'अन्य मर्चेंट' : 'Other merchant'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 tabular-nums">
                      <span className="font-semibold text-stone-900">{formatINR(srv.price)}</span>
                      <span>·</span>
                      <span>{srv.category}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-stone-400" />
                        {srv.durationMins} {hi ? 'मिनट' : 'mins'}
                      </span>
                      <span>·</span>
                      <span>GST {srv.gstRate}%</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-stone-500">
                        <Store className="w-3 h-3 text-stone-400" />
                        {srv.merchantName || storeName}
                      </span>
                    </div>

                    {/* Quick Toggle Chips for Charges & Payment Rules */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() =>
                          void quickPatchService(
                            srv,
                            { visitChargeEnabled: !srv.visitChargeEnabled },
                            hi
                              ? `विजिट चार्ज ${!srv.visitChargeEnabled ? 'चालू' : 'बंद'} किया गया।`
                              : `Visit charge turned ${!srv.visitChargeEnabled ? 'ON' : 'OFF'}.`,
                          )
                        }
                        title={hi ? 'विजिट चार्ज चालू/बंद करें' : 'Toggle distance visit charge'}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                          srv.visitChargeEnabled
                            ? 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                            : 'bg-stone-50 border-stone-200 text-stone-400 hover:text-stone-700'
                        }`}
                      >
                        <Navigation className="w-2.5 h-2.5" />
                        {hi ? 'विजिट' : 'Visit'}:{' '}
                        {srv.visitChargeEnabled
                          ? `${formatINR(srv.visitBaseFee || 0)}+₹${srv.visitPerKmRate || 0}/km`
                          : 'OFF'}
                      </button>

                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() =>
                          void quickPatchService(
                            srv,
                            { timeChargeEnabled: !srv.timeChargeEnabled },
                            hi
                              ? `टाइम चार्ज ${!srv.timeChargeEnabled ? 'चालू' : 'बंद'} किया गया।`
                              : `Hourly time charge turned ${!srv.timeChargeEnabled ? 'ON' : 'OFF'}.`,
                          )
                        }
                        title={hi ? 'टाइम चार्ज चालू/बंद करें' : 'Toggle hourly time charge'}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                          srv.timeChargeEnabled
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100'
                            : 'bg-stone-50 border-stone-200 text-stone-400 hover:text-stone-700'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {hi ? 'टाइम' : 'Time'}:{' '}
                        {srv.timeChargeEnabled ? `₹${srv.timeRatePerHour || 0}/hr` : 'OFF'}
                      </button>

                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() =>
                          void quickPatchService(
                            srv,
                            { dayChargeEnabled: !srv.dayChargeEnabled },
                            hi
                              ? `प्रतिदिन चार्ज ${!srv.dayChargeEnabled ? 'चालू' : 'बंद'} किया गया।`
                              : `Per-day charge turned ${!srv.dayChargeEnabled ? 'ON' : 'OFF'}.`,
                          )
                        }
                        title={hi ? 'प्रतिदिन चार्ज चालू/बंद करें' : 'Toggle per-day charge'}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                          srv.dayChargeEnabled
                            ? 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                            : 'bg-stone-50 border-stone-200 text-stone-400 hover:text-stone-700'
                        }`}
                      >
                        <CalendarDays className="w-2.5 h-2.5" />
                        {hi ? 'दिन' : 'Day'}:{' '}
                        {srv.dayChargeEnabled ? `${formatINR(srv.dayRate || 0)}/day` : 'OFF'}
                      </button>

                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() =>
                          void quickPatchService(
                            srv,
                            { allowUpiPayment: srv.allowUpiPayment === false },
                            hi
                              ? `UPI QR ${srv.allowUpiPayment === false ? 'चालू' : 'बंद'} किया गया।`
                              : `UPI QR turned ${srv.allowUpiPayment === false ? 'ON' : 'OFF'}.`,
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                          srv.allowUpiPayment !== false
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-stone-50 border-stone-200 text-stone-400'
                        }`}
                      >
                        <QrCode className="w-2.5 h-2.5" />
                        UPI {srv.allowUpiPayment !== false ? 'ON' : 'OFF'}
                      </button>

                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() =>
                          void quickPatchService(
                            srv,
                            { allowCodPayment: srv.allowCodPayment === false },
                            hi
                              ? `COD ${srv.allowCodPayment === false ? 'चालू' : 'बंद'} किया गया।`
                              : `COD turned ${srv.allowCodPayment === false ? 'ON' : 'OFF'}.`,
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                          srv.allowCodPayment !== false
                            ? 'bg-stone-100 border-stone-300 text-stone-800'
                            : 'bg-stone-50 border-stone-200 text-stone-400'
                        }`}
                      >
                        <Wallet className="w-2.5 h-2.5" />
                        COD {srv.allowCodPayment !== false ? 'ON' : 'OFF'}
                      </button>

                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() =>
                          void quickPatchService(
                            srv,
                            { areaRestrictionEnabled: !srv.areaRestrictionEnabled },
                            hi
                              ? `एरिया नियम ${!srv.areaRestrictionEnabled ? 'चालू' : 'बंद'} किए गए।`
                              : `Area restriction turned ${!srv.areaRestrictionEnabled ? 'ON' : 'OFF'}.`,
                          )
                        }
                        title={hi ? 'सर्विस एरिया लिमिट चालू/बंद करें' : 'Toggle service area restriction'}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                          srv.areaRestrictionEnabled
                            ? 'bg-violet-50 border-violet-200 text-violet-900 hover:bg-violet-100'
                            : 'bg-stone-50 border-stone-200 text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        <MapPin className="w-2.5 h-2.5" />
                        {summarizeServiceAreaRules(srv, lang) ||
                          (srv.areaRestrictionEnabled ? (hi ? 'एरिया: ON' : 'Area: ON') : hi ? 'सभी एरिया' : 'All Areas')}
                      </button>

                      {editable && services.length >= 2 && sanitizeServiceAreaRules(srv.areaRules).length > 0 && (
                        <button
                          type="button"
                          onClick={() => openCopyAreaModal(srv.id)}
                          title={hi ? 'इस सर्विस के एरिया नियम दूसरी सर्विस में कॉपी करें' : 'Copy these area rules to other services'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-violet-200 bg-violet-50/70 text-violet-900 text-[10px] font-semibold hover:bg-violet-100 transition-colors"
                        >
                          <Copy className="w-2.5 h-2.5" />
                          {hi ? 'नियम कॉपी' : 'Copy Rules'}
                        </button>
                      )}
                    </div>

                    {srv.description && (
                      <p className="text-xs text-stone-500 line-clamp-1">{srv.description}</p>
                    )}
                  </div>
                </div>

                {/* Row Actions: ON/OFF, Edit, Delete */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {confirmingDelete ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-rose-800 mr-1">
                        {hi ? 'पक्का डिलीट?' : 'Delete?'}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteConfirmed(srv)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-rose-700 text-white rounded-lg hover:bg-rose-800 disabled:opacity-50"
                      >
                        {isBusy ? '...' : hi ? 'हाँ, डिलीट' : 'Yes, Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 text-xs font-medium border border-stone-300 bg-white text-stone-700 rounded-lg hover:bg-stone-50"
                      >
                        {hi ? 'रद्द' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() => handleToggleActive(srv)}
                        title={
                          srv.isActive
                            ? hi
                              ? 'सर्विस बंद करें'
                              : 'Turn service OFF'
                            : hi
                              ? 'सर्विस चालू करें'
                              : 'Turn service ON'
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                          srv.isActive
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {isBusy
                          ? '...'
                          : srv.isActive
                            ? hi
                              ? 'बंद करें'
                              : 'Turn OFF'
                            : hi
                              ? 'चालू करें'
                              : 'Turn ON'}
                      </button>

                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() => openEditModal(srv)}
                        title={hi ? 'सर्विस एडिट करें' : 'Edit service'}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-stone-200 bg-white text-stone-800 rounded-lg hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {hi ? 'एडिट' : 'Edit'}
                      </button>

                      <button
                        type="button"
                        disabled={!editable || isBusy}
                        onClick={() => setConfirmDeleteId(srv.id)}
                        title={hi ? 'सर्विस डिलीट करें' : 'Delete service'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-rose-200 bg-white text-rose-700 rounded-lg hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {hi ? 'डिलीट' : 'Delete'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Service Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-form-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]"
          onClick={() => !saving && setFormOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 id="service-form-modal-title" className="text-base font-bold text-stone-900">
                {editingService
                  ? hi
                    ? 'सर्विस एडिट करें'
                    : 'Edit Service'
                  : hi
                    ? 'नई सर्विस जोड़ें'
                    : 'Add New Service'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                className="p-1 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div>
                <label className="block font-semibold text-stone-800 mb-1">
                  {hi ? 'सर्विस का नाम *' : 'Service Title *'}
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={hi ? 'जैसे: AC रिपेयर और सर्विस' : 'e.g. AC Repair & Servicing'}
                  className="w-full px-3 py-2.5 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-800 mb-1">
                  {hi ? 'कैटेगरी *' : 'Category *'}
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={60}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={hi ? 'जैसे: Installation' : 'e.g. Installation'}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {SERVICE_CATEGORY_PRESETS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setCategory(c.value)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                        category === c.value
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {hi ? c.hi : c.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-stone-800 mb-1">
                    {hi ? 'सर्विस शुल्क (₹) *' : 'Service Fee (₹) *'}
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    max={10000000}
                    step="1"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-800 mb-1">
                    {hi ? 'GST (%)' : 'GST (%)'}
                  </label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg bg-white"
                  >
                    {GST_OPTIONS.map((g) => (
                      <option key={g} value={String(g)}>
                        {g}%
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-800 mb-1">
                    {hi ? 'समय (मिनट) *' : 'Duration (mins) *'}
                  </label>
                  <input
                    required
                    type="number"
                    min={5}
                    max={1440}
                    value={durationMins}
                    onChange={(e) => setDurationMins(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-stone-800">
                    {hi ? 'सर्विस विवरण' : 'What is included?'}
                  </label>
                  <span className="text-[11px] text-stone-400 tabular-nums">
                    {description.length}/600
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    hi
                      ? 'इस सर्विस में क्या-क्या शामिल है लिखें...'
                      : 'Describe what is included in this visit...'
                  }
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>

              {/* Image & Keyword Auto-Generator */}
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-stone-900 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-emerald-800" />
                    {hi ? 'सर्विस फोटो / कीवर्ड ऑटो-इमेज' : 'Service Image & Keyword Auto-Generate'}
                  </h4>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-stone-200 text-stone-600">
                    {previewImageInfo.isAutoGenerated
                      ? hi
                        ? 'कीवर्ड ऑटो-इमेज'
                        : 'Auto-Generated'
                      : hi
                        ? 'मैन्युअल फोटो'
                        : 'Manual Image'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-5 relative aspect-[16/9] rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
                    <img
                      src={previewImageInfo.src}
                      alt={name || 'Service preview'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="sm:col-span-7 space-y-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-0.5">
                        {hi ? 'ऑटो-इमेज कीवर्ड (अगर मैन्युअल फोटो न हो)' : 'Auto-Image Keyword'}
                      </label>
                      <input
                        maxLength={100}
                        value={imageKeyword}
                        onChange={(e) => setImageKeyword(e.target.value)}
                        placeholder={hi ? 'जैसे: AC Repair, Plumbing, Brass Kalai' : 'e.g. AC Repair, Plumbing, Brass Kalai'}
                        className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-0.5">
                        {hi ? 'मैन्युअल इमेज URL (वैकल्पिक)' : 'Manual Image URL (Optional)'}
                      </label>
                      <input
                        value={imageUrl.startsWith('data:') ? '' : imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleUploadImage(e)}
                      />
                      <button
                        type="button"
                        disabled={uploadingImg}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-stone-900 text-white rounded-lg text-[11px] font-semibold hover:bg-stone-800 disabled:opacity-50"
                      >
                        <Upload className="w-3 h-3" />
                        {uploadingImg
                          ? '...'
                          : hi
                            ? 'फोटो अपलोड'
                            : 'Upload Photo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImageUrl('');
                          if (!imageKeyword.trim()) {
                            setImageKeyword(`${name} ${category}`.trim());
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-[11px] font-semibold hover:bg-emerald-100"
                      >
                        <Sparkles className="w-3 h-3" />
                        {hi ? 'कीवर्ड से ऑटो बनाएं' : 'Auto-Generate'}
                      </button>
                      {imageUrl && (
                        <button
                          type="button"
                          onClick={() => setImageUrl('')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-[11px] font-semibold hover:bg-rose-100"
                        >
                          <Trash2 className="w-3 h-3" />
                          {hi ? 'फोटो हटाएं' : 'Remove'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Dynamic Charges: Distance Visit, Hourly Time, Per-Day */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-stone-900">
                  {hi ? 'अतिरिक्त चार्ज नियम (ON / OFF / Edit / Delete)' : 'Dynamic Charge Rules (ON / OFF / Edit / Delete)'}
                </h4>

                {/* 1. Distance Visit Charge */}
                <div className={`rounded-xl border p-3 space-y-2.5 ${visitChargeEnabled ? 'border-sky-200 bg-sky-50/40' : 'border-stone-200 bg-stone-50/40'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-semibold text-stone-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={visitChargeEnabled}
                        onChange={(e) => setVisitChargeEnabled(e.target.checked)}
                        className="w-4 h-4 accent-sky-700"
                      />
                      <Navigation className="w-3.5 h-3.5 text-sky-700" />
                      {hi ? 'डिस्टेंस के अनुसार विजिट चार्ज' : 'Distance-Based Visit Charge'}
                    </label>
                    {visitChargeEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setVisitChargeEnabled(false);
                          setVisitBaseFee('0');
                          setVisitPerKmRate('0');
                          setVisitFreeKm('0');
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 hover:underline"
                      >
                        <Trash2 className="w-3 h-3" />
                        {hi ? 'डिलीट/हटाएं' : 'Clear'}
                      </button>
                    )}
                  </div>
                  {visitChargeEnabled && (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                          {hi ? 'फिक्स विजिट फीस (₹)' : 'Base Visit Fee (₹)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={visitBaseFee}
                          onChange={(e) => setVisitBaseFee(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                          {hi ? 'प्रति km रेट (₹/km)' : 'Per km Rate (₹)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={10000}
                          step="1"
                          value={visitPerKmRate}
                          onChange={(e) => setVisitPerKmRate(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                          {hi ? 'फ्री km (छूट)' : 'Free km'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          step="0.5"
                          value={visitFreeKm}
                          onChange={(e) => setVisitFreeKm(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                      </div>
                      <p className="col-span-3 text-[10px] text-sky-900">
                        {hi ? 'उदाहरण (10 km दूरी पर):' : 'Preview (at 10 km):'}{' '}
                        <strong>
                          {formatINR(
                            Math.round(
                              (Number(visitBaseFee) || 0) +
                                Math.max(0, 10 - (Number(visitFreeKm) || 0)) * (Number(visitPerKmRate) || 0),
                            ),
                          )}
                        </strong>
                      </p>
                    </div>
                  )}
                </div>

                {/* 2. Hourly Time Charge */}
                <div className={`rounded-xl border p-3 space-y-2.5 ${timeChargeEnabled ? 'border-indigo-200 bg-indigo-50/40' : 'border-stone-200 bg-stone-50/40'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-semibold text-stone-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={timeChargeEnabled}
                        onChange={(e) => setTimeChargeEnabled(e.target.checked)}
                        className="w-4 h-4 accent-indigo-700"
                      />
                      <Clock className="w-3.5 h-3.5 text-indigo-700" />
                      {hi ? 'टाइम के अनुसार चार्ज (प्रति घंटा)' : 'Time-Based Charge (Per Hour)'}
                    </label>
                    {timeChargeEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setTimeChargeEnabled(false);
                          setTimeRatePerHour('0');
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 hover:underline"
                      >
                        <Trash2 className="w-3 h-3" />
                        {hi ? 'डिलीट/हटाएं' : 'Clear'}
                      </button>
                    )}
                  </div>
                  {timeChargeEnabled && (
                    <div className="flex items-center gap-2.5">
                      <div className="w-44">
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                          {hi ? 'प्रति घंटा रेट (₹/hr)' : 'Hourly Rate (₹/hr)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={timeRatePerHour}
                          onChange={(e) => setTimeRatePerHour(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                      </div>
                      <p className="text-[10px] text-indigo-900 pt-3">
                        {hi
                          ? 'बुकिंग के समय ग्राहक घंटे चुन पाएंगे।'
                          : 'Customers can choose hours while booking.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* 3. Per-Day Charge */}
                <div className={`rounded-xl border p-3 space-y-2.5 ${dayChargeEnabled ? 'border-amber-200 bg-amber-50/40' : 'border-stone-200 bg-stone-50/40'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-semibold text-stone-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dayChargeEnabled}
                        onChange={(e) => setDayChargeEnabled(e.target.checked)}
                        className="w-4 h-4 accent-amber-700"
                      />
                      <CalendarDays className="w-3.5 h-3.5 text-amber-700" />
                      {hi ? 'एक दिन के हिसाब से चार्ज (Per Day)' : 'Per-Day Charge Option'}
                    </label>
                    {dayChargeEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setDayChargeEnabled(false);
                          setDayRate('0');
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 hover:underline"
                      >
                        <Trash2 className="w-3 h-3" />
                        {hi ? 'डिलीट/हटाएं' : 'Clear'}
                      </button>
                    )}
                  </div>
                  {dayChargeEnabled && (
                    <div className="flex items-center gap-2.5">
                      <div className="w-44">
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">
                          {hi ? 'प्रति दिन रेट (₹/day)' : 'Daily Rate (₹/day)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500000}
                          value={dayRate}
                          onChange={(e) => setDayRate(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg"
                        />
                      </div>
                      <p className="text-[10px] text-amber-900 pt-3">
                        {hi
                          ? 'बुकिंग के समय ग्राहक दिनों की संख्या चुन पाएंगे।'
                          : 'Customers can choose number of days while booking.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Controls: Pay Visit First, UPI QR, COD */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
                <h4 className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-emerald-800" />
                  {hi ? 'बुकिंग पेमेंट ऑप्शन (UPI QR, पहले विजिट चार्ज, COD)' : 'Booking Payment Options (UPI QR, Visit First, COD)'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 bg-white border border-stone-200 rounded-lg px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowUpfrontVisitPay}
                      onChange={(e) => setAllowUpfrontVisitPay(e.target.checked)}
                      className="accent-emerald-900"
                    />
                    <span className="font-semibold text-[11px] text-stone-800">
                      {hi ? 'पहले विजिट चार्ज दें' : 'Pay Visit First'}
                    </span>
                  </label>
                  <label className="flex items-center gap-2 bg-white border border-stone-200 rounded-lg px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowUpiPayment}
                      onChange={(e) => setAllowUpiPayment(e.target.checked)}
                      className="accent-emerald-900"
                    />
                    <span className="font-semibold text-[11px] text-stone-800">
                      {hi ? 'UPI QR ऑनलाइन' : 'UPI QR Online'}
                    </span>
                  </label>
                  <label className="flex items-center gap-2 bg-white border border-stone-200 rounded-lg px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowCodPayment}
                      onChange={(e) => setAllowCodPayment(e.target.checked)}
                      className="accent-emerald-900"
                    />
                    <span className="font-semibold text-[11px] text-stone-800">
                      {hi ? 'कैश ऑन डिलीवरी' : 'Cash on Delivery'}
                    </span>
                  </label>
                </div>

                {allowUpiPayment && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                    <input
                      value={serviceUpiId}
                      onChange={(e) => setServiceUpiId(e.target.value)}
                      placeholder={
                        storeUpiId
                          ? hi
                            ? `अलग UPI ID (खाली छोड़ें → ${storeUpiId})`
                            : `Custom UPI ID (blank uses ${storeUpiId})`
                          : 'yourname@upi'
                      }
                      className="flex-1 px-2.5 py-1.5 font-mono bg-white border border-stone-200 rounded-lg text-xs"
                    />
                    {serviceUpiId && (
                      <button
                        type="button"
                        onClick={() => setServiceUpiId('')}
                        className="text-[11px] font-semibold text-rose-700 hover:underline shrink-0"
                      >
                        {hi ? 'UPI हटाएं' : 'Clear UPI'}
                      </button>
                    )}
                  </div>
                )}
                {allowUpiPayment && !serviceUpiId && !storeUpiId && !storeHasQr && (
                  <p className="text-[10px] text-amber-800">
                    {hi
                      ? 'सुझाव: ऊपर एक UPI ID डालें या Settings → UPI QR में स्टोर UPI सेट करें ताकि ग्राहक QR स्कैन कर सकें।'
                      : 'Tip: Enter a UPI ID above or configure Store UPI in Settings → UPI QR to enable QR scanning.'}
                  </p>
                )}
              </div>

              {/* Service Area & Variable Charge Rules Editor */}
              <ServiceAreaRulesEditor
                lang={lang}
                serviceBasePrice={Math.max(0, Number(price) || 0)}
                areaRestrictionEnabled={areaRestrictionEnabled}
                areaMode={areaMode}
                areaRules={areaRules}
                onChangeEnabled={setAreaRestrictionEnabled}
                onChangeMode={setAreaMode}
                onChangeRules={setAreaRules}
              />

              {(isAdmin || (isStaffRole && merchants.length > 0)) && (
                <div>
                  <label className="block font-semibold text-stone-800 mb-1">
                    {hi ? 'सर्विस प्रोवाइडर' : 'Service Provider'}
                  </label>
                  <select
                    value={merchantId}
                    onChange={(e) => setMerchantId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                  >
                    <option value="">
                      {hi ? `मेन स्टोर (${storeName})` : `Main Store (${storeName})`}
                    </option>
                    {merchants.map((m) => (
                      <option key={m.id} value={m.id}>
                        {hi ? `मर्चेंट: ${m.businessName}` : `Merchant: ${m.businessName}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {isMerchantRole && (
                <div className="rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-stone-600 flex items-center gap-2">
                  <Store className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                  <span>
                    {hi ? 'प्रोवाइडर:' : 'Provider:'}{' '}
                    <strong className="text-stone-900">
                      {editingService && !(editingService.merchantId || '').trim()
                        ? storeName
                        : myMerchantName || storeName}
                    </strong>
                  </span>
                </div>
              )}

              <label className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-3 cursor-pointer">
                <div>
                  <p className="font-semibold text-stone-900">
                    {hi ? 'सर्विस चालू (लाइव) रखें' : 'Keep Service Active (Live)'}
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {hi
                      ? 'चालू होने पर ग्राहक वेबसाइट पर यह सर्विस देख व बुक कर पाएंगे।'
                      : 'When ON, customers can see and book this service on the storefront.'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-emerald-900 shrink-0"
                />
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50/60 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-xs font-semibold border border-stone-300 bg-white text-stone-700 rounded-lg hover:bg-stone-50"
              >
                {hi ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 disabled:opacity-50"
              >
                {saving
                  ? hi
                    ? 'सेव हो रहा है...'
                    : 'Saving...'
                  : editingService
                    ? hi
                      ? 'बदलाव सेव करें'
                      : 'Save Changes'
                    : hi
                      ? 'सर्विस पब्लिश करें'
                      : 'Publish Service'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Area Rules Copy Modal */}
      {copyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={hi ? 'बल्क एरिया नियम कॉपी करें' : 'Bulk Copy Area Rules'}
          onClick={() => !copyingRules && setCopyModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-violet-50/60">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4 text-violet-800" />
                <h3 className="text-sm font-bold text-stone-900">
                  {hi ? 'एरिया नियम दूसरी सर्विस में कॉपी करें' : 'Copy Area Rules to Multiple Services'}
                </h3>
              </div>
              <button
                type="button"
                disabled={copyingRules}
                onClick={() => setCopyModalOpen(false)}
                className="p-1 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div>
                <label className="block font-semibold text-stone-800 mb-1">
                  {hi ? '1. सोर्स सर्विस चुनें (जहाँ से नियम लेने हैं)' : '1. Source Service (copy rules from)'}
                </label>
                <select
                  value={copySourceId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCopySourceId(next);
                    setCopyTargetIds((prev) => prev.filter((id) => id !== next));
                  }}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  {services.map((s) => {
                    const count = sanitizeServiceAreaRules(s.areaRules).length;
                    return (
                      <option key={s.id} value={s.id}>
                        {s.name} ({count} {hi ? 'नियम' : count === 1 ? 'rule' : 'rules'})
                      </option>
                    );
                  })}
                </select>
                {(() => {
                  const src = services.find((s) => s.id === copySourceId);
                  const srcRules = sanitizeServiceAreaRules(src?.areaRules);
                  if (srcRules.length === 0) {
                    return (
                      <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        {hi
                          ? 'इस सर्विस में अभी कोई एरिया नियम नहीं है। पहले नियम जोड़ें या दूसरी सर्विस चुनें।'
                          : 'This service has no area rules yet. Pick another service with rules.'}
                      </p>
                    );
                  }
                  return (
                    <p className="mt-1.5 text-[11px] text-violet-900 bg-violet-50 border border-violet-200 rounded-lg px-2.5 py-1.5">
                      {hi
                        ? `${srcRules.length} नियम तैयार हैं · मोड: ${src?.areaMode || 'all'} · लिमिट: ${src?.areaRestrictionEnabled ? 'ON' : 'OFF'}`
                        : `Ready to copy ${srcRules.length} rule${srcRules.length === 1 ? '' : 's'} · Mode: ${src?.areaMode || 'all'} · Restrict: ${src?.areaRestrictionEnabled ? 'ON' : 'OFF'}`}
                    </p>
                  );
                })()}
              </div>

              <div>
                <label className="block font-semibold text-stone-800 mb-1.5">
                  {hi ? '2. कॉपी मोड चुनें' : '2. Copy Mode'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCopyMode('replace')}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                      copyMode === 'replace'
                        ? 'border-violet-700 bg-violet-50 text-violet-950 font-semibold'
                        : 'border-stone-200 bg-white text-stone-700'
                    }`}
                  >
                    <span className="block">{hi ? 'रिप्लेस (Replace)' : 'Replace Existing'}</span>
                    <span className="block text-[10px] font-normal text-stone-500 mt-0.5">
                      {hi ? 'पुराने नियम हटाकर यही लगाएं' : 'Overwrite target area rules'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCopyMode('merge')}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                      copyMode === 'merge'
                        ? 'border-violet-700 bg-violet-50 text-violet-950 font-semibold'
                        : 'border-stone-200 bg-white text-stone-700'
                    }`}
                  >
                    <span className="block">{hi ? 'मर्ज (Merge)' : 'Merge Rules'}</span>
                    <span className="block text-[10px] font-normal text-stone-500 mt-0.5">
                      {hi ? 'नए नियम जोड़ें (अधिकतम 30)' : 'Keep existing & append new'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="font-semibold text-stone-800">
                    {hi ? '3. टारगेट सर्विस चुनें' : '3. Target Services'} ({copyTargetIds.length})
                  </label>
                  <div className="flex items-center gap-2 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() =>
                        setCopyTargetIds(
                          services
                            .filter((s) => s.id !== copySourceId && canModifyService(s))
                            .map((s) => s.id),
                        )
                      }
                      className="text-violet-800 hover:underline"
                    >
                      {hi ? 'सभी चुनें' : 'Select All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCopyTargetIds([])}
                      className="text-stone-500 hover:underline"
                    >
                      {hi ? 'साफ करें' : 'Clear'}
                    </button>
                  </div>
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl">
                  {services
                    .filter((s) => s.id !== copySourceId)
                    .map((s) => {
                      const canEdit = canModifyService(s);
                      const checked = copyTargetIds.includes(s.id);
                      const existingCount = sanitizeServiceAreaRules(s.areaRules).length;
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer ${
                            !canEdit ? 'opacity-50 cursor-not-allowed bg-stone-50' : checked ? 'bg-violet-50/60' : 'bg-white hover:bg-stone-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              disabled={!canEdit || copyingRules}
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) setCopyTargetIds((p) => [...p, s.id]);
                                else setCopyTargetIds((p) => p.filter((id) => id !== s.id));
                              }}
                              className="accent-violet-700"
                            />
                            <span className="font-semibold text-stone-900 truncate">{s.name}</span>
                          </span>
                          <span className="text-[10px] text-stone-500 shrink-0 tabular-nums">
                            {existingCount} {hi ? 'नियम' : 'rules'}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50/60 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={copyingRules}
                onClick={() => setCopyModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold border border-stone-300 bg-white text-stone-700 rounded-lg hover:bg-stone-50"
              >
                {hi ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={copyingRules || copyTargetIds.length === 0}
                onClick={() => void handleBulkCopyAreaRules()}
                className="px-4 py-2 text-xs font-semibold bg-violet-700 text-white rounded-lg hover:bg-violet-800 disabled:opacity-50"
              >
                {copyingRules
                  ? hi
                    ? 'कॉपी हो रहा है...'
                    : 'Applying...'
                  : hi
                    ? 'एरिया नियम लागू करें'
                    : 'Apply Area Rules'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

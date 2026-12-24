import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type { DeliveryBoy, ServiceBooking } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';
import { buildGoogleMapsDirectionsUrl, isValidLatLng } from '../utils/locationHelpers';
import { compressPodPhotoFile } from '../utils/podPhoto';
import { notifyError, notifySuccess, notifyWarning } from '../utils/feedbackToast';
import {
  buildServiceStatusWhatsAppText,
  generateServiceCompletionOtp,
} from '../utils/servicePricing';

export interface ServiceBookingUpdateExtra {
  paymentStatus?: ServiceBooking['paymentStatus'];
  paidUpfrontAmount?: number;
  balanceDue?: number;
  assignedTechPhone?: string;
  serviceOtp?: string;
  serviceOtpVerified?: boolean;
  startedAtIso?: string;
  completedAtIso?: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
}

interface TechnicianServiceJobsSectionProps {
  bookings: ServiceBooking[];
  deliveryBoys: DeliveryBoy[];
  storeName: string;
  storeLat?: number;
  storeLng?: number;
  storeHubAddress?: string;
  canManageServices: boolean;
  onUpdateBooking: (
    booking: ServiceBooking,
    status: ServiceBooking['status'],
    assignedTech?: string,
    extra?: ServiceBookingUpdateExtra,
  ) => Promise<void>;
}

type JobFilter = 'active' | 'completed' | 'all';

export function TechnicianServiceJobsSection({
  bookings,
  deliveryBoys,
  storeName,
  storeLat,
  storeLng,
  storeHubAddress,
  canManageServices,
  onUpdateBooking,
}: TechnicianServiceJobsSectionProps) {
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const hi = lang === 'hi';
  const [filter, setFilter] = useState<JobFilter>('active');
  const [techFilter, setTechFilter] = useState<string>('all');
  const [otpDrafts, setOtpDrafts] = useState<Record<string, string>>({});
  const [otpErrors, setOtpErrors] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const techNames = useMemo(() => {
    const set = new Set<string>();
    deliveryBoys.forEach((b) => {
      if (b.name?.trim()) set.add(b.name.trim());
    });
    bookings.forEach((b) => {
      if (b.assignedTech?.trim()) set.add(b.assignedTech.trim());
    });
    return Array.from(set);
  }, [deliveryBoys, bookings]);

  const stats = useMemo(() => {
    const active = bookings.filter((b) => b.status === 'booked' || b.status === 'assigned').length;
    const pendingOtp = bookings.filter(
      (b) => b.status === 'assigned' && !b.serviceOtpVerified,
    ).length;
    const completed = bookings.filter((b) => b.status === 'completed').length;
    return { active, pendingOtp, completed, total: bookings.length };
  }, [bookings]);

  const visibleBookings = useMemo(() => {
    return bookings
      .filter((b) => {
        if (filter === 'active') return b.status === 'booked' || b.status === 'assigned';
        if (filter === 'completed') return b.status === 'completed';
        return true;
      })
      .filter((b) => {
        if (techFilter === 'all') return true;
        if (techFilter === 'unassigned') return !b.assignedTech?.trim();
        return (b.assignedTech || '').trim().toLowerCase() === techFilter.toLowerCase();
      });
  }, [bookings, filter, techFilter]);

  if (!canManageServices && bookings.length === 0) return null;

  const handleUploadProofPhoto = async (
    booking: ServiceBooking,
    slot: 'before' | 'after',
    file?: File | null,
  ) => {
    if (!file || !canManageServices) return;
    const key = `${booking.id}_${slot}`;
    setUploadingKey(key);
    try {
      const stamp = new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      const label = `${slot.toUpperCase()} ${booking.id.toUpperCase().slice(0, 10)} · ${stamp}`;
      const dataUrl = await compressPodPhotoFile(file, label);
      await onUpdateBooking(
        booking,
        booking.status,
        booking.assignedTech,
        slot === 'before' ? { beforePhotoUrl: dataUrl } : { afterPhotoUrl: dataUrl },
      );
      notifySuccess(
        hi
          ? slot === 'before'
            ? 'काम से पहले की फोटो सेव हो गई।'
            : 'काम के बाद की फोटो सेव हो गई।'
          : slot === 'before'
            ? 'Before-service photo saved.'
            : 'After-service photo saved.',
        hi ? 'फोटो अपलोड हुई' : 'Photo Saved',
      );
    } catch (err) {
      notifyError(
        err instanceof Error
          ? err.message
          : hi
            ? 'फोटो अपलोड नहीं हो सकी।'
            : 'Could not upload proof photo.',
        hi ? 'अपलोड त्रुटि' : 'Upload Failed',
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleRemoveProofPhoto = async (booking: ServiceBooking, slot: 'before' | 'after') => {
    if (!canManageServices || busyId) return;
    setBusyId(booking.id);
    try {
      await onUpdateBooking(
        booking,
        booking.status,
        booking.assignedTech,
        slot === 'before' ? { beforePhotoUrl: '' } : { afterPhotoUrl: '' },
      );
      notifySuccess(hi ? 'फोटो हटाई गई।' : 'Proof photo removed.');
    } catch {
      notifyError(hi ? 'फोटो नहीं हटाई जा सकी।' : 'Could not remove photo.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStartJob = async (booking: ServiceBooking) => {
    if (!canManageServices || busyId) return;
    setBusyId(booking.id);
    try {
      const otp = booking.serviceOtp || generateServiceCompletionOtp();
      const matchedBoy = deliveryBoys.find(
        (d) => d.name.trim().toLowerCase() === (booking.assignedTech || '').trim().toLowerCase(),
      );
      await onUpdateBooking(booking, 'assigned', booking.assignedTech || '', {
        serviceOtp: otp,
        assignedTechPhone: booking.assignedTechPhone || matchedBoy?.phone || '',
        startedAtIso: booking.startedAtIso || new Date().toISOString(),
      });
      notifySuccess(
        hi
          ? `जॉब शुरू हो गया। ग्राहक OTP: ${otp}`
          : `Job started! Customer completion OTP: ${otp}`,
        hi ? 'जॉब सक्रिय' : 'Job Started',
      );
    } catch {
      notifyError(hi ? 'जॉब अपडेट नहीं हो सका।' : 'Could not start job.');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateOtp = async (booking: ServiceBooking) => {
    if (!canManageServices || busyId) return;
    setBusyId(booking.id);
    try {
      const otp = generateServiceCompletionOtp();
      await onUpdateBooking(booking, booking.status, booking.assignedTech, {
        serviceOtp: otp,
        serviceOtpVerified: false,
      });
      notifySuccess(
        hi ? `नया OTP जनरेट हुआ: ${otp}` : `Completion OTP generated: ${otp}`,
        hi ? 'OTP तैयार' : 'OTP Ready',
      );
    } catch {
      notifyError(hi ? 'OTP जनरेट नहीं हो सका।' : 'Could not generate OTP.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyOtpAndComplete = async (booking: ServiceBooking) => {
    if (!canManageServices || busyId) return;
    const expected = (booking.serviceOtp || '').trim();
    const entered = (otpDrafts[booking.id] || '').replace(/\D/g, '').trim();

    if (!expected) {
      notifyWarning(
        hi ? 'पहले "Generate OTP" पर क्लिक करें।' : 'Generate a completion OTP first.',
        hi ? 'OTP आवश्यक है' : 'OTP Required',
      );
      return;
    }

    if (entered.length !== 4) {
      setOtpErrors((prev) => ({
        ...prev,
        [booking.id]: hi ? '4 अंकों का ग्राहक OTP दर्ज करें।' : 'Enter the 4-digit customer OTP.',
      }));
      return;
    }

    if (entered !== expected) {
      setOtpErrors((prev) => ({
        ...prev,
        [booking.id]: hi
          ? 'OTP मेल नहीं खाया। ग्राहक से दोबारा पूछें।'
          : 'Incorrect OTP. Ask the customer to re-check their booking card.',
      }));
      notifyError(
        hi ? 'गलत OTP दर्ज किया गया।' : 'Entered completion OTP did not match.',
        hi ? 'OTP सत्यापन असफल' : 'OTP Mismatch',
      );
      return;
    }

    setOtpErrors((prev) => ({ ...prev, [booking.id]: '' }));
    setBusyId(booking.id);
    try {
      await onUpdateBooking(booking, 'completed', booking.assignedTech, {
        serviceOtpVerified: true,
        completedAtIso: new Date().toISOString(),
      });
      setOtpDrafts((prev) => ({ ...prev, [booking.id]: '' }));
      notifySuccess(
        hi
          ? `${booking.serviceName} OTP सत्यापन के साथ पूरा हो गया।`
          : `${booking.serviceName} verified with OTP and marked complete!`,
        hi ? 'सर्विस पूर्ण' : 'Service Completed',
      );
    } catch {
      notifyError(
        hi ? 'जॉब पूरा नहीं हो सका।' : 'Could not complete service booking.',
        hi ? 'अपडेट त्रुटि' : 'Update Failed',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="bg-white border border-teal-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-900 text-white flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-stone-900">
              {hi
                ? 'टेक्नीशियन सर्विस जॉब्स व OTP सत्यापन'
                : 'Technician Service Jobs & Completion OTP'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {hi
                ? 'कॉल करें, मैप खोलें, पहले/बाद की फोटो अपलोड करें और ग्राहक OTP से काम पूरा करें।'
                : 'Call customers, open route maps, upload before/after proof photos, and verify 4-digit OTP to close jobs.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'hi' : 'en'))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            <Globe className="w-3.5 h-3.5" />
            {hi ? 'English' : 'हिन्दी'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2">
          <p className="text-[10px] font-semibold text-sky-800">{hi ? 'सक्रिय जॉब' : 'Active Jobs'}</p>
          <p className="text-lg font-extrabold text-sky-950">{stats.active}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
          <p className="text-[10px] font-semibold text-amber-800">{hi ? 'OTP बाकी' : 'Pending OTP'}</p>
          <p className="text-lg font-extrabold text-amber-950">{stats.pendingOtp}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
          <p className="text-[10px] font-semibold text-emerald-800">{hi ? 'पूर्ण' : 'Completed'}</p>
          <p className="text-lg font-extrabold text-emerald-950">{stats.completed}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'active', en: 'Active', hi: 'सक्रिय' },
            { id: 'completed', en: 'Completed', hi: 'पूर्ण' },
            { id: 'all', en: 'All', hi: 'सभी' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                filter === tab.id
                  ? 'bg-teal-900 text-white border-teal-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {hi ? tab.hi : tab.en}
            </button>
          ))}
        </div>

        <select
          value={techFilter}
          onChange={(e) => setTechFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-medium bg-white text-stone-800"
        >
          <option value="all">{hi ? 'सभी टेक्नीशियन' : 'All Technicians'}</option>
          <option value="unassigned">{hi ? 'बिना असाइन वाले' : 'Unassigned'}</option>
          {techNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Inline Job Cards */}
      {visibleBookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50 px-4 py-8 text-center text-xs text-stone-500">
          {hi
            ? 'इस फ़िल्टर में अभी कोई सर्विस जॉब नहीं है।'
            : 'No service jobs match this filter right now.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleBookings.map((b) => {
            const isBusy = busyId === b.id;
            const isExpanded = expandedId === b.id || filter === 'active';
            const directionsUrl = buildGoogleMapsDirectionsUrl({
              originLat: storeLat,
              originLng: storeLng,
              originAddress: storeHubAddress,
              lat: isValidLatLng(b.customerLiveLat, b.customerLiveLng) ? b.customerLiveLat : b.dropLat,
              lng: isValidLatLng(b.customerLiveLat, b.customerLiveLng) ? b.customerLiveLng : b.dropLng,
              address: b.dropFormattedAddress || `${b.address}, ${b.pincode}`,
            });
            const assignedWaUrl = b.customerPhone
              ? buildWhatsAppLink(
                  b.customerPhone,
                  buildServiceStatusWhatsAppText({
                    booking: b,
                    storeName,
                    event: 'assigned',
                    lang,
                  }),
                )
              : '';
            const completedWaUrl = b.customerPhone
              ? buildWhatsAppLink(
                  b.customerPhone,
                  buildServiceStatusWhatsAppText({
                    booking: b,
                    storeName,
                    event: 'completed',
                    lang,
                  }),
                )
              : '';
            const balanceDue =
              b.paymentOption === 'upi_visit_first'
                ? b.balanceDue ?? Math.max(0, b.price - (b.paidUpfrontAmount || b.visitCharge || 0))
                : b.paymentOption === 'upi_full' && b.paymentStatus === 'paid'
                  ? 0
                  : b.price;

            return (
              <div
                key={b.id}
                className={`rounded-xl border p-3.5 space-y-3 text-xs transition-colors ${
                  b.status === 'completed'
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : b.status === 'assigned'
                      ? 'border-teal-200 bg-teal-50/30'
                      : 'border-stone-200 bg-white'
                }`}
              >
                {/* Top summary */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          b.status === 'completed'
                            ? 'bg-emerald-700 text-white'
                            : b.status === 'assigned'
                              ? 'bg-teal-800 text-white'
                              : b.status === 'cancelled'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {b.status}
                      </span>
                      {b.serviceOtpVerified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          {hi ? 'OTP सत्यापित' : 'OTP Verified'}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-stone-900 text-sm mt-1 truncate">
                      {b.serviceName}
                    </h4>
                    <p className="text-[11px] text-stone-600 mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {b.preferredDate} · {b.timeSlot}
                      </span>
                      {b.assignedTech && (
                        <span className="inline-flex items-center gap-1 text-teal-900 font-semibold">
                          <UserCheck className="w-3 h-3" />
                          {b.assignedTech}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-sm font-extrabold text-stone-900">{formatINR(b.price)}</p>
                    <p className={`text-[10px] font-bold ${balanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {balanceDue > 0
                        ? `${hi ? 'बाकी' : 'Collect'}: ${formatINR(balanceDue)}`
                        : hi
                          ? 'प्रीपेड'
                          : 'Paid'}
                    </p>
                    {filter !== 'active' && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(expandedId === b.id ? null : b.id)}
                        className="text-[10px] font-semibold text-teal-800 underline mt-0.5"
                      >
                        {isExpanded ? (hi ? 'छुपाएं' : 'Hide') : hi ? 'खोलें' : 'Details'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Customer & Address + One-tap Call/Map */}
                <div className="rounded-lg border border-stone-200 bg-white p-2.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-stone-900">{b.customerName}</p>
                      <p className="text-[11px] text-stone-600 flex items-start gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-stone-400" />
                        <span>
                          {[b.address, b.city, b.pincode].filter(Boolean).join(', ')}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {b.customerPhone && (
                      <a
                        href={`tel:${b.customerPhone}`}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold hover:bg-emerald-800"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {hi ? 'ग्राहक को कॉल' : 'Call Customer'}
                      </a>
                    )}
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      {hi ? 'मैप रास्ता' : 'Map Directions'}
                    </a>
                  </div>
                </div>

                {isExpanded && (
                  <>
                    {/* Before & After Proof Photo Upload (inline) */}
                    <div className="grid grid-cols-2 gap-2">
                      {(['before', 'after'] as const).map((slot) => {
                        const url = slot === 'before' ? b.beforePhotoUrl : b.afterPhotoUrl;
                        const isUploading = uploadingKey === `${b.id}_${slot}`;
                        return (
                          <div
                            key={slot}
                            className="rounded-lg border border-stone-200 bg-white p-2 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-bold uppercase text-stone-600">
                                {slot === 'before'
                                  ? hi
                                    ? 'पहले की फोटो'
                                    : 'Before Photo'
                                  : hi
                                    ? 'बाद की फोटो'
                                    : 'After Photo'}
                              </span>
                              {url && canManageServices && (
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveProofPhoto(b, slot)}
                                  className="text-rose-600 hover:text-rose-800"
                                  title={hi ? 'हटाएं' : 'Remove'}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            {url ? (
                              <img
                                src={url}
                                alt={`${slot} proof`}
                                className="w-full h-24 object-cover rounded-md border border-stone-200"
                              />
                            ) : (
                              <div className="w-full h-20 rounded-md border border-dashed border-stone-300 bg-stone-50 flex flex-col items-center justify-center text-[10px] text-stone-400">
                                <Camera className="w-4 h-4 mb-1" />
                                {isUploading
                                  ? hi
                                    ? 'अपलोड...'
                                    : 'Saving...'
                                  : hi
                                    ? 'कोई फोटो नहीं'
                                    : 'No photo yet'}
                              </div>
                            )}

                            {canManageServices && b.status !== 'cancelled' && (
                              <label className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-md bg-stone-900 text-white text-[10px] font-semibold cursor-pointer hover:bg-teal-900">
                                <Camera className="w-3 h-3" />
                                {url
                                  ? hi
                                    ? 'बदलें'
                                    : 'Replace'
                                  : hi
                                    ? 'फोटो अपलोड'
                                    : 'Upload'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    void handleUploadProofPhoto(b, slot, file);
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Inline OTP Verification & Complete Job Bar */}
                    {canManageServices && b.status === 'booked' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStartJob(b)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-teal-800 text-white text-xs font-bold hover:bg-teal-900 disabled:opacity-50"
                      >
                        <UserCheck className="w-4 h-4" />
                        {hi ? 'जॉब स्वीकार करें व शुरू करें' : 'Start Job & Ready OTP'}
                      </button>
                    )}

                    {canManageServices && b.status === 'assigned' && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-950">
                            <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                            {hi ? 'ग्राहक OTP से काम पूरा करें' : 'Close Job with Customer OTP'}
                          </span>
                          {!b.serviceOtp && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleGenerateOtp(b)}
                              className="px-2 py-0.5 rounded bg-amber-700 text-white text-[10px] font-bold hover:bg-amber-800"
                            >
                              {hi ? 'OTP बनाएं' : 'Generate OTP'}
                            </button>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={otpDrafts[b.id] || ''}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setOtpDrafts((prev) => ({ ...prev, [b.id]: cleaned }));
                              if (otpErrors[b.id]) {
                                setOtpErrors((prev) => ({ ...prev, [b.id]: '' }));
                              }
                            }}
                            placeholder={hi ? '4 अंक OTP' : '4-digit OTP'}
                            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-amber-300 bg-white font-mono text-sm font-bold tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !b.serviceOtp}
                            onClick={() => void handleVerifyOtpAndComplete(b)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 shrink-0"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {hi ? 'सत्यापित व पूरा' : 'Verify & Close'}
                          </button>
                        </div>
                        {otpErrors[b.id] && (
                          <p className="text-[11px] font-semibold text-rose-700">{otpErrors[b.id]}</p>
                        )}
                      </div>
                    )}

                    {/* WhatsApp Auto-Message Actions */}
                    <div className="flex flex-wrap gap-2 pt-1 border-t border-stone-200/70">
                      {b.status === 'assigned' && assignedWaUrl && (
                        <a
                          href={assignedWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {hi ? 'स्वीकृति + OTP WhatsApp' : 'Send Assigned & OTP'}
                        </a>
                      )}
                      {b.status === 'completed' && completedWaUrl && (
                        <a
                          href={completedWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold hover:bg-emerald-800"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {hi ? 'पूर्ण होने का WhatsApp भेजें' : 'Send Completed Alert'}
                        </a>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

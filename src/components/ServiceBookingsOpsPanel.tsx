import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Camera,
  CheckCircle2,
  KeyRound,
  LocateFixed,
  MessageCircle,
  Navigation,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { DeliveryBoy, PublicStoreSettings, ServiceBooking } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';
import { buildGoogleMapsDirectionsUrl, isValidLatLng } from '../utils/locationHelpers';
import { compressPodPhotoFile } from '../utils/podPhoto';
import { notifyError, notifySuccess, notifyWarning } from '../utils/feedbackToast';
import {
  buildServiceBookingWhatsAppText,
  buildServiceStatusWhatsAppText,
  generateServiceCompletionOtp,
} from '../utils/servicePricing';

interface ServiceBookingsOpsPanelProps {
  lang: 'en' | 'hi';
  bookings: ServiceBooking[];
  deliveryBoys: DeliveryBoy[];
  settings: PublicStoreSettings;
  canManageServices: boolean;
  onUpdateBooking: (
    booking: ServiceBooking,
    status: ServiceBooking['status'],
    assignedTech?: string,
    extra?: {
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
    },
  ) => Promise<void>;
  onTestServiceBookingAlert?: () => void;
}

type BookingFilterId = 'all' | 'upi_pending' | 'booked' | 'assigned' | 'completed' | 'cancelled';

export function ServiceBookingsOpsPanel({
  lang,
  bookings,
  deliveryBoys,
  settings,
  canManageServices,
  onUpdateBooking,
  onTestServiceBookingAlert,
}: ServiceBookingsOpsPanelProps) {
  const hi = lang === 'hi';
  const [filter, setFilter] = useState<BookingFilterId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [techDrafts, setTechDrafts] = useState<Record<string, string>>({});
  const [techPhoneDrafts, setTechPhoneDrafts] = useState<Record<string, string>>({});
  const [otpDrafts, setOtpDrafts] = useState<Record<string, string>>({});
  const [otpErrors, setOtpErrors] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const upiPending = bookings.filter(
      (b) =>
        (b.paymentOption === 'upi_full' || b.paymentOption === 'upi_visit_first') &&
        b.paymentStatus !== 'paid' &&
        b.paymentStatus !== 'visit_paid' &&
        b.paymentStatus !== 'rejected' &&
        b.status !== 'cancelled',
    ).length;
    const booked = bookings.filter((b) => b.status === 'booked').length;
    const assigned = bookings.filter((b) => b.status === 'assigned').length;
    const completed = bookings.filter((b) => b.status === 'completed').length;
    const cancelled = bookings.filter((b) => b.status === 'cancelled').length;
    return { total: bookings.length, upiPending, booked, assigned, completed, cancelled };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      const matchFilter =
        filter === 'all'
          ? true
          : filter === 'upi_pending'
            ? (b.paymentOption === 'upi_full' || b.paymentOption === 'upi_visit_first') &&
              b.paymentStatus !== 'paid' &&
              b.paymentStatus !== 'visit_paid' &&
              b.paymentStatus !== 'rejected' &&
              b.status !== 'cancelled'
            : b.status === filter;
      const matchQuery =
        !q ||
        b.serviceName.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.customerPhone.toLowerCase().includes(q) ||
        b.pincode.toLowerCase().includes(q) ||
        (b.upiUtr || '').toLowerCase().includes(q) ||
        (b.matchedAreaLabel || '').toLowerCase().includes(q) ||
        (b.assignedTech || '').toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });
  }, [bookings, filter, searchQuery]);

  const techSuggestions = useMemo(
    () =>
      Array.from(
        new Set([
          ...deliveryBoys.map((d) => d.name).filter(Boolean),
          ...bookings.map((b) => b.assignedTech || '').filter(Boolean),
        ]),
      ),
    [deliveryBoys, bookings],
  );

  const handleVerifyUpi = async (b: ServiceBooking) => {
    if (!canManageServices || busyId) return;
    setBusyId(b.id);
    try {
      const isVisitFirst = b.paymentOption === 'upi_visit_first';
      const verifiedPaid = isVisitFirst
        ? Math.min(b.price, b.paidUpfrontAmount || b.visitCharge || 0)
        : b.price;
      const nextStatus = isVisitFirst ? 'visit_paid' : 'paid';
      const nextBalance = Math.max(0, b.price - verifiedPaid);
      await onUpdateBooking(b, b.status, b.assignedTech, {
        paymentStatus: nextStatus,
        paidUpfrontAmount: verifiedPaid,
        balanceDue: nextBalance,
      });
      notifySuccess(
        hi
          ? `${b.customerName} का UPI पेमेंट (${formatINR(verifiedPaid)}) वेरीफाई हो गया।`
          : `Verified UPI payment (${formatINR(verifiedPaid)}) for ${b.customerName}.`,
        hi ? 'UPI वेरीफाई हुआ' : 'Payment Verified',
      );
    } catch {
      notifyError(
        hi ? 'UPI पेमेंट वेरीफाई नहीं हो सका।' : 'Could not verify UPI payment. Check permissions.',
        hi ? 'अपडेट त्रुटि' : 'Update Failed',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectUpi = async (b: ServiceBooking) => {
    if (!canManageServices || busyId) return;
    setBusyId(b.id);
    try {
      await onUpdateBooking(b, b.status, b.assignedTech, {
        paymentStatus: 'rejected',
        paidUpfrontAmount: 0,
        balanceDue: b.price,
      });
      notifyWarning(
        hi
          ? `${b.customerName} का UPI पेमेंट रिजेक्ट मार्क कर दिया गया।`
          : `Marked UPI payment as rejected for ${b.customerName}.`,
        hi ? 'UPI रिजेक्ट किया गया' : 'Payment Rejected',
      );
    } catch {
      notifyError(
        hi ? 'UPI स्टेटस अपडेट नहीं हो सका।' : 'Could not reject UPI payment.',
        hi ? 'अपडेट त्रुटि' : 'Update Failed',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignTech = async (b: ServiceBooking) => {
    if (!canManageServices || busyId) return;
    const draft = (techDrafts[b.id] ?? b.assignedTech ?? '').trim();
    if (!draft) {
      notifyWarning(
        hi ? 'कृपया पहले टेक्नीशियन का नाम दर्ज करें।' : 'Please enter or select a technician name.',
        hi ? 'नाम आवश्यक है' : 'Technician Required',
      );
      return;
    }
    setBusyId(b.id);
    try {
      const nextStatus: ServiceBooking['status'] = b.status === 'booked' ? 'assigned' : b.status;
      const matchedBoy = deliveryBoys.find(
        (d) => d.name.trim().toLowerCase() === draft.toLowerCase(),
      );
      const phone = (techPhoneDrafts[b.id] ?? matchedBoy?.phone ?? b.assignedTechPhone ?? '').trim();
      const otp = b.serviceOtp || generateServiceCompletionOtp();
      await onUpdateBooking(b, nextStatus, draft, {
        assignedTechPhone: phone,
        serviceOtp: otp,
        startedAtIso: b.startedAtIso || new Date().toISOString(),
      });
      setTechDrafts((prev) => ({ ...prev, [b.id]: draft }));
      if (phone) setTechPhoneDrafts((prev) => ({ ...prev, [b.id]: phone }));
      notifySuccess(
        hi
          ? `${b.serviceName} के लिए "${draft}" असाइन किया गया। OTP: ${otp}`
          : `Assigned "${draft}" to ${b.serviceName}. Completion OTP: ${otp}`,
        hi ? 'टेक्नीशियन असाइन हुआ' : 'Technician Assigned',
      );
    } catch {
      notifyError(
        hi ? 'टेक्नीशियन असाइन नहीं हो सका।' : 'Could not assign technician.',
        hi ? 'अपडेट त्रुटि' : 'Update Failed',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadProofPhoto = async (
    b: ServiceBooking,
    slot: 'before' | 'after',
    file?: File | null,
  ) => {
    if (!file || !canManageServices) return;
    setUploadingKey(`${b.id}_${slot}`);
    try {
      const stamp = new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      const dataUrl = await compressPodPhotoFile(
        file,
        `${slot.toUpperCase()} ${b.id.toUpperCase().slice(0, 10)} · ${stamp}`,
      );
      await onUpdateBooking(
        b,
        b.status,
        b.assignedTech,
        slot === 'before' ? { beforePhotoUrl: dataUrl } : { afterPhotoUrl: dataUrl },
      );
      notifySuccess(
        hi
          ? slot === 'before'
            ? 'पहले की फोटो सेव हो गई।'
            : 'बाद की फोटो सेव हो गई।'
          : slot === 'before'
            ? 'Before-service photo saved.'
            : 'After-service photo saved.',
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleVerifyOtpComplete = async (b: ServiceBooking) => {
    if (!canManageServices || busyId) return;
    const expected = (b.serviceOtp || '').trim();
    const entered = (otpDrafts[b.id] || '').replace(/\D/g, '').trim();
    if (!expected) {
      const otp = generateServiceCompletionOtp();
      await onUpdateBooking(b, b.status, b.assignedTech, { serviceOtp: otp, serviceOtpVerified: false });
      notifySuccess(hi ? `OTP जनरेट हुआ: ${otp}` : `Generated OTP: ${otp}`);
      return;
    }
    if (entered !== expected) {
      setOtpErrors((prev) => ({
        ...prev,
        [b.id]: hi ? 'गलत OTP — 4 अंक दोबारा जांचें।' : 'Invalid 4-digit OTP.',
      }));
      return;
    }
    setOtpErrors((prev) => ({ ...prev, [b.id]: '' }));
    setBusyId(b.id);
    try {
      await onUpdateBooking(b, 'completed', b.assignedTech, {
        serviceOtpVerified: true,
        completedAtIso: new Date().toISOString(),
      });
      setOtpDrafts((prev) => ({ ...prev, [b.id]: '' }));
      notifySuccess(
        hi ? 'OTP सत्यापित — सर्विस पूर्ण मार्क की गई।' : 'OTP verified — service marked completed!',
      );
    } catch {
      notifyError(hi ? 'अपडेट असफल रहा।' : 'Could not complete booking.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (b: ServiceBooking, status: ServiceBooking['status']) => {
    if (!canManageServices || busyId) return;
    setBusyId(b.id);
    try {
      await onUpdateBooking(b, status, b.assignedTech);
      notifySuccess(
        hi
          ? `${b.customerName} की बुकिंग अब "${status}" है।`
          : `Booking for ${b.customerName} updated to "${status}".`,
        hi ? 'स्टेटस अपडेट' : 'Status Updated',
      );
    } catch {
      notifyError(
        hi ? 'बुकिंग स्टेटस अपडेट नहीं हो सका।' : 'Could not update booking status.',
        hi ? 'अपडेट त्रुटि' : 'Update Failed',
      );
    } finally {
      setBusyId(null);
    }
  };

  const renderPaymentBadge = (b: ServiceBooking) => {
    if (!b.paymentOption || b.paymentOption === 'cod') {
      return (
        <span className="px-2 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-800">
          {hi ? 'कैश ऑन सर्विस (COD)' : 'Cash on Service (COD)'}
        </span>
      );
    }
    const label =
      b.paymentOption === 'upi_visit_first'
        ? `Visit First (${formatINR(b.paidUpfrontAmount || b.visitCharge || 0)} · Due ${formatINR(b.balanceDue || 0)})`
        : `UPI Full (${formatINR(b.price)})`;

    if (b.paymentStatus === 'paid' || b.paymentStatus === 'visit_paid') {
      return (
        <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900">
          {hi ? 'वेरीफाइड: ' : 'Verified: '}
          {label}
        </span>
      );
    }
    if (b.paymentStatus === 'rejected') {
      return (
        <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-900">
          {hi ? 'रिजेक्टेड: ' : 'Rejected: '}
          {label}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-950">
        {hi ? 'UPI वेरीफिकेशन लंबित: ' : 'Pending Verify: '}
        {label}
      </span>
    );
  };

  const filterTabs: { id: BookingFilterId; labelEn: string; labelHi: string; count: number }[] = [
    { id: 'all', labelEn: 'All', labelHi: 'सभी', count: stats.total },
    { id: 'upi_pending', labelEn: 'UPI Pending', labelHi: 'UPI पेंडिंग', count: stats.upiPending },
    { id: 'booked', labelEn: 'Booked', labelHi: 'बुक की गई', count: stats.booked },
    { id: 'assigned', labelEn: 'Assigned', labelHi: 'असाइन की गई', count: stats.assigned },
    { id: 'completed', labelEn: 'Completed', labelHi: 'पूर्ण', count: stats.completed },
    { id: 'cancelled', labelEn: 'Cancelled', labelHi: 'रद्द', count: stats.cancelled },
  ];

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6 space-y-4">
      <datalist id="vb-service-tech-list">
        {techSuggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Header + Compact KPI Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">
            {hi ? 'कस्टमर सर्विस बुकिंग और UPI वेरीफिकेशन' : 'Customer Service Bookings & UPI Ops'}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            {hi
              ? 'UPI पेमेंट वेरीफाई/रिजेक्ट करें, टेक्नीशियन असाइन करें और WhatsApp पर तुरंत पुष्टि भेजें।'
              : 'Verify or reject UPI payments in one click, assign technicians, and send WhatsApp confirmations.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onTestServiceBookingAlert && (
            <button
              type="button"
              onClick={onTestServiceBookingAlert}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-50 border border-teal-300 text-teal-900 text-xs font-bold hover:bg-teal-100 whitespace-nowrap"
            >
              <BellRing className="w-3.5 h-3.5 text-teal-700" />
              {hi ? 'टेस्ट बुकिंग अलर्ट' : 'Test Booking Alert'}
            </button>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs tabular-nums">
          <div className="px-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50">
            <p className="text-[10px] text-stone-500 font-medium">{hi ? 'कुल' : 'Total'}</p>
            <p className="font-bold text-stone-900">{stats.total}</p>
          </div>
          <div
            className={`px-3 py-1.5 rounded-lg border ${
              stats.upiPending > 0
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-stone-200 bg-stone-50 text-stone-700'
            }`}
          >
            <p className="text-[10px] font-medium">{hi ? 'UPI पेंडिंग' : 'UPI Pending'}</p>
            <p className="font-bold">{stats.upiPending}</p>
          </div>
          <div className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-950">
            <p className="text-[10px] font-medium">{hi ? 'असाइन' : 'Assigned'}</p>
            <p className="font-bold">{stats.assigned}</p>
          </div>
          <div className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-950">
            <p className="text-[10px] font-medium">{hi ? 'पूर्ण' : 'Completed'}</p>
            <p className="font-bold">{stats.completed}</p>
          </div>
          </div>
        </div>
      </div>

      {/* Search + Status Filter Bar */}
      {bookings.length > 0 && (
        <div className="space-y-2.5">
          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                hi
                  ? 'नाम, फोन, पिनकोड, UTR या सर्विस खोजें...'
                  : 'Search customer, phone, pincode, UTR, tech or service...'
              }
              className="w-full pl-8 pr-3 py-2 text-xs border border-stone-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  filter === tab.id
                    ? tab.id === 'upi_pending'
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-emerald-900 border-emerald-900 text-white'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {hi ? tab.labelHi : tab.labelEn} ({tab.count})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bookings List */}
      {filteredBookings.length === 0 ? (
        <p className="text-xs text-stone-500 py-8 text-center border border-dashed border-stone-200 rounded-xl">
          {bookings.length === 0
            ? hi
              ? 'अभी कोई सर्विस बुकिंग नहीं है। ग्राहक स्टोरफ्रंट के सर्विस टैब से बुकिंग कर सकते हैं।'
              : 'No service appointments booked yet. Customers can schedule visits from the Services tab on the storefront.'
            : hi
              ? 'इस फ़िल्टर या खोज से कोई बुकिंग नहीं मिली।'
              : 'No bookings match your current filter or search.'}
        </p>
      ) : (
        <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
          {filteredBookings.map((b) => {
            const bookingActive = b.status !== 'completed' && b.status !== 'cancelled';
            const hasBookingLive =
              bookingActive && isValidLatLng(b.customerLiveLat, b.customerLiveLng);
            const isUpiBooking =
              b.paymentOption === 'upi_full' || b.paymentOption === 'upi_visit_first';
            const needsUpiAction =
              isUpiBooking &&
              b.paymentStatus !== 'paid' &&
              b.paymentStatus !== 'visit_paid' &&
              b.status !== 'cancelled';
            const isBusy = busyId === b.id;

            const bookingDropUrl = buildGoogleMapsDirectionsUrl({
              originLat: settings.storeLat,
              originLng: settings.storeLng,
              originAddress: settings.storeAddress,
              lat: hasBookingLive ? b.customerLiveLat : b.dropLat,
              lng: hasBookingLive ? b.customerLiveLng : b.dropLng,
              address: b.dropFormattedAddress || `${b.address}, ${b.pincode}`,
            });

            const waMessage = buildServiceBookingWhatsAppText({
              booking: b,
              storeName: settings.storeName,
              lang,
            });
            const customerWaUrl = buildWhatsAppLink(b.customerPhone, waMessage);
            const adminWaUrl = settings.whatsappNumber
              ? buildWhatsAppLink(settings.whatsappNumber, waMessage)
              : '';

            return (
              <div key={b.id} className="p-4 flex flex-col gap-3 text-xs bg-white hover:bg-stone-50/40 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-stone-900 text-sm">{b.serviceName}</p>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          b.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-900'
                            : b.status === 'assigned'
                              ? 'bg-sky-100 text-sky-900'
                              : b.status === 'cancelled'
                                ? 'bg-rose-100 text-rose-900'
                                : 'bg-stone-100 text-stone-800'
                        }`}
                      >
                        {b.status}
                      </span>
                      {hasBookingLive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-900 rounded font-semibold text-[10px]">
                          <LocateFixed className="w-3 h-3" />
                          Customer Live GPS
                        </span>
                      )}
                    </div>

                    <p className="text-stone-700">
                      <strong>{b.customerName}</strong> ({b.customerPhone}) · {b.address}
                      {b.city ? `, ${b.city}` : ''}
                      {b.state ? `, ${b.state}` : ''} ({b.pincode})
                    </p>

                    {b.dropFormattedAddress && (
                      <p className="text-emerald-900 font-medium">
                        Exact Drop: {b.dropFormattedAddress}
                        {b.locationSource ? ` [${b.locationSource.replace(/_/g, ' ')}]` : ''}
                      </p>
                    )}

                    <p className="text-stone-500 tabular-nums">
                      Slot: <strong className="text-stone-700">{b.preferredDate}</strong> · {b.timeSlot} · Total{' '}
                      <strong className="text-stone-900">{formatINR(b.price)}</strong>
                      {(b.visitCharge || 0) > 0
                        ? ` · Visit ${formatINR(b.visitCharge || 0)}${b.distanceKm ? ` (${b.distanceKm} km)` : ''}`
                        : ''}
                      {(b.timeCharge || 0) > 0
                        ? ` · Time ${b.timeHours || 1}h (${formatINR(b.timeCharge || 0)})`
                        : ''}
                      {(b.dayCharge || 0) > 0
                        ? ` · ${b.daysCount || 1}d (${formatINR(b.dayCharge || 0)})`
                        : ''}
                      {(b.areaCharge || 0) > 0 || b.matchedAreaLabel
                        ? ` · Area ${b.matchedAreaLabel || 'Zone'}${(b.areaCharge || 0) > 0 ? ` (+${formatINR(b.areaCharge || 0)})` : ''}`
                        : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-semibold">
                      {renderPaymentBadge(b)}
                      {b.upiUtr && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-amber-950">
                          UTR: {b.upiUtr}
                        </span>
                      )}
                      {b.assignedTech && (
                        <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900">
                          Tech: {b.assignedTech}
                        </span>
                      )}
                      {b.customerNote && (
                        <span className="text-stone-500 font-normal">Note: {b.customerNote}</span>
                      )}
                    </div>
                  </div>

                  {/* Right Actions: Status + UPI Verify/Reject + Maps + WhatsApp */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {needsUpiAction && canManageServices && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleVerifyUpi(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {hi ? 'UPI वेरीफाई' : 'Verify UPI'}
                        </button>
                        {b.paymentStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRejectUpi(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-rose-300 text-rose-700 font-semibold rounded-lg hover:bg-rose-50 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            {hi ? 'रिजेक्ट' : 'Reject'}
                          </button>
                        )}
                      </>
                    )}

                    <select
                      disabled={!canManageServices || isBusy}
                      value={b.status}
                      onChange={(e) =>
                        void handleStatusChange(b, e.target.value as ServiceBooking['status'])
                      }
                      className="px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white font-semibold disabled:opacity-50"
                    >
                      <option value="booked">{hi ? 'बुक की गई' : 'Booked'}</option>
                      <option value="assigned">{hi ? 'असाइन की गई' : 'Assigned'}</option>
                      <option value="completed">{hi ? 'पूर्ण' : 'Completed'}</option>
                      <option value="cancelled">{hi ? 'रद्द' : 'Cancelled'}</option>
                    </select>
                  </div>
                </div>

                {/* Quick Technician Assign + Maps + WhatsApp Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                  <div className="flex items-center gap-1.5 flex-1 min-w-[220px] max-w-sm">
                    <input
                      list="vb-service-tech-list"
                      disabled={!canManageServices || isBusy}
                      value={techDrafts[b.id] ?? b.assignedTech ?? ''}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                      }
                      placeholder={hi ? 'टेक्नीशियन नाम लिखें/चुनें...' : 'Assign technician name...'}
                      className="flex-1 min-w-0 px-2.5 py-1.5 border border-stone-200 rounded-lg text-xs bg-white disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={!canManageServices || isBusy}
                      onClick={() => void handleAssignTech(b)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-stone-900 text-white font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-50 shrink-0"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      {hi ? 'असाइन' : 'Assign'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <a
                      href={bookingDropUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      {hi ? 'मैप' : 'Maps'}
                    </a>
                    <a
                      href={customerWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {hi ? 'ग्राहक WhatsApp' : 'WhatsApp Customer'}
                    </a>
                    {adminWaUrl && (
                      <a
                        href={adminWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-emerald-300 text-emerald-800 font-semibold rounded-lg hover:bg-emerald-50"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {hi ? 'एडमिन अलर्ट' : 'Admin Alert'}
                      </a>
                    )}
                  </div>
                </div>

                {/* Inline Technician Phone, Completion OTP, Status WhatsApp & Proof Photos */}
                <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 border border-amber-200 font-mono font-bold text-amber-950 text-[11px]">
                        <KeyRound className="w-3 h-3 text-amber-700" />
                        OTP: {b.serviceOtp || '----'}
                      </span>
                      {b.serviceOtpVerified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-emerald-900 text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          {hi ? 'सत्यापित' : 'Verified'}
                        </span>
                      )}
                      {b.assignedTechPhone && (
                        <a
                          href={`tel:${b.assignedTechPhone}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-stone-200 text-stone-800 font-mono text-[10px] font-semibold hover:bg-stone-100"
                        >
                          <Phone className="w-3 h-3 text-emerald-700" />
                          {b.assignedTechPhone}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {b.status === 'assigned' && b.customerPhone && (
                        <a
                          href={buildWhatsAppLink(
                            b.customerPhone,
                            buildServiceStatusWhatsAppText({
                              booking: b,
                              storeName: settings.storeName,
                              event: 'assigned',
                              lang,
                            }),
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-50 border border-sky-200 text-sky-900 text-[10px] font-bold hover:bg-sky-100"
                        >
                          <MessageCircle className="w-3 h-3" />
                          {hi ? 'असाइन + OTP भेजें' : 'Send Assigned & OTP'}
                        </a>
                      )}
                      {b.status === 'completed' && b.customerPhone && (
                        <a
                          href={buildWhatsAppLink(
                            b.customerPhone,
                            buildServiceStatusWhatsAppText({
                              booking: b,
                              storeName: settings.storeName,
                              event: 'completed',
                              lang,
                            }),
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-bold hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3 h-3" />
                          {hi ? 'पूर्ण WhatsApp अलर्ट' : 'Send Completed Alert'}
                        </a>
                      )}
                    </div>
                  </div>

                  {canManageServices && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="tel"
                        value={techPhoneDrafts[b.id] ?? b.assignedTechPhone ?? ''}
                        onChange={(e) =>
                          setTechPhoneDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                        placeholder={hi ? 'टेक्नीशियन फ़ोन (वैकल्पिक)' : 'Technician phone (optional)'}
                        className="w-40 px-2 py-1 rounded border border-stone-200 bg-white text-[11px]"
                      />

                      {b.status !== 'completed' && b.status !== 'cancelled' && (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={otpDrafts[b.id] || ''}
                            onChange={(e) => {
                              setOtpDrafts((prev) => ({
                                ...prev,
                                [b.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                              }));
                              if (otpErrors[b.id]) setOtpErrors((prev) => ({ ...prev, [b.id]: '' }));
                            }}
                            placeholder="OTP"
                            className="w-16 px-2 py-1 rounded border border-amber-300 bg-white font-mono text-[11px] font-bold text-center"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleVerifyOtpComplete(b)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white text-[10px] font-bold hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {b.serviceOtp
                              ? hi
                                ? 'OTP पूरा करें'
                                : 'Verify OTP & Close'
                              : hi
                                ? 'OTP बनाएं'
                                : 'Generate OTP'}
                          </button>
                        </div>
                      )}
                      {otpErrors[b.id] && (
                        <span className="text-[10px] font-semibold text-rose-700">{otpErrors[b.id]}</span>
                      )}

                      {/* Inline Before/After Proof Upload */}
                      <div className="flex items-center gap-1.5 ml-auto">
                        {(['before', 'after'] as const).map((slot) => {
                          const url = slot === 'before' ? b.beforePhotoUrl : b.afterPhotoUrl;
                          const isUp = uploadingKey === `${b.id}_${slot}`;
                          return (
                            <div key={slot} className="inline-flex items-center gap-1">
                              {url && (
                                <img
                                  src={url}
                                  alt={`${slot} proof`}
                                  className="w-7 h-7 rounded object-cover border border-stone-300"
                                />
                              )}
                              <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-300 bg-white text-[10px] font-semibold text-stone-700 cursor-pointer hover:bg-stone-100">
                                <Camera className="w-3 h-3" />
                                {isUp
                                  ? '...'
                                  : slot === 'before'
                                    ? hi
                                      ? 'पहले'
                                      : 'Before'
                                    : hi
                                      ? 'बाद'
                                      : 'After'}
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
                              {url && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onUpdateBooking(
                                      b,
                                      b.status,
                                      b.assignedTech,
                                      slot === 'before' ? { beforePhotoUrl: '' } : { afterPhotoUrl: '' },
                                    )
                                  }
                                  className="text-rose-600 hover:text-rose-800"
                                  title={hi ? 'फोटो हटाएं' : 'Remove photo'}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

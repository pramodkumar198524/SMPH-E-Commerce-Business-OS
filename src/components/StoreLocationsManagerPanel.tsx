import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Pencil,
  Phone,
  Plus,
  Power,
  Search,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { INDIAN_STATES } from '../data/starterData';
import type { PublicStoreSettings, StoreLocationItem, StoreLocationSource } from '../types/commerce';
import {
  buildGoogleMapsPinUrl,
  captureBrowserLocation,
  getStoreLocationMapsUrl,
  isValidLatLng,
  MAX_STORE_LOCATIONS,
  resolveOrderOrBookingLocation,
  sanitizeSafeHttpUrl,
  sanitizeStoreLocations,
} from '../utils/locationHelpers';

interface StoreLocationsManagerPanelProps {
  settings: PublicStoreSettings;
  onSaveLocations: (nextLocations: StoreLocationItem[]) => Promise<void>;
}

interface LocationDraft {
  id: string | null;
  name: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  openingHours: string;
  googleMapsUrl: string;
  latText: string;
  lngText: string;
  isActive: boolean;
  isPrimary: boolean;
  source: StoreLocationSource;
}

function createEmptyDraft(defaultState: string, makePrimary: boolean): LocationDraft {
  return {
    id: null,
    name: '',
    address: '',
    area: '',
    city: '',
    state: defaultState || 'Maharashtra',
    pincode: '',
    phone: '',
    openingHours: 'Mon–Sat: 9:30 AM – 8:30 PM',
    googleMapsUrl: '',
    latText: '',
    lngText: '',
    isActive: true,
    isPrimary: makePrimary,
    source: 'manual',
  };
}

function draftFromLocation(loc: StoreLocationItem): LocationDraft {
  return {
    id: loc.id,
    name: loc.name || '',
    address: loc.address || '',
    area: loc.area || '',
    city: loc.city || '',
    state: loc.state || 'Maharashtra',
    pincode: loc.pincode || '',
    phone: loc.phone || '',
    openingHours: loc.openingHours || '',
    googleMapsUrl: loc.googleMapsUrl || '',
    latText: isValidLatLng(loc.lat, loc.lng) ? String(loc.lat) : '',
    lngText: isValidLatLng(loc.lat, loc.lng) ? String(loc.lng) : '',
    isActive: loc.isActive !== false,
    isPrimary: Boolean(loc.isPrimary),
    source: loc.source || 'manual',
  };
}

function formatSourceLabel(source?: StoreLocationSource): { text: string; className: string } {
  if (source === 'auto_gps') {
    return { text: 'GPS Auto', className: 'bg-sky-50 text-sky-800 border-sky-200' };
  }
  if (source === 'auto_address') {
    return { text: 'Address Lookup', className: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
  return { text: 'Manual', className: 'bg-stone-100 text-stone-700 border-stone-200' };
}

export function StoreLocationsManagerPanel({
  settings,
  onSaveLocations,
}: StoreLocationsManagerPanelProps) {
  const locations = useMemo(
    () => sanitizeStoreLocations(settings.storeLocations || []),
    [settings.storeLocations],
  );

  const activeCount = locations.filter((l) => l.isActive).length;
  const inactiveCount = locations.length - activeCount;

  const [draft, setDraft] = useState<LocationDraft | null>(null);
  const [fetchingGps, setFetchingGps] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
  };

  const formatSaveError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err || '');
    if (msg.toLowerCase().includes('permission')) {
      return 'Permission denied. Please sign in with an Admin account.';
    }
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable')) {
      return 'Connection unavailable. Please check your internet and retry.';
    }
    return 'Unable to save location. Please try again.';
  };

  const runPersist = async (nextList: StoreLocationItem[], successText: string) => {
    setSaving(true);
    try {
      const cleaned = sanitizeStoreLocations(nextList);
      await onSaveLocations(cleaned);
      showNotice('ok', successText);
      return true;
    } catch (err) {
      showNotice('err', formatSaveError(err));
      return false;
    } finally {
      setSaving(false);
      setBusyId(null);
    }
  };

  const openAddManual = () => {
    if (locations.length >= MAX_STORE_LOCATIONS) {
      showNotice('err', `Maximum ${MAX_STORE_LOCATIONS} store locations allowed.`);
      return;
    }
    setNotice(null);
    setDraft(createEmptyDraft(settings.storeState || 'Maharashtra', locations.length === 0));
  };

  const handleQuickAutoFetchNew = async () => {
    if (locations.length >= MAX_STORE_LOCATIONS) {
      showNotice('err', `Maximum ${MAX_STORE_LOCATIONS} store locations allowed.`);
      return;
    }
    const baseDraft = createEmptyDraft(
      settings.storeState || 'Maharashtra',
      locations.length === 0,
    );
    baseDraft.name =
      locations.length === 0
        ? settings.storeName || 'Main Store'
        : `Branch ${locations.length + 1}`;
    baseDraft.phone = settings.whatsappNumber || '';
    setDraft(baseDraft);
    await fetchGpsIntoDraft(baseDraft);
  };

  const fetchGpsIntoDraft = async (targetDraft?: LocationDraft) => {
    const base = targetDraft || draft;
    if (!base) return;
    setNotice(null);
    setFetchingGps(true);
    try {
      const gps = await captureBrowserLocation(9000);
      if (!gps) {
        showNotice(
          'err',
          'Could not get GPS location. Please allow browser location permission or enter the address manually.',
        );
        return;
      }

      const resolved = await resolveOrderOrBookingLocation({
        preferBrowserGps: true,
        knownBrowserCoords: gps,
        mode: 'pickup',
      });

      const finalLat = resolved?.lat ?? gps.lat;
      const finalLng = resolved?.lng ?? gps.lng;
      const matchedState =
        resolved?.state &&
        INDIAN_STATES.find((s) => s.toLowerCase() === resolved.state?.toLowerCase());

      setDraft((prev) => {
        const cur = prev || base;
        return {
          ...cur,
          address: resolved?.formattedAddress || cur.address || `${finalLat.toFixed(5)}, ${finalLng.toFixed(5)}`,
          area: resolved?.area || cur.area,
          city: resolved?.city || cur.city,
          state: matchedState || cur.state,
          pincode: (resolved?.pincode || cur.pincode || '').replace(/\D/g, '').slice(0, 6),
          latText: finalLat.toFixed(6),
          lngText: finalLng.toFixed(6),
          googleMapsUrl: buildGoogleMapsPinUrl({ lat: finalLat, lng: finalLng }),
          source: 'auto_gps',
        };
      });

      showNotice(
        'ok',
        resolved?.city || resolved?.pincode
          ? `Location fetched (${resolved.city || ''}${resolved.pincode ? ` - ${resolved.pincode}` : ''}). Review name and click Save.`
          : `GPS coordinates captured (${finalLat.toFixed(5)}, ${finalLng.toFixed(5)}). Review address and click Save.`,
      );
    } catch {
      showNotice(
        'err',
        'Auto-fetch failed. Please enter the address manually or try again.',
      );
    } finally {
      setFetchingGps(false);
    }
  };

  const resolveTypedAddressIntoDraft = async () => {
    if (!draft) return;
    if (!draft.address.trim() && !draft.city.trim() && draft.pincode.replace(/\D/g, '').length < 6) {
      showNotice('err', 'Please enter an address, city, or 6-digit pincode first.');
      return;
    }
    setNotice(null);
    setResolvingAddress(true);
    try {
      const resolved = await resolveOrderOrBookingLocation({
        addressText: draft.address.trim(),
        area: draft.area.trim(),
        city: draft.city.trim(),
        state: draft.state.trim(),
        pincode: draft.pincode.replace(/\D/g, ''),
        preferBrowserGps: false,
        mode: 'pickup',
      });

      if (!resolved || !isValidLatLng(resolved.lat, resolved.lng)) {
        showNotice('err', 'Could not locate this address on the map. Check city/pincode or save manually.');
        return;
      }

      const matchedState =
        resolved.state &&
        INDIAN_STATES.find((s) => s.toLowerCase() === resolved.state?.toLowerCase());

      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          address: resolved.formattedAddress || prev.address,
          area: resolved.area || prev.area,
          city: resolved.city || prev.city,
          state: matchedState || prev.state,
          pincode: (resolved.pincode || prev.pincode || '').replace(/\D/g, '').slice(0, 6),
          latText: resolved.lat.toFixed(6),
          lngText: resolved.lng.toFixed(6),
          googleMapsUrl: buildGoogleMapsPinUrl({ lat: resolved.lat, lng: resolved.lng }),
          source: 'auto_address',
        };
      });

      showNotice(
        'ok',
        `Coordinates resolved (${resolved.lat.toFixed(5)}, ${resolved.lng.toFixed(5)}). Review and save.`,
      );
    } catch {
      showNotice('err', 'Address lookup failed. Please save manually or try again.');
    } finally {
      setResolvingAddress(false);
    }
  };

  const handleImportCurrentMainStore = async () => {
    if (!settings.storeAddress && !settings.storeCity && !settings.storePincode) {
      showNotice('err', 'Main store address is not configured yet.');
      return;
    }
    const item: StoreLocationItem = {
      id: `loc_main_${Date.now()}`,
      name: `${settings.storeName || 'Main Store'} (Primary)`,
      address: settings.storeAddress || '',
      city: settings.storeCity || '',
      state: settings.storeState || 'Maharashtra',
      pincode: String(settings.storePincode || '').replace(/\D/g, '').slice(0, 6),
      phone: settings.whatsappNumber || '',
      openingHours: 'Mon–Sat: 9:30 AM – 8:30 PM',
      lat: isValidLatLng(settings.storeLat, settings.storeLng) ? settings.storeLat : undefined,
      lng: isValidLatLng(settings.storeLat, settings.storeLng) ? settings.storeLng : undefined,
      googleMapsUrl: isValidLatLng(settings.storeLat, settings.storeLng)
        ? buildGoogleMapsPinUrl({ lat: settings.storeLat, lng: settings.storeLng })
        : undefined,
      isActive: true,
      isPrimary: true,
      source: 'manual',
      updatedAtIso: new Date().toISOString(),
    };
    await runPersist([item, ...locations], 'Main store address imported to branch list.');
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;

    const cleanName = draft.name.trim();
    const cleanAddress = draft.address.trim();
    if (!cleanName) {
      showNotice('err', 'Please enter a store or branch name.');
      return;
    }
    if (!cleanAddress && !draft.city.trim()) {
      showNotice('err', 'Please enter a full address or city.');
      return;
    }

    const parsedLat = draft.latText.trim() ? Number(draft.latText.trim()) : undefined;
    const parsedLng = draft.lngText.trim() ? Number(draft.lngText.trim()) : undefined;
    if ((draft.latText.trim() || draft.lngText.trim()) && !isValidLatLng(parsedLat, parsedLng)) {
      showNotice('err', 'Invalid Latitude/Longitude (e.g., 19.0760, 72.8777). Leave blank if unknown.');
      return;
    }

    const customUrlRaw = draft.googleMapsUrl.trim();
    const safeCustomUrl = customUrlRaw ? sanitizeSafeHttpUrl(customUrlRaw) : undefined;
    if (customUrlRaw && !safeCustomUrl) {
      showNotice('err', 'Google Maps URL must start with https:// or http://.');
      return;
    }

    const itemId = draft.id || `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextItem: StoreLocationItem = {
      id: itemId,
      name: cleanName.slice(0, 100),
      address: (cleanAddress || [draft.city, draft.state, draft.pincode].filter(Boolean).join(', ')).slice(0, 320),
      area: draft.area.trim().slice(0, 120) || undefined,
      city: draft.city.trim().slice(0, 80),
      state: draft.state.trim().slice(0, 80),
      pincode: draft.pincode.replace(/\D/g, '').slice(0, 6),
      phone: draft.phone.trim().slice(0, 24) || undefined,
      openingHours: draft.openingHours.trim().slice(0, 120) || undefined,
      googleMapsUrl: safeCustomUrl,
      lat: isValidLatLng(parsedLat, parsedLng) ? Number(parsedLat!.toFixed(6)) : undefined,
      lng: isValidLatLng(parsedLat, parsedLng) ? Number(parsedLng!.toFixed(6)) : undefined,
      isActive: draft.isActive,
      isPrimary: draft.isPrimary,
      source: draft.source,
      updatedAtIso: new Date().toISOString(),
    };

    const existingIdx = locations.findIndex((l) => l.id === itemId);
    let nextList: StoreLocationItem[];
    if (existingIdx >= 0) {
      nextList = locations.map((loc) =>
        loc.id === itemId
          ? nextItem
          : nextItem.isPrimary
            ? { ...loc, isPrimary: false }
            : loc,
      );
    } else {
      const others = nextItem.isPrimary
        ? locations.map((loc) => ({ ...loc, isPrimary: false }))
        : locations;
      nextList = [...others, nextItem];
    }

    const ok = await runPersist(
      nextList,
      existingIdx >= 0 ? 'Store location updated.' : 'New store location saved.',
    );
    if (ok) {
      setDraft(null);
    }
  };

  const handleToggleActive = async (loc: StoreLocationItem) => {
    setBusyId(loc.id);
    const nextActive = !loc.isActive;
    const nextList = locations.map((item) =>
      item.id === loc.id
        ? { ...item, isActive: nextActive, updatedAtIso: new Date().toISOString() }
        : item,
    );
    await runPersist(
      nextList,
      nextActive ? `"${loc.name}" is now active (ON).` : `"${loc.name}" is now inactive (OFF).`,
    );
  };

  const handleSetPrimary = async (loc: StoreLocationItem) => {
    setBusyId(loc.id);
    const nextList = locations.map((item) => ({
      ...item,
      isPrimary: item.id === loc.id,
      updatedAtIso: item.id === loc.id ? new Date().toISOString() : item.updatedAtIso,
    }));
    await runPersist(nextList, `"${loc.name}" set as Primary branch.`);
  };

  const handleDelete = async (loc: StoreLocationItem) => {
    setBusyId(loc.id);
    const nextList = locations.filter((item) => item.id !== loc.id);
    const ok = await runPersist(nextList, `"${loc.name}" deleted.`);
    if (ok) {
      setConfirmDeleteId(null);
      if (draft?.id === loc.id) setDraft(null);
    }
  };

  return (
    <div id="store-locations-manager" className="space-y-4">
      {/* Header stats & primary action buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-200 px-2.5 py-1 font-semibold text-stone-800">
            <Store className="w-3.5 h-3.5 text-emerald-700" />
            Total: {locations.length}/{MAX_STORE_LOCATIONS}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-900">
            ON: {activeCount}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-stone-100 border border-stone-200 px-2.5 py-1 font-semibold text-stone-600">
            OFF: {inactiveCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleQuickAutoFetchNew()}
            disabled={fetchingGps || saving || locations.length >= MAX_STORE_LOCATIONS}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap"
          >
            {fetchingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" />
            )}
            Auto-Fetch GPS
          </button>
          <button
            type="button"
            onClick={openAddManual}
            disabled={saving || locations.length >= MAX_STORE_LOCATIONS}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Location
          </button>
        </div>
      </div>

      {/* Inline Notice Banner */}
      {notice && (
        <div
          className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
            notice.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2">
            <CheckCircle2
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                notice.kind === 'ok' ? 'text-emerald-700' : 'text-rose-700'
              }`}
            />
            <span className="leading-relaxed">{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-stone-500 hover:text-stone-800 p-0.5"
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Add / Edit Form */}
      {draft && (
        <form
          onSubmit={handleSaveDraft}
          className="rounded-2xl border border-emerald-300 bg-white p-4 shadow-sm space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
            <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-700" />
              {draft.id ? 'Edit Store Location' : 'Add Store Location'}
            </h4>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void fetchGpsIntoDraft()}
                disabled={fetchingGps || resolvingAddress}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
              >
                {fetchingGps ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <LocateFixed className="w-3 h-3" />
                )}
                Fetch GPS
              </button>
              <button
                type="button"
                onClick={() => void resolveTypedAddressIntoDraft()}
                disabled={resolvingAddress || fetchingGps}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-[11px] font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50"
              >
                {resolvingAddress ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Search className="w-3 h-3" />
                )}
                Lookup Coordinates
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-lg border border-stone-200 p-1 text-stone-500 hover:text-stone-900"
                aria-label="Close form"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Branch Name *
              </label>
              <input
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g., Main Branch, Andheri Outlet"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Phone / WhatsApp (Optional)
              </label>
              <input
                type="tel"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="e.g., +91 98765 43210"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium text-stone-700 mb-1">
                Full Address *
              </label>
              <input
                required
                value={draft.address}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                placeholder="Shop no., building, street name..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Area / Landmark
              </label>
              <input
                value={draft.area}
                onChange={(e) => setDraft({ ...draft, area: e.target.value })}
                placeholder="e.g., Station Road, Near Bank"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                City
              </label>
              <input
                value={draft.city}
                onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                placeholder="e.g., Mumbai, Patna, Jaipur"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                State
              </label>
              <select
                value={draft.state}
                onChange={(e) => setDraft({ ...draft, state: e.target.value })}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Pincode
              </label>
              <input
                inputMode="numeric"
                maxLength={6}
                value={draft.pincode}
                onChange={(e) =>
                  setDraft({ ...draft, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })
                }
                placeholder="6-digit pincode"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Opening Hours
              </label>
              <input
                value={draft.openingHours}
                onChange={(e) => setDraft({ ...draft, openingHours: e.target.value })}
                placeholder="Mon–Sat: 9:30 AM – 8:30 PM"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Google Maps Link (Optional)
              </label>
              <input
                type="url"
                value={draft.googleMapsUrl}
                onChange={(e) => setDraft({ ...draft, googleMapsUrl: e.target.value })}
                placeholder="https://maps.google.com/..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Latitude (Optional)
              </label>
              <input
                inputMode="decimal"
                value={draft.latText}
                onChange={(e) => setDraft({ ...draft, latText: e.target.value })}
                placeholder="e.g., 19.076000"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">
                Longitude (Optional)
              </label>
              <input
                inputMode="decimal"
                value={draft.lngText}
                onChange={(e) => setDraft({ ...draft, lngText: e.target.value })}
                placeholder="e.g., 72.877700"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 bg-white font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-stone-800">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
              />
              Active (ON) — Show on storefront
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-stone-800">
              <input
                type="checkbox"
                checked={draft.isPrimary}
                onChange={(e) => setDraft({ ...draft, isPrimary: e.target.checked })}
                className="rounded border-stone-300 text-amber-600 focus:ring-amber-500"
              />
              Set as Primary Branch
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-100 pt-3">
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={saving}
              className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {draft.id ? 'Save Changes' : 'Save Location'}
            </button>
          </div>
        </form>
      )}

      {/* Locations List */}
      {locations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-5 text-center space-y-2.5">
          <MapPin className="w-7 h-7 text-stone-400 mx-auto" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-stone-800">
              No store branches added yet
            </p>
            <p className="text-[11px] text-stone-500">
              Auto-fetch your location via GPS or add multiple branches manually.
            </p>
          </div>
          {(settings.storeAddress || settings.storeCity) && (
            <button
              type="button"
              onClick={() => void handleImportCurrentMainStore()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
            >
              <Store className="w-3.5 h-3.5" />
              Import Main Store Address
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {locations.map((loc) => {
            const srcBadge = formatSourceLabel(loc.source);
            const mapsUrl = getStoreLocationMapsUrl(loc);
            const isBusy = busyId === loc.id && saving;
            const confirmingDelete = confirmDeleteId === loc.id;
            const hasCoords = isValidLatLng(loc.lat, loc.lng);

            return (
              <div
                key={loc.id}
                className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                  loc.isActive
                    ? 'border-stone-200 bg-white'
                    : 'border-stone-200 bg-stone-50/80 opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h5 className="text-xs font-bold text-stone-900 truncate">{loc.name}</h5>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                          loc.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-stone-300 bg-stone-100 text-stone-600'
                        }`}
                      >
                        {loc.isActive ? 'ON' : 'OFF'}
                      </span>
                      {loc.isPrimary && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                          Primary
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${srcBadge.className}`}
                      >
                        {srcBadge.text}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] text-stone-600">
                  <p className="flex items-start gap-1.5 leading-relaxed">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-emerald-700 mt-0.5" />
                    <span>
                      {loc.address}
                      {loc.area ? `, ${loc.area}` : ''}
                      {(loc.city || loc.state || loc.pincode) && (
                        <>
                          {' — '}
                          {[loc.city, loc.state].filter(Boolean).join(', ')}
                          {loc.pincode ? ` (${loc.pincode})` : ''}
                        </>
                      )}
                    </span>
                  </p>
                  {loc.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3 h-3 text-stone-500 shrink-0" />
                      <span>{loc.phone}</span>
                    </p>
                  )}
                  {loc.openingHours && (
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-stone-500 shrink-0" />
                      <span>{loc.openingHours}</span>
                    </p>
                  )}
                  {hasCoords && (
                    <p className="flex items-center gap-1.5 font-mono text-[10px] text-stone-500">
                      <Navigation className="w-3 h-3 shrink-0" />
                      {loc.lat?.toFixed(5)}, {loc.lng?.toFixed(5)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-800 hover:text-sky-950"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open in Google Maps
                  </a>

                  {confirmingDelete ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-rose-800">Delete?</span>
                      <button
                        type="button"
                        onClick={() => void handleDelete(loc)}
                        disabled={isBusy}
                        className="rounded-md bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                      >
                        {isBusy ? '...' : 'Yes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={isBusy}
                        className="rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(loc)}
                        disabled={isBusy}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                          loc.isActive
                            ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {loc.isActive ? 'Turn Off' : 'Turn On'}
                      </button>
                      {!loc.isPrimary && (
                        <button
                          type="button"
                          onClick={() => void handleSetPrimary(loc)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                          title="Set as primary branch"
                        >
                          <Star className="w-3 h-3" />
                          Primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setNotice(null);
                          setDraft(draftFromLocation(loc));
                        }}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(loc.id)}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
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

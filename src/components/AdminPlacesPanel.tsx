import { useEffect, useState } from 'react';
import { BadgeCheck, Eye, EyeOff, Loader2, LocateFixed, Pencil, Plus, RefreshCw } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { getCopy } from '../lib/i18n';
import {
  VERIFIED_PLACE_TYPES,
  buildVerifiedPlaceFields,
  emptyFormInput,
  toFormInput,
  type VerifiedPlace,
  type VerifiedPlaceFormInput,
  type VerifiedPlaceType,
  type VerifiedPlaceValidationError,
} from '../lib/verifiedPlaces';
import { isCurrentUserAdmin } from '../services/reports';
import {
  listAllVerifiedPlaces,
  saveVerifiedPlace,
  setVerifiedPlaceActive,
} from '../services/verifiedPlaces';
import type { Language } from '../types/halal';
import { AdminRatingsPanel } from './AdminRatingsPanel';
import { AdminSuggestionsPanel } from './AdminSuggestionsPanel';

export function verifiedPlaceTypeLabel(type: VerifiedPlaceType, lang: Language): string {
  const t = getCopy(lang);
  switch (type) {
    case 'restaurant':
      return t.placeTypeRestaurant;
    case 'prayer_room':
      return t.placeTypePrayerRoom;
    case 'halal_hotel':
      return t.placeTypeHalalHotel;
    case 'announcement':
      return t.placeTypeAnnouncement;
  }
}

const inputCls =
  'w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none';

/**
 * Admin-only editor for "Verified by Halalk" places & announcements.
 * Renders nothing for everyone else; the Firestore rules are the real gate.
 */
export function AdminPlacesPanel({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [isAdmin, setIsAdmin] = useState(false);
  const [places, setPlaces] = useState<VerifiedPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  // null = form closed, '' = new entry, otherwise the id being edited
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VerifiedPlaceFormInput>(emptyFormInput);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const errorText: Record<VerifiedPlaceValidationError, string> = {
    name_required: t.adminPlaceErrName,
    name_too_long: t.adminPlaceErrName,
    bad_type: t.adminPlaceErrName,
    address_too_long: t.adminPlaceErrTooLong,
    description_too_long: t.adminPlaceErrTooLong,
    coords_required: t.adminPlaceErrCoords,
    bad_coords: t.adminPlaceErrCoords,
    bad_link: t.adminPlaceErrLink,
    bad_phone: t.adminPlaceErrPhone,
  };

  const load = async () => {
    setLoading(true);
    setFailed(false);
    try {
      setPlaces(await listAllVerifiedPlaces());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return onAuthStateChanged(auth, async () => {
      const admin = await isCurrentUserAdmin();
      setIsAdmin(admin);
      if (admin) void load();
    });
  }, []);

  if (!isAdmin) return null;

  const openForm = (place?: VerifiedPlace) => {
    setEditingId(place ? place.id : '');
    setForm(place ? toFormInput(place) : emptyFormInput());
    setFormError(null);
    setNotice(null);
  };

  const set = <K extends keyof VerifiedPlaceFormInput>(key: K, value: VerifiedPlaceFormInput[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setFormError(t.adminPlaceLocationFailed);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
      },
      () => {
        setLocating(false);
        setFormError(t.adminPlaceLocationFailed);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = buildVerifiedPlaceFields(form);
    if (!res.ok) {
      setFormError(errorText[res.error]);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveVerifiedPlace(res.fields, editingId || undefined);
      setEditingId(null);
      setNotice(t.adminPlacesSaved);
      await load();
    } catch {
      setFormError(t.reportErrorFailed);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (place: VerifiedPlace) => {
    setBusyId(place.id);
    try {
      await setVerifiedPlaceActive(place.id, !place.active);
      setPlaces((prev) => prev.map((p) => (p.id === place.id ? { ...p, active: !p.active } : p)));
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
    <AdminSuggestionsPanel lang={lang} verifiedPlaces={places} onApproved={() => void load()} />
    <AdminRatingsPanel lang={lang} verifiedPlaces={places} />
    <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BadgeCheck className="w-5 h-5 text-teal-700" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">
            {t.adminPlacesTitle} ({places.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label={t.adminReportsRefresh}
          className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>
      <p className="text-xs text-slate-600">{t.adminPlacesHint}</p>

      {failed && <p className="text-xs font-semibold text-rose-800">{t.reportErrorFailed}</p>}
      {notice && <p className="text-xs font-semibold text-emerald-800">{notice}</p>}

      {editingId === null ? (
        <button
          type="button"
          onClick={() => openForm()}
          className="w-full min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-teal-800"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {t.adminPlacesAdd}
        </button>
      ) : (
        <form onSubmit={submit} className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">{t.adminPlaceName}</span>
            <input className={inputCls} value={form.name} maxLength={200} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">{t.adminPlaceType}</span>
            <select
              className={inputCls}
              value={form.type}
              onChange={(e) => set('type', e.target.value as VerifiedPlaceType)}
            >
              {VERIFIED_PLACE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {verifiedPlaceTypeLabel(type, lang)}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">{t.adminPlaceAddress}</span>
            <input className={inputCls} value={form.address} maxLength={300} onChange={(e) => set('address', e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">{t.adminPlaceLat}</span>
              <input className={inputCls} inputMode="decimal" dir="ltr" value={form.lat} onChange={(e) => set('lat', e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">{t.adminPlaceLng}</span>
              <input className={inputCls} inputMode="decimal" dir="ltr" value={form.lng} onChange={(e) => set('lng', e.target.value)} />
            </label>
          </div>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-50 disabled:opacity-50"
          >
            {locating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LocateFixed className="w-4 h-4" aria-hidden="true" />}
            {t.adminPlaceUseMyLocation}
          </button>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">{t.adminPlaceDescription}</span>
            <textarea
              className={`${inputCls} min-h-[80px]`}
              value={form.description}
              maxLength={1000}
              onChange={(e) => set('description', e.target.value)}
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">{t.adminPlaceLink}</span>
              <input className={inputCls} dir="ltr" type="url" value={form.link} onChange={(e) => set('link', e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">{t.adminPlacePhone}</span>
              <input className={inputCls} dir="ltr" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} className="w-4 h-4" />
            {t.adminPlaceActive}
          </label>
          {formError && <p className="text-xs font-semibold text-rose-800">{formError}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {t.adminPlacesSave}
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-800 text-sm font-bold hover:bg-slate-200"
            >
              {t.adminPlacesCancel}
            </button>
          </div>
        </form>
      )}

      {!loading && places.length === 0 && (
        <p className="text-sm text-slate-500 text-center py-4">{t.adminPlacesEmpty}</p>
      )}

      <ul className="space-y-2">
        {places.map((p) => (
          <li
            key={p.id}
            className={`rounded-2xl border p-3 flex items-start justify-between gap-3 ${
              p.active ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50 opacity-75'
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-900">
                  {verifiedPlaceTypeLabel(p.type, lang)}
                </span>
                {!p.active && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">{t.adminPlacesHidden}</span>
                )}
              </div>
              <div className="text-sm font-bold text-slate-900 truncate font-jp">{p.name}</div>
              {p.address && <div className="text-xs text-slate-500 truncate">{p.address}</div>}
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => openForm(p)}
                aria-label={t.adminPlacesEdit}
                title={t.adminPlacesEdit}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busyId === p.id}
                onClick={() => void toggleActive(p)}
                aria-label={p.active ? t.adminPlacesHide : t.adminPlacesShow}
                title={p.active ? t.adminPlacesHide : t.adminPlacesShow}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200 disabled:opacity-50"
              >
                {p.active ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
    </>
  );
}

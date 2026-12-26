import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Link2, Loader2, LocateFixed, MapPin, Search } from 'lucide-react';
import { MAP_CONFIG } from '../config/mapConfig';
import { getCopy } from '../lib/i18n';
import { parseMapLink, type LatLng } from '../lib/mapLink';
import { searchNominatimPlaces, type NominatimSearchResult } from '../services/halalMapService';
import type { Language } from '../types/halal';

const inputCls =
  'w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none';
const smallBtnCls =
  'min-h-[40px] px-3 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-50 disabled:opacity-50';

/** Where the map opens before any spot is chosen. */
const JAPAN = { lat: 36.5, lng: 138, zoom: 5 };

export type MapLinkStatus = 'idle' | 'exact' | 'approx' | 'linkOnly' | 'unknown';

/**
 * One box for a pasted map link. Short share links cannot be read in the
 * browser: with `acceptLinkOnly` they are passed on for the admin to open,
 * otherwise the person is told to choose the spot on the map.
 */
export function MapLinkField({
  lang,
  acceptLinkOnly = false,
  hasPoint = false,
  onPoint,
  onLinkOnly,
}: {
  lang: Language;
  acceptLinkOnly?: boolean;
  /** True once a spot is chosen: the "short link" hint is then no longer needed. */
  hasPoint?: boolean;
  onPoint: (point: LatLng, info: { exact: boolean; name: string }) => void;
  /** Called with the link when it holds no readable location, and with '' when that stops being so. */
  onLinkOnly: (url: string) => void;
}) {
  const t = getCopy(lang);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<MapLinkStatus>('idle');

  const read = (value: string) => {
    setText(value);
    const res = parseMapLink(value);
    if (res.kind === 'coords') {
      setStatus(res.exact ? 'exact' : 'approx');
      onLinkOnly('');
      onPoint({ lat: res.lat, lng: res.lng }, { exact: res.exact, name: res.name });
    } else if (res.kind === 'linkOnly') {
      setStatus('linkOnly');
      onLinkOnly(res.url);
    } else {
      setStatus(value.trim() ? 'unknown' : 'idle');
      onLinkOnly('');
    }
  };

  const message =
    status === 'exact'
      ? { cls: 'text-emerald-800', text: t.locFound }
      : status === 'approx'
        ? { cls: 'text-amber-800', text: t.locApprox }
        : status === 'linkOnly' && !hasPoint
          ? acceptLinkOnly
            ? { cls: 'text-emerald-800', text: t.locShortAccepted }
            : { cls: 'text-amber-800', text: t.locShortUnreadable }
          : status === 'unknown'
            ? { cls: 'text-rose-800', text: t.locNotRecognized }
            : null;

  return (
    <div className="space-y-1">
      <label className="block space-y-1">
        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Link2 className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
          {t.locLinkLabel}
        </span>
        <input
          className={inputCls}
          dir="ltr"
          autoComplete="off"
          value={text}
          placeholder="https://maps.app.goo.gl/…"
          onChange={(e) => read(e.target.value)}
        />
      </label>
      {message && (
        <p role="status" className={`text-xs font-semibold ${message.cls}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

/** Chooses a location by map link, current position, or a tap on a small map. No numbers to type. */
export function LocationPicker({
  lang,
  value,
  onChange,
  acceptLinkOnly = false,
  onLinkOnly,
  onName,
}: {
  lang: Language;
  value: LatLng | null;
  onChange: (point: LatLng) => void;
  acceptLinkOnly?: boolean;
  onLinkOnly?: (url: string) => void;
  /** The place name found in the link, if any. */
  onName?: (name: string) => void;
}) {
  const t = getCopy(lang);
  const [mapOpen, setMapOpen] = useState(value !== null);
  const [locating, setLocating] = useState(false);
  const [geoFailed, setGeoFailed] = useState(false);

  const useMyLocation = () => {
    setGeoFailed(false);
    if (!navigator.geolocation) {
      setGeoFailed(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setMapOpen(true);
        onChange({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setLocating(false);
        setGeoFailed(true);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2">
      <MapLinkField
        lang={lang}
        acceptLinkOnly={acceptLinkOnly}
        hasPoint={value !== null}
        onPoint={(point, info) => {
          setMapOpen(true);
          onChange(point);
          if (info.name) onName?.(info.name);
        }}
        onLinkOnly={(url) => onLinkOnly?.(url)}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={useMyLocation} disabled={locating} className={smallBtnCls}>
          {locating ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
          )}
          {t.adminPlaceUseMyLocation}
        </button>
        {!mapOpen && (
          <button type="button" onClick={() => setMapOpen(true)} className={smallBtnCls}>
            <MapPin className="w-4 h-4" aria-hidden="true" />
            {t.mapPickOnMapBtn}
          </button>
        )}
      </div>
      {geoFailed && <p className="text-xs font-semibold text-rose-800">{t.adminPlaceLocationFailed}</p>}
      {mapOpen && <PinMap lang={lang} value={value} onChange={onChange} />}
    </div>
  );
}

function PinMap({
  lang,
  value,
  onChange,
}: {
  lang: Language;
  value: LatLng | null;
  onChange: (point: LatLng) => void;
}) {
  const t = getCopy(lang);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pinRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<NominatimSearchResult[] | null>(null);

  useEffect(() => {
    if (!boxRef.current) return;
    const map = L.map(boxRef.current, {
      center: [JAPAN.lat, JAPAN.lng],
      zoom: JAPAN.zoom,
      minZoom: 2,
      maxZoom: MAP_CONFIG.maxZoom,
    });
    L.tileLayer(MAP_CONFIG.tileUrl, {
      attribution: MAP_CONFIG.tileAttribution,
      maxZoom: MAP_CONFIG.maxZoom,
    }).addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      const p = e.latlng.wrap();
      onChangeRef.current({ lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) });
    });
    mapRef.current = map;
    const timer = setTimeout(() => map.invalidateSize(), 150);
    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      pinRef.current = null;
    };
  }, []);

  const lat = value?.lat;
  const lng = value?.lng;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pinRef.current?.remove();
    pinRef.current = null;
    if (lat === undefined || lng === undefined) return;
    pinRef.current = L.marker([lat, lng], {
      icon: L.divIcon({
        html: '<div style="width:26px;height:26px;border-radius:9999px;background:#0f766e;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>',
        className: '',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      }),
    }).addTo(map);
    // A tap keeps the view as it is; a link or a location from far away moves it.
    if (map.getZoom() < 14 || !map.getBounds().contains([lat, lng])) {
      map.setView([lat, lng], Math.max(16, map.getZoom()), { animate: false });
    }
  }, [lat, lng]);

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      setResults(await searchNominatimPlaces(query));
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-600">{t.locTapMap}</p>
      <div className="flex gap-2">
        <input
          className={inputCls}
          value={query}
          placeholder={t.locSearchPlaceholder}
          aria-label={t.locSearchPlaceholder}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // This box sits inside a larger form: Enter must search, not send.
            if (e.key === 'Enter') {
              e.preventDefault();
              void search();
            }
          }}
        />
        <button
          type="button"
          onClick={() => void search()}
          disabled={searching}
          aria-label={t.locSearchPlaceholder}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 disabled:opacity-50"
        >
          {searching ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {results && results.length === 0 && (
        <p className="text-xs font-semibold text-amber-800">{t.locSearchNone}</p>
      )}
      {results && results.length > 0 && (
        <ul className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {results.slice(0, 4).map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button
                type="button"
                className="w-full px-3 py-2 text-start text-xs text-slate-800 hover:bg-teal-50"
                onClick={() => {
                  // Only moves the map: the person still taps the exact spot.
                  mapRef.current?.setView([r.lat, r.lng], 16, { animate: false });
                  setResults(null);
                }}
              >
                {r.displayName}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        ref={boxRef}
        dir="ltr"
        data-testid="pin-map"
        className="relative isolate z-0 h-56 w-full rounded-xl overflow-hidden border border-slate-300 bg-slate-100"
      />
    </div>
  );
}

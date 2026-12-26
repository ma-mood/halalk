/**
 * Reads a location out of a pasted map link (pure logic, no network).
 *
 * Short share links (maps.app.goo.gl, maps.apple/p) hold no coordinates, and
 * the sites behind them do not let a web page follow the redirect (no CORS
 * headers, checked 2026-12-26). They are reported as `linkOnly`, so the caller
 * can keep the link for the admin or ask for the spot on the map.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export type MapLinkResult =
  /** `exact` is false when the link only holds the centre of the map view, not the place itself. */
  | { kind: 'coords'; lat: number; lng: number; exact: boolean; name: string }
  /** A real map link without readable coordinates; `url` is safe to store. */
  | { kind: 'linkOnly'; url: string }
  | { kind: 'none' };

export const MAP_LINK_MAX = 500;

/** Mirrors isValidMapLink in firestore.rules: only Google Maps and Apple Maps addresses. */
const STORABLE_MAP_LINK =
  /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|maps\.apple\/|maps\.apple\.com\/|(www\.|maps\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})\/maps)[^\s]*$/;

export function isStorableMapLink(url: string): boolean {
  return url.length <= MAP_LINK_MAX && STORABLE_MAP_LINK.test(url);
}

const NUM = '([+-]?\\d{1,3}(?:\\.\\d+)?)';
const PAIR = new RegExp(`^\\s*(?:loc:)?${NUM}\\s*[,\\s]\\s*${NUM}\\s*$`);

function toPoint(latRaw: string, lngRaw: string): LatLng | null {
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

function parsePair(value: string | null): LatLng | null {
  const m = value?.match(PAIR);
  return m ? toPoint(m[1], m[2]) : null;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function firstPair(params: URLSearchParams, keys: string[]): LatLng | null {
  for (const key of keys) {
    const p = parsePair(params.get(key));
    if (p) return p;
  }
  return null;
}

function parseGoogle(url: URL): MapLinkResult | null {
  const text = safeDecode(url.pathname + url.search);
  const segment = url.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/)?.[1];
  const label = segment ? safeDecode(segment.replace(/\+/g, ' ')).trim() : '';
  const labelPoint = parsePair(label);
  const name = labelPoint || /°/.test(label) ? '' : label;

  // "!3d<lat>!4d<lng>" is the pin itself. "@lat,lng" is only where the map was
  // centred, and can be kilometres away from the place.
  const pins = [...text.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
  const last = pins[pins.length - 1];
  const pin =
    (last && toPoint(last[1], last[2])) ??
    labelPoint ??
    firstPair(url.searchParams, ['q', 'query', 'destination', 'daddr']);
  if (pin) return { kind: 'coords', ...pin, exact: true, name };

  const at = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const view = (at && toPoint(at[1], at[2])) ?? firstPair(url.searchParams, ['ll', 'center']);
  return view ? { kind: 'coords', ...view, exact: false, name } : null;
}

function parseApple(url: URL): MapLinkResult | null {
  const p = url.searchParams;
  const q = p.get('q') ?? '';
  const name = (p.get('name') ?? (parsePair(q) ? '' : q)).trim();
  const pin = firstPair(p, ['coordinate', 'll', 'q', 'daddr', 'destination']);
  if (pin) return { kind: 'coords', ...pin, exact: true, name };
  const view = firstPair(p, ['center', 'sll']);
  return view ? { kind: 'coords', ...view, exact: false, name } : null;
}

function parseOsm(url: URL): MapLinkResult | null {
  const pin = toPoint(url.searchParams.get('mlat') || 'x', url.searchParams.get('mlon') || 'x');
  if (pin) return { kind: 'coords', ...pin, exact: true, name: '' };
  const m = url.hash.match(/map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/);
  const view = m && toPoint(m[1], m[2]);
  return view ? { kind: 'coords', ...view, exact: false, name: '' } : null;
}

/** Accepts a link, a share text that contains a link, a geo: address, or plain "lat, lng". */
export function parseMapLink(input: string): MapLinkResult {
  const text = input.normalize('NFKC').trim();
  if (!text) return { kind: 'none' };

  const plain = parsePair(text.replace(/^\((.*)\)$/, '$1'));
  if (plain) return { kind: 'coords', ...plain, exact: true, name: '' };

  const geo = text.match(/^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
  if (geo) {
    const p = parsePair(new URLSearchParams(text.split('?')[1] ?? '').get('q')) ?? toPoint(geo[1], geo[2]);
    return p ? { kind: 'coords', ...p, exact: true, name: '' } : { kind: 'none' };
  }

  // Read the link from the original text: NFKC could change characters inside it.
  const raw =
    input.match(/https?:\/\/\S+/i)?.[0] ??
    (/^[a-z.]*(google|apple|goo\.gl|openstreetmap)[a-z.]*\/\S+$/i.test(text) ? `https://${text}` : '');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { kind: 'none' };
  }
  url.protocol = 'https:';
  const host = url.hostname.toLowerCase();

  let found: MapLinkResult | null = null;
  if (/^((www|maps)\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(host)) found = parseGoogle(url);
  else if (host === 'maps.apple.com') found = parseApple(url);
  else if (/^(www\.)?openstreetmap\.org$/.test(host)) found = parseOsm(url);
  if (found) return found;

  return isStorableMapLink(url.href) ? { kind: 'linkOnly', url: url.href } : { kind: 'none' };
}

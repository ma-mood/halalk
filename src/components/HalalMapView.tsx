import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BedDouble,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  MoonStar,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Utensils,
  X,
  ZoomIn,
} from 'lucide-react';
import { MAP_CONFIG } from '../config/mapConfig';
import {
  GOOGLE_MAPS_SEARCH_GROUPS,
  OVERPASS_MIN_ZOOM,
  buildGoogleMapsPinUrl,
  buildGoogleMapsSearchUrl,
  calculateDistanceKm,
  formatDistance,
  isOpenNow,
  radiusMetersForZoom,
} from '../lib/halalMapLogic';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { publicHalalLevel } from '../lib/halalMapLogic';
import { getCopy, isRtl } from '../lib/i18n';
import { isCurrentUserAdmin } from '../services/reports';
import { PlaceRatingsBlock } from './PlaceRatingsBlock';
import { sortVerifiedFirst, toMapPlaces } from '../lib/verifiedPlaces';
import {
  addCommunityPlace,
  fetchCommunityPlaces,
  fetchOverpassHalalPlaces,
  getUserVoteForPlace,
  searchNominatimPlaces,
  setPlaceVerified,
  voteOnPlace,
  type NominatimSearchResult,
} from '../services/halalMapService';
import {
  fetchActiveVerifiedPlaces,
  getCachedVerifiedPlaces,
} from '../services/verifiedPlaces';
import type {
  HalalLevel,
  HalalPlace,
  HalalPlaceType,
  Language,
  OsmPlaceBadge,
} from '../types/halal';
import { MapLinkField } from './LocationPicker';

interface HalalMapViewProps {
  lang: Language;
  onBack: () => void;
  onOpenRestaurantMode: (restaurantName: string) => void;
}

const ALL_CATEGORIES: HalalPlaceType[] = [
  'restaurant',
  'store',
  'mosque',
  'prayer_room',
];

const CATEGORY_META: Record<
  HalalPlaceType,
  {
    hex: string;
    chipActiveCls: string;
    badgeCls: string;
    svgPath: string;
  }
> = {
  restaurant: {
    hex: '#059669',
    chipActiveCls: 'bg-emerald-700 text-white border-emerald-800',
    badgeCls: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    svgPath:
      '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  },
  store: {
    hex: '#2563eb',
    chipActiveCls: 'bg-blue-700 text-white border-blue-800',
    badgeCls: 'bg-blue-50 text-blue-900 border-blue-200',
    svgPath:
      '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  },
  mosque: {
    hex: '#7c3aed',
    chipActiveCls: 'bg-violet-700 text-white border-violet-800',
    badgeCls: 'bg-violet-50 text-violet-900 border-violet-200',
    svgPath:
      '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  },
  prayer_room: {
    hex: '#0d9488',
    chipActiveCls: 'bg-teal-700 text-white border-teal-800',
    badgeCls: 'bg-teal-50 text-teal-900 border-teal-200',
    svgPath:
      '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 17V9a3 3 0 0 1 6 0v8"/>',
  },
  // Only used by "Verified by Halalk" halal hotels (no filter chip of its own).
  hotel: {
    hex: '#b45309',
    chipActiveCls: 'bg-amber-700 text-white border-amber-800',
    badgeCls: 'bg-amber-50 text-amber-900 border-amber-200',
    svgPath:
      '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/>',
  },
};

const LEVEL_COLORS: Record<HalalLevel, { hex: string; badgeCls: string }> = {
  certified: {
    hex: '#059669',
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  muslim_friendly: {
    hex: '#2563eb',
    badgeCls: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  halal_options: {
    hex: '#d97706',
    badgeCls: 'bg-amber-100 text-amber-950 border-amber-300',
  },
  unverified: {
    hex: '#64748b',
    badgeCls: 'bg-slate-100 text-slate-800 border-slate-300',
  },
};

function createCategoryPinIcon(type: HalalPlaceType, selected: boolean, verified = false) {
  const meta = CATEGORY_META[type] || CATEGORY_META.restaurant;
  const size = selected ? 38 : 30;
  const iconSize = selected ? 18 : 14;
  const html = `<div style="
    width:${size}px;height:${size}px;border-radius:9999px;
    background:${meta.hex};
    border:${selected ? '3px solid #0f172a' : verified ? '3px solid #f59e0b' : '2.5px solid #ffffff'};
    box-shadow:0 3px 8px rgba(15,23,42,0.35);
    color:#ffffff;
    display:flex;align-items:center;justify-content:center;
    transition:transform 150ms ease;
  ">
    <svg xmlns="http://www.w3.org/2000/svg" width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${meta.svgPath}</svg>
  </div>`;
  return L.divIcon({
    html,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

async function compressCertificatePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.68));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function CategoryIcon({
  type,
  className = 'w-4 h-4',
}: {
  type: HalalPlaceType;
  className?: string;
}) {
  switch (type) {
    case 'restaurant':
      return <Utensils className={className} aria-hidden="true" />;
    case 'store':
      return <ShoppingBag className={className} aria-hidden="true" />;
    case 'mosque':
      return <MoonStar className={className} aria-hidden="true" />;
    case 'prayer_room':
      return <Building2 className={className} aria-hidden="true" />;
    case 'hotel':
      return <BedDouble className={className} aria-hidden="true" />;
  }
}

export function HalalMapView({
  lang,
  onBack,
  onOpenRestaurantMode,
}: HalalMapViewProps) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInFlightRef = useRef(false);

  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(
    MAP_CONFIG.worldCenter
  );
  const [mapZoom, setMapZoom] = useState<number>(MAP_CONFIG.worldZoom);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locatedCoords, setLocatedCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [geoStatus, setGeoStatus] = useState<'requesting' | 'granted' | 'denied'>(
    'requesting'
  );

  // Multi-select category chips (all 4 on by default)
  const [enabledCategories, setEnabledCategories] = useState<Set<HalalPlaceType>>(
    () => new Set(ALL_CATEGORIES)
  );
  const [listCategoryFilter, setListCategoryFilter] = useState<'all' | HalalPlaceType>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | HalalLevel>('all');
  const [openNowOnly, setOpenNowOnly] = useState(false);

  const [osmPlaces, setOsmPlaces] = useState<HalalPlace[]>([]);
  const [communityPlaces, setCommunityPlaces] = useState<HalalPlace[]>([]);
  // Admin-managed "Verified by Halalk" places (shown first, with a badge)
  const [verifiedMapPlaces, setVerifiedMapPlaces] = useState<HalalPlace[]>(() =>
    toMapPlaces(getCachedVerifiedPlaces())
  );
  const [hasSearchedOsm, setHasSearchedOsm] = useState(false);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const [zoomPromptVisible, setZoomPromptVisible] = useState(false);

  // Nominatim search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [searchResults, setSearchResults] = useState<NominatimSearchResult[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedPlace, setSelectedPlace] = useState<HalalPlace | null>(null);
  const [voteNotice, setVoteNotice] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => onAuthStateChanged(auth, () => void isCurrentUserAdmin().then(setIsAdmin)), []);
  const [sheetExpanded, setSheetExpanded] = useState(true);

  // Add Place Form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [pickingOnMap, setPickingOnMap] = useState(false);
  const [newPlaceCoords, setNewPlaceCoords] = useState<{ lat: number; lng: number }>(
    MAP_CONFIG.worldCenter
  );
  const [newName, setNewName] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newType, setNewType] = useState<HalalPlaceType>('restaurant');
  const [newLevel, setNewLevel] = useState<HalalLevel>('halal_options');
  const [newAddress, setNewAddress] = useState('');
  const [newHours, setNewHours] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newCertPhoto, setNewCertPhoto] = useState('');
  const [submittingPlace, setSubmittingPlace] = useState(false);
  const [addFormNotice, setAddFormNotice] = useState<string | null>(null);
  // A short link was pasted and no spot chosen since: the pin would be a wrong guess.
  const [pinMissing, setPinMissing] = useState(false);

  const pickingOnMapRef = useRef(false);
  useEffect(() => {
    pickingOnMapRef.current = pickingOnMap;
  }, [pickingOnMap]);

  const executeOverpassSearch = useCallback(
    async (
      lat: number,
      lng: number,
      zoomLevel: number,
      forceRefresh = false
    ) => {
      if (zoomLevel < OVERPASS_MIN_ZOOM) {
        setZoomPromptVisible(true);
        return;
      }
      if (searchInFlightRef.current && !forceRefresh) {
        return;
      }

      searchInFlightRef.current = true;
      setZoomPromptVisible(false);
      setLoadingPlaces(true);
      setMapNotice(null);

      try {
        const radiusMeters = radiusMetersForZoom(zoomLevel);
        const [overpassRes, community] = await Promise.all([
          fetchOverpassHalalPlaces({
            lat,
            lng,
            radiusMeters,
            forceRefresh,
          }),
          fetchCommunityPlaces(),
        ]);

        if (!overpassRes.aborted) {
          setOsmPlaces(overpassRes.places);
          setCommunityPlaces(community);
          setHasSearchedOsm(true);
        }
      } catch {
        setHasSearchedOsm(true);
        setMapNotice(t.networkError);
      } finally {
        searchInFlightRef.current = false;
        setLoadingPlaces(false);
      }
    },
    [t.networkError]
  );

  const triggerDebouncedAreaSearch = useCallback(
    (lat: number, lng: number, zoomLevel: number, forceRefresh = false) => {
      if (zoomLevel < OVERPASS_MIN_ZOOM) {
        setZoomPromptVisible(true);
        return;
      }
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
      searchDebounceRef.current = setTimeout(() => {
        void executeOverpassSearch(lat, lng, zoomLevel, forceRefresh);
      }, 260);
    },
    [executeOverpassSearch]
  );

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, []);

  // Initialize Leaflet Map once (starts at world view, no Tokyo default)
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [MAP_CONFIG.worldCenter.lat, MAP_CONFIG.worldCenter.lng],
      zoom: MAP_CONFIG.worldZoom,
      minZoom: 2,
      maxZoom: MAP_CONFIG.maxZoom,
      worldCopyJump: true,
      zoomControl: true,
    });

    L.tileLayer(MAP_CONFIG.tileUrl, {
      attribution: MAP_CONFIG.tileAttribution,
      maxZoom: MAP_CONFIG.maxZoom,
    }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = markersGroup;

    map.on('moveend zoomend', () => {
      const c = map.getCenter();
      const z = map.getZoom();
      setMapCenter({ lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)) });
      setMapZoom(z);
      if (z >= OVERPASS_MIN_ZOOM) {
        setZoomPromptVisible(false);
      }
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickingOnMapRef.current) {
        setNewPlaceCoords({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
        setPickingOnMap(false);
        setPinMissing(false);
      }
    });

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
      pickerMarkerRef.current = null;
    };
  }, []);

  // Load community places on mount and request geolocation
  useEffect(() => {
    void fetchCommunityPlaces().then(setCommunityPlaces).catch(() => {});
    void fetchActiveVerifiedPlaces()
      .then((list) => setVerifiedMapPlaces(toMapPlaces(list)))
      .catch(() => {});

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('denied');
      return;
    }

    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled) return;
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setGeoStatus('granted');
        setUserCoords(coords);
        setLocatedCoords(coords);
        setMapCenter(coords);
        setNewPlaceCoords(coords);
        setMapZoom(MAP_CONFIG.focusedZoom);
        mapInstanceRef.current?.setView(
          [coords.lat, coords.lng],
          MAP_CONFIG.focusedZoom,
          { animate: true }
        );
        void executeOverpassSearch(coords.lat, coords.lng, MAP_CONFIG.focusedZoom);
      },
      () => {
        if (cancelled) return;
        setGeoStatus('denied');
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 120_000 }
    );

    return () => {
      cancelled = true;
    };
  }, [executeOverpassSearch]);

  // Draw user blue dot if geolocation granted
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userCoords) {
      userMarkerRef.current = L.circleMarker([userCoords.lat, userCoords.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#0ea5e9',
        fillOpacity: 1,
      })
        .bindTooltip(lang === 'ar' ? 'موقعك الحالي' : 'Your location')
        .addTo(map);
    }
  }, [userCoords, lang]);

  // Reference point for distance calculation & sorting
  const distanceReference = userCoords ?? locatedCoords ?? mapCenter;

  // Center used for Google Maps search chips (null when location is unknown -> opens without @lat,lng)
  const googleSearchCenter = userCoords ?? locatedCoords;

  const filteredAndSortedPlaces = useMemo(() => {
    const merged = [...verifiedMapPlaces, ...communityPlaces, ...osmPlaces];
    const filtered = merged.filter((p) => {
      // Hotels have no chip of their own, so the chips never hide them.
      if (ALL_CATEGORIES.includes(p.type) && !enabledCategories.has(p.type)) return false;
      if (listCategoryFilter !== 'all' && p.type !== listCategoryFilter) return false;
      if (levelFilter !== 'all' && publicHalalLevel(p) !== levelFilter) return false;
      if (openNowOnly && isOpenNow(p.opening_hours) !== true) return false;
      return true;
    });

    return sortVerifiedFirst(
      filtered.map((place) => ({
        place,
        distanceKm: calculateDistanceKm(
          distanceReference.lat,
          distanceReference.lng,
          place.lat,
          place.lng
        ),
      }))
    );
  }, [
    verifiedMapPlaces,
    communityPlaces,
    osmPlaces,
    enabledCategories,
    listCategoryFilter,
    levelFilter,
    openNowOnly,
    distanceReference.lat,
    distanceReference.lng,
  ]);

  // Sync Leaflet markers
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const { place } of filteredAndSortedPlaces) {
      if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) continue;
      const isSelected = selectedPlace?.id === place.id;
      const marker = L.marker([place.lat, place.lng], {
        icon: createCategoryPinIcon(place.type, isSelected, place.source === 'halalk'),
        zIndexOffset: isSelected ? 600 : place.source === 'halalk' ? 300 : 0,
      });
      marker.on('click', () => {
        if (pickingOnMapRef.current) return;
        setSelectedPlace(place);
        setVoteNotice(null);
      });
      const label = place.name_ja || place.name_en || place.name_ar;
      if (label) {
        marker.bindTooltip(label, { direction: 'top', offset: [0, -12] });
      }
      marker.addTo(group);
    }
  }, [filteredAndSortedPlaces, selectedPlace]);

  // Temporary pin while adding a community place
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.remove();
      pickerMarkerRef.current = null;
    }
    if (showAddForm) {
      const m = L.marker([newPlaceCoords.lat, newPlaceCoords.lng], {
        icon: L.divIcon({
          html: `<div style="width:32px;height:32px;border-radius:9999px;background:#0f172a;border:3px solid #14b8a6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:17px;box-shadow:0 3px 10px rgba(0,0,0,0.4);">+</div>`,
          className: '',
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        }),
      }).addTo(map);
      pickerMarkerRef.current = m;
    }
  }, [showAddForm, newPlaceCoords]);

  const panToCoordinates = (
    lat: number,
    lng: number,
    zoom = MAP_CONFIG.focusedZoom,
    runSearch = true
  ) => {
    const next = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    setLocatedCoords(next);
    setMapCenter(next);
    setNewPlaceCoords(next);
    setMapZoom(zoom);
    mapInstanceRef.current?.setView([lat, lng], zoom, { animate: true });
    if (runSearch) {
      triggerDebouncedAreaSearch(lat, lng, zoom);
    }
  };

  // Debounced worldwide Nominatim search (max 1 req/sec enforced in service)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearchingLocation(true);
      searchNominatimPlaces(trimmed, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setSearchResults(res);
        })
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted) setSearchingLocation(false);
        });
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const handleManualSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchingLocation(true);
    try {
      const results = await searchNominatimPlaces(searchQuery);
      setSearchResults(results);
      if (results[0]) {
        panToCoordinates(results[0].lat, results[0].lng, MAP_CONFIG.focusedZoom, true);
        setSearchResults([]);
      }
    } finally {
      setSearchingLocation(false);
    }
  };

  const handleNearMe = () => {
    if (!navigator.geolocation) {
      setGeoStatus('denied');
      searchInputRef.current?.focus();
      return;
    }
    setLoadingPlaces(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setGeoStatus('granted');
        setUserCoords(coords);
        panToCoordinates(coords.lat, coords.lng, MAP_CONFIG.focusedZoom, true);
      },
      () => {
        setLoadingPlaces(false);
        setGeoStatus('denied');
        searchInputRef.current?.focus();
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSearchThisArea = () => {
    const map = mapInstanceRef.current;
    const c = map ? map.getCenter() : mapCenter;
    const z = map ? map.getZoom() : mapZoom;
    if (z < OVERPASS_MIN_ZOOM) {
      setZoomPromptVisible(true);
      return;
    }
    setLocatedCoords({ lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)) });
    triggerDebouncedAreaSearch(c.lat, c.lng, z, true);
  };

  const handleZoomInToSearch = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const c = map.getCenter();
    const targetZoom = 13;
    map.setView([c.lat, c.lng], targetZoom, { animate: true });
    setMapZoom(targetZoom);
    setZoomPromptVisible(false);
    setLocatedCoords({ lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)) });
    triggerDebouncedAreaSearch(c.lat, c.lng, targetZoom);
  };

  const toggleCategoryChip = (cat: HalalPlaceType) => {
    setEnabledCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const handleVote = async (voteType: 'confirm' | 'report') => {
    if (!selectedPlace) return;
    const res = await voteOnPlace(selectedPlace, voteType);
    if (res.alreadyVoted) {
      setVoteNotice(
        lang === 'ar'
          ? 'لقد قمت بالتصويت على هذا المكان مسبقاً.'
          : 'You have already voted on this place.'
      );
      return;
    }
    setSelectedPlace(res.updated);
    if (res.updated.source === 'user') {
      setCommunityPlaces((prev) =>
        prev.map((p) => (p.id === res.updated.id ? res.updated : p))
      );
    } else {
      setOsmPlaces((prev) =>
        prev.map((p) => (p.id === res.updated.id ? res.updated : p))
      );
    }
    setVoteNotice(
      res.anonymousBlocked
        ? t.mapAnonBlockedNote
        : voteType === 'confirm'
        ? t.confirmedThanks
        : t.reportedThanks
    );
  };

  const handleAdminVerify = async (verified: boolean) => {
    if (!selectedPlace) return;
    try {
      const updated = await setPlaceVerified(selectedPlace, verified);
      setSelectedPlace(updated);
      setCommunityPlaces((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setVoteNotice(null);
    } catch {
      setVoteNotice(t.contactErrFailed);
    }
  };

  const handleAddPlaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() && !newNameEn.trim()) return;
    if (pinMissing) {
      setAddFormNotice(t.locShortUnreadable);
      return;
    }

    setSubmittingPlace(true);
    setAddFormNotice(null);
    try {
      const result = await addCommunityPlace({
        name_ja: newName.trim() || newNameEn.trim(),
        name_en: newNameEn.trim() || newName.trim(),
        name_ar: '',
        type: newType,
        lat: newPlaceCoords.lat,
        lng: newPlaceCoords.lng,
        address: newAddress.trim(),
        halal_level: newLevel,
        opening_hours: newHours.trim() || undefined,
        notes: newNotes.trim(),
        certificate_photo: newCertPhoto || undefined,
      });

      setCommunityPlaces((prev) => [result.place, ...prev]);
      setSelectedPlace(result.place);
      setShowAddForm(false);
      setPickingOnMap(false);
      setNewName('');
      setNewNameEn('');
      setNewAddress('');
      setNewHours('');
      setNewNotes('');
      setNewCertPhoto('');

      if (result.rateLimited) {
        setMapNotice(t.mapRateLimitNote);
      } else if (result.anonymousBlocked) {
        setMapNotice(t.mapAnonBlockedNote);
      }
    } finally {
      setSubmittingPlace(false);
    }
  };

  const categoryLabel = (type: HalalPlaceType) => {
    switch (type) {
      case 'restaurant':
        return t.mapCatRestaurants;
      case 'store':
        return t.mapCatStores;
      case 'mosque':
        return t.mapCatMosques;
      case 'prayer_room':
        return t.mapCatPrayerRooms;
      case 'hotel':
        return t.mapCatHotels;
    }
  };

  const singleTypeLabel = (type: HalalPlaceType) => {
    switch (type) {
      case 'restaurant':
        return t.mapTypeRestaurant;
      case 'store':
        return t.mapTypeStore;
      case 'mosque':
        return t.mapTypeMosque;
      case 'prayer_room':
        return t.mapTypePrayerRoom;
      case 'hotel':
        return t.mapTypeHotel;
    }
  };

  const levelLabel = (lvl: HalalLevel) => {
    switch (lvl) {
      case 'certified':
        return t.mapLevelCertified;
      case 'muslim_friendly':
        return t.mapLevelMuslimFriendly;
      case 'halal_options':
        return t.mapLevelHalalOptions;
      case 'unverified':
        return t.mapLevelUnverified;
    }
  };

  const osmBadgeText = (badge?: OsmPlaceBadge, fallbackType?: HalalPlaceType) => {
    if (badge === 'tagged_halal') return t.mapOsmBadgeTagged;
    if (badge === 'name_match') return t.mapOsmBadgeNameOnly;
    if (badge === 'mosque' || fallbackType === 'mosque') return t.mapOsmBadgeMosque;
    if (badge === 'prayer_room' || fallbackType === 'prayer_room')
      return t.mapOsmBadgePrayerRoom;
    return t.mapOsmBadgeNameOnly;
  };

  const placeBadgeStyle = (place: HalalPlace) => {
    if (place.source === 'halalk') {
      return {
        text: `✓ ${t.verifiedByHalalk}`,
        cls: 'bg-amber-100 text-amber-950 border-amber-400',
      };
    }
    if (place.source === 'osm') {
      if (place.osm_badge === 'tagged_halal') {
        return {
          text: osmBadgeText(place.osm_badge, place.type),
          cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
        };
      }
      if (place.osm_badge === 'mosque' || place.type === 'mosque') {
        return {
          text: t.mapOsmBadgeMosque,
          cls: 'bg-violet-100 text-violet-900 border-violet-300',
        };
      }
      if (place.osm_badge === 'prayer_room' || place.type === 'prayer_room') {
        return {
          text: t.mapOsmBadgePrayerRoom,
          cls: 'bg-teal-100 text-teal-900 border-teal-300',
        };
      }
      return {
        text: t.mapOsmBadgeNameOnly,
        cls: 'bg-amber-100 text-amber-950 border-amber-300',
      };
    }

    return {
      text: levelLabel(publicHalalLevel(place)),
      cls: LEVEL_COLORS[publicHalalLevel(place)].badgeCls,
    };
  };

  const renderGoogleMapsChips = (compact = false) => (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      {GOOGLE_MAPS_SEARCH_GROUPS.map((group) => (
        <div key={group.category} className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
            <CategoryIcon type={group.category} className="w-3.5 h-3.5 text-slate-500" />
            <span>{categoryLabel(group.category)}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {group.terms.map((term) => (
              <a
                key={`${group.category}-${term}`}
                href={buildGoogleMapsSearchUrl(term, googleSearchCenter)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-teal-600 hover:bg-teal-50 text-xs font-semibold text-slate-800 transition-colors inline-flex items-center gap-1.5"
              >
                <span>{term}</span>
                <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  const osmReturnedNothing = hasSearchedOsm && osmPlaces.length === 0 && !loadingPlaces;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 transition-colors"
            aria-label={t.backBtn}
          >
            <BackIcon className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-teal-700" aria-hidden="true" />
              <span>{t.mapTitle}</span>
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">{t.mapSubtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNearMe}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-bold hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>{t.mapNearMeBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const c = mapInstanceRef.current?.getCenter();
              if (c) {
                setNewPlaceCoords({
                  lat: Number(c.lat.toFixed(6)),
                  lng: Number(c.lng.toFixed(6)),
                });
              }
              setShowAddForm((prev) => !prev);
              setPickingOnMap(false);
              setPinMissing(false);
              setAddFormNotice(null);
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-bold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{t.mapAddPlaceBtn}</span>
          </button>
        </div>
      </div>

      {/* Geolocation Denied / Unavailable Banner + Worldwide Nominatim Search + Category Chips */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        {geoStatus === 'denied' && !locatedCoords && (
          <div className="rounded-2xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs font-semibold text-sky-950 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
            <span>{t.mapGeoDeniedBanner}</span>
          </div>
        )}

        <div className="relative">
          <form
            onSubmit={handleManualSearchSubmit}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.mapSearchPlaceholder}
                aria-label={t.mapSearchPlaceholder}
                className="w-full min-h-[44px] ps-10 pe-4 py-2 rounded-xl border border-slate-300 bg-slate-50/50 text-sm focus:bg-white focus:border-teal-700 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchingLocation || !searchQuery.trim()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              {searchingLocation && (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              )}
              <span>{t.mapSearchBtn}</span>
            </button>
          </form>

          {searchResults.length > 0 && (
            <ul className="mt-2 rounded-2xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100 overflow-hidden">
              {searchResults.map((res, idx) => (
                <li key={`${res.lat}-${res.lng}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => {
                      panToCoordinates(res.lat, res.lng, MAP_CONFIG.focusedZoom, true);
                      setSearchResults([]);
                    }}
                    className="w-full px-4 py-2.5 text-start text-xs sm:text-sm text-slate-800 hover:bg-teal-50 transition-colors flex items-center gap-2"
                  >
                    <MapPin className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span className="truncate">{res.displayName}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Multi-select Category Chips (all ON by default, distinct color & icon) */}
        <div
          role="group"
          aria-label={t.mapFilterAllTypes}
          className="flex flex-wrap items-center gap-2"
        >
          {ALL_CATEGORIES.map((cat) => {
            const active = enabledCategories.has(cat);
            const meta = CATEGORY_META[cat];
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCategoryChip(cat)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap ${
                  active
                    ? meta.chipActiveCls
                    : 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    background: active ? 'rgba(255,255,255,0.2)' : meta.hex,
                    color: '#ffffff',
                  }}
                >
                  <CategoryIcon type={cat} className="w-3 h-3" />
                </span>
                <span>{categoryLabel(cat)}</span>
              </button>
            );
          })}

          <span className="text-xs font-semibold text-slate-500 ms-auto tabular-nums">
            {loadingPlaces
              ? t.mapLoadingPlaces
              : `${filteredAndSortedPlaces.length} ${t.mapPlacesShown}`}
          </span>
        </div>
      </section>

      {/* Prominent "Search on Google Maps" Row */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>{t.mapGoogleRowTitle}</span>
          </h2>
          <span className="text-[11px] font-semibold text-slate-600">
            {t.mapGoogleDisclaimer}
          </span>
        </div>
        {renderGoogleMapsChips()}
      </section>

      {mapNotice && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 font-semibold">
          {mapNotice}
        </div>
      )}

      {pickingOnMap && (
        <div className="rounded-2xl bg-teal-700 text-white p-3.5 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
          <span>{t.mapPickingHint}</span>
          <button
            type="button"
            onClick={() => setPickingOnMap(false)}
            className="px-3 py-1 rounded-lg bg-white/20 text-xs"
          >
            {t.closeBtn}
          </button>
        </div>
      )}

      {/* Add Community Place Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddPlaceSubmit}
          className="rounded-3xl bg-white border-2 border-teal-600 p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">{t.mapAddPlaceTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setPickingOnMap(false);
              }}
              aria-label={t.closeBtn}
              className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-100 flex items-center justify-center hover:bg-slate-200"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-semibold text-amber-950 space-y-1">
            <p>{t.mapUnverifiedNote}</p>
            <p className="text-[11px] font-medium">{t.mapMuslimOwnedClarification}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.mapPlaceNameLabel}
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例: ハラールラーメン / Al-Noor Kitchen"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-jp focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                English Name (optional)
              </label>
              <input
                type="text"
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                placeholder="e.g. Al-Noor Halal Restaurant"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as HalalPlaceType)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="restaurant">{t.mapTypeRestaurant}</option>
                <option value="store">{t.mapTypeStore}</option>
                <option value="mosque">{t.mapTypeMosque}</option>
                <option value="prayer_room">{t.mapTypePrayerRoom}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Halal Level
              </label>
              <select
                value={newLevel}
                onChange={(e) => setNewLevel(e.target.value as HalalLevel)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="certified">{t.mapLevelCertified}</option>
                <option value="muslim_friendly">{t.mapLevelMuslimFriendly}</option>
                <option value="halal_options">{t.mapLevelHalalOptions}</option>
                <option value="unverified">{t.mapLevelUnverified}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.mapPlaceAddressLabel}
              </label>
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.mapPlaceHoursLabel}
              </label>
              <input
                type="text"
                value={newHours}
                onChange={(e) => setNewHours(e.target.value)}
                placeholder="11:00-22:00"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-code"
              />
            </div>
          </div>

          <MapLinkField
            lang={lang}
            hasPoint={!pinMissing}
            onPoint={(point, info) => {
              setNewPlaceCoords(point);
              setPinMissing(false);
              setAddFormNotice(null);
              mapInstanceRef.current?.setView([point.lat, point.lng], 16, { animate: true });
              if (info.name) setNewName((prev) => (prev.trim() ? prev : info.name.slice(0, 200)));
            }}
            onLinkOnly={(url) => setPinMissing(url !== '')}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <span className="text-xs text-slate-700">{t.locPinHint}</span>
            <button
              type="button"
              onClick={() => setPickingOnMap(true)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 inline-flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.mapPickOnMapBtn}</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t.mapPlaceNotesLabel}
            </label>
            <textarea
              rows={2}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer inline-flex items-center gap-2">
              <Camera className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>{t.mapCertPhotoLabel}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    void compressCertificatePhoto(f).then(setNewCertPhoto).catch(() => {});
                  }
                }}
              />
            </label>
            {newCertPhoto && (
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Photo ready
              </span>
            )}
          </div>

          {addFormNotice && (
            <div className="text-xs text-rose-700 font-semibold">{addFormNotice}</div>
          )}

          <button
            type="submit"
            disabled={submittingPlace}
            className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
          >
            {submittingPlace && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{t.mapSubmitPlaceBtn}</span>
          </button>
        </form>
      )}

      {/* Map + Selected Card & Distance-Sorted Bottom-Sheet List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div
            className={`relative rounded-3xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm ${
              pickingOnMap ? 'cursor-crosshair ring-2 ring-teal-600' : ''
            }`}
          >
            {/* Floating "Search this area" button over map */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[450] flex flex-col items-center gap-2 w-[calc(100%-6rem)] max-w-xs pointer-events-none">
              <button
                type="button"
                onClick={handleSearchThisArea}
                disabled={loadingPlaces}
                className="pointer-events-auto min-h-[40px] px-4 py-2 rounded-full bg-slate-900/95 text-white text-xs font-bold shadow-lg hover:bg-slate-800 disabled:opacity-70 transition-all inline-flex items-center gap-2 backdrop-blur-sm"
              >
                {loadingPlaces ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{t.mapSearchAreaBtn}</span>
              </button>

              {zoomPromptVisible && mapZoom < OVERPASS_MIN_ZOOM && (
                <div className="pointer-events-auto rounded-2xl bg-white/95 backdrop-blur-md border border-amber-300 shadow-lg px-3.5 py-2.5 text-center space-y-2">
                  <p className="text-[11px] font-semibold text-slate-800 leading-snug">
                    {t.mapZoomInPrompt}
                  </p>
                  <button
                    type="button"
                    onClick={handleZoomInToSearch}
                    className="min-h-[32px] px-3 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-bold hover:bg-teal-800 inline-flex items-center gap-1"
                  >
                    <ZoomIn className="w-3 h-3" aria-hidden="true" />
                    <span>{t.mapZoomInBtn}</span>
                  </button>
                </div>
              )}
            </div>

            <div
              ref={mapContainerRef}
              data-testid="halal-leaflet-map"
              className="w-full h-[360px] sm:h-[460px] z-0"
            />
          </div>

          {/* Community Halal Level Legend + Clarification */}
          <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 text-emerald-900">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                <span>{t.mapLevelCertified}</span>
              </span>
              <span className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1.5 text-blue-900">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" aria-hidden="true" />
                <span>{t.mapLevelMuslimFriendly}</span>
              </span>
              <span className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1.5 text-amber-900">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" aria-hidden="true" />
                <span>{t.mapLevelHalalOptions}</span>
              </span>
              <span className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500" aria-hidden="true" />
                <span>{t.mapLevelUnverified}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-600">{t.mapMuslimOwnedClarification}</p>
          </div>
        </div>

        {/* Selected Place Detail Card + Distance-Sorted Bottom-Sheet List */}
        <div className="lg:col-span-5 space-y-4">
          {selectedPlace && (
            <article
              data-testid="place-detail-card"
              className="rounded-3xl bg-white border-2 border-slate-900 p-5 space-y-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 ${
                        CATEGORY_META[selectedPlace.type].badgeCls
                      }`}
                    >
                      <CategoryIcon type={selectedPlace.type} className="w-3 h-3" />
                      <span>{singleTypeLabel(selectedPlace.type)}</span>
                    </span>

                    {(() => {
                      const b = placeBadgeStyle(selectedPlace);
                      return (
                        <span
                          className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${b.cls}`}
                        >
                          {b.text}
                        </span>
                      );
                    })()}

                    {selectedPlace.source === 'user' && (
                      <span className="px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-600">
                        {selectedPlace.status === 'verified'
                          ? t.placeVerified
                          : t.placeNotReviewed}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-extrabold text-slate-900 font-jp pt-0.5">
                    {selectedPlace.name_ja || selectedPlace.name_en || selectedPlace.name_ar}
                  </h2>
                  {selectedPlace.name_en &&
                    selectedPlace.name_en !== selectedPlace.name_ja && (
                      <div className="text-sm font-semibold text-slate-700">
                        {selectedPlace.name_en}
                      </div>
                    )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlace(null)}
                  aria-label={t.closeBtn}
                  className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-100 flex items-center justify-center hover:bg-slate-200 shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {selectedPlace.address && (
                <p className="text-xs text-slate-700 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{selectedPlace.address}</span>
                </p>
              )}

              {selectedPlace.opening_hours && (
                <p className="text-xs text-slate-700 flex items-center gap-1.5 font-mono-code">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>{selectedPlace.opening_hours}</span>
                </p>
              )}

              {selectedPlace.notes && (
                <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100">
                  {selectedPlace.notes}
                </p>
              )}

              {selectedPlace.source === 'halalk' && (selectedPlace.phone || selectedPlace.link) && (
                <div className="flex flex-wrap gap-2">
                  {selectedPlace.phone && (
                    <a
                      href={`tel:${selectedPlace.phone.replace(/\s+/g, '')}`}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-100"
                      dir="ltr"
                    >
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{selectedPlace.phone}</span>
                    </a>
                  )}
                  {selectedPlace.link && (
                    <a
                      href={selectedPlace.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-100"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.homePlacesLink}</span>
                    </a>
                  )}
                </div>
              )}

              {selectedPlace.certificate_photo && (
                <img
                  src={selectedPlace.certificate_photo}
                  alt="Halal certificate or menu"
                  className="w-full max-h-40 object-contain rounded-xl border border-slate-200 bg-slate-50"
                />
              )}

              {/* Primary Actions: Open in Google Maps + Show to staff (restaurants & stores ONLY) */}
              <div
                className={`grid gap-2.5 ${
                  selectedPlace.type === 'restaurant' || selectedPlace.type === 'store'
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1'
                }`}
              >
                <a
                  href={buildGoogleMapsPinUrl(selectedPlace.lat, selectedPlace.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 transition-colors flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.mapOpenInGoogleMaps}</span>
                </a>

                {(selectedPlace.type === 'restaurant' ||
                  selectedPlace.type === 'store') && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenRestaurantMode(
                        selectedPlace.name_ja || selectedPlace.name_en
                      )
                    }
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.mapShowToStaffBtn}</span>
                  </button>
                )}
              </div>

              {/* Confirm / Report wrong info (not for admin-verified places) */}
              {selectedPlace.source === 'halalk' ? (
                <>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 text-xs font-bold text-amber-900">
                    <BadgeCheck className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>{t.verifiedByHalalk}</span>
                  </div>
                  <PlaceRatingsBlock key={selectedPlace.id} lang={lang} placeId={selectedPlace.id.replace(/^halalk-/, '')} />
                </>
              ) : (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={Boolean(getUserVoteForPlace(selectedPlace.id))}
                  onClick={() => void handleVote('confirm')}
                  className="min-h-[40px] flex-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.mapConfirmAccurateBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(getUserVoteForPlace(selectedPlace.id))}
                  onClick={() => void handleVote('report')}
                  className="min-h-[40px] flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-rose-50 hover:text-rose-800 hover:border-rose-200 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.mapReportWrongBtn}</span>
                </button>
              </div>
              )}

              {isAdmin && selectedPlace.source === 'user' && (
                <button
                  type="button"
                  onClick={() => void handleAdminVerify(selectedPlace.status !== 'verified')}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  {selectedPlace.status === 'verified'
                    ? t.adminUnverifyPlace
                    : `${t.adminVerifyPlace} (${levelLabel(selectedPlace.halal_level)})`}
                </button>
              )}

              {voteNotice && (
                <div className="rounded-xl bg-teal-50 border border-teal-200 px-3 py-2 text-xs font-semibold text-teal-900">
                  {voteNotice}
                </div>
              )}
            </article>
          )}

          {/* Bottom-Sheet List (sorted by distance, with filters + empty state) */}
          <section
            data-testid="places-bottom-sheet"
            className="rounded-t-3xl lg:rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden"
          >
            {/* Mobile Sheet Grab Handle + Header */}
            <div className="p-4 border-b border-slate-100 space-y-3">
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto lg:hidden" />

              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <span>{t.mapListSheetTitle}</span>
                  <span className="text-xs font-bold text-slate-500 tabular-nums">
                    ({filteredAndSortedPlaces.length})
                  </span>
                </h2>

                <button
                  type="button"
                  onClick={() => setSheetExpanded((prev) => !prev)}
                  className="lg:hidden min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1"
                >
                  <span>
                    {sheetExpanded ? t.mapListCollapseBtn : t.mapListExpandBtn}
                  </span>
                  {sheetExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* List Filters: Category, Halal Level, Open Now */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter list by category"
                  value={listCategoryFilter}
                  onChange={(e) =>
                    setListCategoryFilter(e.target.value as 'all' | HalalPlaceType)
                  }
                  className="min-h-[38px] px-2.5 py-1 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:border-teal-700 focus:outline-none"
                >
                  <option value="all">{t.mapFilterAllTypes}</option>
                  <option value="restaurant">{t.mapCatRestaurants}</option>
                  <option value="store">{t.mapCatStores}</option>
                  <option value="mosque">{t.mapCatMosques}</option>
                  <option value="prayer_room">{t.mapCatPrayerRooms}</option>
                </select>

                <select
                  aria-label="Filter list by halal level"
                  value={levelFilter}
                  onChange={(e) =>
                    setLevelFilter(e.target.value as 'all' | HalalLevel)
                  }
                  className="min-h-[38px] px-2.5 py-1 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:border-teal-700 focus:outline-none"
                >
                  <option value="all">{t.mapLevelAll}</option>
                  <option value="certified">{t.mapLevelCertified}</option>
                  <option value="muslim_friendly">{t.mapLevelMuslimFriendly}</option>
                  <option value="halal_options">{t.mapLevelHalalOptions}</option>
                  <option value="unverified">{t.mapLevelUnverified}</option>
                </select>

                <button
                  type="button"
                  aria-pressed={openNowOnly}
                  onClick={() => setOpenNowOnly((prev) => !prev)}
                  className={`min-h-[38px] px-3 py-1 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-1.5 ${
                    openNowOnly
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                      : 'bg-slate-50 border-slate-300 text-slate-600'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.mapOpenNowFilter}</span>
                </button>
              </div>
            </div>

            {sheetExpanded && (
              <div className="p-4 space-y-2.5 max-h-[460px] overflow-y-auto">
                {loadingPlaces ? (
                  <div className="py-8 text-center text-xs sm:text-sm text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
                    <span>{t.mapLoadingPlaces}</span>
                  </div>
                ) : filteredAndSortedPlaces.length === 0 ? (
                  hasSearchedOsm ? (
                    <div className="space-y-4 py-3">
                      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                        <p className="text-xs sm:text-sm font-bold text-slate-800">
                          {t.mapOsmEmptyState}
                        </p>
                        <p className="text-[11px] text-slate-500">{t.mapGoogleDisclaimer}</p>
                      </div>
                      {renderGoogleMapsChips(true)}
                    </div>
                  ) : (
                    <div className="py-6 px-3 text-center space-y-2">
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {t.mapPreSearchHint}
                      </p>
                    </div>
                  )
                ) : (
                  <>
                    {osmReturnedNothing && (
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 space-y-2.5 mb-2">
                        <p className="text-xs font-bold text-amber-950">
                          {t.mapOsmEmptyState}
                        </p>
                        {renderGoogleMapsChips(true)}
                      </div>
                    )}

                    {filteredAndSortedPlaces.slice(0, 60).map(({ place, distanceKm }) => {
                      const b = placeBadgeStyle(place);
                      const catMeta = CATEGORY_META[place.type];
                      const openState = isOpenNow(place.opening_hours);
                      return (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            setSelectedPlace(place);
                            setVoteNotice(null);
                            mapInstanceRef.current?.setView(
                              [place.lat, place.lng],
                              Math.max(mapZoom, 15),
                              { animate: true }
                            );
                          }}
                          className={`w-full p-3 rounded-2xl border text-start transition-colors flex items-start justify-between gap-2.5 ${
                            selectedPlace?.id === place.id
                              ? 'bg-teal-50 border-teal-600'
                              : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-jp text-sm font-bold text-slate-900 truncate">
                                {place.name_ja || place.name_en || place.name_ar}
                              </span>
                              {(userCoords || locatedCoords || mapZoom >= 6) && (
                                <span className="text-[11px] font-bold text-slate-600 tabular-nums whitespace-nowrap shrink-0">
                                  {formatDistance(distanceKm, lang)}
                                </span>
                              )}
                            </div>

                            {place.address && (
                              <div className="text-xs text-slate-500 truncate">
                                {place.address}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 ${catMeta.badgeCls}`}
                              >
                                <CategoryIcon type={place.type} className="w-2.5 h-2.5" />
                                <span>{singleTypeLabel(place.type)}</span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${b.cls}`}
                              >
                                {b.text}
                              </span>
                              {openState === true && (
                                <span className="text-[10px] font-bold text-emerald-700">
                                  · {t.mapOpenNowFilter}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Disclaimer */}
      <section className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-2.5 text-xs text-amber-950">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">{t.mapDisclaimerText}</p>
      </section>
    </div>
  );
}

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Navigation, 
  Bike, 
  Footprints, 
  Car, 
  ArrowUpDown, 
  MapPin, 
  AlertTriangle, 
  Leaf, 
  RefreshCw, 
  Sparkles,
  X,
  ShieldCheck,
  Clock,
  Search
} from 'lucide-react';
import L from 'leaflet';
import { getRouteAIBriefing } from '../../services/geminiService';
import { ContextualVayuCard } from '../ai/ContextualVayuCard';
import { CleanRouteVisual } from '../visuals/SectionVisuals';
import { VayuContextHint } from '../guide/VayuContextHint';

interface LocationHub {
  id: string;
  name: string;
  landmark: string;
  coordinates: [number, number];
  distanceKm?: number;
}

const QUICK_STARTER_HUBS: LocationHub[] = [
  { id: 'cubbon', name: 'Cubbon Park', landmark: 'Kasturba Road, Central Bengaluru', coordinates: [12.9760, 77.5990] },
  { id: 'indiranagar', name: 'Indiranagar 100ft Rd', landmark: 'Indiranagar, East Bengaluru', coordinates: [12.9780, 77.6400] },
  { id: 'lalbagh', name: 'Lalbagh Botanical Garden', landmark: 'Mavalli, South Bengaluru', coordinates: [12.9510, 77.5850] },
  { id: 'koramangala', name: 'Koramangala Sony World', landmark: '4th Block, South Bengaluru', coordinates: [12.9352, 77.6245] },
];

export type TravelMode = 'walking' | 'cycling' | 'driving';
export type RouteTier = 'clean' | 'fast' | 'balanced';

interface RouteOptionData {
  id: RouteTier;
  title: string;
  tagline: string;
  distanceKm: number;
  durationMinutes: number;
  estimatedAqi: number | null;
  aqiCategory: string;
  inhaledDoseUg: number | null;
  savingsPercent: number;
  coordinates: [number, number][];
  whyRecommended: string;
  tradeOff: string;
  severeWarning?: string | null;
  weatherCondition: string;
  isEstimated?: boolean;
  dataSourceNote?: string;
}

interface RouteAlert {
  type: 'weather' | 'pollution';
  severity: 'caution' | 'warning';
  message: string;
}

interface SmartRouteOptimizerSectionProps {
  onOpenVayuChat?: (prompt: string) => void;
  defaultTravelMode?: TravelMode;
  prefilledDestination?: {
    name: string;
    fullName?: string;
    coordinates: [number, number];
  } | null;
  onClearPrefilledDestination?: () => void;
}

async function safeParseJsonResponse(res: Response) {
  const rawText = await res.text();
  try {
    return JSON.parse(rawText);
  } catch {
    throw new Error(
      res.status >= 500
        ? `Backend API error (HTTP ${res.status}). Ensure the Vayu Sethu backend server is running.`
        : `Unexpected server response format (HTTP ${res.status}).`
    );
  }
}

export const SmartRouteOptimizerSection: React.FC<SmartRouteOptimizerSectionProps> = ({
  onOpenVayuChat,
  defaultTravelMode = 'cycling',
  prefilledDestination = null,
  onClearPrefilledDestination,
}) => {
  const [sourceQuery, setSourceQuery] = useState('Cubbon Park');
  const [destQuery, setDestQuery] = useState('Indiranagar 100ft Rd');
  const [sourceHub, setSourceHub] = useState<LocationHub>(QUICK_STARTER_HUBS[0]);
  const [destHub, setDestHub] = useState<LocationHub>(QUICK_STARTER_HUBS[1]);

  // Accept destination transfers seamlessly from Explore -> "Plan a route here"
  useEffect(() => {
    if (!prefilledDestination) return;
    const dest = prefilledDestination;
    const timer = setTimeout(() => {
      setDestQuery(dest.name);
      setDestHub({
        id: `explore-${Date.now()}`,
        name: dest.name,
        landmark: dest.fullName || dest.name,
        coordinates: dest.coordinates,
      });
      if (onClearPrefilledDestination) {
        onClearPrefilledDestination();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [prefilledDestination, onClearPrefilledDestination]);

  const [showSourceDropdown, setShowSourceDropdown] = useState(false);
  const [showDestDropdown, setShowDestDropdown] = useState(false);

  // Separate autocomplete states for Origin and Destination
  const [sourceSuggestions, setSourceSuggestions] = useState<LocationHub[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<LocationHub[]>([]);
  const [searchingSource, setSearchingSource] = useState(false);
  const [searchingDest, setSearchingDest] = useState(false);
  const [sourceSearchErr, setSourceSearchErr] = useState<string | null>(null);
  const [destSearchErr, setDestSearchErr] = useState<string | null>(null);

  const [travelMode, setTravelMode] = useState<TravelMode>(defaultTravelMode);
  const [preference, setPreference] = useState<RouteTier>('clean');
  const [selectedRouteTier, setSelectedRouteTier] = useState<RouteTier>('clean');

  const [routes, setRoutes] = useState<RouteOptionData[]>([]);
  const [routeAlert, setRouteAlert] = useState<RouteAlert | null>(null);
  const [loadingRoutes, setLoadingRoutes] = useState<boolean>(true);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [aiBriefing, setAiBriefing] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState<boolean>(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  const sourceBoxRef = useRef<HTMLDivElement>(null);
  const destBoxRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polylinesRef = useRef<{ clean?: L.Polyline; fast?: L.Polyline; balanced?: L.Polyline }>({});
  const markersRef = useRef<L.Marker[]>([]);

  // Close dropdowns cleanly on outside click (never blocks switching between source & dest inputs)
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (sourceBoxRef.current && !sourceBoxRef.current.contains(target)) {
        setShowSourceDropdown(false);
      }
      if (destBoxRef.current && !destBoxRef.current.contains(target)) {
        setShowDestDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Fetch REAL road routes from backend routing engine (OSRM + WAQI/Open-Meteo)
  const fetchRealRoutes = useCallback(async () => {
    setLoadingRoutes(true);
    setRouteError(null);

    try {
      const res = await fetch('/api/routes/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: sourceHub,
          destination: destHub,
          mode: travelMode,
          preference,
        }),
      });

      const data = await safeParseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data.error || `Routing service returned HTTP ${res.status}`);
      }

      if (Array.isArray(data.routes) && data.routes.length > 0) {
        setRoutes(data.routes);
        setRouteAlert(data.routeAlert || null);
      } else {
        throw new Error('No navigable routes found between these locations.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to retrieve real routes right now.';
      setRouteError(msg);
      setRoutes([]);
    } finally {
      setLoadingRoutes(false);
    }
  }, [sourceHub, destHub, travelMode, preference]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRealRoutes();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRealRoutes]);

  // Execute geocode query against backend Nominatim + Photon (or Google Places) API
  const runGeocodeQuery = useCallback(async (queryText: string, target: 'source' | 'dest', autoSelectTop = false) => {
    const q = queryText.trim();
    if (q.length < 2) {
      if (target === 'source') setSourceSuggestions([]);
      else setDestSuggestions([]);
      return;
    }

    if (target === 'source') {
      setSearchingSource(true);
      setSourceSearchErr(null);
    } else {
      setSearchingDest(true);
      setDestSearchErr(null);
    }

    try {
      const biasLat = sourceHub.coordinates[0];
      const biasLon = sourceHub.coordinates[1];
      const res = await fetch(`/api/routes/geocode?q=${encodeURIComponent(q)}&lat=${biasLat}&lon=${biasLon}`);
      const items = await safeParseJsonResponse(res);

      if (!res.ok) {
        throw new Error(items.error || `Search error HTTP ${res.status}`);
      }

      const mapped: LocationHub[] = Array.isArray(items)
        ? items.map((item, idx) => ({
            id: item.placeId || `geo-${target}-${idx}-${item.name}`,
            name: item.name,
            landmark: item.fullName ? item.fullName.slice(0, 75) : 'Location Match',
            coordinates: item.coordinates,
            distanceKm: item.distanceKm,
          }))
        : [];

      if (target === 'source') {
        setSourceSuggestions(mapped);
        if (autoSelectTop && mapped.length > 0) {
          setSourceHub(mapped[0]);
          setSourceQuery(mapped[0].name);
          setShowSourceDropdown(false);
        }
      } else {
        setDestSuggestions(mapped);
        if (autoSelectTop && mapped.length > 0) {
          setDestHub(mapped[0]);
          setDestQuery(mapped[0].name);
          setShowDestDropdown(false);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Location search failed.';
      if (target === 'source') {
        setSourceSearchErr(msg);
        setSourceSuggestions([]);
      } else {
        setDestSearchErr(msg);
        setDestSuggestions([]);
      }
    } finally {
      if (target === 'source') setSearchingSource(false);
      else setSearchingDest(false);
    }
  }, [sourceHub.coordinates]);

  const sourceSuggestionsCountRef = useRef(0);
  const destSuggestionsCountRef = useRef(0);
  useEffect(() => {
    sourceSuggestionsCountRef.current = sourceSuggestions.length;
    destSuggestionsCountRef.current = destSuggestions.length;
  }, [sourceSuggestions.length, destSuggestions.length]);

  // Debounced live autocomplete for Origin
  useEffect(() => {
    if (!showSourceDropdown) return;
    if (sourceQuery === sourceHub.name && sourceSuggestionsCountRef.current === 0) return;
    const timer = setTimeout(() => {
      runGeocodeQuery(sourceQuery, 'source', false);
    }, 320);
    return () => clearTimeout(timer);
  }, [sourceQuery, showSourceDropdown, sourceHub.name, runGeocodeQuery]);

  // Debounced live autocomplete for Destination
  useEffect(() => {
    if (!showDestDropdown) return;
    if (destQuery === destHub.name && destSuggestionsCountRef.current === 0) return;
    const timer = setTimeout(() => {
      runGeocodeQuery(destQuery, 'dest', false);
    }, 320);
    return () => clearTimeout(timer);
  }, [destQuery, showDestDropdown, destHub.name, runGeocodeQuery]);

  const activeRoute = routes.find((r) => r.id === selectedRouteTier) || routes[0] || null;
  const cleanRoute = routes.find((r) => r.id === 'clean');
  const fastRoute = routes.find((r) => r.id === 'fast');

  // Geolocation Handler
  const handleUseCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setRouteError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userHub: LocationHub = {
          id: 'current-gps',
          name: 'My Current Location',
          landmark: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
          coordinates: [pos.coords.latitude, pos.coords.longitude],
        };
        setSourceHub(userHub);
        setSourceQuery('My Current Location');
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setRouteError('Location permission denied. You can search for your starting location manually.');
      },
      { timeout: 8000 }
    );
  };

  // Swap Source & Destination
  const handleSwap = () => {
    const tempHub = sourceHub;
    const tempQuery = sourceQuery;
    setSourceHub(destHub);
    setSourceQuery(destQuery);
    setDestHub(tempHub);
    setDestQuery(tempQuery);
  };

  // Initialize Leaflet Map with proper React StrictMode cleanup
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: [12.9716, 77.5946],
      zoom: 13,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
    }).addTo(map);

    mapInstanceRef.current = map;
    const sizeTimer = setTimeout(() => map.invalidateSize(), 250);

    return () => {
      clearTimeout(sizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      polylinesRef.current = {};
      markersRef.current = [];
    };
  }, []);

  // Draw Real Route Polylines on Leaflet Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (polylinesRef.current.clean) polylinesRef.current.clean.remove();
    if (polylinesRef.current.fast) polylinesRef.current.fast.remove();
    if (polylinesRef.current.balanced) polylinesRef.current.balanced.remove();
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const allCoords: [number, number][] = [];

    const rtFast = routes.find((r) => r.id === 'fast');
    const rtBal = routes.find((r) => r.id === 'balanced');
    const rtClean = routes.find((r) => r.id === 'clean');

    if (rtFast && rtFast.coordinates.length > 0) {
      polylinesRef.current.fast = L.polyline(rtFast.coordinates, {
        color: selectedRouteTier === 'fast' ? '#DC2626' : '#E5989B',
        weight: selectedRouteTier === 'fast' ? 7 : 3.5,
        dashArray: selectedRouteTier === 'fast' ? undefined : '6 6',
        opacity: selectedRouteTier === 'fast' ? 0.95 : 0.65,
      }).addTo(map);
      polylinesRef.current.fast.on('click', () => setSelectedRouteTier('fast'));
      allCoords.push(...rtFast.coordinates);
    }

    if (rtBal && rtBal.coordinates.length > 0) {
      polylinesRef.current.balanced = L.polyline(rtBal.coordinates, {
        color: selectedRouteTier === 'balanced' ? '#D97706' : '#FCD34D',
        weight: selectedRouteTier === 'balanced' ? 7 : 3.5,
        opacity: selectedRouteTier === 'balanced' ? 0.95 : 0.65,
      }).addTo(map);
      polylinesRef.current.balanced.on('click', () => setSelectedRouteTier('balanced'));
      allCoords.push(...rtBal.coordinates);
    }

    if (rtClean && rtClean.coordinates.length > 0) {
      polylinesRef.current.clean = L.polyline(rtClean.coordinates, {
        color: selectedRouteTier === 'clean' ? '#003F50' : '#508F9F',
        weight: selectedRouteTier === 'clean' ? 7 : 4,
        opacity: selectedRouteTier === 'clean' ? 1.0 : 0.75,
      }).addTo(map);
      polylinesRef.current.clean.on('click', () => setSelectedRouteTier('clean'));
      allCoords.push(...rtClean.coordinates);
    }

    // Bring highlighted route polyline to front
    const selectedLine = polylinesRef.current[selectedRouteTier];
    if (selectedLine) {
      selectedLine.bringToFront();
    }

    const originIcon = L.divIcon({
      className: 'custom-route-pin',
      html: `<div style="background-color:#003F50;color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:bold;border:2.5px solid #fff;box-shadow:0 4px 10px rgba(0,63,80,0.35);">A</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    markersRef.current.push(L.marker(sourceHub.coordinates, { icon: originIcon }).bindPopup(`<b>Origin:</b> ${sourceHub.name}`).addTo(map));

    const destIcon = L.divIcon({
      className: 'custom-route-pin',
      html: `<div style="background-color:#508F9F;color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:bold;border:2.5px solid #fff;box-shadow:0 4px 10px rgba(0,63,80,0.35);">B</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    markersRef.current.push(L.marker(destHub.coordinates, { icon: destIcon }).bindPopup(`<b>Destination:</b> ${destHub.name}`).addTo(map));

    allCoords.push(sourceHub.coordinates, destHub.coordinates);
    map.invalidateSize();
    if (allCoords.length > 1) {
      map.fitBounds(L.latLngBounds(allCoords), { padding: [45, 45], maxZoom: 15 });
    }
  }, [routes, sourceHub, destHub, selectedRouteTier]);

  const handleFetchAiBriefing = async () => {
    if (!cleanRoute || !fastRoute) return;
    setLoadingAi(true);
    try {
      const modeParam = travelMode === 'cycling' ? 'cycling' : 'walking';
      const text = await getRouteAIBriefing(
        sourceHub.name,
        destHub.name,
        modeParam,
        fastRoute.estimatedAqi ?? 100,
        cleanRoute.estimatedAqi ?? 80,
        cleanRoute.savingsPercent
      );
      setAiBriefing(text);
    } catch {
      setAiBriefing('Unable to generate route commentary right now.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-7 max-w-6xl mx-auto pb-12">
      <VayuContextHint
        hintId="routes-tradeoffs"
        title="How Vayu compares clean routes"
        message="Each route weighs real road distance and transit time against estimated air exposure along its corridor, so you can choose what matters most."
      />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-teal-mist">
        <div className="flex items-center gap-4">
          <CleanRouteVisual className="w-20 h-16 hidden sm:block flex-shrink-0" />
          <div>
            <span className="text-xs uppercase tracking-widest text-teal-storm font-mono font-medium">
              OpenStreetMap Road Routing & Exposure Estimator
            </span>
            <h2
              className="text-2xl sm:text-3xl font-bold font-serif text-teal-deep"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Clean-Air Route Navigator
            </h2>
            <p className="text-xs sm:text-sm text-teal-storm mt-1">
              Type any destination (college, hospital, store branch, mall, street, or park) and select from suggestions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {loadingRoutes && (
            <span className="text-xs text-teal-storm font-mono flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-cloudWhite border border-teal-mist">
              <RefreshCw className="w-3 h-3 animate-spin text-teal-deep" />
              <span>Finding real routes...</span>
            </span>
          )}
          <button
            onClick={handleFetchAiBriefing}
            disabled={loadingAi || routes.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-semibold hover:bg-teal-storm transition-all shadow-nature-sm disabled:opacity-50 touch-manipulation"
          >
            {loadingAi ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-teal-mist" />}
            <span>Explain Route Trade-offs</span>
          </button>
        </div>
      </div>

      {/* SEARCH & CONTROL PANEL */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-mist shadow-nature space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Source Input */}
          <div className="md:col-span-5 relative" ref={sourceBoxRef}>
            <label className="block text-[11px] font-bold text-teal-storm mb-1 font-mono uppercase">
              Start Location (Origin)
            </label>
            <div className="relative flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={sourceQuery}
                  onChange={(e) => {
                    setSourceQuery(e.target.value);
                    setShowSourceDropdown(true);
                  }}
                  onFocus={() => setShowSourceDropdown(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runGeocodeQuery(sourceQuery, 'source', true);
                    }
                  }}
                  placeholder="Type start place or click GPS..."
                  className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-teal-mist text-xs sm:text-sm text-teal-deep font-medium bg-teal-cloudWhite/50 focus:ring-2 focus:ring-teal-deep focus:outline-none"
                />
                <MapPin className="w-4 h-4 text-teal-deep absolute left-3 top-3" />
                {sourceQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSourceQuery('');
                      setSourceSuggestions([]);
                      setShowSourceDropdown(true);
                    }}
                    aria-label="Clear source"
                    className="absolute right-2.5 top-2.5 p-0.5 text-teal-storm hover:text-teal-deep"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => runGeocodeQuery(sourceQuery, 'source', true)}
                title="Search start location"
                className="p-2.5 rounded-xl bg-teal-cloudWhite border border-teal-mist text-teal-deep hover:bg-teal-mist/50 flex-shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            </div>

            {showSourceDropdown && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-teal-mist rounded-2xl shadow-nature-lg z-30 max-h-64 overflow-y-auto py-1">
                <button
                  type="button"
                  onClick={() => {
                    handleUseCurrentLocation();
                    setShowSourceDropdown(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-xs flex items-center gap-2 text-teal-deep font-bold hover:bg-teal-cloudWhite border-b border-teal-mist/40"
                >
                  <Navigation className="w-3.5 h-3.5 text-teal-atmospheric" />
                  <span>{gpsLoading ? 'Detecting GPS...' : 'Use My Current Location'}</span>
                </button>

                {searchingSource && (
                  <div className="px-3.5 py-2.5 text-xs text-teal-storm flex items-center gap-2">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Searching locations for "{sourceQuery}"...</span>
                  </div>
                )}

                {sourceSearchErr && !searchingSource && (
                  <div className="px-3.5 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-2">
                    <span>{sourceSearchErr}</span>
                    <button
                      type="button"
                      onClick={() => runGeocodeQuery(sourceQuery, 'source', false)}
                      className="font-bold underline"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!searchingSource && !sourceSearchErr && sourceQuery.trim().length >= 2 && sourceSuggestions.length === 0 && (
                  <div className="px-3.5 py-3 text-xs text-teal-storm">
                    No places found matching "{sourceQuery}". Try including area or street name.
                  </div>
                )}

                {sourceSuggestions.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setSourceHub(hub);
                      setSourceQuery(hub.name);
                      setShowSourceDropdown(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs hover:bg-teal-cloudWhite text-teal-deep flex flex-col border-b border-teal-mist/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{hub.name}</span>
                      {hub.distanceKm != null && (
                        <span className="text-[10px] font-mono text-teal-storm flex-shrink-0">{hub.distanceKm} km</span>
                      )}
                    </div>
                    <span className="text-[10px] text-teal-storm truncate">{hub.landmark}</span>
                  </button>
                ))}

                {sourceQuery.trim().length === 0 && QUICK_STARTER_HUBS.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setSourceHub(hub);
                      setSourceQuery(hub.name);
                      setShowSourceDropdown(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs hover:bg-teal-cloudWhite text-teal-deep flex flex-col"
                  >
                    <span className="font-semibold">{hub.name}</span>
                    <span className="text-[10px] text-teal-storm">{hub.landmark}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Swap Button */}
          <div className="md:col-span-2 flex justify-center pt-3 sm:pt-4">
            <button
              type="button"
              onClick={handleSwap}
              className="p-2.5 rounded-xl bg-teal-cloudWhite hover:bg-teal-mist border border-teal-mist text-teal-deep transition-all shadow-sm group"
              title="Swap Start and Destination"
            >
              <ArrowUpDown className="w-4 h-4 group-hover:rotate-180 transition-transform" />
            </button>
          </div>

          {/* Destination Input (Full Searchable POI Autocomplete) */}
          <div className="md:col-span-5 relative" ref={destBoxRef}>
            <label className="block text-[11px] font-bold text-teal-storm mb-1 font-mono uppercase">
              Destination (Any Place, Address or Store)
            </label>
            <div className="relative flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={destQuery}
                  onChange={(e) => {
                    setDestQuery(e.target.value);
                    setShowDestDropdown(true);
                  }}
                  onFocus={() => setShowDestDropdown(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runGeocodeQuery(destQuery, 'dest', true);
                    }
                  }}
                  placeholder="e.g. CMRIT, D-Mart near me, Manipal Hospital..."
                  className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-teal-mist text-xs sm:text-sm text-teal-deep font-medium bg-teal-cloudWhite/50 focus:ring-2 focus:ring-teal-deep focus:outline-none"
                />
                <MapPin className="w-4 h-4 text-teal-atmospheric absolute left-3 top-3" />
                {destQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setDestQuery('');
                      setDestSuggestions([]);
                      setShowDestDropdown(true);
                    }}
                    aria-label="Clear destination"
                    className="absolute right-2.5 top-2.5 p-0.5 text-teal-storm hover:text-teal-deep"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => runGeocodeQuery(destQuery, 'dest', true)}
                title="Search destination"
                className="p-2.5 rounded-xl bg-teal-deep text-white hover:bg-teal-storm flex-shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            </div>

            {showDestDropdown && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-teal-mist rounded-2xl shadow-nature-lg z-30 max-h-64 overflow-y-auto py-1">
                {searchingDest && (
                  <div className="px-3.5 py-2.5 text-xs text-teal-storm flex items-center gap-2">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Searching places for "{destQuery}"...</span>
                  </div>
                )}

                {destSearchErr && !searchingDest && (
                  <div className="px-3.5 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-2">
                    <span>{destSearchErr}</span>
                    <button
                      type="button"
                      onClick={() => runGeocodeQuery(destQuery, 'dest', false)}
                      className="font-bold underline"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!searchingDest && !destSearchErr && destQuery.trim().length >= 2 && destSuggestions.length === 0 && (
                  <div className="px-3.5 py-3 text-xs text-teal-storm space-y-1">
                    <div>No places found matching "{destQuery}".</div>
                    <div className="text-[11px] opacity-80">Try adding the area/city name or searching a nearby street.</div>
                  </div>
                )}

                {destSuggestions.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setDestHub(hub);
                      setDestQuery(hub.name);
                      setShowDestDropdown(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs hover:bg-teal-cloudWhite text-teal-deep flex flex-col border-b border-teal-mist/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{hub.name}</span>
                      {hub.distanceKm != null && (
                        <span className="text-[10px] font-mono text-teal-storm flex-shrink-0">{hub.distanceKm} km</span>
                      )}
                    </div>
                    <span className="text-[10px] text-teal-storm truncate">{hub.landmark}</span>
                  </button>
                ))}

                {destQuery.trim().length === 0 && QUICK_STARTER_HUBS.map((hub) => (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setDestHub(hub);
                      setDestQuery(hub.name);
                      setShowDestDropdown(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs hover:bg-teal-cloudWhite text-teal-deep flex flex-col"
                  >
                    <span className="font-semibold">{hub.name}</span>
                    <span className="text-[10px] text-teal-storm">{hub.landmark}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Selected Coordinates Readout */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-teal-storm px-1">
          <span>
            Active Origin: <strong className="text-teal-deep">{sourceHub.name}</strong> ({sourceHub.coordinates[0].toFixed(4)}, {sourceHub.coordinates[1].toFixed(4)})
          </span>
          <span>
            Active Destination: <strong className="text-teal-deep">{destHub.name}</strong> ({destHub.coordinates[0].toFixed(4)}, {destHub.coordinates[1].toFixed(4)})
          </span>
        </div>

        {/* Row 2: Travel Mode & Route Preference Selectors */}
        <div className="pt-3 border-t border-teal-mist/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-teal-cloudWhite border border-teal-mist text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-teal-storm px-2">Mode:</span>
            {[
              { id: 'walking', label: 'Walking', icon: Footprints },
              { id: 'cycling', label: 'Cycling', icon: Bike },
              { id: 'driving', label: 'Driving', icon: Car },
            ].map((m) => {
              const Icon = m.icon;
              const isSelected = travelMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTravelMode(m.id as TravelMode)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all touch-manipulation ${
                    isSelected ? 'bg-teal-deep text-white shadow-sm' : 'text-teal-storm hover:text-teal-deep'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-teal-cloudWhite border border-teal-mist text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-teal-storm px-2">Priority:</span>
            {[
              { id: 'clean', label: 'Cleaner Air', icon: Leaf },
              { id: 'balanced', label: 'Balanced', icon: ShieldCheck },
              { id: 'fast', label: 'Fastest', icon: Clock },
            ].map((p) => {
              const Icon = p.icon;
              const isSelected = preference === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPreference(p.id as RouteTier);
                    setSelectedRouteTier(p.id as RouteTier);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all touch-manipulation ${
                    isSelected ? 'bg-teal-deep text-white shadow-sm' : 'text-teal-storm hover:text-teal-deep'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* CONTEXTUAL ROUTE PRECAUTION ALERT */}
      {routeAlert && !routeError && (
        <ContextualVayuCard
          mood={routeAlert.severity === 'warning' ? 'concerned' : 'idle'}
          title="Before you take this route"
          message={routeAlert.message}
          quickPrompts={[
            'Explain route precautions',
            'Should I wear a mask on this trip?',
            'Find me a cleaner route',
          ]}
          onAskVayu={(q) => onOpenVayuChat && onOpenVayuChat(`${q} (Route from ${sourceHub.name} to ${destHub.name})`)}
        />
      )}

      {/* AI ROUTE TRADE-OFF BRIEFING */}
      {aiBriefing && (
        <div className="p-4 sm:p-5 rounded-3xl bg-teal-cloudWhite border border-teal-mist shadow-nature-sm flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-2xl bg-teal-deep text-white flex items-center justify-center flex-shrink-0 shadow-sm mt-0.5">
            <Sparkles className="w-5 h-5 text-teal-mist" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-deep font-serif">Vayu AI Route Trade-Offs</span>
              <button type="button" onClick={() => setAiBriefing(null)} className="text-[11px] text-teal-storm hover:text-teal-deep">
                Dismiss
              </button>
            </div>
            <div className="text-xs sm:text-sm text-teal-deep mt-1.5 leading-relaxed whitespace-pre-line">
              {aiBriefing}
            </div>
          </div>
        </div>
      )}

      {/* HONEST ERROR NOTICE */}
      {routeError && (
        <div className="p-5 rounded-3xl bg-rose-50 border border-rose-200 text-rose-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            <div>
              <div className="text-sm font-bold">Route calculation failed</div>
              <div className="text-xs">{routeError}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchRealRoutes}
            className="px-4 py-2 rounded-xl bg-rose-900 text-white text-xs font-bold hover:bg-rose-800 flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* MAIN MAP & ALTERNATIVE ROUTE CARDS GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest text-teal-storm font-mono font-medium">
              {routes.length} Evaluated Alternatives
            </span>
            <span className="text-[10px] text-teal-storm">Click card or map line to compare</span>
          </div>

          {!loadingRoutes && routes.length === 0 && !routeError && (
            <div className="p-5 rounded-3xl bg-white border border-teal-mist text-xs text-teal-storm">
              Select an origin and destination to calculate real road alternatives.
            </div>
          )}

          {routes.map((rt) => {
            const isSelected = selectedRouteTier === rt.id;
            const isClean = rt.id === 'clean';
            const isSevere = Boolean(rt.severeWarning);

            return (
              <div
                key={rt.id}
                onClick={() => setSelectedRouteTier(rt.id)}
                className={`p-4 sm:p-5 rounded-3xl border text-left transition-all cursor-pointer select-none ${
                  isSelected
                    ? isClean
                      ? 'bg-teal-cloudWhite border-teal-deep shadow-nature ring-2 ring-teal-deep'
                      : isSevere
                      ? 'bg-rose-50/50 border-rose-500 shadow-nature ring-2 ring-rose-500'
                      : 'bg-amber-50/50 border-amber-500 shadow-nature ring-2 ring-amber-500'
                    : 'bg-white border-teal-mist hover:border-teal-blueGrey shadow-nature-sm'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-serif font-bold text-sm sm:text-base text-teal-deep">
                      {rt.title}
                    </span>
                    {isClean && (
                      <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold border border-emerald-300">
                        Recommended
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                      isSevere
                        ? 'bg-rose-100 text-rose-900 border border-rose-200'
                        : isClean
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    Est. AQI {rt.estimatedAqi != null ? `~${rt.estimatedAqi}` : 'N/A'} ({rt.aqiCategory})
                  </span>
                </div>

                <div className="flex items-baseline gap-4 py-1.5 border-y border-teal-mist/40 text-xs">
                  <div>
                    <span className="text-teal-storm text-[10px] block">Travel Time</span>
                    <strong className="text-sm font-serif text-teal-deep font-bold">{rt.durationMinutes} mins</strong>
                  </div>
                  <div>
                    <span className="text-teal-storm text-[10px] block">Distance</span>
                    <strong className="text-sm font-serif text-teal-deep font-bold">{rt.distanceKm} km</strong>
                  </div>
                  <div>
                    <span className="text-teal-storm text-[10px] block">Est. Dose</span>
                    <strong className="text-sm font-serif text-teal-deep font-bold">
                      {rt.inhaledDoseUg != null ? `~${rt.inhaledDoseUg} µg` : 'N/A'}
                    </strong>
                  </div>
                  {rt.savingsPercent > 0 && (
                    <div className="ml-auto text-right">
                      <span className="text-emerald-700 font-bold text-[11px] block">
                        -{rt.savingsPercent}% Exposure
                      </span>
                    </div>
                  )}
                </div>

                {/* Visual Air Quality Exposure Scale Bar (matching Route Comparison UI) */}
                {rt.estimatedAqi != null && (
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-medium text-teal-storm">
                      <span>Air quality along corridor</span>
                      <span className="font-mono font-bold text-teal-deep">
                        {Math.round(rt.estimatedAqi)} AQI ·{' '}
                        {rt.estimatedAqi <= 50
                          ? 'Good'
                          : rt.estimatedAqi <= 100
                          ? 'Moderate'
                          : rt.estimatedAqi <= 150
                          ? 'Elevated'
                          : 'Poor'}
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 overflow-visible">
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white border-2 border-teal-deep shadow-sm transition-all"
                        style={{
                          left: `${Math.min(96, Math.max(4, (Number(rt.estimatedAqi) / 220) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[9px] font-mono text-teal-storm/80">
                      <span>Good</span>
                      <span>Moderate</span>
                      <span>Poor</span>
                    </div>
                  </div>
                )}

                {rt.severeWarning && (
                  <div className="mt-2.5 p-2.5 rounded-xl bg-rose-100/70 border border-rose-200 flex items-start gap-2 text-xs text-rose-900">
                    <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Elevated Pollution Corridor: </span>
                      <span>{rt.severeWarning}</span>
                    </div>
                  </div>
                )}

                <div className="mt-2.5 space-y-1 text-xs text-teal-storm">
                  <p>
                    <strong className="text-teal-deep">Why:</strong> {rt.whyRecommended}
                  </p>
                  <p>
                    <strong className="text-teal-deep">Trade-off:</strong> {rt.tradeOff}
                  </p>
                  <p className="text-[11px] text-teal-storm/80 pt-1">
                    Weather: {rt.weatherCondition} • <em>Estimated from nearby monitors & atmospheric model</em>
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Column: Interactive Route Map */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-3xl bg-white border border-teal-mist p-4 shadow-nature overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 px-1">
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-teal-deep">
                  <span className="w-3.5 h-1.5 rounded-full bg-[#003F50] inline-block" /> Cleaner Air
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-amber-800">
                  <span className="w-3.5 h-1.5 rounded-full bg-[#D97706] inline-block" /> Balanced
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-rose-700">
                  <span className="w-3.5 h-1.5 rounded-full bg-[#DC2626] inline-block" /> Fastest / Elevated
                </span>
              </div>
              {activeRoute && (
                <span className="text-[11px] text-teal-storm font-mono">
                  Selected: <strong>{activeRoute.title}</strong>
                </span>
              )}
            </div>

            <div className="relative">
              <div
                ref={mapContainerRef}
                className="w-full h-[380px] sm:h-[460px] rounded-2xl border border-teal-mist z-10 overflow-hidden"
              />
              {routeError && (
                <div className="absolute inset-0 z-20 bg-white/85 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <AlertTriangle className="w-7 h-7 text-rose-600" />
                  <p className="text-sm font-bold text-teal-deep">Map route could not be drawn</p>
                  <p className="text-xs text-teal-storm max-w-sm">{routeError}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

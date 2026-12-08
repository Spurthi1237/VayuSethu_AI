import React, { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import {
  Search,
  MapPin,
  Bookmark,
  Navigation,
  RefreshCw,
  AlertCircle,
  Wind,
  Thermometer,
  Droplets,
  Sparkles,
  Check,
  Eye,
} from 'lucide-react';
import type { ActiveLocationInfo } from '../../hooks/useAirQualityData';
import type { SavedPlace, UserPreferences } from '../../utils/personalization';
import { saveUserPreferences } from '../../utils/personalization';
import { fetchLiveAirQuality } from '../../services/airQualityService';
import type { LiveAirQualityState } from '../../types/openMeteo';
import { getCPCBNAQICategory } from '../../utils/cpcbAqiCalculator';
import { VayuIllustration, type VayuIllustrationKind } from '../visuals/VayuIllustrations';
import { VayuContextHint } from '../guide/VayuContextHint';

export interface ExplorePlaceItem {
  id: string;
  name: string;
  fullName: string;
  categoryLabel: string;
  illustrationKind: VayuIllustrationKind;
  coordinates: [number, number];
  distanceKm: number;
  provider?: string;
}

interface PlaceTelemetryEntry {
  loading: boolean;
  error?: string | null;
  data?: LiveAirQualityState | null;
}

interface ExplorePlacesSectionProps {
  activeLocation: ActiveLocationInfo;
  preferences: UserPreferences;
  onPreferencesChange: (prefs: UserPreferences) => void;
  onPlanRouteToPlace: (place: {
    name: string;
    fullName: string;
    coordinates: [number, number];
  }) => void;
  onOpenVayuChat: (prompt: string) => void;
}

type DiscoveryCategory = 'parks' | 'lakes' | 'trails' | 'saved';

function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

function classifyPlace(name: string, typeRaw = ''): {
  categoryLabel: string;
  illustrationKind: VayuIllustrationKind;
} {
  const txt = `${name} ${typeRaw}`.toLowerCase();
  if (txt.includes('lake') || txt.includes('tank') || txt.includes('kere') || txt.includes('water')) {
    return { categoryLabel: 'Lake & Waterfront', illustrationKind: 'lake' };
  }
  if (txt.includes('garden') || txt.includes('botanical')) {
    return { categoryLabel: 'Botanical Garden', illustrationKind: 'garden' };
  }
  if (txt.includes('park') || txt.includes('woods') || txt.includes('forest') || txt.includes('reserve')) {
    return { categoryLabel: 'Park & Green Space', illustrationKind: 'park' };
  }
  if (txt.includes('trail') || txt.includes('walk') || txt.includes('promenade') || txt.includes('track')) {
    return { categoryLabel: 'Walking Area', illustrationKind: 'green-space' };
  }
  return { categoryLabel: 'Local Place', illustrationKind: 'city' };
}

function getPlaceSuitabilityCopy(aqi: number | null, weather: string | null | undefined, placeName: string): string {
  if (aqi == null) {
    return `Select "View conditions" to check current live air quality and weather near ${placeName}.`;
  }
  const wLower = (weather || '').toLowerCase();
  const rainHint = wLower.includes('rain') || wLower.includes('shower');
  if (aqi > 200) {
    return `Air quality around ${placeName} is Poor right now. Best to postpone strenuous outdoor plans.`;
  }
  if (aqi > 120) {
    return `Moderate particulate buildup near ${placeName}${rainHint ? ' with rain nearby' : ''}. Take light precautions if exercising.`;
  }
  if (rainHint) {
    return `Air feels comfortable around ${placeName}, though showers suggest carrying rain protection.`;
  }
  return `Conditions around ${placeName} look suitable for a relaxed walk or outdoor break right now.`;
}

export const ExplorePlacesSection: React.FC<ExplorePlacesSectionProps> = ({
  activeLocation,
  preferences,
  onPreferencesChange,
  onPlanRouteToPlace,
  onOpenVayuChat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<DiscoveryCategory>('parks');
  const [places, setPlaces] = useState<ExplorePlaceItem[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState<boolean>(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<ExplorePlaceItem | null>(null);
  const [telemetryById, setTelemetryById] = useState<Record<string, PlaceTelemetryEntry>>({});

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const loadPlaceTelemetry = useCallback(async (place: ExplorePlaceItem, force = false) => {
    setTelemetryById((prev) => {
      if (!force && prev[place.id]?.data) return prev;
      return { ...prev, [place.id]: { loading: true, error: null, data: prev[place.id]?.data } };
    });

    try {
      const data = await fetchLiveAirQuality(place.coordinates[0], place.coordinates[1]);
      setTelemetryById((prev) => ({
        ...prev,
        [place.id]: { loading: false, error: null, data },
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch air conditions right now.';
      setTelemetryById((prev) => ({
        ...prev,
        [place.id]: { loading: false, error: msg, data: null },
      }));
    }
  }, []);

  // Load real geocoded places for category tabs or custom query (never invents places)
  const fetchDiscoveryPlaces = useCallback(
    async (category: DiscoveryCategory, customQuery: string) => {
      setSearchError(null);
      const qTrim = customQuery.trim();

      if (category === 'saved' && !qTrim) {
        const mappedSaved: ExplorePlaceItem[] = preferences.savedPlaces.map((p) => {
          const cls = classifyPlace(p.name, p.tag);
          return {
            id: p.id,
            name: p.name,
            fullName: p.address || p.name,
            categoryLabel: cls.categoryLabel,
            illustrationKind: cls.illustrationKind,
            coordinates: p.coordinates,
            distanceKm: haversineKm(activeLocation.coordinates, p.coordinates),
            provider: 'Saved Places',
          };
        });
        setPlaces(mappedSaved);
        setSelectedPlace(mappedSaved[0] || null);
        setLoadingPlaces(false);
        return;
      }

      setLoadingPlaces(true);
      const queryToRun =
        qTrim.length >= 2
          ? qTrim
          : category === 'lakes'
          ? 'lake'
          : category === 'trails'
          ? 'walking trail park'
          : 'park garden';

      try {
        const [lat, lon] = activeLocation.coordinates;
        const res = await fetch(
          `/api/routes/geocode?q=${encodeURIComponent(queryToRun)}&lat=${lat}&lon=${lon}`
        );
        if (!res.ok) throw new Error(`Place lookup failed (HTTP ${res.status})`);
        const raw = await res.json();
        const list = Array.isArray(raw) ? raw : [];

        const mapped: ExplorePlaceItem[] = list.map((item, idx) => {
          const coords: [number, number] = Array.isArray(item.coordinates)
            ? [Number(item.coordinates[0]), Number(item.coordinates[1])]
            : activeLocation.coordinates;
          const cls = classifyPlace(item.name || '', item.type || '');
          return {
            id: String(item.placeId || `explore-${idx}-${coords[0].toFixed(3)}`),
            name: item.name || 'Place',
            fullName: item.fullName || item.name || 'Location details',
            categoryLabel: cls.categoryLabel,
            illustrationKind: cls.illustrationKind,
            coordinates: coords,
            distanceKm:
              typeof item.distanceKm === 'number'
                ? item.distanceKm
                : haversineKm(activeLocation.coordinates, coords),
            provider: item.provider,
          };
        });

        setPlaces(mapped);
        if (mapped.length > 0) {
          setSelectedPlace(mapped[0]);
        } else {
          setSelectedPlace(null);
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Nearby place lookup is temporarily unavailable.';
        setSearchError(msg);
        setPlaces([]);
        setSelectedPlace(null);
      } finally {
        setLoadingPlaces(false);
      }
    },
    [activeLocation.coordinates, preferences.savedPlaces]
  );

  useEffect(() => {
    void fetchDiscoveryPlaces(activeCategory, searchQuery);
    // Only auto-trigger when category or user location changes; searchQuery submits intentionally or debounced
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory, activeLocation.coordinates[0], activeLocation.coordinates[1]]);

  // Preload live telemetry smoothly for the currently selected place & top 3 visible cards
  useEffect(() => {
    if (selectedPlace) {
      void loadPlaceTelemetry(selectedPlace);
    }
    places.slice(0, 3).forEach((p) => {
      if (!telemetryById[p.id]) {
        void loadPlaceTelemetry(p);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlace?.id, places]);

  // Initialize Leaflet Discovery Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: activeLocation.coordinates,
      zoom: 12,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Discovery Map pins cleanly whenever places or selectedPlace changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds: [number, number][] = [activeLocation.coordinates];

    // User location marker
    L.circleMarker(activeLocation.coordinates, {
      radius: 7,
      color: '#FFFFFF',
      weight: 2.5,
      fillColor: '#508F9F',
      fillOpacity: 1,
    })
      .bindPopup(`<strong>${activeLocation.name}</strong><br/>Your reference point`)
      .addTo(layer);

    for (const p of places) {
      const isSelected = selectedPlace?.id === p.id;
      const entry = telemetryById[p.id]?.data;
      const aqiVal = entry?.cpcbScientificResult?.aqi ?? entry?.current?.us_aqi ?? null;
      const pinColor =
        aqiVal == null
          ? '#003F50'
          : aqiVal <= 50
          ? '#183D32'
          : aqiVal <= 100
          ? '#5B8260'
          : aqiVal <= 150
          ? '#C2873E'
          : '#B24E38';

      const marker = L.circleMarker(p.coordinates, {
        radius: isSelected ? 10 : 8,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillColor: pinColor,
        fillOpacity: 0.95,
      }).addTo(layer);

      marker.on('click', () => {
        setSelectedPlace(p);
        void loadPlaceTelemetry(p);
      });

      marker.bindTooltip(
        `${p.name}${aqiVal != null ? ` · AQI ${aqiVal}` : ''}`,
        { direction: 'top', offset: [0, -8] }
      );
      bounds.push(p.coordinates);
    }

    if (selectedPlace) {
      map.setView(selectedPlace.coordinates, 13, { animate: true });
    } else if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 13 });
    }
  }, [activeLocation.coordinates, activeLocation.name, places, selectedPlace, telemetryById, loadPlaceTelemetry]);

  const isPlaceSaved = (place: ExplorePlaceItem) =>
    preferences.savedPlaces.some(
      (s) =>
        s.name.toLowerCase() === place.name.toLowerCase() ||
        (Math.abs(s.coordinates[0] - place.coordinates[0]) < 0.002 &&
          Math.abs(s.coordinates[1] - place.coordinates[1]) < 0.002)
    );

  const handleToggleSavePlace = (place: ExplorePlaceItem) => {
    const exists = isPlaceSaved(place);
    let nextSaved: SavedPlace[];
    if (exists) {
      nextSaved = preferences.savedPlaces.filter(
        (s) =>
          s.name.toLowerCase() !== place.name.toLowerCase() &&
          !(
            Math.abs(s.coordinates[0] - place.coordinates[0]) < 0.002 &&
            Math.abs(s.coordinates[1] - place.coordinates[1]) < 0.002
          )
      );
    } else {
      const added: SavedPlace = {
        id: `place-${Date.now()}`,
        name: place.name,
        address: place.fullName,
        coordinates: place.coordinates,
        tag: place.illustrationKind === 'park' || place.illustrationKind === 'garden' ? 'cycling' : 'custom',
      };
      nextSaved = [...preferences.savedPlaces, added];
    }
    const nextPrefs = { ...preferences, savedPlaces: nextSaved };
    saveUserPreferences(nextPrefs);
    onPreferencesChange(nextPrefs);
  };

  const selectedEntry = selectedPlace ? telemetryById[selectedPlace.id] : undefined;
  const selectedData = selectedEntry?.data;
  const selectedAqi =
    selectedData?.cpcbScientificResult?.aqi ?? selectedData?.current?.us_aqi ?? null;
  const selectedAqiMeta = selectedAqi != null ? getCPCBNAQICategory(selectedAqi) : null;

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <VayuContextHint
        hintId="explore-discovery"
        title="Discover outdoor places & check real conditions"
        message="Search parks, lakes, gardens, or specific spots around you. Tap any place to inspect live air & weather, or hand it off directly to Routes."
        learnMorePrompt="Which parks or green spaces around Bengaluru typically have calmer outdoor air right now?"
        onAskVayu={onOpenVayuChat}
      />

      {/* Search & Discovery Filter Header */}
      <section className="p-5 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <VayuIllustration kind="park" className="w-12 h-12 rounded-2xl flex-shrink-0 hidden sm:block" />
            <div>
              <h2
                className="text-xl sm:text-2xl font-bold text-teal-deep font-serif"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Where would you like to go?
              </h2>
              <p className="text-xs sm:text-sm text-teal-storm mt-0.5">
                Discover parks, gardens, trails, and local places near {activeLocation.name} using live geocoding &amp; atmospheric feeds.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchDiscoveryPlaces(activeCategory, searchQuery);
            }}
            className="flex items-center gap-2 w-full md:w-auto"
          >
            <div className="relative flex-1 md:w-72">
              <Search className="w-4 h-4 text-teal-storm absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search park, lake, cafe, or place..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-teal-cloudWhite border border-teal-blueGrey/60 text-xs sm:text-sm text-teal-deep focus:outline-none focus:ring-1 focus:ring-teal-deep"
              />
            </div>
            <button
              type="submit"
              disabled={loadingPlaces}
              className="px-4 py-2.5 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean transition-colors flex-shrink-0"
            >
              Search
            </button>
          </form>
        </div>

        {/* Discovery Category Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {[
            { id: 'parks' as DiscoveryCategory, label: 'Parks & Green Spaces' },
            { id: 'lakes' as DiscoveryCategory, label: 'Lakes & Waterfronts' },
            { id: 'trails' as DiscoveryCategory, label: 'Walking Areas' },
            { id: 'saved' as DiscoveryCategory, label: `Saved Places (${preferences.savedPlaces.length})` },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory(cat.id);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all touch-manipulation ${
                activeCategory === cat.id && !searchQuery.trim()
                  ? 'bg-teal-deep text-white border-teal-deep shadow-sm'
                  : 'bg-teal-cloudWhite text-teal-storm border-teal-blueGrey/50 hover:text-teal-deep'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </section>

      {/* Main Discovery Split: Places Cards + Interactive Map & Selected Place Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Real Discovered Place Cards */}
        <div className="lg:col-span-6 space-y-3">
          {loadingPlaces ? (
            <div className="p-8 rounded-3xl bg-white border border-teal-mist text-center space-y-2 shadow-nature-sm">
              <RefreshCw className="w-6 h-6 animate-spin text-teal-deep mx-auto" />
              <p className="text-xs sm:text-sm text-teal-storm">
                Looking up real places near {activeLocation.name}...
              </p>
            </div>
          ) : searchError ? (
            <div className="p-6 rounded-3xl bg-white border border-amber-200 space-y-3 shadow-nature-sm">
              <div className="flex items-start gap-2.5 text-amber-900">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold">Nearby place lookup is unavailable</h3>
                  <p className="text-xs text-teal-storm mt-0.5">{searchError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchDiscoveryPlaces(activeCategory, searchQuery)}
                className="px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean"
              >
                Retry Search
              </button>
            </div>
          ) : places.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white border border-teal-blueGrey/40 text-center space-y-2 shadow-nature-sm">
              <MapPin className="w-6 h-6 text-teal-atmospheric mx-auto" />
              <h3 className="font-serif font-bold text-base text-teal-deep">No matching places found</h3>
              <p className="text-xs text-teal-storm max-w-sm mx-auto">
                Try searching for a specific park, garden, neighborhood, or landmark above. We only display real verified locations.
              </p>
            </div>
          ) : (
            places.map((place) => {
              const entry = telemetryById[place.id];
              const aqiVal =
                entry?.data?.cpcbScientificResult?.aqi ?? entry?.data?.current?.us_aqi ?? null;
              const aqiMeta = aqiVal != null ? getCPCBNAQICategory(aqiVal) : null;
              const weatherTxt = entry?.data?.current?.weather_condition;
              const tempVal = entry?.data?.current?.temperature;
              const saved = isPlaceSaved(place);
              const isSelected = selectedPlace?.id === place.id;

              return (
                <article
                  key={place.id}
                  onClick={() => {
                    setSelectedPlace(place);
                    void loadPlaceTelemetry(place);
                  }}
                  className={`p-4 sm:p-5 rounded-3xl border bg-white transition-all cursor-pointer space-y-3 ${
                    isSelected
                      ? 'border-teal-deep ring-2 ring-teal-deep/20 shadow-nature'
                      : 'border-teal-blueGrey/40 hover:border-teal-atmospheric shadow-nature-sm'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <VayuIllustration
                      kind={place.illustrationKind}
                      className="w-14 h-14 rounded-2xl flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-bold text-teal-deep truncate">
                            {place.name}
                          </h3>
                          <p className="text-[11px] text-teal-storm truncate">
                            {place.categoryLabel} · {place.distanceKm} km away
                          </p>
                        </div>

                        {entry?.loading ? (
                          <span className="px-2.5 py-1 rounded-full bg-teal-cloudWhite text-[11px] font-mono text-teal-storm flex-shrink-0">
                            Checking...
                          </span>
                        ) : aqiVal != null && aqiMeta ? (
                          <span
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold border flex-shrink-0"
                            style={{
                              borderColor: aqiMeta.color,
                              color: aqiMeta.color,
                              backgroundColor: '#F5F7F6',
                            }}
                          >
                            AQI {aqiVal} · {aqiMeta.category}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-teal-mist/70 text-[11px] text-teal-storm flex-shrink-0">
                            Check live air
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-teal-storm mt-1.5 flex flex-wrap items-center gap-2">
                        {weatherTxt && (
                          <span>
                            Weather: <strong className="text-teal-deep">{weatherTxt}</strong>
                            {tempVal != null ? ` (${Math.round(tempVal)}°C)` : ''}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-teal-deep/90 mt-1.5 leading-relaxed">
                        {getPlaceSuitabilityCopy(aqiVal, weatherTxt, place.name)}
                      </p>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div
                    className="pt-2.5 border-t border-teal-mist flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlace(place);
                        void loadPlaceTelemetry(place, true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-teal-cloudWhite border border-teal-blueGrey/50 text-xs font-semibold text-teal-deep hover:bg-teal-mist/60 inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View conditions</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSavePlace(place)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          saved
                            ? 'bg-teal-mist border-teal-atmospheric text-teal-deep'
                            : 'bg-white border-teal-blueGrey/50 text-teal-storm hover:text-teal-deep'
                        }`}
                      >
                        {saved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                        <span>{saved ? 'Saved' : 'Save'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onPlanRouteToPlace({
                            name: place.name,
                            fullName: place.fullName,
                            coordinates: place.coordinates,
                          })
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean inline-flex items-center gap-1.5 shadow-sm"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Plan route</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Right: Interactive Discovery Map + Selected Place Detail Summary */}
        <div className="lg:col-span-6 space-y-4 lg:sticky lg:top-24">
          <div className="rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-teal-mist flex items-center justify-between text-xs">
              <span className="font-bold text-teal-deep">Discovery Map</span>
              <span className="text-[11px] text-teal-storm">
                Click any pin to inspect conditions
              </span>
            </div>
            <div ref={mapContainerRef} className="h-[320px] sm:h-[360px] w-full z-10" />
          </div>

          {selectedPlace && (
            <section className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <VayuIllustration
                    kind={selectedPlace.illustrationKind}
                    className="w-14 h-14 rounded-2xl flex-shrink-0"
                  />
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-teal-ocean font-bold">
                      {selectedPlace.categoryLabel} · {selectedPlace.distanceKm} km from you
                    </div>
                    <h3
                      className="text-lg sm:text-xl font-bold font-serif text-teal-deep"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      {selectedPlace.name}
                    </h3>
                    <p className="text-xs text-teal-storm">{selectedPlace.fullName}</p>
                  </div>
                </div>
              </div>

              {selectedEntry?.loading ? (
                <div className="p-4 rounded-2xl bg-teal-cloudWhite border border-teal-mist flex items-center gap-2 text-xs text-teal-storm">
                  <RefreshCw className="w-4 h-4 animate-spin text-teal-deep" />
                  <span>Loading real air quality and weather for {selectedPlace.name}...</span>
                </div>
              ) : selectedEntry?.error || !selectedData ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-950">
                  <span>
                    {selectedEntry?.error || 'Live environmental data is currently unavailable for this location.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadPlaceTelemetry(selectedPlace, true)}
                    className="px-3 py-1 rounded-xl bg-amber-900 text-white font-bold flex-shrink-0"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 rounded-2xl bg-teal-cloudWhite border border-teal-mist">
                      <span className="text-[10px] text-teal-storm block">Air Quality</span>
                      <strong className="text-base font-serif text-teal-deep">
                        {selectedAqi ?? '—'} {selectedAqiMeta ? `· ${selectedAqiMeta.category}` : ''}
                      </strong>
                    </div>
                    <div className="p-3 rounded-2xl bg-teal-cloudWhite border border-teal-mist">
                      <span className="text-[10px] text-teal-storm flex items-center gap-1">
                        <Thermometer className="w-3 h-3" /> Weather
                      </span>
                      <strong className="text-sm text-teal-deep block mt-0.5">
                        {selectedData.current.weather_condition || 'Available'}
                        {selectedData.current.temperature != null
                          ? ` (${Math.round(selectedData.current.temperature)}°C)`
                          : ''}
                      </strong>
                    </div>
                    <div className="p-3 rounded-2xl bg-teal-cloudWhite border border-teal-mist">
                      <span className="text-[10px] text-teal-storm flex items-center gap-1">
                        <Wind className="w-3 h-3" /> Wind &amp; Humidity
                      </span>
                      <strong className="text-sm text-teal-deep block mt-0.5">
                        {selectedData.current.wind_speed_10m != null
                          ? `${Math.round(selectedData.current.wind_speed_10m)} km/h`
                          : '—'}{' '}
                        ·{' '}
                        <span className="inline-flex items-center">
                          <Droplets className="w-3 h-3 mr-0.5" />
                          {selectedData.current.humidity != null
                            ? `${Math.round(selectedData.current.humidity)}%`
                            : '—'}
                        </span>
                      </strong>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-teal-deep leading-relaxed">
                    {getPlaceSuitabilityCopy(
                      selectedAqi,
                      selectedData.current.weather_condition,
                      selectedPlace.name
                    )}
                  </p>
                </>
              )}

              <div className="pt-2 border-t border-teal-mist flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenVayuChat(
                      `Tell me about outdoor conditions around ${selectedPlace.name} (${selectedPlace.fullName}) right now.`
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-teal-mist text-teal-deep text-xs font-bold hover:bg-teal-blueGrey/40 inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ask Vayu about this place</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onPlanRouteToPlace({
                      name: selectedPlace.name,
                      fullName: selectedPlace.fullName,
                      coordinates: selectedPlace.coordinates,
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Plan a route here</span>
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

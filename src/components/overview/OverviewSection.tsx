import React, { useState, useEffect } from 'react';
import {
  Wind,
  MapPin,
  RefreshCw,
  AlertTriangle,
  Sun,
  Cloud,
  CloudRain,
  CloudFog,
  Moon,
  Sliders,
  BellRing,
  Navigation,
  HeartPulse,
  Sparkles,
  Leaf,
  Compass,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { LiveAirQualityState } from '../../types/openMeteo';
import type { CPCBCalculationResult } from '../../utils/cpcbAqiCalculator';
import type { ActiveLocationInfo } from '../../hooks/useAirQualityData';
import { getAQIMeta } from '../../utils/aqiUtils';
import { AtmosphericBackground } from '../atmospheric/AtmosphericBackground';
import { AtmosphereControl } from '../atmospheric/AtmosphereControl';
import {
  loadAtmosphereTheme,
  saveAtmosphereTheme,
  resolveWeatherAtmosphere,
  type AtmosphereTheme,
} from '../../utils/atmosphereSettings';
import {
  syncPreferencesFromBackend,
  type UserPreferences,
  type SavedPlace,
} from '../../utils/personalization';
import { CustomizeHomeModal } from '../personalization/CustomizeHomeModal';
import { VayuSethuOfficialLockup } from '../brand/Logo';
import { VayuAvatar } from '../ai/VayuAvatar';
import { VayuIllustration, type VayuIllustrationKind } from '../visuals/VayuIllustrations';

interface OverviewSectionProps {
  liveData: LiveAirQualityState | null;
  cpcbResult: CPCBCalculationResult | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  isStaleOfflineView?: boolean;
  lastAvailableTimeFormatted?: string | null;
  canRestoreLastAvailable?: boolean;
  onRestoreLastAvailable?: () => void;
  isDemoMode?: boolean;
  demoScenarioLabel?: string;
  onExitDemo?: () => void;
  lastUpdated: string;
  activeLocation: ActiveLocationInfo;
  onSelectLocation: (loc: ActiveLocationInfo) => void;
  preferences: UserPreferences;
  onPreferencesChange: (prefs: UserPreferences) => void;
  onRetry: () => void;
  onNavigateToLive: () => void;
  onNavigateToAI: (initialPrompt?: string) => void;
  onNavigateToExplore?: () => void;
  onNavigateToRoutes?: () => void;
  onNavigateToHealth?: () => void;
  onNavigateToAlerts?: () => void;
  onStartTour?: () => void;
}

function getContextualHomeMessage(
  aqi: number | null,
  weatherCondition: string | null | undefined,
  temp: number | null | undefined,
  precipProb: number,
  locationName: string
): {
  headline: string;
  note: string;
} {
  const wLower = (weatherCondition || '').toLowerCase();
  const isRain = wLower.includes('rain') || wLower.includes('shower') || precipProb >= 45;
  const isCloudy = wLower.includes('cloud') || wLower.includes('overcast');
  const isMist = wLower.includes('mist') || wLower.includes('fog') || wLower.includes('haze');
  const isClear = wLower.includes('clear') || wLower.includes('sunny');

  if (aqi == null) {
    return {
      headline: 'Live Telemetry Pending',
      note: `Waiting for real local air readings around ${locationName}. No estimates or fabricated scores are shown.`,
    };
  }

  if (aqi > 200) {
    return {
      headline: 'Heavy Air Burden',
      note: `Air quality around ${locationName} is poor right now (AQI ${aqi}). Rest indoors when possible and wear a snug mask outside.`,
    };
  }

  if (aqi > 150) {
    return {
      headline: 'Elevated Particulates',
      note: `Air quality is elevated around ${locationName} right now. Consider a less strenuous outdoor activity or indoor option.`,
    };
  }

  if (isRain) {
    return {
      headline: aqi <= 100 ? 'Fresh Rain & Mild Air' : 'Rain & Moderate Haze',
      note: `Rain is ${precipProb >= 45 ? 'approaching' : 'active'} near ${locationName}. Carry an umbrella if you're heading outside.`,
    };
  }

  if (aqi > 100) {
    return {
      headline: 'Moderate Urban Haze',
      note: `${isCloudy ? `Cloudy skies over ${locationName}. ` : ''}Air quality is moderate at the moment—choose calmer green lanes if exercising.`,
    };
  }

  if (isCloudy) {
    return {
      headline: 'Calm Overcast Air',
      note: `Cloudy skies over ${locationName}${temp != null ? ` (${Math.round(temp)}°C)` : ''}. Air quality is comfortable right now.`,
    };
  }

  if (isMist) {
    return {
      headline: 'Gentle Mist & Calm Air',
      note: `Soft mist around ${locationName}. Visibility is mild and air quality is comfortable for routine errands.`,
    };
  }

  if (aqi <= 50) {
    return {
      headline: 'Pure & Refreshing',
      note: `${isClear ? `Sunny, clear conditions over ${locationName}. ` : ''}Fresh air right now—great for walking, cycling, or opening windows.`,
    };
  }

  return {
    headline: 'Fresh & Comfortable',
    note: `Conditions look relatively comfortable around ${locationName} for a walk, commute, or light outdoor outing.`,
  };
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  liveData,
  cpcbResult,
  loading,
  refreshing,
  error,
  isStaleOfflineView = false,
  lastAvailableTimeFormatted,
  canRestoreLastAvailable = false,
  onRestoreLastAvailable,
  isDemoMode = false,
  demoScenarioLabel,
  onExitDemo,
  lastUpdated,
  activeLocation,
  onSelectLocation,
  preferences,
  onPreferencesChange,
  onRetry,
  onNavigateToLive,
  onNavigateToAI,
  onNavigateToExplore,
  onNavigateToRoutes,
  onNavigateToHealth,
  onNavigateToAlerts,
  onStartTour,
}) => {
  const [showCustomizeModal, setShowCustomizeModal] = useState<boolean>(false);
  const [showHeroDetails, setShowHeroDetails] = useState<boolean>(false);
  const [atmosphereTheme, setAtmosphereTheme] = useState<AtmosphereTheme>(() =>
    loadAtmosphereTheme()
  );

  // Sync saved preferences & user-chosen atmosphere theme without overwriting manual choice
  useEffect(() => {
    syncPreferencesFromBackend().then((serverPrefs) => {
      if (serverPrefs) {
        onPreferencesChange(serverPrefs);
        if (serverPrefs.atmosphereTheme) {
          setAtmosphereTheme(serverPrefs.atmosphereTheme);
          saveAtmosphereTheme(serverPrefs.atmosphereTheme);
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAtmosphereThemeChange = (newTheme: AtmosphereTheme) => {
    setAtmosphereTheme(newTheme);
    saveAtmosphereTheme(newTheme);
  };

  const handleSelectSavedPlace = (place: SavedPlace) => {
    onSelectLocation({
      name: place.name,
      coordinates: place.coordinates,
      isCurrentGps: false,
    });
  };

  // Loading Skeleton State
  if (loading && !liveData) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
        <div className="rounded-3xl sm:rounded-4xl bg-teal-mist border border-teal-blueGrey/40 h-[480px] p-8 flex flex-col justify-between" />
        <div className="h-16 rounded-2xl bg-white border border-teal-mist" />
      </div>
    );
  }

  // Offline / Error State (Friendly recovery with Retry & Last Available Data)
  if (error && !liveData) {
    return (
      <div className="rounded-3xl sm:rounded-4xl bg-white border border-teal-blueGrey/40 p-8 sm:p-12 shadow-nature text-center max-w-lg mx-auto my-10 space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-teal-mist text-teal-deep flex items-center justify-center mx-auto">
          <Wind className="w-7 h-7 animate-pulse" />
        </div>
        <h2
          className="text-2xl font-bold text-teal-deep font-serif"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          We couldn&apos;t refresh your air quality right now.
        </h2>
        <p className="text-sm text-teal-storm leading-relaxed">
          {lastAvailableTimeFormatted
            ? `Your last available reading was at ${lastAvailableTimeFormatted}. We never pretend offline readings are live.`
            : 'Live telemetry could not be reached. Vayu Sethu never substitutes offline data with fake readings.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-teal-deep text-white text-sm font-semibold hover:bg-teal-ocean transition-all shadow-nature touch-manipulation"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
          {canRestoreLastAvailable && onRestoreLastAvailable && (
            <button
              type="button"
              onClick={onRestoreLastAvailable}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-teal-mist text-teal-deep text-sm font-semibold hover:bg-teal-blueGrey/40 transition-all touch-manipulation"
            >
              View last available data
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCustomizeModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border border-teal-blueGrey text-teal-storm text-sm font-semibold hover:text-teal-deep transition-all touch-manipulation"
          >
            Change location
          </button>
        </div>
      </div>
    );
  }

  const current = liveData!.current;
  const hourly24h = liveData!.hourlyNext24h || [];
  const cpcbAqiValue = cpcbResult?.isValid ? cpcbResult.aqi : liveData?.current.us_aqi ?? null;
  const aqiMeta = getAQIMeta(cpcbAqiValue ?? 75);
  const officialCategory = cpcbAqiValue != null ? (cpcbResult?.isValid ? cpcbResult.category : aqiMeta.category) : 'Unavailable';

  const airSummary = getContextualHomeMessage(
    cpcbAqiValue,
    current.weather_condition,
    current.temperature,
    hourly24h[0]?.precipitation_probability ?? 0,
    activeLocation.name
  );
  const activeAtmosphere = resolveWeatherAtmosphere(atmosphereTheme, current.weather_condition);

  // Determine calmest forecast hour without cluttering UI with full chart
  let cleanestHourLabel: string | null = null;
  let cleanestHourAqi: number | null = null;
  if (hourly24h.length > 0) {
    for (const h of hourly24h.slice(0, 24)) {
      const val = h.hourly_cpcb_subindex_proxy ?? h.us_aqi;
      if (val != null && (cleanestHourAqi == null || val < cleanestHourAqi)) {
        cleanestHourAqi = val;
        cleanestHourLabel = h.hourLabel;
      }
    }
  }

  const WeatherStateIcon = () => {
    switch (activeAtmosphere) {
      case 'rainy':
        return <CloudRain className="w-4 h-4 text-[#EAF1F4]" />;
      case 'mist':
        return <CloudFog className="w-4 h-4 text-[#EAF1F4]" />;
      case 'cloudy':
        return <Cloud className="w-4 h-4 text-[#EAF1F4]" />;
      case 'night':
        return <Moon className="w-4 h-4 text-[#EAF1F4]" />;
      case 'clear':
        return <Sun className="w-4 h-4 text-[#F9E3A6]" />;
      default:
        return <Wind className="w-4 h-4 text-[#B9CFD7]" />;
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20 sm:pb-8">
      {/* Stale Offline Cache / Fallback / Demo Notice */}
      {isDemoMode && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center justify-between gap-3 shadow-nature-sm">
          <span className="font-semibold">
            DEMO DATA ACTIVE — Showing synthetic evaluation scenario: {demoScenarioLabel}
          </span>
          {onExitDemo && (
            <button
              type="button"
              onClick={onExitDemo}
              className="px-3 py-1 rounded-xl bg-amber-900 text-white font-bold text-[11px] hover:bg-amber-800"
            >
              Exit Demo
            </button>
          )}
        </div>
      )}

      {isStaleOfflineView && !isDemoMode && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center justify-between gap-3 shadow-nature-sm">
          <span>
            Showing cached reading from <strong>{lastUpdated}</strong> (offline fallback — not live telemetry).
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="text-xs font-bold underline flex-shrink-0"
          >
            Refresh Now
          </button>
        </div>
      )}

      {liveData?.isFallback && !error && !isStaleOfflineView && (
        <div className="p-3.5 rounded-2xl bg-white border border-teal-blueGrey/40 text-teal-deep text-xs flex items-center justify-between gap-3 shadow-nature-sm">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-600" />
            <span className="truncate">
              {liveData.fallbackReason || 'Reconnecting to primary station telemetry.'}
            </span>
          </div>
          <button
            onClick={onRetry}
            className="text-xs font-bold text-teal-deep underline hover:no-underline flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* =====================================================================
          IMMERSIVE DYNAMIC WEATHER-RESPONSIVE HOME CANVAS
          Minimal, serene, brand-centered environmental companion
          ===================================================================== */}
      <section
        data-tour-target="home-hero"
        className="relative overflow-hidden rounded-3xl sm:rounded-4xl text-white border border-[#B9CFD7]/25 shadow-nature-lg min-h-[500px] sm:min-h-[540px] flex flex-col justify-between p-6 sm:p-10 transition-all duration-700"
      >
        {/* Live Weather Atmosphere Layer (Cloudy, Rain, Sunny, Mist, Night, Neutral) */}
        <AtmosphericBackground
          theme={atmosphereTheme}
          aqi={cpcbAqiValue}
          pm10={current.pm10}
          pm25={current.pm2_5}
          dominantPollutant={cpcbResult?.dominantPollutantName}
          weatherText={current.weather_condition}
        />

        {/* Subtle Dark Scrim Guaranteeing Text Contrast Across Every Weather Backdrop */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#04222C]/75 via-[#04222C]/20 to-[#04222C]/40 pointer-events-none"
          aria-hidden="true"
        />

        {/* 1. Top Control Strip (z-30 ensures dropdowns float cleanly above centerpiece content) */}
        <div className="relative z-30 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/12 backdrop-blur-md border border-white/15 text-xs font-medium text-[#F8FAFB]">
            <MapPin className="w-3.5 h-3.5 text-[#B9CFD7]" />
            <span>{activeLocation.name}</span>
            <span className="text-white/40">•</span>
            <span className="text-[11px] text-[#EAF1F4]/90 font-mono">
              {lastUpdated || 'Synced'}
            </span>
            {refreshing && <RefreshCw className="w-3 h-3 animate-spin text-[#EAF1F4]" />}
          </div>

          <div className="flex items-center gap-2">
            <AtmosphereControl
              currentTheme={atmosphereTheme}
              onThemeChange={handleAtmosphereThemeChange}
            />
            <button
              type="button"
              onClick={() => setShowCustomizeModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-xs font-semibold text-[#F8FAFB] transition-all touch-manipulation"
              title="Customize saved places and atmosphere preferences"
            >
              <Sliders className="w-3.5 h-3.5 text-[#EAF1F4]" />
              <span className="hidden sm:inline">Places</span>
            </button>
          </div>
        </div>

        {/* 2. Prominent Centerpiece: Official Vayu Sethu Brand + Calm Atmospheric Air Readout */}
        <div className="relative z-10 my-5 sm:my-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
          {/* Official Large Logo Lockup + Weather State Illustration */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left space-y-3 sm:space-y-4">
            <VayuSethuOfficialLockup
              className="w-40 sm:w-56 md:w-64"
              framed
            />
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-white/12 backdrop-blur-sm border border-white/15 text-xs font-medium text-[#EAF1F4]">
              <VayuIllustration
                kind={
                  (activeAtmosphere === 'clear'
                    ? 'sunny'
                    : activeAtmosphere === 'rainy'
                    ? 'rain'
                    : activeAtmosphere === 'cloudy' || activeAtmosphere === 'mist' || activeAtmosphere === 'night'
                    ? activeAtmosphere
                    : 'wind') as VayuIllustrationKind
                }
                className="w-7 h-7 rounded-lg flex-shrink-0"
              />
              <WeatherStateIcon />
              <span>
                {current.weather_condition || 'Weather Unavailable'}
                {current.temperature != null ? ` • ${Math.round(current.temperature)}°C` : ''}
              </span>
            </div>
          </div>

          {/* Spacious, Uncluttered AQI & Human Guidance */}
          <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-4 lg:pl-8 lg:border-l lg:border-white/15">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-[#F8FAFB]">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: aqiMeta.color }}
              />
              <span>
                {officialCategory}
                {cpcbAqiValue != null ? ' Air' : ''}
              </span>
              <span className="text-white/40">•</span>
              <span className="text-[11px] text-[#EAF1F4]/90">
                {liveData?.isModelled === false ? 'CPCB Station' : 'CAMS Grid'}
              </span>
            </div>

            <div className="flex items-baseline gap-4 justify-center lg:justify-start">
              <span
                className="text-7xl sm:text-8xl md:text-9xl font-serif font-light tracking-tight text-[#F8FAFB] leading-none"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {cpcbAqiValue ?? '—'}
              </span>
              <div className="flex flex-col text-left">
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#B9CFD7]">
                  AIR INDEX
                </span>
                <span className="text-base sm:text-lg font-medium text-[#EAF1F4]">
                  {airSummary.headline}
                </span>
              </div>
            </div>

            <p className="text-base sm:text-lg text-[#EAF1F4]/95 leading-relaxed max-w-xl font-normal">
              {airSummary.note}
            </p>

            {/* Primary Companion Guide Action + Optional Details Drawer */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
              {onStartTour && (
                <button
                  type="button"
                  onClick={onStartTour}
                  className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[#F5F7F6] text-[#003F50] hover:bg-white font-bold text-xs sm:text-sm shadow-nature transition-all hover:scale-[1.02] active:scale-[0.98] touch-manipulation"
                >
                  <VayuAvatar
                    mood={cpcbAqiValue != null && cpcbAqiValue > 150 ? 'concerned' : 'happy'}
                    size="sm"
                    interactive={false}
                    className="!w-6 !h-6"
                  />
                  <span>Guide me through Vayu Sethu</span>
                </button>
              )}

              {cleanestHourLabel && cleanestHourAqi != null && (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/10 border border-white/15 text-xs text-[#EAF1F4]">
                  <Leaf className="w-3.5 h-3.5 text-emerald-300" />
                  <span>
                    Freshest window: {cleanestHourLabel} (~{cleanestHourAqi})
                  </span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setShowHeroDetails((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-[#EAF1F4] transition-colors touch-manipulation"
              >
                <span>{showHeroDetails ? 'Hide details' : 'View details'}</span>
                {showHeroDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Level 3 Optional Technical Details (Hidden by default until user asks) */}
            {showHeroDetails && (
              <div className="w-full max-w-xl p-3.5 rounded-2xl bg-[#04222C]/70 backdrop-blur-md border border-white/15 text-xs text-[#EAF1F4] grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-left">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#B9CFD7] block">PM2.5</span>
                  <strong className="font-mono">{current.pm2_5 != null ? `${Math.round(current.pm2_5)} µg/m³` : 'Unavailable'}</strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#B9CFD7] block">PM10</span>
                  <strong className="font-mono">{current.pm10 != null ? `${Math.round(current.pm10)} µg/m³` : 'Unavailable'}</strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#B9CFD7] block">Wind &amp; Humidity</span>
                  <strong className="font-mono">
                    {current.wind_speed_10m != null ? `${Math.round(current.wind_speed_10m)} km/h` : '—'} • {current.humidity != null ? `${Math.round(current.humidity)}%` : '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#B9CFD7] block">Primary Driver</span>
                  <strong className="font-mono">{cpcbResult?.dominantPollutantName || 'Available Telemetry'}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase tracking-wider text-[#B9CFD7] block">Standard &amp; Source</span>
                  <strong className="font-mono text-[11px]">
                    CPCB NAQI • {liveData?.airQualityProvider || 'WAQI & Open-Meteo'}
                  </strong>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3. Subtle Bottom Saved Places Switcher */}
        {preferences.savedPlaces.length > 0 && (
          <div className="relative z-10 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#B9CFD7] mr-1">
                Saved Places:
              </span>
              {preferences.savedPlaces.map((place) => {
                const isSelected = activeLocation.name === place.name;
                return (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleSelectSavedPlace(place)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all touch-manipulation ${
                      isSelected
                        ? 'bg-[#F8FAFB] text-[#073B4C] font-bold shadow-sm'
                        : 'bg-white/12 text-[#EAF1F4] hover:bg-white/20 border border-white/15'
                    }`}
                  >
                    {place.name}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => (onNavigateToExplore ? onNavigateToExplore() : onNavigateToLive())}
              className="text-xs font-semibold text-[#EAF1F4] hover:text-white underline underline-offset-4 touch-manipulation"
            >
              Discover Places →
            </button>
          </div>
        )}
      </section>

      {/* Quiet 5-Destination Quick-Launch Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => (onNavigateToExplore ? onNavigateToExplore() : onNavigateToLive())}
          className="p-3.5 rounded-2xl bg-white border border-teal-blueGrey/40 hover:border-teal-atmospheric shadow-nature-sm text-left flex items-center gap-3 transition-all group touch-manipulation"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-mist text-teal-deep flex items-center justify-center flex-shrink-0 group-hover:bg-teal-deep group-hover:text-white transition-colors">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-teal-deep truncate">Explore</div>
            <div className="text-[11px] text-teal-storm truncate">Discover places</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => (onNavigateToHealth ? onNavigateToHealth() : onNavigateToAI())}
          className="p-3.5 rounded-2xl bg-white border border-teal-blueGrey/40 hover:border-teal-atmospheric shadow-nature-sm text-left flex items-center gap-3 transition-all group touch-manipulation"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-mist text-teal-deep flex items-center justify-center flex-shrink-0 group-hover:bg-teal-deep group-hover:text-white transition-colors">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-teal-deep truncate">Health Advisory</div>
            <div className="text-[11px] text-teal-storm truncate">Activity guidance</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => (onNavigateToRoutes ? onNavigateToRoutes() : onNavigateToLive())}
          className="p-3.5 rounded-2xl bg-white border border-teal-blueGrey/40 hover:border-teal-atmospheric shadow-nature-sm text-left flex items-center gap-3 transition-all group touch-manipulation"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-mist text-teal-deep flex items-center justify-center flex-shrink-0 group-hover:bg-teal-deep group-hover:text-white transition-colors">
            <Navigation className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-teal-deep truncate">Routes</div>
            <div className="text-[11px] text-teal-storm truncate">Compare paths</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => (onNavigateToAlerts ? onNavigateToAlerts() : onNavigateToAI())}
          className="p-3.5 rounded-2xl bg-white border border-teal-blueGrey/40 hover:border-teal-atmospheric shadow-nature-sm text-left flex items-center gap-3 transition-all group touch-manipulation"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-mist text-teal-deep flex items-center justify-center flex-shrink-0 group-hover:bg-teal-deep group-hover:text-white transition-colors">
            <BellRing className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-teal-deep truncate">Smart Alerts</div>
            <div className="text-[11px] text-teal-storm truncate">Alarms &amp; prep</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToAI()}
          className="p-3.5 rounded-2xl bg-white border border-teal-blueGrey/40 hover:border-teal-atmospheric shadow-nature-sm text-left flex items-center gap-3 transition-all group touch-manipulation col-span-2 sm:col-span-1"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-mist text-teal-deep flex items-center justify-center flex-shrink-0 group-hover:bg-teal-deep group-hover:text-white transition-colors">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-teal-deep truncate">Vayu AI</div>
            <div className="text-[11px] text-teal-storm truncate">Ask anything</div>
          </div>
        </button>
      </div>

      {/* Customize Saved Places Modal */}
      <CustomizeHomeModal
        isOpen={showCustomizeModal}
        onClose={() => setShowCustomizeModal(false)}
        preferences={preferences}
        onPreferencesChange={onPreferencesChange}
      />
    </div>
  );
};

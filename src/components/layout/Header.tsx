import React, { useState, useEffect } from 'react';
import { 
  RefreshCw, 
  Clock, 
  MapPin, 
  Globe2,
  ChevronDown,
  Navigation,
  Search,
  FlaskConical,
  Type
} from 'lucide-react';
import { VayuSethuEmblem } from '../brand/Logo';
import type { ActiveLocationInfo } from '../../hooks/useAirQualityData';
import type { SavedPlace } from '../../utils/personalization';
import { DEMO_SCENARIOS, type DemoScenarioId } from '../../utils/demoMode';

interface HeaderProps {
  currentTabTitle: string;
  currentTabSubtitle: string;
  activeLocation: ActiveLocationInfo;
  savedPlaces: SavedPlace[];
  onSelectLocation: (loc: ActiveLocationInfo) => void;
  onDetectGps: () => void;
  gpsStatus: 'idle' | 'detecting' | 'granted' | 'denied';
  dataSourceLabel?: string;
  isModelled?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  lastRetrievalTime?: string;
  demoScenarioId?: DemoScenarioId | null;
  onSelectDemoScenario?: (id: DemoScenarioId | null) => void;
  largeText?: boolean;
  onToggleLargeText?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTabTitle,
  currentTabSubtitle,
  activeLocation,
  savedPlaces,
  onSelectLocation,
  onDetectGps,
  gpsStatus,
  dataSourceLabel,
  isModelled = true,
  onRefresh,
  isRefreshing = false,
  lastRetrievalTime,
  demoScenarioId = null,
  onSelectDemoScenario,
  largeText = false,
  onToggleLargeText,
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [locationDropdownOpen, setLocationDropdownOpen] = useState(false);
  const [demoDropdownOpen, setDemoDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [rawSearchResults, setRawSearchResults] = useState<Array<{ name: string; fullName: string; coordinates: [number, number] }>>([]);
  const searchResults = !locationDropdownOpen || searchQuery.trim().length < 3 ? [] : rawSearchResults;

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const istString = now.toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const dateString = now.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
      });
      setCurrentTime(`${dateString} • ${istString} IST`);
    };

    updateTime();
    const interval = setInterval(updateTime, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!locationDropdownOpen || q.length < 3) return;
    const timer = setTimeout(() => {
      fetch(`/api/routes/geocode?q=${encodeURIComponent(q)}&lat=${activeLocation.coordinates[0]}&lon=${activeLocation.coordinates[1]}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setRawSearchResults(data.slice(0, 5));
        })
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, locationDropdownOpen, activeLocation.coordinates]);

  return (
    <header className="sticky top-0 z-40 bg-teal-cloudWhite/95 backdrop-blur-md border-b border-teal-mist px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4 transition-colors">
      {/* Left: Mobile Brand Emblem & Active Section Title */}
      <div className="flex items-center justify-between md:justify-start gap-2.5 sm:gap-3 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="md:hidden flex-shrink-0">
            <VayuSethuEmblem className="w-8 h-8" />
          </div>

          <div className="min-w-0">
            <h1 
              className="text-lg sm:text-xl font-bold tracking-tight text-teal-deep font-serif truncate"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {currentTabTitle}
            </h1>
            <p className="text-[11px] sm:text-xs text-teal-storm hidden sm:block truncate mt-0.5 max-w-md lg:max-w-lg">
              {currentTabSubtitle}
            </p>
          </div>
        </div>

        {/* Mobile Quick Refresh button */}
        <div className="flex md:hidden items-center gap-1.5 flex-shrink-0">
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-1.5 rounded-lg bg-white hover:bg-teal-cloudWhite border border-teal-mist text-teal-deep transition-all shadow-sm disabled:opacity-50 touch-manipulation"
            title="Refresh air & weather data"
            aria-label="Refresh telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-teal-deep' : 'text-teal-storm'}`} />
          </button>
        </div>
      </div>

      {/* Right: Automatic Data Source Attribution, Location Switcher, Clock & Refresh */}
      <div className="flex items-center justify-between md:justify-end gap-2 sm:gap-3 flex-wrap">
        {/* Transparent Source Attribution Badge (Physical Station vs Modelled Grid) */}
        <div 
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-mist/50 border border-teal-blueGrey/50 text-teal-deep text-[11px] sm:text-xs font-medium cursor-help"
          title={dataSourceLabel || 'Automatic atmospheric data selection'}
        >
          <Globe2 className="w-3.5 h-3.5 text-teal-atmospheric flex-shrink-0" />
          <span className="font-semibold truncate max-w-[140px]">
            {isModelled ? 'Modelled CAMS Grid' : 'CPCB Physical Station'}
          </span>
        </div>

        {/* Automatic Location Dropdown (GPS, Saved Places, or Specific Search — No manual station picking!) */}
        <div className="relative">
          <button
            onClick={() => setLocationDropdownOpen(!locationDropdownOpen)}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white hover:bg-teal-cloudWhite border border-teal-mist text-[11px] sm:text-xs font-medium text-teal-deep shadow-sm transition-colors touch-manipulation"
          >
            <MapPin className="w-3.5 h-3.5 text-teal-deep flex-shrink-0" />
            <span className="max-w-[130px] sm:max-w-[180px] truncate font-medium">
              {activeLocation.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-teal-storm flex-shrink-0" />
          </button>

          {locationDropdownOpen && (
            <>
              <div 
                className="fixed inset-0 z-30" 
                onClick={() => setLocationDropdownOpen(false)} 
              />
              <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-teal-mist shadow-nature-lg py-2 z-40 max-h-96 overflow-y-auto">
                {/* Search Any Specific Location */}
                <div className="px-3 pb-2 border-b border-teal-mist/60">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-teal-storm absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search any place, park, area..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-teal-mist bg-teal-cloudWhite/60 text-xs text-teal-deep focus:outline-none focus:ring-1 focus:ring-teal-deep"
                    />
                  </div>
                </div>

                {/* Use Current Location */}
                <button
                  onClick={() => {
                    onDetectGps();
                    setLocationDropdownOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 text-xs flex items-center justify-between hover:bg-teal-cloudWhite text-teal-deep font-semibold border-b border-teal-mist/40"
                >
                  <div className="flex items-center gap-2">
                    <Navigation className="w-3.5 h-3.5 text-teal-atmospheric" />
                    <span>
                      {gpsStatus === 'detecting' ? 'Detecting my location...' : 'Use My Current Location'}
                    </span>
                  </div>
                  {activeLocation.isCurrentGps && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-teal-deep text-white">Active</span>
                  )}
                </button>

                {/* Live Search Results */}
                {searchResults.length > 0 && (
                  <>
                    <div className="px-3 py-1 text-[10px] font-bold text-teal-storm uppercase tracking-wider bg-teal-cloudWhite">
                      Search Results
                    </div>
                    {searchResults.map((res, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          onSelectLocation({
                            name: res.name,
                            coordinates: res.coordinates,
                            isCurrentGps: false,
                          });
                          setSearchQuery('');
                          setLocationDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-teal-cloudWhite transition-colors flex flex-col"
                      >
                        <span className="font-semibold text-teal-deep truncate">{res.name}</span>
                        <span className="text-[10px] text-teal-storm truncate">{res.fullName}</span>
                      </button>
                    ))}
                  </>
                )}

                {/* Saved Places */}
                <div className="px-3 py-1.5 text-[10px] font-bold text-teal-storm uppercase tracking-wider border-b border-teal-mist/40 bg-teal-cloudWhite/50">
                  Saved Places (Auto-Telemetry)
                </div>
                {savedPlaces.map((place) => (
                  <button
                    key={place.id}
                    onClick={() => {
                      onSelectLocation({
                        name: place.name,
                        coordinates: place.coordinates,
                        isCurrentGps: false,
                      });
                      setLocationDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-teal-cloudWhite transition-colors ${
                      activeLocation.name === place.name ? 'bg-teal-mist/40 text-teal-deep font-bold' : 'text-teal-storm'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="truncate font-medium text-teal-deep">{place.name}</div>
                      <div className="text-[10px] text-teal-storm truncate">{place.address}</div>
                    </div>
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-teal-cloudWhite border border-teal-mist text-teal-deep">
                      {place.tag}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Live Timestamp */}
        <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-teal-mist text-teal-deep text-xs font-mono shadow-sm">
          <Clock className="w-3.5 h-3.5 text-teal-atmospheric" />
          <span>{lastRetrievalTime ? `Synced: ${lastRetrievalTime}` : (currentTime || 'Active')}</span>
        </div>

        {/* Larger Text Accessibility Toggle */}
        {onToggleLargeText && (
          <button
            type="button"
            onClick={onToggleLargeText}
            aria-pressed={largeText}
            title={largeText ? 'Standard text size' : 'Larger readable text'}
            aria-label="Toggle larger readable text"
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold shadow-sm transition-colors touch-manipulation ${
              largeText
                ? 'bg-teal-deep text-white border-teal-deep'
                : 'bg-white text-teal-deep border-teal-mist hover:bg-teal-cloudWhite'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Aa</span>
          </button>
        )}

        {/* Optional Evaluation Demo Mode Selector */}
        {onSelectDemoScenario && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setDemoDropdownOpen(!demoDropdownOpen)}
              title="Toggle Demo Mode evaluation scenarios"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold shadow-sm transition-colors touch-manipulation ${
                demoScenarioId
                  ? 'bg-amber-100 border-amber-400 text-amber-950'
                  : 'bg-white border-teal-mist text-teal-storm hover:text-teal-deep'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{demoScenarioId ? 'Demo Active' : 'Demo'}</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {demoDropdownOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setDemoDropdownOpen(false)} />
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-teal-blueGrey/50 shadow-nature-lg py-2 z-50">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-teal-storm uppercase tracking-wider border-b border-teal-mist">
                    Evaluation Demo Scenarios
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDemoScenario(null);
                      setDemoDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs hover:bg-teal-cloudWhite flex items-center justify-between ${
                      !demoScenarioId ? 'font-bold text-teal-deep bg-teal-mist/50' : 'text-teal-storm'
                    }`}
                  >
                    <span>Live Real Data (Default)</span>
                    {!demoScenarioId && <span className="text-[10px] font-mono">LIVE</span>}
                  </button>
                  {DEMO_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        onSelectDemoScenario(sc.id);
                        setDemoDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs hover:bg-teal-cloudWhite border-t border-teal-mist/50 ${
                        demoScenarioId === sc.id ? 'bg-amber-50 font-bold text-amber-950' : 'text-teal-deep'
                      }`}
                    >
                      <div>{sc.label}</div>
                      <div className="text-[10px] text-teal-storm font-normal">{sc.description}</div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Desktop Refresh Button */}
        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          className="hidden md:flex items-center justify-center p-2 rounded-lg bg-white hover:bg-teal-cloudWhite border border-teal-mist text-teal-deep transition-all shadow-sm disabled:opacity-50 touch-manipulation"
          title="Refresh telemetry for active location"
          aria-label="Refresh telemetry"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-teal-deep' : 'text-teal-storm'}`} />
        </button>
      </div>
    </header>
  );
};

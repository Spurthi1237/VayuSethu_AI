import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import type { DashboardTab } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { Header } from './components/layout/Header';
import { OverviewSection } from './components/overview/OverviewSection';
import { LiveAirQualitySection } from './components/live/LiveAirQualitySection';
import { ExplorePlacesSection } from './components/explore/ExplorePlacesSection';
import { AIPredictionSection } from './components/prediction/AIPredictionSection';
import { HealthAdvisorSection } from './components/health/HealthAdvisorSection';
import { SmartRouteOptimizerSection } from './components/route/SmartRouteOptimizerSection';
import { CrowdsourcedMapSection } from './components/crowdsource/CrowdsourcedMapSection';
import { SmartAlertsSection } from './components/alerts/SmartAlertsSection';
import { ExposureHistorySection } from './components/history/ExposureHistorySection';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { VayuGuideTour } from './components/guide/VayuGuideTour';
import { hasCompletedVayuTour } from './utils/vayuTour';
import { VayuAICopilot } from './components/ai/VayuAICopilot';
import type { StationData } from './types/airQuality';
import { useAirQualityData } from './hooks/useAirQualityData';
import { VayuSethuEmblem } from './components/brand/Logo';
import {
  loadUserPreferences,
  saveUserPreferences,
  applyTextScalePreference,
  getPrimaryPlannedActivityFromInterests,
  type UserPreferences,
} from './utils/personalization';
import {
  buildDemoScenarioPayload,
  type DemoScenarioId,
} from './utils/demoMode';
import {
  fetchRemindersFromBackend,
  saveReminderToBackend,
  dispatchBrowserNotification,
  getISTDateAndTime,
  parseHHMMToMinutes,
  type UserReminder,
  type SmartAlertDraft,
} from './utils/smartAlarm';
import {
  startAlarmRing,
  stopAlarmRing,
  unlockAlarmAudio,
  registerPassiveAudioUnlock,
} from './utils/alarmSound';
import { AlarmTriggerOverlay } from './components/alarm/AlarmTriggerOverlay';
import {
  MapPin,
  Camera,
  HeartPulse,
  Clock,
  AlertTriangle,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<DashboardTab>('home');
  const [selectedStation, setSelectedStation] = useState<StationData | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  // User Personalization State shared across Home, Header & Health Advisory
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadUserPreferences());

  // Explore sub-navigation (Place Discovery first + Stations & Sky Camera AI preserved)
  const [exploreSubTab, setExploreSubTab] = useState<'discover' | 'stations' | 'sky-map'>('discover');

  // Health sub-navigation
  const [healthSubTab, setHealthSubTab] = useState<'advisories' | 'forecast' | 'history'>('advisories');

  // Interactive Vayu Guided Tour state
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);

  // Destination handoff from Explore -> Routes
  const [routePrefillDest, setRoutePrefillDest] = useState<{
    name: string;
    fullName?: string;
    coordinates: [number, number];
  } | null>(null);

  // Optional Controlled Demo Mode (strictly separate from live data)
  const [demoScenarioId, setDemoScenarioId] = useState<DemoScenarioId | null>(null);

  // Contextual Vayu AI trigger from Health Advisory / Routes / Proactive Alerts
  const [vayuExternalPrompt, setVayuExternalPrompt] = useState<string | null>(null);

  // Active ringing alarm overlay & Smart Alerts transfer state
  const [ringingAlarm, setRingingAlarm] = useState<UserReminder | null>(null);
  const [alarmAudioBlocked, setAlarmAudioBlocked] = useState<boolean>(false);
  const [smartAlertDraft, setSmartAlertDraft] = useState<SmartAlertDraft | null>(null);
  const [focusReminderId, setFocusReminderId] = useState<string | null>(null);
  const inFlightTriggerKeysRef = useRef<Set<string>>(new Set());

  // Backend connectivity health state (only surfaces UI notice when disconnected)
  const [backendDisconnected, setBackendDisconnected] = useState<boolean>(false);
  const [checkingBackend, setCheckingBackend] = useState<boolean>(false);

  const checkBackendHealth = async () => {
    setCheckingBackend(true);
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setBackendDisconnected(json?.status !== 'ok');
    } catch {
      setBackendDisconnected(true);
    } finally {
      setCheckingBackend(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => checkBackendHealth());
    const cleanupAudio = registerPassiveAudioUnlock();
    return () => {
      cleanupAudio();
    };
  }, []);

  useEffect(() => {
    applyTextScalePreference(preferences.largeText);
  }, [preferences.largeText]);

  // Automatic location-aware Air Quality + Weather telemetry hook
  const {
    data: liveData,
    cpcbResult,
    loading,
    refreshing,
    error,
    isStaleOfflineView,
    lastAvailableTimeFormatted,
    canRestoreLastAvailable,
    restoreLastAvailableData,
    refetch,
    lastUpdatedFormatted,
    activeLocation,
    setActiveLocation,
    detectCurrentLocation,
    gpsStatus,
  } = useAirQualityData();

  const demoPayload = demoScenarioId ? buildDemoScenarioPayload(demoScenarioId) : null;
  const effectiveData = demoPayload ? demoPayload.liveData : liveData;
  const effectiveCpcb = demoPayload ? demoPayload.cpcbResult : cpcbResult;
  const isDemoMode = Boolean(demoPayload);

  // Trigger full alarm (overlay + repeating chime + vibration + Service Worker notification)
  const fireAlarmExperience = useCallback(async (rem: UserReminder) => {
    setRingingAlarm(rem);
    const ringRes = await startAlarmRing(true, true);
    setAlarmAudioBlocked(ringRes.audioBlocked);

    if (rem.notificationsEnabled !== false) {
      const checklistSummary =
        rem.checklist?.length > 0
          ? `Checklist: ${rem.checklist.map((c) => c.text).join(', ')}`
          : `Time for your ${rem.activity || 'outing'}.`;
      await dispatchBrowserNotification(
        `Vayu Smart Alert: ${rem.title}`,
        `${rem.locationName ? `${rem.locationName} • ` : ''}${checklistSummary}`,
        `rem-${rem.id}`
      );
    }
  }, []);

  // Live Smart Alarm Scheduler (Web Worker + 15-min catch-up window + midnight wrap + dedup lock)
  useEffect(() => {
    let isChecking = false;

    const checkReminders = async () => {
      if (isChecking) return;
      isChecking = true;
      try {
        const reminders = await fetchRemindersFromBackend();
        if (!reminders || reminders.length === 0) return;

        const nowMs = Date.now();
        const ist = getISTDateAndTime(new Date(nowMs));

        for (const rem of reminders) {
          if (!rem.enabled) continue;

          // 1. Check Snooze trigger first
          if (rem.snoozeUntil && nowMs >= rem.snoozeUntil) {
            const snoozeKey = `snooze-${rem.id}-${rem.snoozeUntil}`;
            if (inFlightTriggerKeysRef.current.has(snoozeKey)) continue;
            inFlightTriggerKeysRef.current.add(snoozeKey);

            const updated: UserReminder = { ...rem, snoozeUntil: null };
            await saveReminderToBackend(updated);
            await fireAlarmExperience(updated);
            break;
          }

          // 2. Check scheduled trigger with 15-minute catch-up window & midnight wrap handling
          const schedMin = parseHHMMToMinutes(rem.time);
          if (schedMin == null) continue;

          const triggerKey = `${ist.dateIso}-${rem.time}`;
          if (rem.lastTriggeredKey === triggerKey || inFlightTriggerKeysRef.current.has(`${rem.id}:${triggerKey}`)) {
            continue;
          }

          const hasDays = Array.isArray(rem.days) && rem.days.length > 0;
          const matchesDate = !rem.date || rem.date === ist.dateIso;
          const matchesDay = !hasDays || rem.days.includes(ist.dayShort);

          let elapsedSinceSched = ist.totalMinutes - schedMin;
          if (elapsedSinceSched < -720) {
            // Midnight rollover (e.g. 23:55 -> 00:02 IST)
            elapsedSinceSched += 1440;
          }
          const inTriggerWindow = elapsedSinceSched >= 0 && elapsedSinceSched <= 15;

          if (matchesDate && matchesDay && inTriggerWindow) {
            inFlightTriggerKeysRef.current.add(`${rem.id}:${triggerKey}`);
            const updated: UserReminder = {
              ...rem,
              lastTriggeredKey: triggerKey,
              snoozeUntil: null,
            };
            await saveReminderToBackend(updated);
            await fireAlarmExperience(updated);
            break;
          }
        }
      } finally {
        isChecking = false;
      }
    };

    const handleTestTriggerEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<UserReminder>;
      if (customEv.detail) {
        fireAlarmExperience(customEv.detail);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkReminders();
      }
    };

    const handleRemindersUpdated = () => {
      checkReminders();
    };

    checkReminders();
    const interval = setInterval(checkReminders, 5000);

    // Web Worker timer reduces browser background-tab interval throttling
    let worker: Worker | null = null;
    if (typeof Worker !== 'undefined') {
      try {
        worker = new Worker('/alarm-worker.js');
        worker.onmessage = (msg) => {
          if (msg.data?.type === 'TICK') {
            checkReminders();
          }
        };
        worker.postMessage({ type: 'START', intervalMs: 5000 });
      } catch {
        worker = null;
      }
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('vayu-trigger-alarm', handleTestTriggerEvent);
    window.addEventListener('vayu-reminders-updated', handleRemindersUpdated);

    return () => {
      clearInterval(interval);
      if (worker) {
        worker.postMessage({ type: 'STOP' });
        worker.terminate();
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('vayu-trigger-alarm', handleTestTriggerEvent);
      window.removeEventListener('vayu-reminders-updated', handleRemindersUpdated);
    };
  }, [fireAlarmExperience]);

  const handleSnoozeAlarm = async (minutes: number) => {
    stopAlarmRing();
    setAlarmAudioBlocked(false);
    await unlockAlarmAudio();
    if (ringingAlarm) {
      const snoozeUntil = Date.now() + minutes * 60 * 1000;
      await saveReminderToBackend({
        ...ringingAlarm,
        snoozeUntil,
      });
    }
    setRingingAlarm(null);
  };

  const handleDismissAlarm = async () => {
    stopAlarmRing();
    setAlarmAudioBlocked(false);
    if (ringingAlarm && ringingAlarm.snoozeUntil) {
      await saveReminderToBackend({
        ...ringingAlarm,
        snoozeUntil: null,
      });
    }
    setRingingAlarm(null);
  };

  const handleViewChecklistFromAlarm = async (rem: UserReminder) => {
    stopAlarmRing();
    setAlarmAudioBlocked(false);
    setRingingAlarm(null);
    setFocusReminderId(rem.id);
    setCurrentTab('smart-alerts');
  };

  const handleToggleAlarmChecklistItem = async (itemId: string) => {
    if (!ringingAlarm) return;
    const updated: UserReminder = {
      ...ringingAlarm,
      checklist: ringingAlarm.checklist.map((c) =>
        c.id === itemId ? { ...c, checked: !c.checked } : c
      ),
    };
    setRingingAlarm(updated);
    await saveReminderToBackend(updated);
  };

  const handleOpenVayuWithPrompt = (promptText?: string) => {
    if (promptText) {
      setVayuExternalPrompt(promptText);
    } else {
      setCurrentTab('vayu-ai');
    }
  };

  // Tab metadata titles and subtitles
  const getTabMeta = () => {
    switch (currentTab) {
      case 'home':
      case 'overview':
        return {
          title: 'Environmental Wellness & Air Overview',
          subtitle: 'Real-time air quality, weather outlook, and personalized guidance',
        };
      case 'explore':
      case 'live':
      case 'crowdsource':
        return {
          title: 'Explore Outdoor Places & Local Air',
          subtitle: 'Discover parks, green spaces, monitoring stations & skyline observations',
        };
      case 'routes':
      case 'route':
        return {
          title: 'Clean-Air Route Navigator',
          subtitle: 'Compare cleaner, balanced, and fastest real road corridors',
        };
      case 'health':
      case 'prediction':
        return {
          title: 'Health Advisor & 24h Forecast',
          subtitle: 'Easy-to-understand outdoor precautions and hourly outlook',
        };
      case 'smart-alerts':
        return {
          title: 'Smart Alerts & Preparation',
          subtitle: 'Unified activity checklists, real weather briefings & alarms',
        };
      case 'vayu-ai':
        return {
          title: 'Vayu AI Environmental Companion',
          subtitle: 'Conversational guidance grounded in live telemetry and your preferences',
        };
      default:
        return {
          title: 'Vayu Sethu Environmental Companion',
          subtitle: 'Real-time environmental monitoring',
        };
    }
  };

  const { title, subtitle } = getTabMeta();

  const forecastPreview = (effectiveData?.hourlyNext24h || [])
    .slice(0, 6)
    .map((h) => `${h.hourLabel}: AQI ~${h.hourly_cpcb_subindex_proxy ?? h.us_aqi ?? 'N/A'} (${h.weather_text || ''})`)
    .join(', ');

  const telemetryContext = {
    aqi: effectiveCpcb?.aqi ?? effectiveData?.current.us_aqi,
    category: effectiveCpcb?.category,
    dominantPollutant: effectiveCpcb?.dominantPollutantKey,
    pm25: effectiveData?.current.pm2_5,
    pm10: effectiveData?.current.pm10,
    no2: effectiveData?.current.nitrogen_dioxide,
    so2: effectiveData?.current.sulphur_dioxide,
    co: effectiveData?.current.carbon_monoxide,
    o3: effectiveData?.current.ozone,
    temperature: effectiveData?.current.temperature,
    humidity: effectiveData?.current.humidity,
    windSpeed: effectiveData?.current.wind_speed_10m,
    weatherCondition: effectiveData?.current.weather_condition,
    stationName: isDemoMode ? `${activeLocation.name} (${demoPayload?.spec.shortLabel})` : activeLocation.name,
    dataSource: effectiveData?.airQualityProvider,
    forecastSummary: forecastPreview || undefined,
    preferredActivity: getPrimaryPlannedActivityFromInterests(preferences.interests),
    preferredTime: preferences.preferredActivityTime,
    savedPlaces: preferences.savedPlaces.map((p) => p.name),
  };

  const isTabActive = (
    dest: 'home' | 'explore' | 'routes' | 'health' | 'smart-alerts' | 'vayu-ai'
  ) => {
    if (currentTab === dest) return true;
    if (dest === 'home' && currentTab === 'overview') return true;
    if (dest === 'explore' && (currentTab === 'live' || currentTab === 'crowdsource')) return true;
    if (dest === 'routes' && currentTab === 'route') return true;
    if (dest === 'health' && currentTab === 'prediction') return true;
    return false;
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-teal-cloudWhite text-teal-deep">
      {/* Desktop Collapsible Sidebar (768px and above) */}
      <div className="hidden md:block flex-shrink-0">
        <Sidebar
          currentTab={currentTab}
          onSelectTab={(tab) => setCurrentTab(tab)}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden bg-teal-cloudWhite">
        {/* Sticky Header with automatic location switcher & transparent source badge */}
        <Header
          currentTabTitle={title}
          currentTabSubtitle={subtitle}
          activeLocation={activeLocation}
          savedPlaces={preferences.savedPlaces}
          onSelectLocation={setActiveLocation}
          onDetectGps={detectCurrentLocation}
          gpsStatus={gpsStatus}
          dataSourceLabel={effectiveData?.airQualityProvider}
          isModelled={effectiveData?.isModelled ?? true}
          onRefresh={() => {
            if (isDemoMode) setDemoScenarioId(null);
            refetch();
          }}
          isRefreshing={refreshing}
          lastRetrievalTime={isDemoMode ? demoPayload?.spec.shortLabel : lastUpdatedFormatted}
          demoScenarioId={demoScenarioId}
          onSelectDemoScenario={(id) => {
            setDemoScenarioId(id);
            if (!id) refetch();
          }}
          largeText={Boolean(preferences.largeText)}
          onToggleLargeText={() => {
            const nextPrefs: UserPreferences = {
              ...preferences,
              largeText: !preferences.largeText,
            };
            setPreferences(nextPrefs);
            saveUserPreferences(nextPrefs);
          }}
        />

        {/* Scrollable Main Viewport */}
        <main className="flex-1 overflow-y-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 pb-28 md:pb-24">
          {backendDisconnected && (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-amber-950 shadow-sm"
            >
              <div className="flex items-start sm:items-center gap-2.5 text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Backend API connection unavailable. Some live routes, AI insights, and preferences may fall back until reconnected.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  checkBackendHealth();
                  refetch();
                }}
                disabled={checkingBackend}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60 transition-colors self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingBackend ? 'animate-spin' : ''}`} />
                <span>{checkingBackend ? 'Checking...' : 'Retry Connection'}</span>
              </button>
            </div>
          )}

          {/* 1. HOME DESTINATION */}
          {isTabActive('home') && (
            <OverviewSection
              liveData={effectiveData}
              cpcbResult={effectiveCpcb}
              loading={loading && !isDemoMode}
              refreshing={refreshing}
              error={isDemoMode ? null : error}
              isStaleOfflineView={isStaleOfflineView}
              lastAvailableTimeFormatted={lastAvailableTimeFormatted}
              canRestoreLastAvailable={canRestoreLastAvailable}
              onRestoreLastAvailable={restoreLastAvailableData}
              isDemoMode={isDemoMode}
              demoScenarioLabel={demoPayload?.spec.label}
              onExitDemo={() => {
                setDemoScenarioId(null);
                refetch();
              }}
              lastUpdated={lastUpdatedFormatted}
              activeLocation={activeLocation}
              onSelectLocation={setActiveLocation}
              preferences={preferences}
              onPreferencesChange={setPreferences}
              onRetry={refetch}
              onNavigateToLive={() => {
                setCurrentTab('explore');
                setExploreSubTab('stations');
              }}
              onNavigateToExplore={() => {
                setCurrentTab('explore');
                setExploreSubTab('discover');
              }}
              onNavigateToRoutes={() => setCurrentTab('routes')}
              onNavigateToHealth={() => setCurrentTab('health')}
              onNavigateToAlerts={() => setCurrentTab('smart-alerts')}
              onNavigateToAI={(prompt) => handleOpenVayuWithPrompt(prompt)}
              onStartTour={() => setIsTourOpen(true)}
            />
          )}

          {/* 2. EXPLORE DESTINATION (Place Discovery + Monitoring Stations + Sky Camera AI) */}
          {isTabActive('explore') && (
            <div className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-1 border-b border-teal-mist">
                <div className="flex items-center p-1 rounded-xl bg-white border border-teal-mist shadow-sm max-w-full overflow-x-auto">
                  <button
                    onClick={() => setExploreSubTab('discover')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all touch-manipulation whitespace-nowrap ${
                      exploreSubTab === 'discover'
                        ? 'bg-teal-deep text-white shadow-sm'
                        : 'text-teal-storm hover:text-teal-deep'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Discover Places</span>
                  </button>
                  <button
                    onClick={() => setExploreSubTab('stations')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all touch-manipulation whitespace-nowrap ${
                      exploreSubTab === 'stations'
                        ? 'bg-teal-deep text-white shadow-sm'
                        : 'text-teal-storm hover:text-teal-deep'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Monitoring Stations</span>
                  </button>
                  <button
                    onClick={() => setExploreSubTab('sky-map')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all touch-manipulation whitespace-nowrap ${
                      exploreSubTab === 'sky-map'
                        ? 'bg-teal-deep text-white shadow-sm'
                        : 'text-teal-storm hover:text-teal-deep'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Sky Camera AI</span>
                  </button>
                </div>
                <span className="text-[11px] text-teal-storm hidden sm:inline font-mono">
                  Place Discovery, Stations &amp; Skyline Map
                </span>
              </div>

              {exploreSubTab === 'discover' && (
                <ExplorePlacesSection
                  activeLocation={activeLocation}
                  preferences={preferences}
                  onPreferencesChange={setPreferences}
                  onPlanRouteToPlace={(place) => {
                    setRoutePrefillDest(place);
                    setCurrentTab('routes');
                  }}
                  onOpenVayuChat={(prompt) => handleOpenVayuWithPrompt(prompt)}
                />
              )}

              {exploreSubTab === 'stations' && (
                <LiveAirQualitySection
                  selectedStation={selectedStation}
                  onSelectStation={setSelectedStation}
                />
              )}

              {exploreSubTab === 'sky-map' && (
                <CrowdsourcedMapSection />
              )}
            </div>
          )}

          {/* 3. ROUTES DESTINATION */}
          {isTabActive('routes') && (
            <SmartRouteOptimizerSection
              defaultTravelMode={
                preferences.interests.includes('walking') && !preferences.interests.includes('cycling')
                  ? 'walking'
                  : preferences.interests.includes('commuting') && !preferences.interests.includes('cycling')
                  ? 'driving'
                  : 'cycling'
              }
              prefilledDestination={routePrefillDest}
              onClearPrefilledDestination={() => setRoutePrefillDest(null)}
              onOpenVayuChat={(prompt) => handleOpenVayuWithPrompt(prompt)}
            />
          )}

          {/* 4. HEALTH DESTINATION (Advisory + 24h Forecast + Exposure History) */}
          {isTabActive('health') && (
            <div className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-1 border-b border-teal-mist">
                <div className="flex items-center p-1 rounded-xl bg-white border border-teal-mist shadow-sm max-w-full overflow-x-auto">
                  <button
                    onClick={() => setHealthSubTab('advisories')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all touch-manipulation whitespace-nowrap ${
                      healthSubTab === 'advisories'
                        ? 'bg-teal-deep text-white shadow-sm'
                        : 'text-teal-storm hover:text-teal-deep'
                    }`}
                  >
                    <HeartPulse className="w-3.5 h-3.5" />
                    <span>Personal Health Precautions</span>
                  </button>
                  <button
                    onClick={() => setHealthSubTab('forecast')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all touch-manipulation whitespace-nowrap ${
                      healthSubTab === 'forecast'
                        ? 'bg-teal-deep text-white shadow-sm'
                        : 'text-teal-storm hover:text-teal-deep'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>24h Forecast</span>
                  </button>
                  <button
                    onClick={() => setHealthSubTab('history')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all touch-manipulation whitespace-nowrap ${
                      healthSubTab === 'history'
                        ? 'bg-teal-deep text-white shadow-sm'
                        : 'text-teal-storm hover:text-teal-deep'
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Exposure History</span>
                  </button>
                </div>
                <span className="text-[11px] text-teal-storm hidden sm:inline font-mono">
                  Location-Aware Precautions, Timing &amp; Log
                </span>
              </div>

              {healthSubTab === 'advisories' && (
                <HealthAdvisorSection
                  liveData={effectiveData}
                  telemetryContext={telemetryContext}
                  activeLocationName={activeLocation.name}
                  activeCoordinates={activeLocation.coordinates}
                  savedPlaces={preferences.savedPlaces}
                  preferences={preferences}
                  onPreferencesChange={setPreferences}
                  onOpenVayuChat={(q) => handleOpenVayuWithPrompt(q)}
                  onConvertChecklistToAlert={(draft) => {
                    setSmartAlertDraft(draft);
                    setCurrentTab('smart-alerts');
                  }}
                  isDemoMode={isDemoMode}
                />
              )}

              {healthSubTab === 'forecast' && (
                <AIPredictionSection 
                  hourlyForecast={effectiveData?.hourlyNext24h}
                  loading={loading && !isDemoMode}
                  error={isDemoMode ? null : error}
                  onRetry={refetch}
                />
              )}

              {healthSubTab === 'history' && (
                <ExposureHistorySection
                  liveData={effectiveData}
                  activeLocationName={activeLocation.name}
                  preferences={preferences}
                  onPreferencesChange={setPreferences}
                  isDemoMode={isDemoMode}
                />
              )}
            </div>
          )}

          {/* 5. SMART ALERTS DESTINATION */}
          {isTabActive('smart-alerts') && (
            <SmartAlertsSection
              activeLocationName={activeLocation.name}
              activeCoordinates={activeLocation.coordinates}
              savedPlaces={preferences.savedPlaces}
              draftFromHealth={smartAlertDraft}
              onClearDraft={() => setSmartAlertDraft(null)}
              focusReminderId={focusReminderId}
              onClearFocusReminder={() => setFocusReminderId(null)}
              onTriggerAlarmNow={(rem) => fireAlarmExperience(rem)}
            />
          )}

          {/* 5. VAYU AI DESTINATION (Dedicated Screen) */}
          {isTabActive('vayu-ai') && (
            <div className="space-y-4">
              <VayuAICopilot
                telemetryContext={telemetryContext}
                mode="dedicated"
                externalPrompt={vayuExternalPrompt}
                onClearExternalPrompt={() => setVayuExternalPrompt(null)}
              />
            </div>
          )}

          {/* Floating Vayu AI Copilot on non-AI destinations */}
          {!isTabActive('vayu-ai') && (
            <VayuAICopilot
              telemetryContext={telemetryContext}
              mode="floating"
              externalPrompt={vayuExternalPrompt}
              onClearExternalPrompt={() => setVayuExternalPrompt(null)}
            />
          )}

          {/* Clean Editorial Footer */}
          <footer className="pt-8 pb-6 md:pr-36 text-center text-xs text-teal-storm border-t border-teal-mist flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <VayuSethuEmblem className="w-6 h-6" />
              <span className="font-serif font-bold text-teal-deep">VAYU SETHU</span>
              <span className="text-teal-atmospheric">•</span>
              <span className="italic font-serif text-teal-storm">One platform. Every breath accounted for.</span>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (< 768px) */}
      <BottomNav
        currentTab={currentTab}
        onSelectTab={(tab) => setCurrentTab(tab)}
      />

      {/* Full-Attention Ringing Smart Alarm Overlay */}
      <AlarmTriggerOverlay
        reminder={ringingAlarm}
        audioBlocked={alarmAudioBlocked}
        onUnlockAudio={async () => {
          const unlocked = await unlockAlarmAudio();
          if (unlocked && ringingAlarm) {
            const res = await startAlarmRing(true, true);
            setAlarmAudioBlocked(res.audioBlocked);
          }
        }}
        onSnooze={handleSnoozeAlarm}
        onDismiss={handleDismissAlarm}
        onViewChecklist={handleViewChecklistFromAlarm}
        onToggleChecklistItem={handleToggleAlarmChecklistItem}
      />

      {/* First-Time User Onboarding (Non-intrusive, skippable, runs once) */}
      <OnboardingModal
        isOpen={!preferences.hasOnboarded}
        preferences={preferences}
        activeLocation={activeLocation}
        gpsStatus={gpsStatus}
        onDetectGps={detectCurrentLocation}
        onSelectLocation={setActiveLocation}
        onComplete={(updatedPrefs) => {
          setPreferences(updatedPrefs);
          if (!hasCompletedVayuTour()) {
            setIsTourOpen(true);
          }
        }}
      />

      {/* Interactive Vayu Guided Tour */}
      <VayuGuideTour
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
        onNavigateTab={(tab) => setCurrentTab(tab)}
        onAskVayu={(q) => handleOpenVayuWithPrompt(q)}
      />
    </div>
  );
};

export default App;

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin,
  Clock,
  Umbrella,
  Droplet,
  Sun,
  Wind,
  Footprints,
  Bike,
  Activity,
  Navigation,
  Compass,
  ChevronDown,
  ChevronUp,
  Search,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  HeartHandshake,
  Plus,
  Edit2,
  Trash2,
  BellRing,
  Sparkles,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Check,
  Minus,
  RotateCcw,
  ClipboardCheck,
} from 'lucide-react';
import type { LiveAirQualityState, HourlyForecastItem } from '../../types/openMeteo';
import type { TelemetryContext } from '../../services/geminiService';
import type { SavedPlace, AlertPreferences, UserPreferences } from '../../utils/personalization';
import { fetchLiveAirQuality } from '../../services/airQualityService';
import {
  saveUserPreferences,
  getPrimaryPlannedActivityFromInterests,
} from '../../utils/personalization';
import { getCPCBNAQICategory } from '../../utils/cpcbAqiCalculator';
import { getISTDateAndTime, getISTFutureDateIso, type SmartAlertDraft } from '../../utils/smartAlarm';
import { HealthWellbeingVisual } from '../visuals/SectionVisuals';
import { VayuIllustration, type VayuIllustrationKind } from '../visuals/VayuIllustrations';
import { VayuContextHint } from '../guide/VayuContextHint';

interface HealthAdvisorSectionProps {
  liveData: LiveAirQualityState | null;
  telemetryContext?: TelemetryContext;
  activeLocationName: string;
  activeCoordinates: [number, number];
  savedPlaces: SavedPlace[];
  preferences: UserPreferences;
  onPreferencesChange: (prefs: UserPreferences) => void;
  onOpenVayuChat: (initialQuestion: string) => void;
  onConvertChecklistToAlert?: (draft: SmartAlertDraft) => void;
  isDemoMode?: boolean;
}

type PlannedActivity =
  | 'walking'
  | 'jogging'
  | 'running'
  | 'cycling'
  | 'commuting'
  | 'travel'
  | 'outdoor'
  | 'custom';

type TimePreset = 'now' | 'morning' | 'afternoon' | 'evening' | 'night' | 'custom';

type ChecklistAnswer = 'ready' | 'remind' | 'skip';

interface ChecklistQuestionOption {
  value: ChecklistAnswer;
  label: string;
}

interface OutingQuestionItem {
  id: string;
  question: string;
  hint: string;
  alertLabel: string;
  kind: 'advisory' | 'personal';
  icon: React.FC<{ className?: string }>;
  options: ChecklistQuestionOption[];
  feedback: Record<ChecklistAnswer, string>;
}

interface PersonalChecklistItem {
  id: string;
  label: string;
}

const QUICK_ADD_SUGGESTIONS: Array<{
  label: string;
  matchKeywords: string[];
}> = [
  { label: 'Water bottle', matchKeywords: ['water'] },
  { label: 'Sunscreen', matchKeywords: ['sunscreen', 'uv'] },
  { label: 'Umbrella', matchKeywords: ['umbrella', 'rain'] },
  { label: 'Mask', matchKeywords: ['mask'] },
  { label: 'Inhaler / meds', matchKeywords: ['inhaler', 'med'] },
  { label: 'Keys & phone', matchKeywords: ['key', 'phone'] },
];

function formatPersonalAsQuestion(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.endsWith('?')) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower.includes('water bottle')) return 'Did you take your water bottle?';
  if (lower.includes('sunscreen')) return 'Did you apply sunscreen?';
  if (lower.includes('umbrella')) return 'Is an umbrella in your bag?';
  if (lower.includes('mask')) return 'Do you have your mask ready?';
  return `Did you remember ${trimmed}?`;
}

const ACTIVITY_OPTIONS: Array<{
  id: PlannedActivity;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'walking', label: 'Walking', icon: Footprints },
  { id: 'jogging', label: 'Jogging', icon: Activity },
  { id: 'running', label: 'Running', icon: Activity },
  { id: 'cycling', label: 'Cycling', icon: Bike },
  { id: 'commuting', label: 'Commuting', icon: Navigation },
  { id: 'travel', label: 'Travel', icon: Compass },
  { id: 'outdoor', label: 'Outdoor activities', icon: Sun },
  { id: 'custom', label: 'Custom activity', icon: Edit2 },
];

function findForecastStepForDateTime(
  hourly: HourlyForecastItem[],
  targetDateIso: string,
  targetHour: number
): HourlyForecastItem | null {
  if (!hourly || hourly.length === 0) return null;

  let bestMatch: HourlyForecastItem | null = null;
  let smallestDiffMinutes = Infinity;
  const targetMs = new Date(
    `${targetDateIso}T${String(targetHour).padStart(2, '0')}:00:00+05:30`
  ).getTime();

  for (const h of hourly) {
    const stepMs = new Date(h.time).getTime();
    if (isNaN(stepMs)) continue;
    const diffMin = Math.abs(stepMs - targetMs) / 60000;
    if (diffMin < smallestDiffMinutes) {
      smallestDiffMinutes = diffMin;
      bestMatch = h;
    }
  }

  return smallestDiffMinutes <= 90 ? bestMatch : null;
}

export const HealthAdvisorSection: React.FC<HealthAdvisorSectionProps> = ({
  liveData,
  activeLocationName,
  activeCoordinates,
  savedPlaces,
  preferences,
  onPreferencesChange,
  onOpenVayuChat,
  onConvertChecklistToAlert,
  isDemoMode = false,
}) => {
  const istNow = getISTDateAndTime();
  const tomorrowIso = getISTFutureDateIso(1);
  const maxForecastIso = getISTFutureDateIso(2);

  const [activity, setActivity] = useState<PlannedActivity>(() =>
    getPrimaryPlannedActivityFromInterests(preferences.interests)
  );
  const [customActivityText, setCustomActivityText] = useState<string>('');
  const [isSensitiveGroup, setIsSensitiveGroup] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<string>(istNow.dateIso);
  const [timePreset, setTimePreset] = useState<TimePreset>('now');
  const [customTime, setCustomTime] = useState<string>('17:30');

  const [customLocation, setCustomLocation] = useState<{
    name: string;
    coordinates: [number, number];
  } | null>(null);
  const [localTelemetry, setLocalTelemetry] = useState<LiveAirQualityState | null>(null);
  const [loadingLocation, setLoadingLocation] = useState<boolean>(false);

  // Location autocomplete search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ name: string; fullName: string; coordinates: [number, number] }>
  >([]);

  // Expandable explanations, technical drawer & interactive checklist answers
  const [showWhyVerdict, setShowWhyVerdict] = useState(false);
  const [showRawPollutants, setShowRawPollutants] = useState(false);
  const [checklistAnswers, setChecklistAnswers] = useState<Record<string, ChecklistAnswer>>({});
  const [showAlertPrefs, setShowAlertPrefs] = useState(false);

  // Personal items added right inside Health Advisory checklist
  const [personalItems, setPersonalItems] = useState<PersonalChecklistItem[]>([]);
  const [newPersonalText, setNewPersonalText] = useState('');
  const [editingPersonalId, setEditingPersonalId] = useState<string | null>(null);
  const [editingPersonalText, setEditingPersonalText] = useState('');

  // Best Time to Go forecast comparison state
  const [loadingBestTime, setLoadingBestTime] = useState(false);
  const [bestTimeError, setBestTimeError] = useState<string | null>(null);
  const [bestTimeData, setBestTimeData] = useState<{
    forecastAvailable: boolean;
    recommendedTime?: string;
    recommendedLabel?: string;
    estimatedAqi?: number | null;
    reason?: string;
    comparisonSlots?: Array<{
      timeValue: string;
      hourLabel: string;
      aqi: number | null;
      temperature: number | null;
      precipProb: number;
      suitability: string;
      note: string;
    }>;
  } | null>(null);

  // Fetch specific location forecast whenever customLocation changes
  useEffect(() => {
    if (!customLocation) {
      setLocalTelemetry(null);
      return;
    }
    let cancelled = false;
    setLoadingLocation(true);
    fetchLiveAirQuality(customLocation.coordinates[0], customLocation.coordinates[1])
      .then((res) => {
        if (!cancelled) setLocalTelemetry(res);
      })
      .catch(() => {
        if (!cancelled) setLocalTelemetry(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingLocation(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customLocation]);

  // Specific location search via /api/routes/geocode
  useEffect(() => {
    const q = searchText.trim();
    if (!searchOpen || q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(
        `/api/routes/geocode?q=${encodeURIComponent(q)}&lat=${activeCoordinates[0]}&lon=${activeCoordinates[1]}`
      )
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setSearchResults(data.slice(0, 6));
        })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, searchOpen, activeCoordinates]);

  const effectiveTelemetry = customLocation ? localTelemetry : liveData;
  const effectiveLocationLabel = customLocation ? customLocation.name : activeLocationName;
  const effectiveCoords = customLocation ? customLocation.coordinates : activeCoordinates;
  const hourly = effectiveTelemetry?.hourlyNext24h || [];

  const activityLabel =
    activity === 'custom'
      ? customActivityText.trim() || 'Custom Activity'
      : ACTIVITY_OPTIONS.find((a) => a.id === activity)?.label || 'Activity';

  // Resolve hour & display string cleanly
  const resolvedHourAndLabel = (() => {
    switch (timePreset) {
      case 'morning':
        return { hour: 8, timeHHMM: '08:00', display: 'Morning (8:00 AM)', isNow: false };
      case 'afternoon':
        return { hour: 14, timeHHMM: '14:00', display: 'Afternoon (2:00 PM)', isNow: false };
      case 'evening':
        return { hour: 18, timeHHMM: '17:30', display: 'Evening (5:30 PM)', isNow: false };
      case 'night':
        return { hour: 21, timeHHMM: '21:00', display: 'Night (9:00 PM)', isNow: false };
      case 'custom': {
        const [hhStr, mmStr] = customTime.split(':');
        const hNum = parseInt(hhStr, 10);
        const mNum = parseInt(mmStr, 10) || 0;
        const safeH = isNaN(hNum) ? 8 : Math.min(23, Math.max(0, hNum));
        const hhPad = String(safeH).padStart(2, '0');
        const mmPad = String(mNum).padStart(2, '0');
        const d = new Date(`2026-01-01T${hhPad}:${mmPad}:00`);
        const lbl = d.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
        return {
          hour: mNum >= 30 ? Math.min(23, safeH + 1) : safeH,
          timeHHMM: `${hhPad}:${mmPad}`,
          display: lbl,
          isNow: false,
        };
      }
      case 'now':
      default: {
        const currentHourIst = Math.floor(istNow.totalMinutes / 60);
        return {
          hour: currentHourIst,
          timeHHMM: istNow.timeHHMM,
          display: 'Right Now',
          isNow: selectedDate === istNow.dateIso,
        };
      }
    }
  })();

  const selectedStep = resolvedHourAndLabel.isNow
    ? null
    : findForecastStepForDateTime(hourly, selectedDate, resolvedHourAndLabel.hour);

  const isForecastMissing =
    loadingLocation ||
    !effectiveTelemetry ||
    (!resolvedHourAndLabel.isNow && !selectedStep);

  // Extract telemetry strictly for selected location + time (never falls back to current AQI for future windows!)
  const currentAqi = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.cpcbScientificResult?.aqi ?? effectiveTelemetry?.current?.us_aqi ?? null
    : selectedStep?.hourly_cpcb_subindex_proxy ?? selectedStep?.us_aqi ?? null;

  const aqiMeta = currentAqi != null ? getCPCBNAQICategory(currentAqi) : null;
  const aqiCategoryLabel = aqiMeta?.category ?? 'Unavailable';

  const currentPm25 = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.pm2_5
    : selectedStep?.pm2_5;
  const currentPm10 = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.pm10
    : selectedStep?.pm10;
  const currentO3 = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.ozone
    : selectedStep?.o3;
  const currentNo2 = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.nitrogen_dioxide
    : selectedStep?.no2;
  const currentSo2 = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.sulphur_dioxide
    : selectedStep?.so2;
  const currentCo = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.carbon_monoxide != null
      ? Math.round((effectiveTelemetry.current.carbon_monoxide / 1000) * 100) / 100
      : null
    : selectedStep?.co;

  const dominantPollutant = isForecastMissing
    ? 'Unavailable'
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.cpcbScientificResult?.dominantPollutantName || 'PM2.5'
    : selectedStep?.dominant_pollutant || 'PM2.5';

  const currentTemp = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.temperature
    : selectedStep?.temperature;
  const currentPrecipProb = isForecastMissing
    ? 0
    : selectedStep?.precipitation_probability ?? (hourly[0]?.precipitation_probability ?? 0);
  const currentPrecip = isForecastMissing
    ? 0
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.precipitation ?? 0
    : selectedStep?.precipitation ?? 0;
  const currentUv = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.uv_index
    : selectedStep?.uv_index;
  const weatherDesc = isForecastMissing
    ? null
    : resolvedHourAndLabel.isNow
    ? effectiveTelemetry?.current?.weather_condition
    : selectedStep?.weather_text;

  // Multi-factor verdict computation
  const isHighIntensity = activity === 'jogging' || activity === 'running' || activity === 'cycling';
  const isRoadExposure = activity === 'commuting' || activity === 'cycling';
  const hasHeavyRain = currentPrecip > 1.5 || currentPrecipProb >= 65;
  const hasWarmStress = currentTemp != null && currentTemp >= 34;

  interface ActivityVerdict {
    status: string;
    tone: 'good' | 'suitable' | 'caution' | 'warning' | 'severe' | 'unavailable';
    plainEnglish: string;
    detailedWhy: string;
    activityTips: string[];
  }

  const getActivitySpecificTips = (aqiVal: number): string[] => {
    if (activity === 'walking') {
      return [
        aqiVal > 100
          ? 'Keep your walk shorter along tree-shaded lanes away from busy junctions.'
          : 'Great conditions for a comfortable neighborhood or park walk.',
        aqiVal > 120
          ? 'Consider carrying a particulate mask if walking beside heavy traffic.'
          : 'No breathing gear needed; focus on comfortable shoes and water.',
      ];
    }
    if (activity === 'jogging' || activity === 'running') {
      if (aqiVal > 150) {
        return [
          'Hard running sharply multiplies the air you breathe—switch to indoor stretching, treadmill, or yoga.',
          'Wait for early morning or late evening when particulates drop.',
        ];
      }
      if (aqiVal > 100) {
        return [
          'Keep pace conversational inside green park canopies rather than roadside tracks.',
          'Shorten intervals if you feel airway dryness or fatigue.',
        ];
      }
      return [
        'Steady breathing conditions are supportive for outdoor runs.',
        'Carry water and check shade if exercising after midday.',
      ];
    }
    if (activity === 'cycling') {
      return [
        'Wear your helmet and use front/rear lights—especially under overcast skies or mist.',
        aqiVal > 100
          ? 'Choose quieter inner routes via Clean Routes to cut roadside exhaust exposure.'
          : 'Main roads are relatively clear; side streets still offer fresher airflow.',
        ...(currentPm10 != null && currentPm10 > 100
          ? ['Wear wrap-around cycling glasses to shield eyes from coarse dust.']
          : []),
      ];
    }
    if (activity === 'commuting') {
      return [
        currentPrecipProb >= 35
          ? `Leave 10 minutes earlier with rain protection (${currentPrecipProb}% rain probability).`
          : 'Smooth commuting conditions expected along primary routes.',
        aqiVal > 120
          ? 'Keep windows rolled up in slow junctions or wear a snug N95 mask on two-wheelers.'
          : 'Light transit exposure; Metro or green corridors keep air fresh.',
      ];
    }
    return [
      aqiVal > 120
        ? `Plan ${activityLabel.toLowerCase()} with shorter outdoor blocks and shade breaks.`
        : `Conditions support relaxed ${activityLabel.toLowerCase()} around ${effectiveLocationLabel}.`,
      currentPrecipProb >= 35 || (currentUv ?? 0) >= 6
        ? 'Pack weather-appropriate protection (rain layer or UV sun gear).'
        : 'Light layers and drinking water are plenty.',
    ];
  };

  const verdict: ActivityVerdict = (() => {
    if (loadingLocation) {
      return {
        status: 'Loading forecast...',
        tone: 'unavailable',
        plainEnglish: `Fetching real-time air and weather data for ${effectiveLocationLabel}...`,
        detailedWhy: 'Retrieving live telemetry and 48-hour Open-Meteo predictions.',
        activityTips: ['Please wait a moment while live measurements load.'],
      };
    }

    if (isForecastMissing || currentAqi == null) {
      return {
        status: 'Forecast unavailable',
        tone: 'unavailable',
        plainEnglish: `Real forecast data is unavailable for ${effectiveLocationLabel} on ${selectedDate} at ${resolvedHourAndLabel.display}. Vayu Sethu never marks unverified conditions as safe.`,
        detailedWhy:
          'Hourly air-quality telemetry covers roughly the next 48 hours from the latest station & Open-Meteo sync.',
        activityTips: [
          'Select Today, Tomorrow, or a valid time within the 48-hour window.',
          'Check again once connection to live sensors is restored.',
        ],
      };
    }

    if (currentAqi > 300) {
      return {
        status: 'Consider indoor alternatives',
        tone: 'severe',
        plainEnglish: `Air quality around ${effectiveLocationLabel} is Severe (AQI ${currentAqi}). Outdoor ${activityLabel.toLowerCase()} carries high respiratory irritation right now—stay indoors when possible.`,
        detailedWhy: `${dominantPollutant} is at severe concentration. Deep breathing or prolonged outdoor time greatly increases particulate intake.`,
        activityTips: getActivitySpecificTips(currentAqi),
      };
    }

    if (currentAqi > 200) {
      return {
        status: isHighIntensity ? 'Avoid strenuous outdoor exercise' : 'Consider indoor alternatives',
        tone: 'severe',
        plainEnglish: `Air quality is Poor (AQI ${currentAqi}) at ${resolvedHourAndLabel.display}. Move strenuous ${activityLabel.toLowerCase()} indoors and wear a snug N95 mask for essential trips.`,
        detailedWhy: `Driven mainly by ${dominantPollutant}, particles can irritate lungs—especially when breathing rate rises during exercise.`,
        activityTips: getActivitySpecificTips(currentAqi),
      };
    }

    if (currentAqi > 150) {
      if (isHighIntensity || isSensitiveGroup) {
        return {
          status: 'Avoid strenuous outdoor exercise',
          tone: 'warning',
          plainEnglish: `Air quality is elevated (AQI ${currentAqi}) during this window. ${activityLabel} increases how quickly you breathe particulates in—consider an indoor workout or lower intensity.`,
          detailedWhy: `Elevated ${dominantPollutant} (${aqiCategoryLabel}) affects active lungs and sensitive airways first.`,
          activityTips: getActivitySpecificTips(currentAqi),
        };
      }
      return {
        status: 'Limit outdoor activity',
        tone: 'warning',
        plainEnglish: `Noticeable particulate buildup around ${effectiveLocationLabel} (AQI ${currentAqi}). Keep outdoor ${activityLabel.toLowerCase()} shorter and avoid heavy traffic corridors.`,
        detailedWhy: `Pollution is moderately high (${dominantPollutant}), raising roadside exposure.`,
        activityTips: getActivitySpecificTips(currentAqi),
      };
    }

    if (currentAqi > 100 || (isHighIntensity && (hasHeavyRain || hasWarmStress))) {
      return {
        status: isHighIntensity || isSensitiveGroup ? 'Limit outdoor activity' : 'Take precautions',
        tone: 'caution',
        plainEnglish:
          currentAqi > 100
            ? `Air quality is moderate (AQI ${currentAqi}) at ${resolvedHourAndLabel.display}. ${isHighIntensity ? 'Ease your pace and choose park greenery' : 'You can head out while taking basic roadside precautions'}.`
            : `Air is clean (AQI ${currentAqi}), though ${hasHeavyRain ? `${currentPrecipProb}% rain` : `${Math.round(currentTemp ?? 34)}°C heat`} warrants caution for ${activityLabel.toLowerCase()}.`,
        detailedWhy: `Primary pollutant: ${dominantPollutant}. Weather: ${weatherDesc || 'Available'}${currentTemp != null ? `, ${Math.round(currentTemp)}°C` : ''}.`,
        activityTips: getActivitySpecificTips(currentAqi),
      };
    }

    if (currentAqi > 50) {
      if (isSensitiveGroup && isHighIntensity) {
        return {
          status: 'Take precautions',
          tone: 'caution',
          plainEnglish: `Air is Satisfactory (AQI ${currentAqi}), but high-effort ${activityLabel.toLowerCase()} with sensitive breathing warrants gentle pacing away from dusty main roads.`,
          detailedWhy: `Sensitive airways react earlier to coarse dust and afternoon ozone fluctuations.`,
          activityTips: getActivitySpecificTips(currentAqi),
        };
      }
      return {
        status: 'Generally suitable',
        tone: 'suitable',
        plainEnglish: `Air quality looks comfortable around ${effectiveLocationLabel} at ${resolvedHourAndLabel.display} (AQI ${currentAqi} • ${aqiCategoryLabel}). A pleasant window for ${activityLabel.toLowerCase()}.`,
        detailedWhy: `Manageable ${dominantPollutant} levels paired with ${weatherDesc || 'calm conditions'}.`,
        activityTips: getActivitySpecificTips(currentAqi),
      };
    }

    return {
      status: 'Good conditions',
      tone: 'good',
      plainEnglish: `Fresh, clean air (AQI ${currentAqi} • Good) around ${effectiveLocationLabel} at ${resolvedHourAndLabel.display}. Enjoy open-air ${activityLabel.toLowerCase()} with peace of mind.`,
      detailedWhy: `All tracked pollutants are low and within healthy national thresholds.`,
      activityTips: getActivitySpecificTips(currentAqi),
    };
  })();

  const alertPrefs = preferences.alertPreferences || {
    pollution: true,
    rain: true,
    heat: true,
    uv: true,
    cold: true,
  };

  // Build interactive condition-aware outing questions
  const dynamicChecklistItems: OutingQuestionItem[] = [];

  if (!isForecastMissing && alertPrefs.heat && ((currentTemp != null && currentTemp >= 28) || isHighIntensity)) {
    dynamicChecklistItems.push({
      id: 'rec-water',
      question: 'Did you take your water bottle?',
      hint:
        currentTemp != null && currentTemp >= 29
          ? `Warm air (${Math.round(currentTemp)}°C) makes steady hydration essential.`
          : `Stay hydrated throughout your ${activityLabel.toLowerCase()}.`,
      alertLabel: 'Carry water bottle',
      kind: 'advisory',
      icon: Droplet,
      options: [
        { value: 'ready', label: 'Yes, packed' },
        { value: 'remind', label: 'Need to fill it' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'Great — staying hydrated keeps your energy steady.',
        remind: 'Marked to grab before you head out.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  if (!isForecastMissing && alertPrefs.uv && currentUv != null && currentUv >= 5) {
    dynamicChecklistItems.push({
      id: 'rec-uv',
      question: 'Did you apply sunscreen?',
      hint: `UV index reaches ~${Math.round(currentUv)} around ${resolvedHourAndLabel.display} — pair with a cap or sunglasses.`,
      alertLabel: 'Sunscreen & cap / sunglasses',
      kind: 'advisory',
      icon: Sun,
      options: [
        { value: 'ready', label: 'Yes, applied' },
        { value: 'remind', label: 'Will apply now' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'Nice — your skin is protected from direct sun.',
        remind: 'Remember to apply SPF before stepping outside.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  if (!isForecastMissing && alertPrefs.rain && (currentPrecip > 0.2 || currentPrecipProb >= 35)) {
    dynamicChecklistItems.push({
      id: 'rec-umbrella',
      question: 'Is an umbrella in your bag?',
      hint: `${currentPrecipProb}% rain probability (${weatherDesc || 'showers'}) around ${resolvedHourAndLabel.display}.`,
      alertLabel: 'Umbrella or rain jacket',
      kind: 'advisory',
      icon: Umbrella,
      options: [
        { value: 'ready', label: 'Yes, in my bag' },
        { value: 'remind', label: 'Need to pack it' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'You are covered if showers start.',
        remind: 'Marked to pack before heading out.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  if (!isForecastMissing && alertPrefs.pollution && ((currentAqi != null && currentAqi > 100) || (currentPm25 != null && currentPm25 > 45))) {
    const isHigh = (currentAqi ?? 0) > 150 || (currentPm25 ?? 0) > 65;
    dynamicChecklistItems.push({
      id: 'rec-mask',
      question: isHigh
        ? 'Do you have a well-fitting N95/FFP2 mask ready?'
        : 'Are you carrying a mask for traffic stretches?',
      hint: isRoadExposure
        ? `AQI ${currentAqi} (${aqiCategoryLabel}) • PM2.5 ~${currentPm25 ?? 'N/A'} µg/m³ along main roads.`
        : `AQI ${currentAqi} (${aqiCategoryLabel}) — handy near busy junctions.`,
      alertLabel: isHigh ? 'Well-fitting mask (N95 / FFP2)' : 'Carry a particulate mask',
      kind: 'advisory',
      icon: Wind,
      options: [
        { value: 'ready', label: 'Yes, ready' },
        { value: 'remind', label: 'Need to grab one' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'Smart — your breathing protection is ready.',
        remind: 'Marked to keep handy before you leave.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  if (!isForecastMissing && alertPrefs.pollution && currentO3 != null && currentO3 > 100 && isHighIntensity) {
    dynamicChecklistItems.push({
      id: 'rec-ozone',
      question: 'Planning an easier-paced session or indoor backup?',
      hint: `Peak ozone (~${Math.round(currentO3)} µg/m³) around ${resolvedHourAndLabel.display} can irritate airways during fast breathing.`,
      alertLabel: 'Shorter, easier-paced session or indoor option',
      kind: 'advisory',
      icon: Sparkles,
      options: [
        { value: 'ready', label: 'Yes, easy pace' },
        { value: 'remind', label: 'Remind me to pace' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'Great call — gentler breathing reduces ozone intake.',
        remind: 'We will keep pacing on your outing reminder.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  if (!isForecastMissing && alertPrefs.cold && currentTemp != null && currentTemp <= 19) {
    dynamicChecklistItems.push({
      id: 'rec-jacket',
      question: 'Did you grab a light jacket or windbreaker?',
      hint: `Cool breeze expected (~${Math.round(currentTemp)}°C) at ${effectiveLocationLabel}.`,
      alertLabel: 'Light jacket / windbreaker',
      kind: 'advisory',
      icon: Wind,
      options: [
        { value: 'ready', label: 'Yes, got it' },
        { value: 'remind', label: 'Need to grab it' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'Cozy and prepared for the cool breeze.',
        remind: 'Marked to grab an extra layer.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  if (activity === 'cycling') {
    dynamicChecklistItems.push({
      id: 'act-helmet',
      question: 'Are your helmet and front/rear lights ready?',
      hint: 'Essential visibility and safety gear for your cycling route.',
      alertLabel: 'Helmet & front/rear lights',
      kind: 'advisory',
      icon: Bike,
      options: [
        { value: 'ready', label: 'Yes, all set' },
        { value: 'remind', label: 'Need to check' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'All geared up for a safe ride.',
        remind: 'Remember to inspect your helmet & lights first.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  if (activity === 'walking' || activity === 'jogging' || activity === 'running') {
    dynamicChecklistItems.push({
      id: 'act-shoes',
      question: 'Are you wearing comfortable athletic shoes?',
      hint: `Good cushioning keeps your ${activityLabel.toLowerCase()} comfortable.`,
      alertLabel: 'Comfortable athletic footwear',
      kind: 'advisory',
      icon: Footprints,
      options: [
        { value: 'ready', label: 'Yes, laced up' },
        { value: 'remind', label: 'Changing soon' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'Ready to step out comfortably.',
        remind: 'Marked to switch footwear before leaving.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  for (const p of personalItems) {
    dynamicChecklistItems.push({
      id: p.id,
      question: formatPersonalAsQuestion(p.label),
      hint: 'Your personal outing check-in',
      alertLabel: p.label,
      kind: 'personal',
      icon: ClipboardCheck,
      options: [
        { value: 'ready', label: 'Yes, got it' },
        { value: 'remind', label: 'Remind me' },
        { value: 'skip', label: 'Not needed' },
      ],
      feedback: {
        ready: 'All set with this item.',
        remind: 'Added to your pre-outing reminders.',
        skip: 'Skipped for this outing.',
      },
    });
  }

  const answeredCount = dynamicChecklistItems.filter((item) => Boolean(checklistAnswers[item.id])).length;
  const readyCount = dynamicChecklistItems.filter((item) => checklistAnswers[item.id] === 'ready').length;
  const remindCount = dynamicChecklistItems.filter((item) => checklistAnswers[item.id] === 'remind').length;
  const skipCount = dynamicChecklistItems.filter((item) => checklistAnswers[item.id] === 'skip').length;
  const progressPercent =
    dynamicChecklistItems.length > 0
      ? Math.round((answeredCount / dynamicChecklistItems.length) * 100)
      : 0;
  const allQuestionsAnswered =
    dynamicChecklistItems.length > 0 && answeredCount === dynamicChecklistItems.length;

  const availableQuickAdds = QUICK_ADD_SUGGESTIONS.filter((sug) => {
    const combinedText = dynamicChecklistItems
      .map((i) => `${i.question} ${i.alertLabel}`.toLowerCase())
      .join(' ');
    return !sug.matchKeywords.some((kw) => combinedText.includes(kw));
  });

  const handleSelectChecklistAnswer = (id: string, value: ChecklistAnswer) => {
    setChecklistAnswers((prev) => {
      if (prev[id] === value) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: value };
    });
  };

  const handleAddPersonalChecklist = (presetText?: string) => {
    const trimmed = (presetText ?? newPersonalText).trim();
    if (!trimmed) return;
    setPersonalItems((prev) => [...prev, { id: `pers-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, label: trimmed }]);
    if (!presetText) {
      setNewPersonalText('');
    }
  };

  const handleMovePersonalItem = (id: string, dir: -1 | 1) => {
    setPersonalItems((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const bestTimeReqIdRef = useRef<number>(0);
  const bestTimeAbortRef = useRef<AbortController | null>(null);
  const telemetryTimestamp = effectiveTelemetry?.retrievedAt
    ? new Date(effectiveTelemetry.retrievedAt).getTime()
    : 0;

  const handleEvaluateBestTime = useCallback(async () => {
    const reqId = ++bestTimeReqIdRef.current;
    if (bestTimeAbortRef.current) {
      bestTimeAbortRef.current.abort();
    }
    const controller = new AbortController();
    bestTimeAbortRef.current = controller;

    setLoadingBestTime(true);
    setBestTimeError(null);

    if (isDemoMode) {
      const slots = (effectiveTelemetry?.hourlyNext24h || []).filter((_, i) => i % 4 === 0).slice(0, 4);
      if (reqId !== bestTimeReqIdRef.current) return;
      if (slots.length === 0) {
        setBestTimeData({ forecastAvailable: false, reason: 'Demo forecast timeline unavailable.' });
      } else {
        const sorted = [...slots].sort(
          (a, b) => (a.hourly_cpcb_subindex_proxy ?? 100) - (b.hourly_cpcb_subindex_proxy ?? 100)
        );
        const best = sorted[0];
        const hh = String(new Date(best.time).getHours()).padStart(2, '0');
        setBestTimeData({
          forecastAvailable: true,
          recommendedTime: `${hh}:00`,
          recommendedLabel: best.hourLabel,
          estimatedAqi: best.hourly_cpcb_subindex_proxy ?? best.us_aqi,
          reason: `Demo scenario comparison picks ${best.hourLabel} (AQI ~${best.hourly_cpcb_subindex_proxy ?? 'N/A'}, ${Math.round(best.temperature ?? 24)}°C).`,
          comparisonSlots: slots.map((s) => {
            const sHh = String(new Date(s.time).getHours()).padStart(2, '0');
            const sAqi = s.hourly_cpcb_subindex_proxy ?? s.us_aqi ?? 100;
            return {
              timeValue: `${sHh}:00`,
              hourLabel: s.hourLabel,
              aqi: sAqi,
              temperature: s.temperature != null ? Math.round(s.temperature) : null,
              precipProb: s.precipitation_probability ?? 0,
              suitability: s.hourLabel === best.hourLabel ? 'Better conditions (Best)' : sAqi > 150 ? 'More precautions' : 'Generally suitable',
              note: `AQI ~${sAqi} • ${Math.round(s.temperature ?? 24)}°C • ${s.precipitation_probability ?? 0}% rain`,
            };
          }),
        });
      }
      setLoadingBestTime(false);
      return;
    }

    try {
      const res = await fetch('/api/alarm/best-time', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          coordinates: effectiveCoords,
          locationName: effectiveLocationLabel,
          activityType: activityLabel,
          date: selectedDate,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (reqId === bestTimeReqIdRef.current && !controller.signal.aborted) {
        setBestTimeData(json);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (reqId === bestTimeReqIdRef.current) {
        setBestTimeError('Could not retrieve forecast time comparison right now. Please try again.');
      }
    } finally {
      if (reqId === bestTimeReqIdRef.current) {
        setLoadingBestTime(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveCoords[0], effectiveCoords[1], effectiveLocationLabel, activityLabel, selectedDate, isDemoMode, telemetryTimestamp]);

  // Debounced auto-refresh of Best Time comparison without unmounting the existing card
  useEffect(() => {
    const timer = setTimeout(() => {
      void handleEvaluateBestTime();
    }, 280);
    return () => {
      clearTimeout(timer);
      if (bestTimeAbortRef.current) {
        bestTimeAbortRef.current.abort();
      }
    };
  }, [handleEvaluateBestTime]);

  const buildChecklistTransferItems = () => {
    const nonSkipped = dynamicChecklistItems.filter((item) => checklistAnswers[item.id] !== 'skip');
    const sourceItems = nonSkipped.length > 0 ? nonSkipped : dynamicChecklistItems;
    return sourceItems.map((item) => ({
      text: item.alertLabel,
      checked: checklistAnswers[item.id] === 'ready',
      source: item.kind === 'personal' ? ('personal' as const) : ('ai' as const),
    }));
  };

  const handleTransferToSmartAlerts = () => {
    if (!onConvertChecklistToAlert) return;
    onConvertChecklistToAlert({
      title: `${activityLabel} at ${effectiveLocationLabel}`,
      activity: activityLabel,
      locationName: effectiveLocationLabel,
      locationFullName: effectiveLocationLabel,
      coordinates: effectiveCoords,
      date: selectedDate,
      time: resolvedHourAndLabel.timeHHMM,
      checklistItems: buildChecklistTransferItems(),
    });
  };

  const handleTransferBestTimeToSmartAlerts = () => {
    if (!onConvertChecklistToAlert || !bestTimeData?.recommendedTime) return;
    onConvertChecklistToAlert({
      title: `${activityLabel} (Best Time) at ${effectiveLocationLabel}`,
      activity: activityLabel,
      locationName: effectiveLocationLabel,
      locationFullName: effectiveLocationLabel,
      coordinates: effectiveCoords,
      date: selectedDate,
      time: bestTimeData.recommendedTime,
      checklistItems: buildChecklistTransferItems(),
    });
  };

  const toggleAlertType = (key: keyof AlertPreferences) => {
    const updatedPrefs: UserPreferences = {
      ...preferences,
      alertPreferences: {
        ...alertPrefs,
        [key]: !alertPrefs[key],
      },
    };
    saveUserPreferences(updatedPrefs);
    onPreferencesChange(updatedPrefs);
  };

  const toneBadgeClasses: Record<ActivityVerdict['tone'], string> = {
    good: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    suitable: 'bg-teal-mist text-teal-deep border-teal-blueGrey',
    caution: 'bg-amber-50 text-amber-950 border-amber-200',
    warning: 'bg-orange-50 text-orange-950 border-orange-300',
    severe: 'bg-rose-50 text-rose-950 border-rose-300',
    unavailable: 'bg-teal-cloudWhite text-teal-storm border-teal-blueGrey/60',
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-8">
      <VayuContextHint
        hintId="health-advisory-guide"
        title="How Health Advisor helps you plan safely"
        message="Pick an activity, place, and time to get plain-English suitability, visual precautions, Best Time comparisons, and a ready checklist."
        learnMorePrompt={`What do an AQI of ${currentAqi ?? 'moderate'} and ${dominantPollutant} mean for ${activityLabel.toLowerCase()}?`}
        onAskVayu={onOpenVayuChat}
      />

      {/* 1. CLEAN VISUAL STATUS HERO */}
      <section className="p-6 sm:p-8 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="space-y-4 flex-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <VayuIllustration
              kind={
                (['walking', 'running', 'cycling', 'commuting', 'travel', 'outdoor'].includes(activity)
                  ? activity
                  : activity === 'jogging'
                  ? 'running'
                  : 'outdoor') as VayuIllustrationKind
              }
              className="w-10 h-10 rounded-xl flex-shrink-0"
            />
            <span
              className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold border ${toneBadgeClasses[verdict.tone]}`}
            >
              {verdict.tone === 'good' || verdict.tone === 'suitable' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700" />
              )}
              <span>{verdict.status}</span>
            </span>

            <span className="text-xs font-medium text-teal-storm">
              {activityLabel} • {effectiveLocationLabel} •{' '}
              {selectedDate === istNow.dateIso
                ? 'Today'
                : selectedDate === tomorrowIso
                ? 'Tomorrow'
                : selectedDate}{' '}
              ({resolvedHourAndLabel.display})
            </span>
          </div>

          <div className="flex items-baseline gap-4 flex-wrap">
            <span
              className="text-5xl sm:text-6xl font-serif font-light text-teal-deep leading-none"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {currentAqi ?? '—'}
            </span>
            <div>
              <div className="text-sm font-bold text-teal-deep">
                AQI •{' '}
                <span style={{ color: aqiMeta?.color || '#496779' }}>{aqiCategoryLabel}</span>
              </div>
              <div className="text-xs text-teal-storm mt-0.5">
                {weatherDesc || 'Weather unavailable'}
                {currentTemp != null ? ` • ${Math.round(currentTemp)}°C` : ''} • Main factor:{' '}
                <strong className="text-teal-deep">{dominantPollutant}</strong>
              </div>
            </div>
          </div>

          <p className="text-base sm:text-lg text-teal-deep leading-relaxed">
            {verdict.plainEnglish}
          </p>

          {/* Activity-specific actionable tips */}
          <ul className="space-y-1.5 pt-1">
            {verdict.activityTips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-teal-storm">
                <span className="text-teal-ocean font-bold">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>

          {/* Expandable simple "Why?" & optional technical numbers */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-teal-mist">
            <button
              type="button"
              onClick={() => setShowWhyVerdict(!showWhyVerdict)}
              className="text-xs font-semibold text-teal-deep hover:underline inline-flex items-center gap-1"
            >
              {showWhyVerdict ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>Why this status?</span>
            </button>

            {!isForecastMissing && (
              <button
                type="button"
                onClick={() => setShowRawPollutants(!showRawPollutants)}
                className="text-xs font-semibold text-teal-storm hover:text-teal-deep underline"
              >
                {showRawPollutants ? 'Hide detailed readings' : 'Show detailed pollutant values'}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onOpenVayuChat(
                  `Give me simple personalized health precautions for ${activityLabel} in ${effectiveLocationLabel} at ${resolvedHourAndLabel.display} (Forecast AQI: ${currentAqi ?? 'Unavailable'}, ${aqiCategoryLabel}).`
                )
              }
              className="text-xs font-bold text-teal-ocean hover:text-teal-deep inline-flex items-center gap-1 ml-auto"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask Vayu AI</span>
            </button>
          </div>

          {showWhyVerdict && (
            <div className="p-3.5 rounded-2xl bg-teal-mist/70 border border-teal-blueGrey/40 text-xs sm:text-sm text-teal-deep">
              {verdict.detailedWhy}
            </div>
          )}

          {showRawPollutants && !isForecastMissing && (
            <div className="p-3.5 rounded-2xl bg-teal-cloudWhite border border-teal-blueGrey/40 grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px] font-mono text-teal-storm">
              <div>
                PM2.5: <strong className="text-teal-deep">{currentPm25 ?? '—'}</strong>
              </div>
              <div>
                PM10: <strong className="text-teal-deep">{currentPm10 ?? '—'}</strong>
              </div>
              <div>
                O₃: <strong className="text-teal-deep">{currentO3 ?? '—'}</strong>
              </div>
              <div>
                NO₂: <strong className="text-teal-deep">{currentNo2 ?? '—'}</strong>
              </div>
              <div>
                SO₂: <strong className="text-teal-deep">{currentSo2 ?? '—'}</strong>
              </div>
              <div>
                CO: <strong className="text-teal-deep">{currentCo ?? '—'}</strong>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-2 flex-shrink-0">
          <HealthWellbeingVisual className="w-28 h-24 hidden sm:block" />
          <span className="text-[10px] font-mono text-teal-storm text-right max-w-[180px]">
            {resolvedHourAndLabel.isNow && effectiveTelemetry?.isModelled === false
              ? `Source: ${effectiveTelemetry.nearestPhysicalStation?.name} (Physical CPCB)`
              : 'Source: Open-Meteo Forecast (CAMS Grid)'}
          </span>
        </div>
      </section>

      {/* 2. ACTIVITY, LOCATION, DATE & TIME CONTROLS */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Activity selector */}
          <div className="lg:col-span-6 space-y-2.5">
            <label className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono block">
              1. Activity
            </label>
            <div className="flex flex-wrap gap-2">
              {ACTIVITY_OPTIONS.map((item) => {
                const Icon = item.icon;
                const active = activity === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivity(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all touch-manipulation ${
                      active
                        ? 'bg-teal-deep text-white border-teal-deep shadow-sm'
                        : 'bg-teal-cloudWhite text-teal-deep border-teal-blueGrey/40 hover:border-teal-atmospheric'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {activity === 'custom' && (
              <input
                type="text"
                value={customActivityText}
                onChange={(e) => setCustomActivityText(e.target.value)}
                placeholder="Type your activity (e.g. Dog walking, Tennis, Gardening)..."
                className="w-full px-3 py-2 rounded-xl border border-teal-deep bg-white text-xs text-teal-deep font-medium"
              />
            )}

            <label className="inline-flex items-center gap-2 text-xs text-teal-deep pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isSensitiveGroup}
                onChange={(e) => setIsSensitiveGroup(e.target.checked)}
                className="accent-[#073B4C] w-4 h-4"
              />
              <HeartHandshake className="w-3.5 h-3.5 text-teal-atmospheric" />
              <span className="font-medium">Sensitive breathing (asthma, seniors, kids)</span>
            </label>
          </div>

          {/* Location selector */}
          <div className="lg:col-span-3 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono block">
              2. Location
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setSearchOpen(!searchOpen)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-teal-cloudWhite border border-teal-blueGrey/50 text-left text-xs sm:text-sm font-semibold text-teal-deep flex items-center justify-between gap-2 hover:border-teal-deep"
              >
                <span className="flex items-center gap-2 truncate">
                  <MapPin className="w-4 h-4 text-teal-atmospheric flex-shrink-0" />
                  <span className="truncate">
                    {loadingLocation ? 'Updating location...' : effectiveLocationLabel}
                  </span>
                </span>
                <ChevronDown className="w-4 h-4 text-teal-storm flex-shrink-0" />
              </button>

              {searchOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setSearchOpen(false)} />
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-teal-blueGrey/60 rounded-2xl shadow-nature-lg p-2 z-30 space-y-1.5 max-h-72 overflow-y-auto">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-teal-storm absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Search any park, street, college..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-teal-blueGrey/50 text-xs focus:outline-none focus:ring-1 focus:ring-teal-deep"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomLocation(null);
                        setSearchOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold text-teal-deep hover:bg-teal-mist/50"
                    >
                      📍 Current Location ({activeLocationName})
                    </button>
                    {savedPlaces.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setCustomLocation({ name: p.name, coordinates: p.coordinates });
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-teal-storm hover:bg-teal-mist/50 hover:text-teal-deep truncate block"
                      >
                        {p.name}
                      </button>
                    ))}
                    {searchResults.map((res, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCustomLocation({ name: res.name, coordinates: res.coordinates });
                          setSearchText('');
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-teal-deep hover:bg-teal-mist/50 border-t border-teal-mist truncate block"
                      >
                        {res.name} — <span className="text-teal-storm">{res.fullName}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Date & Time Window */}
          <div className="lg:col-span-3 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono block">
              3. Date &amp; Time
            </label>

            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-teal-atmospheric absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="date"
                min={istNow.dateIso}
                max={maxForecastIso}
                value={selectedDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedDate(val);
                  if (val !== istNow.dateIso && timePreset === 'now') {
                    setTimePreset('morning');
                  }
                }}
                className="w-full pl-8 pr-2.5 py-2 rounded-xl border border-teal-blueGrey/50 bg-teal-cloudWhite text-xs font-bold text-teal-deep"
              />
            </div>

            <div className="relative">
              <Clock className="w-3.5 h-3.5 text-teal-atmospheric absolute left-3 top-2.5 pointer-events-none" />
              <select
                value={timePreset}
                onChange={(e) => setTimePreset(e.target.value as TimePreset)}
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-teal-cloudWhite border border-teal-blueGrey/50 text-xs font-semibold text-teal-deep"
              >
                {selectedDate === istNow.dateIso && <option value="now">Right Now</option>}
                <option value="morning">Morning (8:00 AM)</option>
                <option value="afternoon">Afternoon (2:00 PM)</option>
                <option value="evening">Evening (5:30 PM)</option>
                <option value="night">Night (9:00 PM)</option>
                <option value="custom">Exact Time...</option>
              </select>
            </div>

            {timePreset === 'custom' && (
              <input
                type="time"
                value={customTime}
                onChange={(e) => setCustomTime(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-teal-deep bg-white text-xs font-mono font-bold text-teal-deep"
              />
            )}
          </div>
        </div>

        {/* Toggle precaution filters & Best Time comparison */}
        <div className="pt-2 border-t border-teal-mist flex items-center justify-between flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setShowAlertPrefs(!showAlertPrefs)}
            className="text-xs font-semibold text-teal-deep hover:underline flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5 text-teal-atmospheric" />
            <span>
              {showAlertPrefs
                ? 'Hide precaution preferences'
                : 'Customize precaution categories'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleEvaluateBestTime}
            disabled={loadingBestTime}
            className="px-4 py-2 rounded-xl bg-teal-mist border border-teal-atmospheric/50 text-teal-deep text-xs font-bold hover:bg-teal-blueGrey/40 inline-flex items-center gap-1.5 transition-colors"
          >
            {loadingBestTime ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-teal-ocean" />
            )}
            <span>Find Best Time to Go</span>
          </button>
        </div>

        {bestTimeError && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {bestTimeError}
          </div>
        )}

        {bestTimeData && (
          <div className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm space-y-4">
            {!bestTimeData.forecastAvailable ? (
              <p className="text-xs text-teal-storm">
                {bestTimeData.reason || 'Forecast unavailable to compare time slots.'}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-base sm:text-lg font-bold font-serif text-teal-deep">
                      Best time for your {activityLabel.toLowerCase()}
                    </h4>
                    <p className="text-xs text-teal-storm mt-0.5">
                      {bestTimeData.reason}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {bestTimeData.recommendedTime && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomTime(bestTimeData.recommendedTime!);
                          setTimePreset('custom');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean transition-colors"
                      >
                        Use {bestTimeData.recommendedLabel}
                      </button>
                    )}
                    {onConvertChecklistToAlert && bestTimeData.recommendedTime && (
                      <button
                        type="button"
                        onClick={handleTransferBestTimeToSmartAlerts}
                        className="px-3.5 py-2 rounded-xl bg-teal-mist border border-teal-atmospheric/40 text-teal-deep text-xs font-bold hover:bg-teal-blueGrey/40 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        <span>Transfer to Smart Alerts</span>
                      </button>
                    )}
                  </div>
                </div>

                {bestTimeData.comparisonSlots && bestTimeData.comparisonSlots.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {bestTimeData.comparisonSlots.map((slot) => {
                      const isBest = slot.suitability.includes('Best');
                      const isMorePrecautions = slot.suitability === 'More precautions';
                      const isSelectedSlot = timePreset === 'custom' && customTime === slot.timeValue;
                      return (
                        <button
                          key={slot.timeValue}
                          type="button"
                          onClick={() => {
                            setCustomTime(slot.timeValue);
                            setTimePreset('custom');
                          }}
                          className={`p-4 rounded-2xl border text-left transition-all ${
                            isSelectedSlot
                              ? 'ring-2 ring-teal-deep shadow-md ' +
                                (isBest
                                  ? 'bg-[#EBF5EE] border-teal-deep'
                                  : isMorePrecautions
                                  ? 'bg-[#F7EFE2] border-teal-deep'
                                  : 'bg-teal-cloudWhite border-teal-deep')
                              : isBest
                              ? 'bg-[#EBF5EE] border-emerald-300/80 ring-1 ring-emerald-500/30 shadow-sm'
                              : isMorePrecautions
                              ? 'bg-[#F7EFE2] border-amber-300/80 hover:border-amber-400'
                              : 'bg-teal-cloudWhite border-teal-blueGrey/40 hover:border-teal-atmospheric'
                          }`}
                        >
                          <div className="text-lg font-bold font-serif text-teal-deep">
                            {slot.hourLabel}
                          </div>
                          <div
                            className={`text-xs font-bold mt-1 ${
                              isBest
                                ? 'text-emerald-950'
                                : isMorePrecautions
                                ? 'text-amber-950'
                                : 'text-teal-deep'
                            }`}
                          >
                            {isBest ? 'Better conditions' : slot.suitability}
                          </div>
                          <div
                            className={`text-[11px] mt-1 leading-snug ${
                              isBest
                                ? 'text-emerald-800'
                                : isMorePrecautions
                                ? 'text-amber-800'
                                : 'text-teal-storm'
                            }`}
                          >
                            {slot.note}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <p className="text-[11px] text-teal-storm">
                  Compare forecast conditions at the actual selected location, not generic city-level conditions.
                </p>
              </>
            )}
          </div>
        )}

        {showAlertPrefs && (
          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { key: 'pollution', label: 'Air & Masks' },
              { key: 'rain', label: 'Rain & Umbrellas' },
              { key: 'heat', label: 'Water & Warmth' },
              { key: 'uv', label: 'Sun / UV' },
              { key: 'cold', label: 'Cool Layers' },
            ].map((pref) => {
              const k = pref.key as keyof AlertPreferences;
              const active = alertPrefs[k];
              return (
                <button
                  key={pref.key}
                  type="button"
                  onClick={() => toggleAlertType(k)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-teal-deep text-white border-teal-deep'
                      : 'bg-white text-teal-storm border-teal-blueGrey/60'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {pref.label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. HORIZONTAL INTERACTIVE OUTING CHECKLIST WITH SMART ALERT CONVERSION */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold font-serif text-teal-deep">
              Your Outing Checklist
            </h3>
            <p className="text-xs text-teal-storm mt-0.5">
              Quick pre-outing questions tailored for <strong>{activityLabel}</strong> at{' '}
              <strong>{effectiveLocationLabel}</strong> ({resolvedHourAndLabel.display})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {answeredCount > 0 && (
              <button
                type="button"
                onClick={() => setChecklistAnswers({})}
                className="px-3 py-2 rounded-xl bg-teal-cloudWhite border border-teal-blueGrey/60 text-teal-storm hover:text-teal-deep hover:border-teal-atmospheric text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
            {onConvertChecklistToAlert && (
              <button
                type="button"
                onClick={handleTransferToSmartAlerts}
                className="px-3.5 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean shadow-sm inline-flex items-center gap-1.5 transition-colors"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Convert to Smart Alert</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-blueGrey/40 shadow-nature-sm space-y-5">
          {/* Interactive Readiness Summary & Progress Bar */}
          {dynamicChecklistItems.length > 0 && (
            <div className="p-4 rounded-2xl bg-teal-cloudWhite/90 border border-teal-mist space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-teal-deep">
                  {allQuestionsAnswered && remindCount === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-teal-ocean flex-shrink-0" />
                  )}
                  <span>
                    {answeredCount === 0
                      ? 'Tap an option for each question below to check your readiness.'
                      : allQuestionsAnswered && remindCount === 0
                      ? `All set for your ${activityLabel.toLowerCase()}! Have a great outing.`
                      : remindCount > 0
                      ? `${remindCount} ${remindCount === 1 ? 'item' : 'items'} still to grab — convert to a Smart Alert so you won't forget.`
                      : `${answeredCount} of ${dynamicChecklistItems.length} questions answered — almost ready!`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-teal-blueGrey/50 text-teal-deep">
                    {answeredCount}/{dynamicChecklistItems.length} answered
                  </span>
                  {readyCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                      {readyCount} Ready
                    </span>
                  )}
                  {remindCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                      {remindCount} To do
                    </span>
                  )}
                  {skipCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-mist border border-teal-blueGrey/40 text-teal-storm">
                      {skipCount} Skipped
                    </span>
                  )}
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-teal-mist overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    allQuestionsAnswered && remindCount === 0
                      ? 'bg-emerald-600'
                      : remindCount > 0
                      ? 'bg-amber-500'
                      : 'bg-teal-deep'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Horizontal Responsive Grid of Interactive Question Cards */}
          {dynamicChecklistItems.length === 0 ? (
            <div className="p-6 rounded-2xl bg-teal-cloudWhite border border-teal-mist text-center space-y-1">
              <p className="text-sm font-semibold text-teal-deep">
                No weather or air-gear questions triggered for this window.
              </p>
              <p className="text-xs text-teal-storm">
                Use the quick suggestions or add your own outing question below.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {dynamicChecklistItems.map((item, idx) => {
                const answer = checklistAnswers[item.id];
                const isEditing = editingPersonalId === item.id;
                const Icon = item.icon;

                const cardTheme =
                  answer === 'ready'
                    ? 'bg-emerald-50/60 border-emerald-300/80 shadow-sm'
                    : answer === 'remind'
                    ? 'bg-amber-50/65 border-amber-300/80 shadow-sm'
                    : answer === 'skip'
                    ? 'bg-teal-mist/45 border-teal-blueGrey/40'
                    : 'bg-teal-cloudWhite/50 border-teal-blueGrey/50 hover:border-teal-atmospheric/70';

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3.5 ${cardTheme}`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border transition-colors ${
                            answer === 'ready'
                              ? 'bg-emerald-100 border-emerald-200 text-emerald-800'
                              : answer === 'remind'
                              ? 'bg-amber-100 border-amber-200 text-amber-800'
                              : answer === 'skip'
                              ? 'bg-white border-teal-blueGrey/40 text-teal-storm'
                              : 'bg-white border-teal-blueGrey/50 text-teal-deep'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingPersonalText}
                                onChange={(e) => setEditingPersonalText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (editingPersonalText.trim()) {
                                      setPersonalItems((prev) =>
                                        prev.map((p) =>
                                          p.id === item.id
                                            ? { ...p, label: editingPersonalText.trim() }
                                            : p
                                        )
                                      );
                                    }
                                    setEditingPersonalId(null);
                                  }
                                }}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-teal-deep bg-white text-xs text-teal-deep"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingPersonalText.trim()) {
                                    setPersonalItems((prev) =>
                                      prev.map((p) =>
                                        p.id === item.id
                                          ? { ...p, label: editingPersonalText.trim() }
                                          : p
                                      )
                                    );
                                  }
                                  setEditingPersonalId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-teal-deep text-white text-[11px] font-bold"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <>
                              <h4
                                className={`text-sm font-bold leading-snug ${
                                  answer === 'skip' ? 'text-teal-storm' : 'text-teal-deep'
                                }`}
                              >
                                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-teal-mist text-teal-deep text-[11px] font-mono font-bold mr-2 align-middle">
                                  {idx + 1}
                                </span>
                                {item.question}
                              </h4>
                              <p className="text-xs text-teal-storm mt-1 leading-relaxed">
                                {item.hint}
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      {item.kind === 'personal' && !isEditing && (
                        <div className="flex items-center gap-0.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMovePersonalItem(item.id, -1)}
                            disabled={personalItems[0]?.id === item.id}
                            className="p-1 text-teal-storm hover:text-teal-deep disabled:opacity-30"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMovePersonalItem(item.id, 1)}
                            disabled={personalItems[personalItems.length - 1]?.id === item.id}
                            className="p-1 text-teal-storm hover:text-teal-deep disabled:opacity-30"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPersonalId(item.id);
                              setEditingPersonalText(item.alertLabel);
                            }}
                            className="p-1 text-teal-storm hover:text-teal-deep"
                            title="Edit question"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPersonalItems((prev) => prev.filter((p) => p.id !== item.id));
                              setChecklistAnswers((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                            }}
                            className="p-1 text-teal-storm hover:text-rose-600"
                            title="Remove question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Interactive Answer Options */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {item.options.map((opt) => {
                          const isSelected = answer === opt.value;
                          const optionClasses =
                            opt.value === 'ready'
                              ? isSelected
                                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                                : 'bg-white text-teal-deep border-teal-blueGrey/60 hover:border-emerald-500 hover:bg-emerald-50/70'
                              : opt.value === 'remind'
                              ? isSelected
                                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                                : 'bg-white text-teal-deep border-teal-blueGrey/60 hover:border-amber-500 hover:bg-amber-50/70'
                              : isSelected
                              ? 'bg-teal-storm text-white border-teal-storm shadow-sm'
                              : 'bg-white text-teal-storm border-teal-blueGrey/50 hover:border-teal-atmospheric hover:bg-teal-mist/60';

                          return (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => handleSelectChecklistAnswer(item.id, opt.value)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all inline-flex items-center gap-1.5 touch-manipulation ${optionClasses}`}
                            >
                              {opt.value === 'ready' ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : opt.value === 'remind' ? (
                                <Clock className="w-3.5 h-3.5" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {answer && (
                        <p
                          className={`text-[11px] font-medium ${
                            answer === 'ready'
                              ? 'text-emerald-800'
                              : answer === 'remind'
                              ? 'text-amber-800'
                              : 'text-teal-storm'
                          }`}
                        >
                          {item.feedback[answer]}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick-Add Suggestions + Custom Question Input */}
          <div className="pt-4 border-t border-teal-mist space-y-3">
            {availableQuickAdds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-teal-storm">Quick add:</span>
                {availableQuickAdds.map((sug) => (
                  <button
                    key={sug.label}
                    type="button"
                    onClick={() => handleAddPersonalChecklist(sug.label)}
                    className="px-2.5 py-1 rounded-full bg-teal-cloudWhite border border-teal-blueGrey/60 text-[11px] font-semibold text-teal-deep hover:border-teal-deep hover:bg-teal-mist/60 inline-flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3 h-3 text-teal-ocean" />
                    <span>{sug.label}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newPersonalText}
                onChange={(e) => setNewPersonalText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPersonalChecklist();
                  }
                }}
                placeholder="Add your own check-in question or item (e.g. Inhaler, Keys, Is umbrella in your bag?)..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-xs sm:text-sm text-teal-deep focus:outline-none focus:ring-1 focus:ring-teal-deep"
              />
              <button
                type="button"
                onClick={() => handleAddPersonalChecklist()}
                className="px-4 py-2.5 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean inline-flex items-center justify-center gap-1.5 transition-colors flex-shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Question</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

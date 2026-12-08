import type { AtmosphereTheme } from './atmosphereSettings';

export type UserInterestId = 
  | 'cycling' 
  | 'walking' 
  | 'running' 
  | 'commuting' 
  | 'travel' 
  | 'wellbeing' 
  | 'monitoring' 
  | 'custom';

export interface UserInterestOption {
  id: UserInterestId;
  label: string;
  iconName: string;
  summary: string;
  recommendedTag: string;
}

export const AVAILABLE_INTERESTS: UserInterestOption[] = [
  {
    id: 'cycling',
    label: 'Cycling',
    iconName: 'Bike',
    summary: 'Wind outlook, low-exposure ride corridors, and clean sprint windows',
    recommendedTag: 'Active Mobility'
  },
  {
    id: 'walking',
    label: 'Walking & Strolling',
    iconName: 'Footprints',
    summary: 'Green park loops, low-dust walking hours, and shaded canopies',
    recommendedTag: 'Pedestrian'
  },
  {
    id: 'running',
    label: 'Running & Outdoor Fitness',
    iconName: 'Activity',
    summary: 'Breathing effort guidelines and optimal cardio training hours',
    recommendedTag: 'Athletics'
  },
  {
    id: 'commuting',
    label: 'Daily Commute',
    iconName: 'Navigation',
    summary: 'Peak traffic exhaust avoidance, weather readiness, and cleaner routes',
    recommendedTag: 'Transit'
  },
  {
    id: 'travel',
    label: 'Travel & Exploring',
    iconName: 'Compass',
    summary: 'City-wide air map, skyline conditions, and clean zone discovery',
    recommendedTag: 'Urban Explorer'
  },
  {
    id: 'wellbeing',
    label: 'Home & Wellbeing',
    iconName: 'Heart',
    summary: 'Natural ventilation windows, indoor comfort, and family guidance',
    recommendedTag: 'Lifestyle'
  },
  {
    id: 'monitoring',
    label: 'General Air Awareness',
    iconName: 'Wind',
    summary: 'Real-time AQI, daily trends, and clear environmental summaries',
    recommendedTag: 'Daily Essential'
  },
  {
    id: 'custom',
    label: 'Custom Interest',
    iconName: 'Sparkles',
    summary: 'Personal environmental awareness tailored to your daily routine',
    recommendedTag: 'Custom'
  }
];

export interface SavedPlace {
  id: string;
  name: string;
  address?: string;
  placeId?: string;
  coordinates: [number, number];
  tag: 'home' | 'work' | 'college' | 'gym' | 'cycling' | 'custom';
  isPrimary?: boolean;
  // Legacy optional fields kept purely for backward compatibility
  stationId?: string;
  stationName?: string;
}

export type HomeSectionId = 
  | 'hero' 
  | 'lifestyle' 
  | 'savedPlaces' 
  | 'summary' 
  | 'forecast' 
  | 'pollutants' 
  | 'explore';

export interface HomeSectionConfig {
  id: HomeSectionId;
  label: string;
  enabled: boolean;
  required?: boolean;
}

export interface AlertPreferences {
  pollution: boolean;
  rain: boolean;
  heat: boolean;
  uv: boolean;
  cold: boolean;
}

export interface UserPreferences {
  interests: UserInterestId[];
  customInterestText?: string;
  preferredActivityTime: 'early-morning' | 'midday' | 'evening' | 'flexible';
  savedPlaces: SavedPlace[];
  activePlaceId?: string;
  sections: HomeSectionConfig[];
  alertPreferences: AlertPreferences;
  atmosphereTheme?: AtmosphereTheme;
  largeText?: boolean;
  trackExposureHistory?: boolean;
  hasOnboarded: boolean;
}

const STORAGE_KEY = 'vayu_sethu_user_preferences_v2';

export const DEFAULT_SECTIONS: HomeSectionConfig[] = [
  { id: 'hero', label: 'Atmospheric Air Overview', enabled: true, required: true },
  { id: 'lifestyle', label: 'Personalized Lifestyle Guidance', enabled: true },
  { id: 'savedPlaces', label: 'My Saved Places & Commute', enabled: true },
  { id: 'summary', label: 'What Today\'s Air Means for You', enabled: true },
  { id: 'forecast', label: '24-Hour Air Quality Timeline', enabled: true },
  { id: 'pollutants', label: 'Pollutant Details & Measurements', enabled: true },
  { id: 'explore', label: 'Explore Maps & Tools', enabled: true },
];

export const DEFAULT_SAVED_PLACES: SavedPlace[] = [
  {
    id: 'place-home',
    name: 'Home (Jayanagar)',
    address: 'Jayanagar 4th Block, Bengaluru',
    coordinates: [12.9250, 77.5938],
    tag: 'home',
    isPrimary: true,
  },
  {
    id: 'place-work',
    name: 'Work / Central Hub',
    address: 'MG Road / Central Bengaluru',
    coordinates: [12.9756, 77.6066],
    tag: 'work',
  },
  {
    id: 'place-park',
    name: 'Cubbon Park Track',
    address: 'Cubbon Park, Kasturba Road, Bengaluru',
    coordinates: [12.9760, 77.5990],
    tag: 'cycling',
  },
];

export const DEFAULT_ALERT_PREFERENCES: AlertPreferences = {
  pollution: true,
  rain: true,
  heat: true,
  uv: true,
  cold: true,
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  interests: ['monitoring', 'wellbeing'],
  customInterestText: '',
  preferredActivityTime: 'early-morning',
  savedPlaces: DEFAULT_SAVED_PLACES,
  activePlaceId: 'place-home',
  sections: DEFAULT_SECTIONS,
  alertPreferences: DEFAULT_ALERT_PREFERENCES,
  atmosphereTheme: 'automatic',
  largeText: false,
  trackExposureHistory: true,
  hasOnboarded: false,
};

function sanitizePlace(p: Partial<SavedPlace>, idx: number): SavedPlace {
  return {
    id: p.id || `place-${idx}`,
    name: p.name || 'Saved Location',
    address: p.address || p.stationName || 'Bengaluru, India',
    placeId: p.placeId,
    coordinates: Array.isArray(p.coordinates) && p.coordinates.length === 2
      ? [Number(p.coordinates[0]), Number(p.coordinates[1])]
      : [12.9716, 77.5946],
    tag: p.tag || 'custom',
    isPrimary: Boolean(p.isPrimary),
  };
}

/**
 * Loads user preferences safely from localStorage
 */
export function loadUserPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      interests: Array.isArray(parsed.interests) && parsed.interests.length > 0 ? parsed.interests : DEFAULT_USER_PREFERENCES.interests,
      customInterestText: parsed.customInterestText || '',
      preferredActivityTime: parsed.preferredActivityTime || 'early-morning',
      savedPlaces: Array.isArray(parsed.savedPlaces) && parsed.savedPlaces.length > 0
        ? parsed.savedPlaces.map(sanitizePlace)
        : DEFAULT_SAVED_PLACES,
      activePlaceId: parsed.activePlaceId || 'place-home',
      sections: Array.isArray(parsed.sections) ? parsed.sections : DEFAULT_SECTIONS,
      alertPreferences: parsed.alertPreferences ? { ...DEFAULT_ALERT_PREFERENCES, ...parsed.alertPreferences } : DEFAULT_ALERT_PREFERENCES,
      atmosphereTheme: parsed.atmosphereTheme || 'automatic',
      largeText: Boolean(parsed.largeText),
      trackExposureHistory: parsed.trackExposureHistory !== false,
      hasOnboarded: Boolean(parsed.hasOnboarded),
    };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function applyTextScalePreference(largeText?: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('vayu-large-text', Boolean(largeText));
}

export function getPrimaryPlannedActivityFromInterests(
  interests: UserInterestId[]
): 'walking' | 'jogging' | 'running' | 'cycling' | 'commuting' | 'travel' {
  if (interests.includes('cycling')) return 'cycling';
  if (interests.includes('running')) return 'running';
  if (interests.includes('commuting')) return 'commuting';
  if (interests.includes('walking')) return 'walking';
  if (interests.includes('travel')) return 'travel';
  return 'jogging';
}

/**
 * Persists user preferences to localStorage and backend SQLite database
 */
export function saveUserPreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.error('Failed to save user preferences locally:', err);
  }

  fetch('/api/preferences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(prefs),
  }).catch((err) => {
    console.warn('[Personalization] Backend sync postponed:', err.message);
  });
}

/**
 * Sync preferences from backend SQLite if available
 */
export async function syncPreferencesFromBackend(): Promise<UserPreferences | null> {
  try {
    const res = await fetch('/api/preferences');
    if (!res.ok) return null;
    const json = await res.json();
    if (json.success && json.preferences) {
      const merged: UserPreferences = {
        ...DEFAULT_USER_PREFERENCES,
        ...json.preferences,
        savedPlaces: Array.isArray(json.preferences.savedPlaces) && json.preferences.savedPlaces.length > 0
          ? json.preferences.savedPlaces.map(sanitizePlace)
          : DEFAULT_SAVED_PLACES,
        alertPreferences: json.preferences.alertPreferences
          ? { ...DEFAULT_ALERT_PREFERENCES, ...json.preferences.alertPreferences }
          : DEFAULT_ALERT_PREFERENCES,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // Ignore when offline
  }
  return null;
}

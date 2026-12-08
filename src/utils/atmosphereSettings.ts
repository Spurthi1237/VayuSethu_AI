import { getISTDateAndTime } from './smartAlarm';

export type AtmosphereTheme =
  | 'automatic'
  | 'clear'
  | 'cloudy'
  | 'rainy'
  | 'mist'
  | 'night'
  | 'neutral';

export type AtmosphericCondition = 'clear' | 'cloudy' | 'mist' | 'rainy' | 'night' | 'neutral';

/**
 * Determines visual atmosphere purely from real weather telemetry and time of day.
 * Weather and AQI remain strictly independent concepts:
 * - Cloudy weather never implies poor air quality.
 * - Missing or unavailable weather resolves calmly to 'neutral' without inventing weather.
 */
export function resolveWeatherAtmosphere(
  theme: AtmosphereTheme = 'automatic',
  weatherText?: string | null,
  forcedCondition?: AtmosphericCondition
): AtmosphericCondition {
  if (forcedCondition) return forcedCondition;

  if (theme !== 'automatic') {
    if (theme === 'cloudy') return 'cloudy';
    if (theme === 'rainy') return 'rainy';
    if (theme === 'mist') return 'mist';
    if (theme === 'clear') return 'clear';
    if (theme === 'night') return 'night';
    return 'neutral';
  }

  const wLower = (weatherText || '').toLowerCase();
  const ist = getISTDateAndTime();
  const istHour = Math.floor(ist.totalMinutes / 60);
  const isNightHour = istHour < 6 || istHour >= 19;

  if (!wLower || wLower === 'neutral' || wLower.includes('unavailable')) {
    return isNightHour ? 'night' : 'neutral';
  }
  if (
    wLower.includes('rain') ||
    wLower.includes('drizzle') ||
    wLower.includes('shower') ||
    wLower.includes('thunder')
  ) {
    return 'rainy';
  }
  if (wLower.includes('mist') || wLower.includes('fog') || wLower.includes('haze')) {
    return 'mist';
  }
  if (isNightHour) {
    return 'night';
  }
  if (wLower.includes('cloud') || wLower.includes('overcast')) {
    return 'cloudy';
  }
  if (wLower.includes('clear') || wLower.includes('sunny')) {
    return 'clear';
  }
  return 'neutral';
}

export function getWeatherStageClasses(mode: AtmosphericCondition): {
  surfaceGradient: string;
  label: string;
} {
  switch (mode) {
    case 'clear':
      return {
        surfaceGradient: 'from-[#23201D] via-[#4A3520] to-[#9E6B2D]',
        label: 'Sunny / Clear Sky',
      };
    case 'cloudy':
      return {
        surfaceGradient: 'from-[#172636] via-[#2F475B] to-[#4F6B7E]',
        label: 'Cloudy / Overcast',
      };
    case 'rainy':
      return {
        surfaceGradient: 'from-[#071E25] via-[#10343D] to-[#1D4854]',
        label: 'Rainy Atmosphere',
      };
    case 'mist':
      return {
        surfaceGradient: 'from-[#324D5B] via-[#507281] to-[#7796A4]',
        label: 'Misty / Diffused Air',
      };
    case 'night':
      return {
        surfaceGradient: 'from-[#03131C] via-[#072B3C] to-[#0B4559]',
        label: 'Calm Night Sky',
      };
    case 'neutral':
    default:
      return {
        surfaceGradient: 'from-[#073B4C] via-[#0B5265] to-[#496779]',
        label: 'Calm Atmospheric Feed',
      };
  }
}

const ATMOSPHERE_STORAGE_KEY = 'vayu_sethu_atmosphere_theme_v1';

export interface AtmosphereThemeOption {
  id: AtmosphereTheme;
  label: string;
  description: string;
  iconName: string;
}

export const ATMOSPHERE_OPTIONS: AtmosphereThemeOption[] = [
  {
    id: 'automatic',
    label: 'Automatic',
    description: 'Adapts live to real weather and day/night cycle at your location',
    iconName: 'Sparkles',
  },
  {
    id: 'clear',
    label: 'Sunny / Clear',
    description: 'Warm golden sunlight wash and gentle atmospheric glow',
    iconName: 'Sun',
  },
  {
    id: 'cloudy',
    label: 'Cloudy / Overcast',
    description: 'Soft layered grey-blue clouds with tranquil horizontal drift',
    iconName: 'Cloud',
  },
  {
    id: 'rainy',
    label: 'Rain',
    description: 'Calm falling rain streaks with darker wet atmospheric depth',
    iconName: 'CloudRain',
  },
  {
    id: 'mist',
    label: 'Mist / Fog',
    description: 'Soft moving mist layers and diffused atmospheric depth',
    iconName: 'CloudFog',
  },
  {
    id: 'night',
    label: 'Night',
    description: 'Deep navy night sky with soft ambient starlight',
    iconName: 'Moon',
  },
];

const VALID_THEMES: AtmosphereTheme[] = [
  'automatic',
  'clear',
  'cloudy',
  'rainy',
  'mist',
  'night',
  'neutral',
];

export function loadAtmosphereTheme(): AtmosphereTheme {
  try {
    const saved = localStorage.getItem(ATMOSPHERE_STORAGE_KEY) as AtmosphereTheme;
    if (saved && VALID_THEMES.includes(saved)) {
      return saved;
    }
    return 'automatic';
  } catch {
    return 'automatic';
  }
}

export function saveAtmosphereTheme(theme: AtmosphereTheme): void {
  try {
    localStorage.setItem(ATMOSPHERE_STORAGE_KEY, theme);
  } catch (err) {
    console.error('Failed to save atmosphere theme:', err);
  }

  fetch('/api/preferences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ atmosphereTheme: theme }),
  }).catch(() => {});
}

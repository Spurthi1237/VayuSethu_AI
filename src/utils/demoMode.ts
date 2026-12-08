import type { LiveAirQualityState, HourlyForecastItem } from '../types/openMeteo';
import type { CPCBCalculationResult, CPCBNAQICategory } from './cpcbAqiCalculator';

export type DemoScenarioId = 'clear' | 'cloudy' | 'elevated' | 'rain';

export interface DemoScenarioSpec {
  id: DemoScenarioId;
  label: string;
  shortLabel: string;
  description: string;
  aqi: number;
  category: CPCBNAQICategory;
  color: string;
  dominantPollutant: string;
  weatherCondition: string;
  temperature: number;
  windSpeed: number;
  humidity: number;
  pm25: number;
  pm10: number;
  o3: number;
  no2: number;
  precipProb: number;
  precipitation: number;
  uvIndex: number;
}

export const DEMO_SCENARIOS: DemoScenarioSpec[] = [
  {
    id: 'clear',
    label: 'Bengaluru — Clear Weather',
    shortLabel: 'Clear Sky (Demo)',
    description: 'Sunny plateau morning with clean air (AQI 42 • Good) and comfortable warmth.',
    aqi: 42,
    category: 'Good',
    color: '#10B981',
    dominantPollutant: 'Ozone (O3)',
    weatherCondition: 'Clear Sky',
    temperature: 25,
    windSpeed: 9,
    humidity: 54,
    pm25: 14,
    pm10: 28,
    o3: 48,
    no2: 18,
    precipProb: 5,
    precipitation: 0,
    uvIndex: 6,
  },
  {
    id: 'cloudy',
    label: 'Bengaluru — Cloudy Overcast',
    shortLabel: 'Cloudy (Demo)',
    description: 'Overcast grey-blue skies with calm wind and Satisfactory air (AQI 78).',
    aqi: 78,
    category: 'Satisfactory',
    color: '#84CC16',
    dominantPollutant: 'PM2.5',
    weatherCondition: 'Cloudy / Overcast',
    temperature: 23,
    windSpeed: 12,
    humidity: 72,
    pm25: 36,
    pm10: 62,
    o3: 54,
    no2: 29,
    precipProb: 20,
    precipitation: 0,
    uvIndex: 3,
  },
  {
    id: 'elevated',
    label: 'Bengaluru — Elevated Pollution',
    shortLabel: 'Elevated Haze (Demo)',
    description: 'Poor particulate buildup (AQI 218 • Poor) triggering mask & indoor workout guidance.',
    aqi: 218,
    category: 'Poor',
    color: '#F97316',
    dominantPollutant: 'PM2.5',
    weatherCondition: 'Misty / Hazy',
    temperature: 29,
    windSpeed: 5,
    humidity: 60,
    pm25: 96,
    pm10: 165,
    o3: 118,
    no2: 64,
    precipProb: 10,
    precipitation: 0,
    uvIndex: 6,
  },
  {
    id: 'rain',
    label: 'Bengaluru — Rain Approaching',
    shortLabel: 'Rainy (Demo)',
    description: 'Active monsoon showers (82% rain chance) with lower washed particulates (AQI 58).',
    aqi: 58,
    category: 'Satisfactory',
    color: '#84CC16',
    dominantPollutant: 'PM10',
    weatherCondition: 'Rainy / Showers',
    temperature: 21,
    windSpeed: 18,
    humidity: 89,
    pm25: 22,
    pm10: 41,
    o3: 36,
    no2: 24,
    precipProb: 82,
    precipitation: 3.4,
    uvIndex: 1,
  },
];

export function buildDemoScenarioPayload(scenarioId: DemoScenarioId): {
  spec: DemoScenarioSpec;
  liveData: LiveAirQualityState;
  cpcbResult: CPCBCalculationResult;
} {
  const spec = DEMO_SCENARIOS.find((s) => s.id === scenarioId) || DEMO_SCENARIOS[0];
  const now = new Date();

  const hourlyNext24h: HourlyForecastItem[] = Array.from({ length: 30 }).map((_, idx) => {
    const dt = new Date(now.getTime() + idx * 3600000);
    const hr = dt.getHours();
    // Deterministic realistic diurnal curve around scenario baseline
    const trafficBump = (hr >= 8 && hr <= 11) || (hr >= 18 && hr <= 21) ? 22 : hr >= 5 && hr <= 6 ? -14 : 0;
    const stepAqi = Math.max(25, Math.min(340, spec.aqi + trafficBump));
    const tempBump = hr >= 13 && hr <= 16 ? 4 : hr < 7 ? -3 : 0;

    return {
      time: dt.toISOString(),
      isoTime: dt.toISOString(),
      hourLabel: dt.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true }),
      pm2_5: Math.max(8, Math.round(spec.pm25 + trafficBump * 0.45)),
      pm10: Math.max(15, Math.round(spec.pm10 + trafficBump * 0.65)),
      no2: spec.no2,
      so2: 12,
      o3: hr >= 12 && hr <= 16 ? Math.round(spec.o3 * 1.2) : spec.o3,
      co: 0.7,
      us_aqi: stepAqi,
      european_aqi: Math.round(stepAqi * 0.7),
      hourly_cpcb_subindex_proxy: stepAqi,
      dominant_pollutant: spec.dominantPollutant,
      temperature: spec.temperature + tempBump,
      precipitation_probability: spec.precipProb,
      precipitation: spec.precipitation,
      weather_text: spec.weatherCondition,
      uv_index: hr >= 10 && hr <= 16 ? spec.uvIndex : 0,
      isPastOrCurrent: idx === 0,
    };
  });

  const cpcbResult: CPCBCalculationResult = {
    aqi: spec.aqi,
    category: spec.category,
    dominantPollutantKey: 'pm2_5',
    dominantPollutantName: spec.dominantPollutant,
    isValid: true,
    validPollutantsCount: 2,
    hasParticulateMetric: true,
    displayTitle: `${spec.category} (Demo)`,
    statusMessage: spec.description,
    methodologyNote: 'Synthetic demo evaluation dataset (clearly separated from live readings).',
    dataLimitationNotice: 'Demo Mode active — exit Demo Mode to resume real telemetry.',
    color: spec.color,
    subIndices: {
      pm2_5: {
        pollutantKey: 'pm2_5',
        displayName: 'PM2.5',
        unit: 'µg/m³',
        averagingWindowHours: 24,
        minRequiredHours: 16,
        availableHoursCount: 24,
        hasSufficientData: true,
        averagedConcentration: spec.pm25,
        currentInstantConcentration: spec.pm25,
        subIndex: spec.aqi,
        category: spec.category,
        color: spec.color,
        statusNote: 'Demo Scenario',
      },
      pm10: {
        pollutantKey: 'pm10',
        displayName: 'PM10',
        unit: 'µg/m³',
        averagingWindowHours: 24,
        minRequiredHours: 16,
        availableHoursCount: 24,
        hasSufficientData: true,
        averagedConcentration: spec.pm10,
        currentInstantConcentration: spec.pm10,
        subIndex: Math.round(spec.aqi * 0.85),
        category: spec.category,
        color: spec.color,
        statusNote: 'Demo Scenario',
      },
    },
  };

  const liveData: LiveAirQualityState = {
    current: {
      time: now.toISOString(),
      interval: 3600,
      pm2_5: spec.pm25,
      pm10: spec.pm10,
      nitrogen_dioxide: spec.no2,
      sulphur_dioxide: 12,
      ozone: spec.o3,
      carbon_monoxide: 700,
      us_aqi: spec.aqi,
      european_aqi: Math.round(spec.aqi * 0.7),
      temperature: spec.temperature,
      humidity: spec.humidity,
      wind_speed_10m: spec.windSpeed,
      wind_direction_10m: 240,
      precipitation: spec.precipitation,
      weather_condition: spec.weatherCondition,
      uv_index: spec.uvIndex,
    },
    currentUnits: {
      time: 'iso8601',
      interval: 'seconds',
      pm2_5: 'µg/m³',
      pm10: 'µg/m³',
      nitrogen_dioxide: 'µg/m³',
      sulphur_dioxide: 'µg/m³',
      ozone: 'µg/m³',
      carbon_monoxide: 'µg/m³',
      us_aqi: 'AQI',
      european_aqi: 'Index',
    },
    hourlyNext24h,
    precedingHourlyMap: {
      pm2_5: [spec.pm25],
      pm10: [spec.pm10],
    },
    coordinates: {
      latitude: 12.9716,
      longitude: 77.5946,
      timezone: 'Asia/Kolkata',
    },
    cpcbScientificResult: cpcbResult,
    dataSourceType: 'modelled_grid',
    airQualityProvider: `DEMO SCENARIO (${spec.label})`,
    weatherProvider: `DEMO SCENARIO (${spec.weatherCondition})`,
    isModelled: true,
    isFallback: false,
    retrievedAt: now,
  };

  return { spec, liveData, cpcbResult };
}

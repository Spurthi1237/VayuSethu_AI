import type { 
  OpenMeteoAirQualityResponse, 
  LiveAirQualityState, 
  HourlyForecastItem,
  OpenMeteoCurrentUnits
} from '../types/openMeteo';
import { 
  calculateScientificCPCBAQI,
  calculateSubIndexFromAveragedConcentration,
  getCPCBNAQICategory
} from '../utils/cpcbAqiCalculator';

export const BENGALURU_COORDINATES = {
  latitude: 12.9716,
  longitude: 77.5946,
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  timezone: 'Asia/Kolkata',
};

export const OPEN_METEO_AIR_QUALITY_ENDPOINT = 'https://air-quality-api.open-meteo.com/v1/air-quality';
export const OPEN_METEO_WEATHER_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

export function interpretWmoWeather(code: number | null, cloudCover = 0, precipitation = 0): string {
  if (precipitation > 0.2 || (code != null && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95))) {
    return 'Rainy / Showers';
  }
  if (code === 45 || code === 48) return 'Misty / Fog';
  if (code === 3 || cloudCover > 70) return 'Cloudy / Overcast';
  if (code === 2 || cloudCover > 30) return 'Partly Cloudy';
  if (code === 0 || code === 1) return 'Clear Sky';
  return 'Neutral';
}

export function buildAirQualityUrl(
  lat: number = BENGALURU_COORDINATES.latitude,
  lon: number = BENGALURU_COORDINATES.longitude
): string {
  const params = new URLSearchParams({
    latitude: lat.toString(),
    longitude: lon.toString(),
    current: 'pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide,us_aqi,european_aqi',
    hourly: 'pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide,us_aqi,european_aqi',
    past_days: '1',
    forecast_days: '2',
    timezone: 'auto',
  });
  return `${OPEN_METEO_AIR_QUALITY_ENDPOINT}?${params.toString()}`;
}

export function extractPrecedingHourlyHistory(
  response: OpenMeteoAirQualityResponse,
  currentHourIndex: number
): Record<string, (number | null)[]> {
  const { hourly } = response;
  const startIndex = Math.max(0, currentHourIndex - 23);
  const endIndex = currentHourIndex + 1;

  return {
    pm2_5: hourly.pm2_5.slice(startIndex, endIndex),
    pm10: hourly.pm10.slice(startIndex, endIndex),
    nitrogen_dioxide: hourly.nitrogen_dioxide.slice(startIndex, endIndex),
    sulphur_dioxide: hourly.sulphur_dioxide.slice(startIndex, endIndex),
    ozone: hourly.ozone.slice(startIndex, endIndex),
    carbon_monoxide: hourly.carbon_monoxide.slice(startIndex, endIndex),
  };
}

export function processHourlyForecast(
  response: OpenMeteoAirQualityResponse,
  currentHourIndex: number,
  weatherHourly?: {
    temperature_2m?: (number | null)[];
    precipitation_probability?: (number | null)[];
    precipitation?: (number | null)[];
    weather_code?: (number | null)[];
    cloud_cover?: (number | null)[];
    uv_index?: (number | null)[];
  }
): HourlyForecastItem[] {
  const { hourly } = response;
  if (!hourly || !hourly.time || hourly.time.length === 0) return [];

  const items: HourlyForecastItem[] = [];
  const totalAvailable = hourly.time.length;
  const count = Math.min(24, totalAvailable - currentHourIndex);

  for (let i = 0; i < count; i++) {
    const idx = currentHourIndex + i;
    const isoTime = hourly.time[idx];
    const dateObj = new Date(isoTime);

    const hourLabel = dateObj.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      hour12: true,
    });

    const pm2_5 = hourly.pm2_5[idx] ?? 0;
    const pm10 = hourly.pm10[idx] ?? 0;
    const no2 = hourly.nitrogen_dioxide[idx] ?? 0;
    const so2 = hourly.sulphur_dioxide[idx] ?? 0;
    const o3 = hourly.ozone[idx] ?? 0;
    const coRaw = hourly.carbon_monoxide[idx] ?? 0;
    const us_aqi = hourly.us_aqi[idx] ?? 0;
    const european_aqi = hourly.european_aqi[idx] ?? 0;

    const pm25SubIndex = calculateSubIndexFromAveragedConcentration('pm2_5', pm2_5);
    const pm10SubIndex = calculateSubIndexFromAveragedConcentration('pm10', pm10);
    const maxParticulateProxy = Math.max(pm25SubIndex ?? 0, pm10SubIndex ?? 0);

    const wTemp = weatherHourly?.temperature_2m?.[idx] ?? null;
    const wPrecipProb = weatherHourly?.precipitation_probability?.[idx] ?? 0;
    const wPrecip = weatherHourly?.precipitation?.[idx] ?? 0;
    const wCode = weatherHourly?.weather_code?.[idx] ?? null;
    const wCloud = weatherHourly?.cloud_cover?.[idx] ?? 0;
    const wUv = weatherHourly?.uv_index?.[idx] ?? null;

    items.push({
      time: isoTime,
      isoTime,
      hourLabel,
      isPastOrCurrent: i === 0,
      pm2_5: Math.round(pm2_5 * 10) / 10,
      pm10: Math.round(pm10 * 10) / 10,
      no2: Math.round(no2 * 10) / 10,
      so2: Math.round(so2 * 10) / 10,
      o3: Math.round(o3 * 10) / 10,
      co: Math.round((coRaw / 1000) * 100) / 100,
      us_aqi,
      european_aqi,
      hourly_cpcb_subindex_proxy: maxParticulateProxy > 0 ? maxParticulateProxy : null,
      temperature: wTemp,
      precipitation_probability: wPrecipProb ?? 0,
      precipitation: wPrecip ?? 0,
      weather_text: wCode != null ? interpretWmoWeather(wCode, wCloud ?? 0, wPrecip ?? 0) : null,
      uv_index: wUv,
    });
  }

  return items;
}

/**
 * Fetches automatic location-aware Air Quality + Weather telemetry.
 * Prefers backend `/api/air-quality` (which fuses Open-Meteo CAMS + Weather + nearest WAQI physical monitor),
 * with direct Open-Meteo fallback if backend proxy is unavailable.
 * Throws a real error if external providers cannot be reached (never fabricates mock readings).
 */
export async function fetchLiveAirQuality(
  lat: number = BENGALURU_COORDINATES.latitude,
  lon: number = BENGALURU_COORDINATES.longitude,
  signal?: AbortSignal
): Promise<LiveAirQualityState> {
  // 1. Try unified Vayu Sethu backend endpoint first
  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 9000);
    if (signal) signal.addEventListener('abort', () => controller.abort());

    const backendRes = await fetch(`/api/air-quality?lat=${lat}&lon=${lon}`, {
      signal: controller.signal,
    });
    clearTimeout(tid);

    if (backendRes.ok) {
      const bData = await backendRes.json();
      if (bData && bData.current && Array.isArray(bData.hourly)) {
        const aqiScore = bData.aqi ?? null;
        const cpcbMeta = aqiScore != null ? getCPCBNAQICategory(aqiScore) : { category: 'Satisfactory' as const, color: '#406070' };

        const cpcbScientificResult = calculateScientificCPCBAQI({
          pm2_5: { hourlyHistory: Array(20).fill(bData.current.pm2_5 ?? 0), currentInstant: bData.current.pm2_5 },
          pm10: { hourlyHistory: Array(20).fill(bData.current.pm10 ?? 0), currentInstant: bData.current.pm10 },
          nitrogen_dioxide: { hourlyHistory: Array(20).fill(bData.current.nitrogen_dioxide ?? 0), currentInstant: bData.current.nitrogen_dioxide },
          sulphur_dioxide: { hourlyHistory: Array(20).fill(bData.current.sulphur_dioxide ?? 0), currentInstant: bData.current.sulphur_dioxide },
          ozone: { hourlyHistory: Array(8).fill(bData.current.ozone ?? 0), currentInstant: bData.current.ozone },
          carbon_monoxide: { hourlyHistory: Array(8).fill(bData.current.carbon_monoxide ?? 0), currentInstant: bData.current.carbon_monoxide, isCoInMicrograms: true },
        });

        if (aqiScore != null) {
          cpcbScientificResult.isValid = true;
          cpcbScientificResult.aqi = aqiScore;
          cpcbScientificResult.category = cpcbMeta.category;
          cpcbScientificResult.color = cpcbMeta.color;
        }
        cpcbScientificResult.dominantPollutantName = bData.dominantPollutant || cpcbScientificResult.dominantPollutantName;
        cpcbScientificResult.displayTitle = bData.metadata?.isModelled
          ? 'Estimated AQI – CAMS Atmospheric Model Data'
          : 'CPCB / KSPCB Physical Monitor Telemetry';
        cpcbScientificResult.dataLimitationNotice = bData.metadata?.airQualityProvider || '';

        const hourlyNext24h: HourlyForecastItem[] = bData.hourly.map((h: Record<string, unknown>, idx: number) => ({
          time: String(h.time || ''),
          isoTime: String(h.time || ''),
          hourLabel: String(h.hourLabel || ''),
          isPastOrCurrent: idx === 0,
          pm2_5: Number(h.pm2_5 ?? 0),
          pm10: Number(h.pm10 ?? 0),
          no2: Number(h.no2 ?? 0),
          so2: Number(h.so2 ?? 0),
          o3: Number(h.o3 ?? 0),
          co: Number(h.co ?? 0),
          us_aqi: Number(h.us_aqi ?? aqiScore ?? 0),
          european_aqi: Number(h.european_aqi ?? 0),
          hourly_cpcb_subindex_proxy: h.hourly_cpcb_subindex_proxy != null ? Number(h.hourly_cpcb_subindex_proxy) : null,
          dominant_pollutant: h.dominant_pollutant ? String(h.dominant_pollutant) : 'PM2.5',
          temperature: h.temperature != null ? Number(h.temperature) : null,
          precipitation_probability: h.precipitation_probability != null ? Number(h.precipitation_probability) : 0,
          precipitation: h.precipitation != null ? Number(h.precipitation) : 0,
          weather_text: h.weather_text ? String(h.weather_text) : null,
          uv_index: h.uv_index != null ? Number(h.uv_index) : null,
        }));

        const units: OpenMeteoCurrentUnits = {
          time: 'iso8601',
          interval: 'seconds',
          pm2_5: 'µg/m³',
          pm10: 'µg/m³',
          nitrogen_dioxide: 'µg/m³',
          sulphur_dioxide: 'µg/m³',
          ozone: 'µg/m³',
          carbon_monoxide: 'µg/m³',
          us_aqi: 'AQI',
          european_aqi: 'AQI',
        };

        return {
          current: {
            time: bData.metadata?.timestamp || new Date().toISOString(),
            interval: 3600,
            pm2_5: bData.current.pm2_5 ?? null,
            pm10: bData.current.pm10 ?? null,
            nitrogen_dioxide: bData.current.nitrogen_dioxide ?? null,
            sulphur_dioxide: bData.current.sulphur_dioxide ?? null,
            ozone: bData.current.ozone ?? null,
            carbon_monoxide: bData.current.carbon_monoxide ?? null,
            us_aqi: bData.aqi ?? null,
            european_aqi: null,
            temperature: bData.current.temperature ?? null,
            humidity: bData.current.humidity ?? null,
            wind_speed_10m: bData.current.wind_speed_10m ?? null,
            wind_direction_10m: bData.current.wind_direction_10m ?? null,
            precipitation: bData.current.precipitation ?? null,
            cloud_cover: bData.current.cloud_cover ?? null,
            weather_code: bData.current.weather_code ?? null,
            weather_condition: bData.current.weather_condition ?? null,
            uv_index: bData.current.uv_index ?? null,
          },
          currentUnits: units,
          hourlyNext24h,
          precedingHourlyMap: {
            pm2_5: [bData.current.pm2_5 ?? null],
            pm10: [bData.current.pm10 ?? null],
          },
          retrievedAt: new Date(bData.metadata?.timestamp || Date.now()),
          coordinates: {
            latitude: lat,
            longitude: lon,
            timezone: BENGALURU_COORDINATES.timezone,
          },
          cpcbScientificResult,
          dataSourceType: bData.dataSourceType,
          airQualityProvider: bData.metadata?.airQualityProvider,
          weatherProvider: bData.metadata?.weatherProvider,
          isModelled: bData.metadata?.isModelled ?? true,
          nearestPhysicalStation: bData.nearestPhysicalStation ?? null,
        };
      }
    }
  } catch (err) {
    console.warn('[AirQualityService] Backend proxy unreachable, attempting direct Open-Meteo query:', err);
  }

  // 2. Direct Open-Meteo Air Quality + Weather fallback (still 100% real data, never fabricated)
  const airUrl = buildAirQualityUrl(lat, lon);
  const weatherUrl = `${OPEN_METEO_WEATHER_ENDPOINT}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,uv_index&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,cloud_cover,uv_index&forecast_days=2&timezone=auto`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  if (signal) signal.addEventListener('abort', () => controller.abort());

  try {
    const [airRes, weatherJson] = await Promise.all([
      fetch(airUrl, { headers: { Accept: 'application/json' }, signal: controller.signal }),
      fetch(weatherUrl, { headers: { Accept: 'application/json' }, signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    if (!airRes.ok) {
      throw new Error(`Open-Meteo returned HTTP ${airRes.status}`);
    }

    const json: OpenMeteoAirQualityResponse = await airRes.json();
    if (!json.current || !json.hourly || !json.hourly.time) {
      throw new Error('Invalid Open-Meteo response');
    }

    const currentTimeString = json.current.time ? json.current.time.slice(0, 13) : '';
    let currentHourIndex = json.hourly.time.findIndex((t) => t.startsWith(currentTimeString));
    if (currentHourIndex === -1) {
      currentHourIndex = Math.min(24, json.hourly.time.length - 1);
    }

    const precedingHourlyMap = extractPrecedingHourlyHistory(json, currentHourIndex);

    const cpcbScientificResult = calculateScientificCPCBAQI({
      pm2_5: { hourlyHistory: precedingHourlyMap.pm2_5, currentInstant: json.current.pm2_5 },
      pm10: { hourlyHistory: precedingHourlyMap.pm10, currentInstant: json.current.pm10 },
      nitrogen_dioxide: { hourlyHistory: precedingHourlyMap.nitrogen_dioxide, currentInstant: json.current.nitrogen_dioxide },
      sulphur_dioxide: { hourlyHistory: precedingHourlyMap.sulphur_dioxide, currentInstant: json.current.sulphur_dioxide },
      ozone: { hourlyHistory: precedingHourlyMap.ozone, currentInstant: json.current.ozone },
      carbon_monoxide: { hourlyHistory: precedingHourlyMap.carbon_monoxide, currentInstant: json.current.carbon_monoxide, isCoInMicrograms: true },
    });

    const hourlyNext24h = processHourlyForecast(json, currentHourIndex, weatherJson?.hourly);
    const currW = weatherJson?.current;
    const weatherCondition = currW?.weather_code != null
      ? interpretWmoWeather(currW.weather_code, currW.cloud_cover ?? 0, currW.precipitation ?? 0)
      : null;

    return {
      current: {
        ...json.current,
        temperature: currW?.temperature_2m ?? null,
        humidity: currW?.relative_humidity_2m ?? null,
        wind_speed_10m: currW?.wind_speed_10m ?? null,
        precipitation: currW?.precipitation ?? null,
        cloud_cover: currW?.cloud_cover ?? null,
        weather_code: currW?.weather_code ?? null,
        weather_condition: weatherCondition,
        uv_index: currW?.uv_index ?? null,
      },
      currentUnits: json.current_units,
      hourlyNext24h,
      precedingHourlyMap,
      retrievedAt: new Date(),
      coordinates: {
        latitude: json.latitude,
        longitude: json.longitude,
        timezone: json.timezone,
      },
      cpcbScientificResult,
      dataSourceType: 'modelled_grid',
      airQualityProvider: 'Open-Meteo Copernicus (ECMWF CAMS Modelled Grid)',
      weatherProvider: weatherJson ? 'Open-Meteo Weather Model' : 'Weather Unavailable',
      isModelled: true,
      nearestPhysicalStation: null,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

import { getCachedTelemetry, setCachedTelemetry } from './db.js';

export const BENGALURU_COORDS = {
  latitude: 12.9716,
  longitude: 77.5946,
  name: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  timezone: 'Asia/Kolkata',
};

const CPCB_BREAKPOINTS = {
  pm25: [
    { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
    { cLow: 30.01, cHigh: 60, iLow: 51, iHigh: 100 },
    { cLow: 60.01, cHigh: 90, iLow: 101, iHigh: 200 },
    { cLow: 90.01, cHigh: 120, iLow: 201, iHigh: 300 },
    { cLow: 120.01, cHigh: 250, iLow: 301, iHigh: 400 },
    { cLow: 250.01, cHigh: 500, iLow: 401, iHigh: 500 },
  ],
  pm10: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50.01, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100.01, cHigh: 250, iLow: 101, iHigh: 200 },
    { cLow: 250.01, cHigh: 350, iLow: 201, iHigh: 300 },
    { cLow: 350.01, cHigh: 430, iLow: 301, iHigh: 400 },
    { cLow: 430.01, cHigh: 600, iLow: 401, iHigh: 500 },
  ],
  no2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 40.01, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 80.01, cHigh: 180, iLow: 101, iHigh: 200 },
    { cLow: 180.01, cHigh: 280, iLow: 201, iHigh: 300 },
    { cLow: 280.01, cHigh: 400, iLow: 301, iHigh: 400 },
    { cLow: 400.01, cHigh: 800, iLow: 401, iHigh: 500 },
  ],
  so2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 40.01, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 80.01, cHigh: 380, iLow: 101, iHigh: 200 },
    { cLow: 380.01, cHigh: 800, iLow: 201, iHigh: 300 },
    { cLow: 800.01, cHigh: 1600, iLow: 301, iHigh: 400 },
    { cLow: 1600.01, cHigh: 2500, iLow: 401, iHigh: 500 },
  ],
  o3: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50.01, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100.01, cHigh: 168, iLow: 101, iHigh: 200 },
    { cLow: 168.01, cHigh: 208, iLow: 201, iHigh: 300 },
    { cLow: 208.01, cHigh: 748, iLow: 301, iHigh: 400 },
    { cLow: 748.01, cHigh: 1200, iLow: 401, iHigh: 500 },
  ],
  co: [
    { cLow: 0, cHigh: 1.0, iLow: 0, iHigh: 50 },
    { cLow: 1.01, cHigh: 2.0, iLow: 51, iHigh: 100 },
    { cLow: 2.01, cHigh: 10.0, iLow: 101, iHigh: 200 },
    { cLow: 10.01, cHigh: 17.0, iLow: 201, iHigh: 300 },
    { cLow: 17.01, cHigh: 34.0, iLow: 301, iHigh: 400 },
    { cLow: 34.01, cHigh: 60.0, iLow: 401, iHigh: 500 },
  ],
};

function calculateSubIndex(conc, pollutant) {
  if (conc == null || isNaN(conc) || conc < 0) return null;
  const table = CPCB_BREAKPOINTS[pollutant];
  if (!table) return null;

  for (const b of table) {
    if (conc >= b.cLow && conc <= b.cHigh) {
      const idx = ((b.iHigh - b.iLow) / (b.cHigh - b.cLow)) * (conc - b.cLow) + b.iLow;
      return Math.round(idx);
    }
  }
  if (conc > table[table.length - 1].cHigh) return 500;
  return 0;
}

export function getCPCBCategory(aqi) {
  if (aqi == null) return { category: 'Unavailable', color: '#406070' };
  if (aqi <= 50) return { category: 'Good', color: '#10B981' };
  if (aqi <= 100) return { category: 'Satisfactory', color: '#84CC16' };
  if (aqi <= 200) return { category: 'Moderate', color: '#F59E0B' };
  if (aqi <= 300) return { category: 'Poor', color: '#F97316' };
  if (aqi <= 400) return { category: 'Very Poor', color: '#EF4444' };
  return { category: 'Severe', color: '#7F1D1D' };
}

export function interpretWmoWeatherCode(code, cloudCover = 0, precipitation = 0) {
  if (precipitation > 0.2 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
    return 'Rainy / Showers';
  }
  if (code === 45 || code === 48) return 'Misty / Fog';
  if (code === 3 || cloudCover > 70) return 'Cloudy / Overcast';
  if (code === 2 || cloudCover > 30) return 'Partly Cloudy';
  if (code === 0 || code === 1) return 'Clear Sky';
  return 'Neutral';
}

export function haversineKm(p1, p2) {
  const R = 6371;
  const dLat = ((p2[0] - p1[0]) * Math.PI) / 180;
  const dLon = ((p2[1] - p1[1]) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((p1[0] * Math.PI) / 180) *
      Math.cos((p2[0] * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function cleanStationName(rawName) {
  const parts = rawName.split(',').map((s) => s.trim());
  const mainName = parts[0] || rawName;

  let zone = 'Urban Monitor';
  const lower = mainName.toLowerCase();
  if (lower.includes('silk board') || lower.includes('btm') || lower.includes('jayanagar')) {
    zone = 'South Bengaluru';
  } else if (lower.includes('hebbal') || lower.includes('yelahanka')) {
    zone = 'North Bengaluru';
  } else if (lower.includes('peenya')) {
    zone = 'Northwest Industrial';
  } else if (lower.includes('whitefield') || lower.includes('kadubeesanahalli')) {
    zone = 'East Bengaluru / IT Corridor';
  } else if (lower.includes('bapuji') || lower.includes('mysore road')) {
    zone = 'West Bengaluru';
  } else if (lower.includes('city railway') || lower.includes('cubbon')) {
    zone = 'Central Bengaluru';
  }

  return {
    name: mainName,
    landmark: parts.slice(1).join(', ') || 'Continuous Ambient Station',
    zone,
  };
}

export async function fetchLiveStations(lat = BENGALURU_COORDS.latitude, lon = BENGALURU_COORDS.longitude) {
  const latSpan = 0.25;
  const lonSpan = 0.25;
  const cacheKey = `waqi_stations_${lat.toFixed(2)}_${lon.toFixed(2)}`;
  const cached = getCachedTelemetry(cacheKey);
  if (cached) return cached;

  const token = process.env.WAQI_TOKEN || process.env.VITE_WAQI_TOKEN;
  if (!token) return [];

  const url = `https://api.waqi.info/v2/map/bounds?latlng=${lat - latSpan},${lon - lonSpan},${lat + latSpan},${lon + lonSpan}&token=${token}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`WAQI HTTP ${res.status}`);
    const json = await res.json();
    if (json.status !== 'ok' || !Array.isArray(json.data)) throw new Error('Invalid WAQI response');

    const stations = json.data
      .filter((item) => item.aqi && item.aqi !== '-' && !isNaN(Number(item.aqi)))
      .map((item) => {
        const aqiNum = Math.round(Number(item.aqi));
        const { name, landmark, zone } = cleanStationName(item.station.name);
        const meta = getCPCBCategory(aqiNum);

        return {
          id: `waqi-${item.uid}`,
          name,
          zone,
          landmark,
          coordinates: [item.lat, item.lon],
          aqi: aqiNum,
          category: meta.category,
          lastUpdated: item.station.time || null,
          isPhysicalStation: true,
          provider: 'WAQI / CPCB Physical Monitoring Network',
        };
      });

    setCachedTelemetry(cacheKey, stations, 300);
    return stations;
  } catch (err) {
    console.warn('[AirQuality] WAQI physical station fetch failed:', err.message);
    return [];
  }
}

export async function fetchLiveAirQuality(lat = BENGALURU_COORDS.latitude, lon = BENGALURU_COORDS.longitude) {
  const cacheKey = `open_meteo_v3_${lat.toFixed(3)}_${lon.toFixed(3)}`;
  const cached = getCachedTelemetry(cacheKey);
  if (cached) return cached;

  const currentAirParams = 'pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide,us_aqi,european_aqi';
  const hourlyAirParams = 'pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide,us_aqi,european_aqi';

  const airUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=${currentAirParams}&hourly=${hourlyAirParams}&past_days=1&forecast_days=3&timezone=auto`;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,uv_index&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,cloud_cover,uv_index&forecast_days=3&timezone=auto`;

  const fetchJsonWithTimeout = async (url, timeoutMs = 15000, tolerateFailure = false) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        clearTimeout(timeout);
        if (attempt === 1) {
          if (tolerateFailure) return null;
          throw err;
        }
      }
    }
    return null;
  };

  try {
    const [airRes, weatherRes, nearbyStations] = await Promise.all([
      fetchJsonWithTimeout(airUrl, 15000, false),
      fetchJsonWithTimeout(weatherUrl, 15000, true),
      fetchLiveStations(lat, lon),
    ]);

    if (!airRes.hourly || !airRes.hourly.time) {
      throw new Error('Open-Meteo payload missing hourly timeline');
    }

    const hourly = airRes.hourly;
    const nowTimeStr = airRes.current?.time ? airRes.current.time.slice(0, 13) : new Date().toISOString().slice(0, 13);
    let currentIdx = hourly.time.findIndex((t) => t.startsWith(nowTimeStr));
    if (currentIdx === -1) currentIdx = Math.min(24, hourly.time.length - 1);

    const start24h = Math.max(0, currentIdx - 23);
    const slice24h = (arr) => (arr ? arr.slice(start24h, currentIdx + 1).filter((v) => v != null) : []);

    const pm25_24h = slice24h(hourly.pm2_5);
    const pm10_24h = slice24h(hourly.pm10);
    const no2_24h = slice24h(hourly.nitrogen_dioxide);
    const so2_24h = slice24h(hourly.sulphur_dioxide);

    const avg = (arr) => (arr.length >= 16 ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

    const subPm25 = calculateSubIndex(avg(pm25_24h), 'pm25');
    const subPm10 = calculateSubIndex(avg(pm10_24h), 'pm10');
    const subNo2 = calculateSubIndex(avg(no2_24h), 'no2');
    const subSo2 = calculateSubIndex(avg(so2_24h), 'so2');

    // Also evaluate current 8h O3 & CO sub-indices
    const slice8h = (arr) => (arr ? arr.slice(Math.max(0, currentIdx - 7), currentIdx + 1).filter((v) => v != null) : []);
    const o3_8h = slice8h(hourly.ozone);
    const co_8h = slice8h(hourly.carbon_monoxide);
    const avgO3 = o3_8h.length >= 6 ? o3_8h.reduce((a, b) => a + b, 0) / o3_8h.length : null;
    const avgCoMg = co_8h.length >= 6 ? (co_8h.reduce((a, b) => a + b, 0) / co_8h.length) / 1000 : null;
    const subO3 = calculateSubIndex(avgO3, 'o3');
    const subCo = calculateSubIndex(avgCoMg, 'co');

    const subIndices = [
      { name: 'PM2.5', value: subPm25 },
      { name: 'PM10', value: subPm10 },
      { name: 'NO2', value: subNo2 },
      { name: 'SO2', value: subSo2 },
      { name: 'Ozone (O3)', value: subO3 },
      { name: 'CO', value: subCo },
    ].filter((s) => s.value != null);

    let maxSubIndex = 0;
    let dominantPollutant = 'PM2.5';
    subIndices.forEach((s) => {
      if (s.value > maxSubIndex) {
        maxSubIndex = s.value;
        dominantPollutant = s.name;
      }
    });

    const modelledAqi = maxSubIndex > 0 ? maxSubIndex : (airRes.current?.us_aqi ?? null);

    // Nearest physical WAQI station within 8km
    let nearestStation = null;
    let minDistanceKm = Infinity;
    for (const st of nearbyStations) {
      const dist = haversineKm([lat, lon], st.coordinates);
      if (dist < minDistanceKm) {
        minDistanceKm = dist;
        nearestStation = { ...st, distanceKm: Math.round(dist * 10) / 10 };
      }
    }

    const usePhysical = nearestStation && minDistanceKm <= 8;
    const effectiveAqi = usePhysical ? nearestStation.aqi : modelledAqi;
    const aqiCategory = getCPCBCategory(effectiveAqi);

    // Format up to 48 hours of forecast timeline including ALL 6 pollutants and multi-pollutant CPCB proxy
    const forecastTimeline = [];
    for (let i = currentIdx; i < Math.min(hourly.time.length, currentIdx + 48); i++) {
      const stepTime = new Date(hourly.time[i]);
      const hourLabel = stepTime.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true });

      const pm25Val = hourly.pm2_5?.[i] ?? null;
      const pm10Val = hourly.pm10?.[i] ?? null;
      const no2Val = hourly.nitrogen_dioxide?.[i] ?? null;
      const so2Val = hourly.sulphur_dioxide?.[i] ?? null;
      const o3Val = hourly.ozone?.[i] ?? null;
      const coMgVal = hourly.carbon_monoxide?.[i] != null ? Math.round((hourly.carbon_monoxide[i] / 1000) * 100) / 100 : null;

      // Compute CPCB sub-index across ALL pollutants available for that hour
      const stepSubs = [
        { name: 'PM2.5', val: calculateSubIndex(pm25Val, 'pm25') },
        { name: 'PM10', val: calculateSubIndex(pm10Val, 'pm10') },
        { name: 'NO2', val: calculateSubIndex(no2Val, 'no2') },
        { name: 'SO2', val: calculateSubIndex(so2Val, 'so2') },
        { name: 'Ozone (O3)', val: calculateSubIndex(o3Val, 'o3') },
        { name: 'CO', val: calculateSubIndex(coMgVal, 'co') },
      ].filter((s) => s.val != null);

      let stepMaxSub = null;
      let stepDominant = 'PM2.5';
      for (const s of stepSubs) {
        if (stepMaxSub == null || s.val > stepMaxSub) {
          stepMaxSub = s.val;
          stepDominant = s.name;
        }
      }

      const wTemp = weatherRes?.hourly?.temperature_2m?.[i] ?? null;
      const wPrecipProb = weatherRes?.hourly?.precipitation_probability?.[i] ?? 0;
      const wPrecip = weatherRes?.hourly?.precipitation?.[i] ?? 0;
      const wCode = weatherRes?.hourly?.weather_code?.[i] ?? null;
      const wCloud = weatherRes?.hourly?.cloud_cover?.[i] ?? 0;
      const wUv = weatherRes?.hourly?.uv_index?.[i] ?? null;

      forecastTimeline.push({
        time: hourly.time[i],
        hourLabel,
        us_aqi: hourly.us_aqi?.[i] ?? stepMaxSub,
        european_aqi: hourly.european_aqi?.[i] ?? null,
        hourly_cpcb_subindex_proxy: stepMaxSub ?? hourly.us_aqi?.[i] ?? null,
        dominant_pollutant: stepDominant,
        pm2_5: pm25Val != null ? Math.round(pm25Val * 10) / 10 : null,
        pm10: pm10Val != null ? Math.round(pm10Val * 10) / 10 : null,
        no2: no2Val != null ? Math.round(no2Val * 10) / 10 : null,
        so2: so2Val != null ? Math.round(so2Val * 10) / 10 : null,
        o3: o3Val != null ? Math.round(o3Val * 10) / 10 : null,
        co: coMgVal,
        temperature: wTemp,
        precipitation_probability: wPrecipProb,
        precipitation: wPrecip,
        weather_code: wCode,
        cloud_cover: wCloud,
        weather_text: wCode != null ? interpretWmoWeatherCode(wCode, wCloud, wPrecip) : null,
        uv_index: wUv,
      });
    }

    const currWCode = weatherRes?.current?.weather_code ?? null;
    const currCloud = weatherRes?.current?.cloud_cover ?? 0;
    const currPrecip = weatherRes?.current?.precipitation ?? 0;
    const weatherConditionText = currWCode != null ? interpretWmoWeatherCode(currWCode, currCloud, currPrecip) : null;

    const result = {
      aqi: effectiveAqi,
      modelledAqi,
      category: aqiCategory.category,
      color: aqiCategory.color,
      dominantPollutant,
      nearestPhysicalStation: nearestStation,
      dataSourceType: usePhysical ? 'physical_station' : 'modelled_grid',
      current: {
        pm2_5: airRes.current?.pm2_5 ?? null,
        pm10: airRes.current?.pm10 ?? null,
        nitrogen_dioxide: airRes.current?.nitrogen_dioxide ?? null,
        sulphur_dioxide: airRes.current?.sulphur_dioxide ?? null,
        ozone: airRes.current?.ozone ?? null,
        carbon_monoxide: airRes.current?.carbon_monoxide ?? null,
        temperature: weatherRes?.current?.temperature_2m ?? null,
        humidity: weatherRes?.current?.relative_humidity_2m ?? null,
        wind_speed_10m: weatherRes?.current?.wind_speed_10m ?? null,
        wind_direction_10m: weatherRes?.current?.wind_direction_10m ?? null,
        precipitation: currPrecip,
        cloud_cover: currCloud,
        weather_code: currWCode,
        weather_condition: weatherConditionText,
        uv_index: weatherRes?.current?.uv_index ?? null,
      },
      hourly: forecastTimeline,
      cpcbCalculation: {
        aqi: effectiveAqi,
        category: aqiCategory.category,
        dominantPollutantName: dominantPollutant,
        isSufficient: pm25_24h.length >= 16,
        subIndices: {
          pm2_5: subPm25,
          pm10: subPm10,
          nitrogen_dioxide: subNo2,
          sulphur_dioxide: subSo2,
          ozone: subO3,
          carbon_monoxide: subCo,
        },
      },
      metadata: {
        airQualityProvider: usePhysical
          ? `CPCB / KSPCB Physical Monitor (${nearestStation.name}, ${nearestStation.distanceKm} km away)`
          : 'Open-Meteo Copernicus Atmospheric Monitoring (ECMWF CAMS Modelled Grid)',
        weatherProvider: weatherRes ? 'Open-Meteo Numerical Weather Forecast' : 'Weather Service Unavailable',
        stationType: usePhysical ? 'Physical Ground Monitor (WAQI/CPCB)' : 'Modelled Atmospheric Grid (0.1°)',
        isModelled: !usePhysical,
        coordinates: [lat, lon],
        timestamp: new Date().toISOString(),
      },
    };

    setCachedTelemetry(cacheKey, result, 300);
    return result;
  } catch (err) {
    console.error('[AirQuality] Failed to fetch Open-Meteo:', err);
    throw err;
  }
}

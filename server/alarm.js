import { fetchLiveAirQuality, BENGALURU_COORDS } from './airQuality.js';
import { getStoredAlarmConfig } from './db.js';

/**
 * Finds the hourly forecast step matching target date (YYYY-MM-DD) & time (HH:MM)
 */
function findForecastStepForDateTime(hourly, dateStr, timeStr) {
  if (!hourly || hourly.length === 0) return null;
  const [hhRaw, mmRaw] = (timeStr || '08:00').split(':');
  const hh = parseInt(hhRaw, 10);
  const mm = parseInt(mmRaw, 10) || 0;
  const targetHour = isNaN(hh) ? 8 : Math.min(23, Math.max(0, mm >= 30 ? hh + 1 : hh));

  if (dateStr) {
    const targetMs = new Date(`${dateStr}T${String(targetHour).padStart(2, '0')}:00:00+05:30`).getTime();
    if (!isNaN(targetMs)) {
      let best = null;
      let smallestDiffMin = Infinity;
      for (const h of hourly) {
        const stepMs = new Date(h.time).getTime();
        if (isNaN(stepMs)) continue;
        const diffMin = Math.abs(stepMs - targetMs) / 60000;
        if (diffMin < smallestDiffMin) {
          smallestDiffMin = diffMin;
          best = h;
        }
      }
      if (best && smallestDiffMin <= 120) {
        return best;
      }
    }
  }

  const matched = hourly.find((h) => {
    const dt = new Date(h.time);
    return dt.getHours() === targetHour;
  });

  return matched || hourly[0];
}

/**
 * Evaluates real weather & air forecast for a specific location, date, time, and activity,
 * returning condition-backed preparation suggestions without fabricating data.
 */
export async function evaluateAlarmBriefing(params = {}) {
  const stored = getStoredAlarmConfig();
  const config = {
    enabled: true,
    briefingTime: '07:30',
    departureTime: '08:30',
    activityType: 'commute',
    locationName: 'Bengaluru Central',
    coordinates: [BENGALURU_COORDS.latitude, BENGALURU_COORDS.longitude],
    ...stored,
    ...params,
  };

  const lat = config.coordinates?.[0] ?? BENGALURU_COORDS.latitude;
  const lon = config.coordinates?.[1] ?? BENGALURU_COORDS.longitude;
  const targetDate = config.date || '';
  const targetTime = config.time || config.departureTime || '08:30';
  const rawActivity = (config.activityType || 'commute').trim();
  const activity = rawActivity.toLowerCase();

  const telemetry = await fetchLiveAirQuality(lat, lon);
  const hourly = telemetry.hourly || [];
  const current = telemetry.current || {};
  const step = findForecastStepForDateTime(hourly, targetDate, targetTime) || {};

  const depAqi = step.hourly_cpcb_subindex_proxy ?? step.us_aqi ?? telemetry.aqi ?? null;
  const depPm25 = step.pm2_5 ?? current.pm2_5 ?? null;
  const depPm10 = step.pm10 ?? current.pm10 ?? null;
  const depO3 = step.o3 ?? current.ozone ?? null;
  const depNo2 = step.no2 ?? current.nitrogen_dioxide ?? null;
  const depTemp = step.temperature ?? current.temperature ?? null;
  const depPrecipProb = step.precipitation_probability ?? 0;
  const depPrecip = step.precipitation ?? current.precipitation ?? 0;
  const depUv = step.uv_index ?? current.uv_index ?? 0;
  const depWind = current.wind_speed_10m ?? null;
  const depWeather = step.weather_text || current.weather_condition || 'Available Telemetry';

  const checklist = [];
  const adviceList = [];

  const isCardio =
    activity.includes('jog') ||
    activity.includes('run') ||
    activity.includes('sprint') ||
    activity.includes('fitness');
  const isCycling = activity.includes('cycl') || activity.includes('bike');
  const isWalking = activity.includes('walk');
  const isCommuting = activity.includes('commut') || activity.includes('college') || activity.includes('office');
  const isErrands = activity.includes('shop') || activity.includes('errand') || activity.includes('travel');

  // 1. Rain / Umbrella Check (Strictly data-backed)
  if (depPrecip > 0.1 || depPrecipProb >= 30) {
    checklist.push({
      id: 'chk-umbrella',
      item: 'Carry an umbrella or light waterproof jacket',
      reason: `${depPrecipProb}% chance of rain (${depWeather}) expected around ${targetTime} at ${config.locationName}.`,
      category: 'weather',
      checked: false,
    });
    adviceList.push({
      id: 'rain-umbrella',
      title: 'Pack Rain Protection',
      recommendation: `Carry an umbrella or rain shell (${depPrecipProb}% chance of rain).`,
      reason: `Forecast shows ${depWeather} around ${targetTime}.`,
      iconName: 'CloudRain',
      badge: 'Rain Forecast',
      severity: 'caution',
    });
  }

  // 2. Elevated Air Pollution / Mask Check
  if (
    (depAqi != null && depAqi > 100) ||
    (depPm25 != null && depPm25 > 45) ||
    (depPm10 != null && depPm10 > 100) ||
    (depNo2 != null && depNo2 > 80)
  ) {
    const isHigh = (depAqi ?? 0) > 150 || (depPm25 ?? 0) > 65;
    checklist.push({
      id: 'chk-mask',
      item: isHigh ? 'Wear a well-fitting N95/FFP2 particulate mask' : 'Carry a particulate mask for busy road stretches',
      reason: `Forecasted AQI is ~${depAqi ?? 'N/A'} (PM2.5 ${depPm25 ?? 'N/A'} µg/m³, PM10 ${depPm10 ?? 'N/A'} µg/m³) at ${config.locationName}.`,
      category: 'air',
      checked: false,
    });
    if (isHigh && isCardio) {
      checklist.push({
        id: 'chk-reduce-exertion',
        item: 'Lower outdoor intensity or move workout indoors',
        reason: `Elevated pollution (~AQI ${depAqi}) increases breathing burden during ${rawActivity}.`,
        category: 'air',
        checked: false,
      });
    }
    adviceList.push({
      id: 'n95-mask',
      title: isHigh ? 'Elevated Air Pollution — Mask & Pacing Advised' : 'Carry Mask for Transit Corridors',
      recommendation: isCardio
        ? 'Consider shortening intense outdoor effort or moving indoors if breathing feels strained.'
        : 'Pack a particulate mask, especially near main roads and junctions.',
      reason: `Estimated AQI reaches ~${depAqi ?? 'N/A'} around ${targetTime}.`,
      iconName: 'ShieldAlert',
      badge: 'Air Precaution',
      severity: isHigh ? 'warning' : 'caution',
    });
  }

  // 3. Elevated Ozone Check for Afternoon Exercise
  if (depO3 != null && depO3 > 100 && (isCardio || isCycling)) {
    checklist.push({
      id: 'chk-ozone-pace',
      item: 'Take water breaks & stay off unshaded asphalt',
      reason: `Ozone (O₃) levels measure ~${Math.round(depO3)} µg/m³ around ${targetTime}.`,
      category: 'air',
      checked: false,
    });
  }

  // 4. Coarse Dust / Eyewear Check
  if (depPm10 != null && depPm10 > 105) {
    checklist.push({
      id: 'chk-eyewear',
      item: 'Wear protective sunglasses / clear cycling glasses',
      reason: `Road dust (PM10) measures ~${Math.round(depPm10)} µg/m³ near ${config.locationName}.`,
      category: 'air',
      checked: false,
    });
  }

  // 5. Hydration & Temperature Check
  if ((depTemp != null && depTemp >= 27) || isCardio || isCycling) {
    checklist.push({
      id: 'chk-water',
      item: 'Carry a refillable water bottle',
      reason:
        depTemp != null && depTemp >= 27
          ? `Warm conditions (~${Math.round(depTemp)}°C) expected around ${targetTime}.`
          : `Essential hydration for your ${rawActivity}.`,
      category: 'weather',
      checked: false,
    });
  }

  if (depTemp != null && depTemp <= 19) {
    checklist.push({
      id: 'chk-jacket',
      item: 'Wear a breathable light jacket or windbreaker',
      reason: `Cooler conditions (~${Math.round(depTemp)}°C) forecast at ${targetTime}.`,
      category: 'weather',
      checked: false,
    });
  }

  // 6. UV / Sun Check
  if (depUv != null && depUv >= 5) {
    checklist.push({
      id: 'chk-uv',
      item: 'Apply sunscreen or wear a sun cap / sunglasses',
      reason: `Forecast UV index reaches ${Math.round(depUv)} around ${targetTime}.`,
      category: 'weather',
      checked: false,
    });
  }

  // 7. Activity-Specific Essentials
  if (isCardio) {
    checklist.push({
      id: 'chk-shoes',
      item: 'Lace up supportive running shoes & sweat towel',
      reason: `Tailored gear for ${rawActivity} at ${config.locationName}.`,
      category: 'activity',
      checked: false,
    });
  } else if (isCycling) {
    checklist.push({
      id: 'chk-helmet',
      item: 'Helmet, front/rear lights & cleaner side-road route check',
      reason: `Safety and lower-exhaust visibility prep for cycling to ${config.locationName}.`,
      category: 'activity',
      checked: false,
    });
  } else if (isWalking) {
    checklist.push({
      id: 'chk-walk-shoes',
      item: 'Comfortable walking footwear',
      reason: `Prepared for walking around ${config.locationName}.`,
      category: 'activity',
      checked: false,
    });
  } else if (isCommuting) {
    checklist.push({
      id: 'chk-commute-kit',
      item: 'ID / transit pass, charged phone & clean-air corridor check',
      reason: `Smooth daily commute essentials for ${config.locationName}.`,
      category: 'activity',
      checked: false,
    });
  } else if (isErrands) {
    checklist.push({
      id: 'chk-errands-bag',
      item: 'Reusable carry bag & essentials list',
      reason: `Handy preparation for visiting ${config.locationName}.`,
      category: 'activity',
      checked: false,
    });
  } else {
    checklist.push({
      id: 'chk-general',
      item: 'Comfortable weather-appropriate layers',
      reason: `Prepared for ${rawActivity} at ${config.locationName}.`,
      category: 'activity',
      checked: false,
    });
  }

  // 8. Reassurance if no warnings triggered
  if (adviceList.length === 0) {
    adviceList.push({
      id: 'fresh-air-reassurance',
      title: 'Favorable Outdoor Conditions',
      recommendation: `Conditions around ${config.locationName} look comfortable at ${targetTime} (AQI ~${depAqi ?? 'N/A'}${depTemp != null ? `, ${Math.round(depTemp)}°C` : ''}).`,
      reason: `${depWeather}${depWind != null ? `, wind ${Math.round(depWind)} km/h` : ''} with manageable pollutant readings.`,
      iconName: 'Smile',
      badge: 'Good Conditions',
      severity: 'positive',
    });
  }

  return {
    config,
    locationName: config.locationName,
    targetDate,
    targetTime,
    activity: rawActivity,
    currentAqi: depAqi,
    departureWeather: {
      temperature: depTemp,
      precipitationProb: depPrecipProb,
      precipitation: depPrecip,
      uvIndex: depUv,
      windSpeed: depWind,
      weatherText: depWeather,
      pm25: depPm25,
      pm10: depPm10,
      o3: depO3,
      no2: depNo2,
    },
    dataSource: telemetry.metadata?.airQualityProvider || 'Open-Meteo CAMS & Weather',
    isModelled: telemetry.metadata?.isModelled ?? true,
    checklist,
    adviceList,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Examines the real Open-Meteo air & weather forecast (for chosen date & coordinates)
 * to recommend the cleanest, most comfortable window considering AQI, pollutants, rain, temp & UV.
 */
export async function suggestBestActivityTime({
  coordinates,
  locationName = 'Selected Location',
  activityType = 'jogging',
  date = '',
}) {
  const lat = coordinates?.[0] ?? BENGALURU_COORDS.latitude;
  const lon = coordinates?.[1] ?? BENGALURU_COORDS.longitude;

  const telemetry = await fetchLiveAirQuality(lat, lon);
  const hourly = telemetry.hourly || [];

  if (hourly.length === 0) {
    return {
      forecastAvailable: false,
      locationName,
      activityType,
      reason: 'Forecast timeline is currently unavailable for this location. No best-time calculation can be verified.',
      comparisonSlots: [],
    };
  }

  // Filter hourly points matching requested date when provided (and avoid past hours on Today)
  let candidateHours = hourly;
  const nowIstIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const nowMs = Date.now();
  if (date) {
    const datePrefix = date.slice(0, 10);
    const onDate = hourly.filter((h) => String(h.time || '').startsWith(datePrefix));
    if (onDate.length >= 2) {
      if (datePrefix === nowIstIso) {
        const upcomingToday = onDate.filter((h) => new Date(h.time).getTime() >= nowMs - 45 * 60000);
        candidateHours = upcomingToday.length >= 2 ? upcomingToday : onDate;
      } else {
        candidateHours = onDate;
      }
    }
  } else {
    const upcoming = hourly.filter((h) => new Date(h.time).getTime() >= nowMs - 45 * 60000);
    if (upcoming.length >= 4) candidateHours = upcoming;
  }

  const isCardio = /jog|run|cycl|sprint|fitness/i.test(activityType || '');

  const scoredSlots = candidateHours.map((h) => {
    const dt = new Date(h.time);
    const hour = dt.getHours();
    const aqi = h.hourly_cpcb_subindex_proxy ?? h.us_aqi ?? null;
    const temp = h.temperature ?? null;
    const rainProb = h.precipitation_probability ?? 0;
    const uv = h.uv_index ?? null;

    let penalty = aqi ?? 120;
    if (rainProb >= 35) penalty += 55 + rainProb * 0.5;
    if (temp != null && temp > 30) penalty += (temp - 30) * (isCardio ? 10 : 7);
    if (uv != null && uv >= 7) penalty += (uv - 6) * 10;
    if (isCardio && (h.o3 ?? 0) > 100) penalty += 30;
    if (hour < 5 || hour > 21) penalty += 150;

    let suitability = 'Generally suitable';
    if (aqi == null) {
      suitability = 'Forecast unavailable';
    } else if (rainProb >= 55 || aqi > 150 || (temp != null && temp >= 34)) {
      suitability = 'More precautions';
    } else if (aqi <= 65 && rainProb < 25 && (temp == null || temp <= 29)) {
      suitability = 'Better conditions';
    } else if (aqi > 100 || rainProb >= 35 || (uv != null && uv >= 7)) {
      suitability = 'Take precautions';
    }

    const notes = [];
    if (aqi != null) notes.push(`AQI ~${Math.round(aqi)}`);
    if (temp != null) notes.push(`${Math.round(temp)}°C`);
    if (rainProb >= 30) notes.push(`${rainProb}% rain chance`);
    else notes.push('low rain risk');
    if (uv != null && uv >= 6) notes.push(`high UV (${Math.round(uv)})`);

    const hh = String(hour).padStart(2, '0');
    return {
      timeValue: `${hh}:00`,
      hour,
      hourLabel: h.hourLabel,
      aqi: aqi != null ? Math.round(aqi) : null,
      pm25: h.pm2_5 ?? null,
      o3: h.o3 ?? null,
      temperature: temp != null ? Math.round(temp) : null,
      precipProb: rainProb,
      uvIndex: uv != null ? Math.round(uv) : null,
      weatherText: h.weather_text || 'Available Forecast',
      dominantPollutant: h.dominant_pollutant || 'PM2.5',
      suitability,
      note: notes.join(' • '),
      penalty,
    };
  });

  const daytimeSorted = [...scoredSlots].sort((a, b) => a.penalty - b.penalty);
  const best = daytimeSorted[0];
  const runnerUp = daytimeSorted[1] || daytimeSorted[0];

  // Build up to 4 representative distinct hours (best + morning/afternoon/evening or evenly spaced remaining slots)
  const desiredBuckets = [6, 8, 14, 18, 20];
  const comparisonMap = new Map();
  if (best) comparisonMap.set(best.timeValue, { ...best, suitability: 'Better conditions (Best)' });
  for (const targetH of desiredBuckets) {
    const slot = scoredSlots.find((s) => s.hour === targetH);
    if (slot && !comparisonMap.has(slot.timeValue)) {
      comparisonMap.set(slot.timeValue, slot);
    }
  }
  if (comparisonMap.size < 4 && scoredSlots.length > 0) {
    const step = Math.max(1, Math.floor(scoredSlots.length / 4));
    for (let i = 0; i < scoredSlots.length && comparisonMap.size < 4; i += step) {
      const slot = scoredSlots[i];
      if (!comparisonMap.has(slot.timeValue)) {
        comparisonMap.set(slot.timeValue, slot);
      }
    }
  }
  const comparisonSlots = Array.from(comparisonMap.values())
    .slice(0, 4)
    .sort((a, b) => a.hour - b.hour);

  const reasonParts = [];
  reasonParts.push(
    `Lowest projected AQI around ${best.hourLabel} (~${best.aqi ?? 'N/A'}, primary: ${best.dominantPollutant})`
  );
  if (best.temperature != null) reasonParts.push(`${best.temperature}°C`);
  if (best.precipProb <= 20) {
    reasonParts.push('low rain chance');
  } else {
    reasonParts.push(`${best.precipProb}% rain chance`);
  }
  if (best.uvIndex != null && best.uvIndex <= 5) {
    reasonParts.push(`gentle UV (${best.uvIndex})`);
  }

  return {
    forecastAvailable: true,
    locationName,
    activityType,
    recommendedTime: best.timeValue,
    recommendedLabel: best.hourLabel,
    estimatedAqi: best.aqi,
    temperature: best.temperature,
    precipProb: best.precipProb,
    uvIndex: best.uvIndex,
    weatherText: best.weatherText,
    dominantPollutant: best.dominantPollutant,
    reason: `${reasonParts.join(' • ')} — best window for ${activityType}.`,
    comparisonSlots,
    alternativeSlot: {
      timeValue: runnerUp.timeValue,
      hourLabel: runnerUp.hourLabel,
      aqi: runnerUp.aqi,
    },
    dataSource: telemetry.metadata?.airQualityProvider,
  };
}

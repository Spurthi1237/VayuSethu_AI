import { fetchLiveStations, fetchLiveAirQuality, haversineKm, BENGALURU_COORDS } from './airQuality.js';

/**
 * Specific Place Search & Geocoding
 * Supports: "D-Mart near me", specific branches, hospitals, colleges, restaurants, bus stops, landmarks.
 * Uses Google Places API if GOOGLE_MAPS_API_KEY is configured, otherwise Nominatim OSM + Photon POI Search.
 */
export async function geocodeLocation(rawQuery, userLat = BENGALURU_COORDS.latitude, userLon = BENGALURU_COORDS.longitude) {
  if (!rawQuery || typeof rawQuery !== 'string' || rawQuery.trim().length < 2) {
    return [];
  }

  let query = rawQuery.trim();
  const isNearMe = /\bnear me\b/i.test(query);
  if (isNearMe) {
    query = query.replace(/\bnear me\b/gi, '').trim();
  }

  const lat = Number.isFinite(userLat) ? userLat : BENGALURU_COORDS.latitude;
  const lon = Number.isFinite(userLon) ? userLon : BENGALURU_COORDS.longitude;

  // 1. Optional Google Places API (Text Search) if key is securely set on backend
  const googleKey = process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY;
  if (googleKey) {
    try {
      const searchText = isNearMe ? query : `${query}`;
      const gUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchText)}&location=${lat},${lon}&radius=15000&key=${googleKey}`;
      const res = await fetch(gUrl);
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'OK' && Array.isArray(json.results) && json.results.length > 0) {
          return json.results.slice(0, 7).map((place) => ({
            placeId: place.place_id,
            name: place.name,
            fullName: place.formatted_address,
            coordinates: [place.geometry.location.lat, place.geometry.location.lng],
            distanceKm: Math.round(haversineKm([lat, lon], [place.geometry.location.lat, place.geometry.location.lng]) * 10) / 10,
            provider: 'Google Places',
          }));
        }
      }
    } catch (err) {
      console.warn('[Geocode] Google Places failed, falling back to OSM:', err.message);
    }
  }

  // 2. OpenStreetMap Photon API (excellent for POI/branch search like "D-Mart", hospitals, cafes) + Nominatim
  const results = [];
  const seenCoords = new Set();

  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=${lat}&lon=${lon}&limit=6&lang=en`;
    const pController = new AbortController();
    const pTimeout = setTimeout(() => pController.abort(), 5000);
    const pRes = await fetch(photonUrl, {
      signal: pController.signal,
      headers: { 'User-Agent': 'VayuSethu-EcoTech/2.0' },
    });
    clearTimeout(pTimeout);

    if (pRes.ok) {
      const pData = await pRes.json();
      if (Array.isArray(pData.features)) {
        for (const f of pData.features) {
          const [fLon, fLat] = f.geometry?.coordinates || [];
          if (fLat == null || fLon == null) continue;
          const props = f.properties || {};
          const name = props.name || props.street || props.district || query;
          const addressParts = [props.street, props.district || props.suburb, props.city || props.county, props.state].filter(Boolean);
          const fullName = addressParts.join(', ') || name;
          const dist = Math.round(haversineKm([lat, lon], [fLat, fLon]) * 10) / 10;

          // Keep reasonably relevant results (within ~120km if near me, or India-wide if explicit place)
          if (isNearMe && dist > 60) continue;

          const coordKey = `${fLat.toFixed(4)},${fLon.toFixed(4)}`;
          if (!seenCoords.has(coordKey)) {
            seenCoords.add(coordKey);
            results.push({
              placeId: `osm-photon-${props.osm_id || coordKey}`,
              name,
              fullName,
              coordinates: [fLat, fLon],
              distanceKm: dist,
              type: props.osm_value || props.type || 'place',
              provider: 'OpenStreetMap (Photon)',
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn('[Geocode] Photon query failed:', err.message);
  }

  // 3. Nominatim OSM (great for streets, landmarks, areas, and exact branches)
  try {
    const viewbox = `${lon - 0.35},${lat + 0.35},${lon + 0.35},${lat - 0.35}`;
    const nomQuery = isNearMe ? query : (query.toLowerCase().includes('india') ? query : `${query}, Bengaluru`);
    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(nomQuery)}&format=json&addressdetails=1&limit=5&viewbox=${viewbox}&bounded=${isNearMe ? 1 : 0}&countrycodes=in`;

    const nController = new AbortController();
    const nTimeout = setTimeout(() => nController.abort(), 5000);
    const nRes = await fetch(nomUrl, {
      signal: nController.signal,
      headers: { 'User-Agent': 'VayuSethu-EcoTech-Transit/2.0 (contact: transit@vayusethu.org)' },
    });
    clearTimeout(nTimeout);

    if (nRes.ok) {
      const nData = await nRes.json();
      if (Array.isArray(nData)) {
        for (const item of nData) {
          const iLat = parseFloat(item.lat);
          const iLon = parseFloat(item.lon);
          const coordKey = `${iLat.toFixed(4)},${iLon.toFixed(4)}`;
          if (!seenCoords.has(coordKey)) {
            seenCoords.add(coordKey);
            results.push({
              placeId: `osm-nom-${item.place_id}`,
              name: item.display_name.split(',')[0],
              fullName: item.display_name,
              coordinates: [iLat, iLon],
              distanceKm: Math.round(haversineKm([lat, lon], [iLat, iLon]) * 10) / 10,
              type: item.type,
              provider: 'OpenStreetMap (Nominatim)',
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn('[Geocode] Nominatim query failed:', err.message);
  }

  // Sort by proximity if "near me" was asked
  if (isNearMe) {
    results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }

  return results.slice(0, 8);
}

/**
 * Fetch real road route geometry from OSRM
 */
async function fetchOsrmRoutes(origin, destination, waypoints = []) {
  const coordsList = [
    `${origin[1]},${origin[0]}`,
    ...waypoints.map((wp) => `${wp[1]},${wp[0]}`),
    `${destination[1]},${destination[0]}`,
  ].join(';');

  const alternativesParam = waypoints.length === 0 ? 'true' : 'false';
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsList}?overview=full&geometries=geojson&alternatives=${alternativesParam}&steps=true`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 11000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) {
        throw new Error(`OSRM responded with HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.code !== 'Ok' || !Array.isArray(data.routes) || data.routes.length === 0) {
        throw new Error('OSRM returned no valid route');
      }
      return data.routes;
    } catch (err) {
      clearTimeout(timeout);
      if (attempt === 1) {
        console.warn('[OSRM] Route request failed:', err.message);
        return null;
      }
    }
  }
  return null;
}

/**
 * Estimate AQI & PM2.5 along a real polyline using live WAQI ground stations and Open-Meteo baseline
 */
function estimateRoutePollution(coordinates, stations, baselineAqi, baselinePm25) {
  if (!coordinates || coordinates.length === 0) {
    return {
      estimatedAqi: baselineAqi ?? null,
      estimatedPm25: baselinePm25 ?? null,
      maxSegmentAqi: baselineAqi ?? null,
      hasSevereExposure: false,
      severeReason: null,
    };
  }

  const sampleStep = Math.max(1, Math.floor(coordinates.length / 15));
  const segmentSamples = [];
  const nearElevatedStations = new Set();

  for (let i = 0; i < coordinates.length; i += sampleStep) {
    const pt = coordinates[i];
    if (stations && stations.length > 0) {
      let weightedSum = 0;
      let weightSum = 0;
      for (const st of stations) {
        const d = haversineKm(pt, st.coordinates);
        const w = 1 / Math.pow(Math.max(d, 0.35), 2);
        weightedSum += st.aqi * w;
        weightSum += w;
        if (d < 1.5 && st.aqi > 150) {
          nearElevatedStations.add(`${st.name} (AQI ${st.aqi})`);
        }
      }
      segmentSamples.push(weightSum > 0 ? weightedSum / weightSum : baselineAqi);
    } else if (baselineAqi != null) {
      segmentSamples.push(baselineAqi);
    }
  }

  const validSamples = segmentSamples.filter((v) => v != null && !isNaN(v));
  if (validSamples.length === 0) {
    return {
      estimatedAqi: null,
      estimatedPm25: null,
      maxSegmentAqi: null,
      hasSevereExposure: false,
      severeReason: null,
    };
  }

  const avgAqi = Math.round(validSamples.reduce((a, b) => a + b, 0) / validSamples.length);
  const maxAqi = Math.round(Math.max(...validSamples));
  const estPm25 = baselinePm25 != null ? Math.round((avgAqi / Math.max(baselineAqi || avgAqi, 1)) * baselinePm25) : Math.round(avgAqi * 0.68);
  const hasSevere = avgAqi > 150 || maxAqi > 175 || nearElevatedStations.size > 0;

  return {
    estimatedAqi: avgAqi,
    estimatedPm25: estPm25,
    maxSegmentAqi: maxAqi,
    hasSevereExposure: hasSevere,
    severeReason:
      nearElevatedStations.size > 0
        ? `Passes near high-pollution corridor (${Array.from(nearElevatedStations).slice(0, 2).join(', ')})`
        : hasSevere
          ? `Estimated corridor pollution reaches ${maxAqi} AQI.`
          : null,
  };
}

function getCategoryLabel(aqi) {
  if (aqi == null) return 'Unavailable';
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Satisfactory';
  if (aqi <= 200) return 'Moderate';
  if (aqi <= 300) return 'Poor';
  return 'Severe';
}

/**
 * Plan real route alternatives between origin and destination using OSRM, real weather & air quality.
 * Does NOT fabricate route geometries or fake weather/AQI.
 */
export async function planRouteAlternatives(origin, destination, mode = 'cycling', preference = 'clean') {
  const origCoords = origin.coordinates;
  const destCoords = destination.coordinates;

  if (
    !Array.isArray(origCoords) || origCoords.length !== 2 ||
    !Array.isArray(destCoords) || destCoords.length !== 2 ||
    isNaN(origCoords[0]) || isNaN(origCoords[1]) ||
    isNaN(destCoords[0]) || isNaN(destCoords[1])
  ) {
    throw new Error('Invalid origin or destination coordinates provided.');
  }

  if (haversineKm(origCoords, destCoords) < 0.05) {
    throw new Error('Origin and destination are the same location. Please choose a different destination.');
  }

  // Fetch real stations, origin weather/AQI, destination weather/AQI in parallel
  const [stations, originTelemetry, destTelemetry, directOsrmRoutes] = await Promise.all([
    fetchLiveStations(
      (origCoords[0] + destCoords[0]) / 2,
      (origCoords[1] + destCoords[1]) / 2
    ),
    fetchLiveAirQuality(origCoords[0], origCoords[1]).catch(() => null),
    fetchLiveAirQuality(destCoords[0], destCoords[1]).catch(() => null),
    fetchOsrmRoutes(origCoords, destCoords),
  ]);

  if (!directOsrmRoutes || directOsrmRoutes.length === 0) {
    throw new Error('Routing service could not find a drivable/navigable road path between these locations.');
  }

  // If OSRM only returned 1 alternative, request 2 distinct real road alternatives via intermediate corridor waypoints
  let routeCandidates = [...directOsrmRoutes];
  if (routeCandidates.length < 3) {
    const midLat = (origCoords[0] + destCoords[0]) / 2;
    const midLon = (origCoords[1] + destCoords[1]) / 2;
    const dLat = destCoords[0] - origCoords[0];
    const dLon = destCoords[1] - origCoords[1];

    // Lateral offset (~12-18% perpendicular) to discover genuinely distinct parallel road corridors on OSRM
    const wpA = [midLat - dLon * 0.16, midLon + dLat * 0.16];
    const wpB = [midLat + dLon * 0.14, midLon - dLat * 0.14];

    const [altA, altB] = await Promise.all([
      fetchOsrmRoutes(origCoords, destCoords, [wpA]),
      fetchOsrmRoutes(origCoords, destCoords, [wpB]),
    ]);

    if (altA && altA[0]) routeCandidates.push(altA[0]);
    if (altB && altB[0]) routeCandidates.push(altB[0]);
  }

  // Realistic travel speeds and physiological respiratory rates
  const modeSpeedKmh = mode === 'walking' ? 4.8 : mode === 'cycling' ? 15.0 : null;
  const minuteBreathingM3 = mode === 'walking' ? 0.012 : mode === 'cycling' ? 0.025 : 0.008;

  const baselineAqi = originTelemetry?.aqi ?? destTelemetry?.aqi ?? null;
  const baselinePm25 = originTelemetry?.current?.pm2_5 ?? destTelemetry?.current?.pm2_5 ?? null;

  // Weather assessment at destination/origin from actual Open-Meteo telemetry
  const weatherDesc = destTelemetry?.current?.weather_condition || originTelemetry?.current?.weather_condition || 'Live Telemetry';
  const tempC = destTelemetry?.current?.temperature ?? originTelemetry?.current?.temperature;
  const weatherSummary = tempC != null ? `${weatherDesc} • ${Math.round(tempC)}°C` : weatherDesc;

  // Score every real candidate route
  const evaluated = routeCandidates.map((r, idx) => {
    const coords = r.geometry.coordinates.map((c) => [c[1], c[0]]);
    const distanceKm = Math.round((r.distance / 1000) * 10) / 10;
    // Use OSRM actual driving duration for driving; calculate realistic distance/speed duration for walking/cycling
    const durationMinutes =
      mode === 'driving'
        ? Math.max(Math.round(r.duration / 60), 2)
        : Math.max(Math.round((distanceKm / modeSpeedKmh) * 60), 3);

    const exposure = estimateRoutePollution(coords, stations, baselineAqi, baselinePm25);
    const doseUg =
      exposure.estimatedPm25 != null
        ? Math.round(durationMinutes * minuteBreathingM3 * exposure.estimatedPm25)
        : null;

    return {
      rawIndex: idx,
      distanceKm,
      durationMinutes,
      estimatedAqi: exposure.estimatedAqi,
      aqiCategory: getCategoryLabel(exposure.estimatedAqi),
      inhaledDoseUg: doseUg,
      coordinates: coords,
      hasSevereExposure: exposure.hasSevereExposure,
      severeWarning: exposure.severeReason,
      maxSegmentAqi: exposure.maxSegmentAqi,
    };
  });

  // Rank candidates for Fastest, Cleaner, and Balanced
  const sortedByTime = [...evaluated].sort((a, b) => a.durationMinutes - b.durationMinutes);
  const fastest = sortedByTime[0];

  const sortedByExposure = [...evaluated].sort((a, b) => {
    const doseA = a.inhaledDoseUg ?? (a.estimatedAqi ?? 100) * a.durationMinutes;
    const doseB = b.inhaledDoseUg ?? (b.estimatedAqi ?? 100) * b.durationMinutes;
    return doseA - doseB;
  });
  const cleanest = sortedByExposure[0];

  // Pick a balanced option distinct if possible, else middle candidate
  const balancedCandidate =
    evaluated.find((c) => c.rawIndex !== fastest.rawIndex && c.rawIndex !== cleanest.rawIndex) ||
    evaluated[Math.min(1, evaluated.length - 1)];

  const maxDose = Math.max(...evaluated.map((e) => e.inhaledDoseUg ?? 0), 1);

  const buildTierObj = (tierId, title, tagline, cand, why, tradeOff) => {
    const savingsPercent =
      cand.inhaledDoseUg != null && maxDose > 0
        ? Math.max(0, Math.round(((maxDose - cand.inhaledDoseUg) / maxDose) * 100))
        : 0;

    return {
      id: tierId,
      title,
      tagline,
      distanceKm: cand.distanceKm,
      durationMinutes: cand.durationMinutes,
      estimatedAqi: cand.estimatedAqi,
      aqiCategory: cand.aqiCategory,
      inhaledDoseUg: cand.inhaledDoseUg,
      savingsPercent,
      coordinates: cand.coordinates,
      whyRecommended: why,
      tradeOff,
      severeWarning: cand.severeWarning,
      weatherCondition: weatherSummary,
      isEstimated: true,
      dataSourceNote: 'Route geometry from OpenStreetMap (OSRM). Corridor AQI estimated from nearby monitoring stations & atmospheric grid.',
    };
  };

  const routes = [
    buildTierObj(
      'clean',
      'Recommended Cleaner Route',
      'Lowest estimated exposure',
      cleanest,
      cleanest.estimatedAqi != null
        ? `Lowest estimated corridor exposure (~${cleanest.estimatedAqi} estimated AQI) across the evaluated road alternatives.`
        : 'Selected as the calmest available road alternative.',
      cleanest.durationMinutes > fastest.durationMinutes
        ? `Adds ~${cleanest.durationMinutes - fastest.durationMinutes} min(s) compared to the fastest route.`
        : 'Matches the fastest transit duration while keeping exposure lower.'
    ),
    buildTierObj(
      'balanced',
      'Balanced Route',
      'Balanced time & air exposure',
      balancedCandidate,
      'Balances directness and corridor air quality between the cleanest and fastest options.',
      `Distance ${balancedCandidate.distanceKm} km (~${balancedCandidate.durationMinutes} mins).`
    ),
    buildTierObj(
      'fast',
      'Fastest Route',
      'Shortest travel time',
      fastest,
      `Fastest estimated arrival (${fastest.durationMinutes} mins, ${fastest.distanceKm} km).`,
      fastest.hasSevereExposure
        ? 'Passes near higher-pollution road segments or busy junctions.'
        : 'Direct arterial road path.'
    ),
  ];

  // Prioritize order slightly or let frontend highlight user's preference
  // Build proactive Route Precaution Alert (Section 7) comparing Origin vs Destination real weather/AQI
  let routeAlert = null;
  const origAqi = originTelemetry?.aqi;
  const destAqi = destTelemetry?.aqi;
  const destRainProb = destTelemetry?.hourly?.[0]?.precipitation_probability ?? 0;
  const destPrecip = destTelemetry?.current?.precipitation ?? 0;

  if (destPrecip > 0.2 || destRainProb >= 40) {
    routeAlert = {
      type: 'weather',
      severity: 'caution',
      message: `Rain is expected near ${destination.name} around your arrival window (${destRainProb}% chance). Carry an umbrella or rain shell.`,
    };
  } else if (origAqi != null && destAqi != null && destAqi - origAqi >= 25) {
    routeAlert = {
      type: 'pollution',
      severity: destAqi > 130 ? 'warning' : 'caution',
      message: `The air quality near ${destination.name} (AQI ~${destAqi}) is noticeably worse than at ${origin.name} (AQI ~${origAqi}). Consider wearing a mask and avoiding unnecessary stops.`,
    };
  } else if (fastest.hasSevereExposure) {
    routeAlert = {
      type: 'pollution',
      severity: 'warning',
      message: `Heavy pollution zones detected along the fastest corridor (${fastest.severeWarning}). Choosing the Cleaner Route reduces your exposure.`,
    };
  } else if (destAqi != null && destAqi > 130) {
    routeAlert = {
      type: 'pollution',
      severity: 'warning',
      message: `Particulate levels are elevated along this trip (AQI ~${destAqi}). A well-fitting mask is recommended if walking or cycling.`,
    };
  }

  return {
    origin,
    destination,
    mode,
    preference,
    originConditions: {
      aqi: origAqi,
      weather: originTelemetry?.current?.weather_condition,
      temperature: originTelemetry?.current?.temperature,
    },
    destinationConditions: {
      aqi: destAqi,
      weather: destTelemetry?.current?.weather_condition,
      temperature: destTelemetry?.current?.temperature,
    },
    routeAlert,
    routes,
    timestamp: new Date().toISOString(),
  };
}

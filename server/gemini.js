import dotenv from 'dotenv';
dotenv.config();

const CANDIDATE_MODELS = [
  'gemini-2.5-flash',
  'gemini-1.5-flash',
  'gemini-flash-latest',
  'gemini-pro-latest',
];

/**
 * Securely retrieve Gemini API key strictly from backend environment variables.
 * Never exposed to frontend JavaScript bundles or logs.
 */
export function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY || '';
}

/**
 * Execute generateContent request against Google Gemini REST endpoint
 */
async function callGeminiApi(prompt, systemInstruction = '') {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in backend environment.');
  }

  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const contents = [];
      if (systemInstruction) {
        contents.push({
          role: 'user',
          parts: [{ text: `[System Instructions: ${systemInstruction}]\n\n${prompt}` }],
        });
      } else {
        contents.push({
          parts: [{ text: prompt }],
        });
      }

      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 900,
          },
        }),
      });
      clearTimeout(timeout);

      if (res.status === 429) {
        lastError = new Error('Gemini API rate limit temporarily reached. Please wait a moment and try again.');
        continue;
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || `HTTP ${res.status}`);
      }

      const data = await res.json();
      const generated = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (generated) return generated.trim();
    } catch (err) {
      clearTimeout(timeout);
      lastError = err;
    }
  }

  throw lastError || new Error('Unable to reach Gemini AI service right now.');
}

/**
 * Grounded contextual response when Gemini API key has not yet been provided
 */
function getGroundedUnconfiguredResponse(message, context = {}) {
  const q = message.toLowerCase();
  const aqi = context.aqi;
  const pm25 = context.pm25;
  const station = context.stationName || 'your area';
  const temp = context.temperature;
  const weather = context.weatherCondition || '';

  let reply = '';
  if (aqi == null) {
    reply = `Live telemetry for ${station} is currently refreshing or unavailable. Please check the atmospheric panel above once readings load.`;
  } else if (q.includes('umbrella') || q.includes('rain')) {
    reply = weather.toLowerCase().includes('rain')
      ? `Current weather near ${station} indicates **${weather}**. Carrying an umbrella is a sensible precaution today.`
      : `Current weather near ${station} is **${weather || 'clear/mild'}** (${temp != null ? Math.round(temp) + '°C' : ''}). No immediate rain is detected.`;
  } else if (q.includes('mask')) {
    reply = aqi > 120 || (pm25 && pm25 > 55)
      ? `Air quality around **${station}** is elevated (**AQI ${aqi}**, PM2.5 ${pm25 ?? 'N/A'} µg/m³). Consider wearing a well-fitting mask near busy roads.`
      : `Air quality around **${station}** is manageable (**AQI ${aqi}**). A mask isn't strictly necessary unless you are sensitive to traffic dust.`;
  } else if (q.includes('run') || q.includes('cycle') || q.includes('outside')) {
    reply = aqi <= 100
      ? `With an AQI of **${aqi}** around ${station}, outdoor walking, cycling, or jogging is generally comfortable right now.`
      : `With an AQI of **${aqi}** around ${station}, consider lighter activity or choosing a greener route away from dense traffic.`;
  } else {
    reply = `Live data for **${station}**: AQI **${aqi}** (${context.category || 'Measured'}), PM2.5 **${pm25 ?? 'N/A'} µg/m³**${temp != null ? `, Temperature **${Math.round(temp)}°C**` : ''}.`;
  }

  return `${reply}\n\n*(Gemini AI key not configured yet — add \`GEMINI_API_KEY\` in the backend \`.env\` file for full conversational Gemini responses.)*`;
}

/**
 * Main conversational Vayu AI handler
 */
export async function chatWithVayu(message, context = {}, history = []) {
  const apiKey = getGeminiApiKey();

  if (!apiKey) {
    return getGroundedUnconfiguredResponse(message, context);
  }

  const systemPrompt = `You are Vayu, a warm, calm, easy-to-understand environmental companion in the Vayu Sethu app.
Speak in plain, friendly English suitable for everyday people, cyclists, commuters, and elderly users. Avoid heavy medical jargon or alarmist tone.

STRICT DATA GROUNDING RULES:
- Use ONLY the real telemetry values below. NEVER fabricate AQI scores, weather forecasts, route distances, travel times, or station names.
- If a reading says "Unavailable", honestly say the reading is unavailable right now.

REAL ENVIRONMENTAL CONTEXT:
- Location: ${context.stationName || 'Bengaluru'}
- Air Quality Index (AQI): ${context.aqi ?? 'Unavailable'} (${context.category || 'Unknown'})
- Data Source: ${context.dataSource || 'CPCB / Open-Meteo CAMS'}
- Dominant Pollutant: ${context.dominantPollutant || 'Unavailable'}
- PM2.5: ${context.pm25 != null ? `${context.pm25} µg/m³` : 'Unavailable'} | PM10: ${context.pm10 != null ? `${context.pm10} µg/m³` : 'Unavailable'} | Ozone (O₃): ${context.o3 != null ? `${context.o3} µg/m³` : 'Unavailable'}
- Weather: ${context.weatherCondition || 'Unavailable'} | Temp: ${context.temperature != null ? `${context.temperature}°C` : 'Unavailable'} | Humidity: ${context.humidity != null ? `${context.humidity}%` : 'Unavailable'} | Wind: ${context.windSpeed != null ? `${context.windSpeed} km/h` : 'Unavailable'}
- Upcoming Forecast Summary: ${context.forecastSummary || 'Use real current values above'}
- Preferred Activity / Timing: ${context.preferredActivity || 'General wellbeing'} (${context.preferredTime || 'Flexible'})
- Saved Places: ${Array.isArray(context.savedPlaces) && context.savedPlaces.length > 0 ? context.savedPlaces.join(', ') : 'None specified'}
- User Interests: ${Array.isArray(context.userInterests) && context.userInterests.length > 0 ? context.userInterests.join(', ') : 'General wellbeing'}

Keep replies brief, clear, supportive (under 140 words), with practical bullet points when giving steps.`;

  const historySnippet = Array.isArray(history) && history.length > 0
    ? `Recent chat:\n${history.slice(-4).map((h) => `${h.sender === 'user' ? 'User' : 'Vayu'}: ${h.text}`).join('\n')}\n\n`
    : '';

  const userQuery = `${historySnippet}User asks: "${message}"`;

  try {
    return await callGeminiApi(userQuery, systemPrompt);
  } catch (err) {
    console.warn('[Gemini] Chat request error:', err.message);
    return getGroundedUnconfiguredResponse(message, context);
  }
}

/**
 * Contextual Route Trade-off Briefing
 */
export async function generateRouteBriefing(routeData) {
  const { origin, destination, mode, fastRouteAqi, cleanRouteAqi, savingsPercent } = routeData;
  const apiKey = getGeminiApiKey();

  if (!apiKey) {
    return `• **Exposure Savings**: Selecting the Cleaner Route lowers estimated particulate intake by roughly **${savingsPercent ?? 0}%**.\n• **Why it matters**: Avoids prolonged stop-and-go junctions where exhaust concentrates.\n\n*(Configure \`GEMINI_API_KEY\` in backend \`.env\` for custom Gemini route commentary.)*`;
  }

  const prompt = `Travel mode: ${mode}
Route: "${origin}" to "${destination}"
- Fastest route estimated AQI: ${fastRouteAqi ?? 'Unavailable'}
- Cleaner route estimated AQI: ${cleanRouteAqi ?? 'Unavailable'}
- Estimated inhalation reduction: ${savingsPercent ?? 0}%

Write a concise, 3-bullet plain-English comparison explaining the respiratory benefit and trade-off without inventing any extra route facts.`;

  try {
    return await callGeminiApi(prompt, 'You are Vayu, a helpful clean-air commute assistant.');
  } catch {
    return `• **Exposure Savings**: Selecting the Cleaner Route lowers estimated particulate intake by roughly **${savingsPercent ?? 0}%**.\n• **Atmosphere**: Routes along quieter corridors rather than heavy expressways.`;
  }
}

/**
 * Sky Camera Vision Analysis via Gemini Multimodal API
 */
export async function analyzeSkyImage(imageBase64, mimeType = 'image/jpeg', locationName = 'Bengaluru') {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is required on the backend (.env) for Sky Camera vision analysis.');
  }

  const prompt = `Analyze this outdoor sky photograph taken at "${locationName}".
Respond ONLY with a valid JSON object matching this exact schema (no markdown backticks):
{
  "hazeLevel": "Low" | "Moderate" | "Heavy" | "Severe",
  "estimatedAqiMin": number,
  "estimatedAqiMax": number,
  "estimatedPm25Min": number,
  "estimatedPm25Max": number,
  "visibilityKm": number,
  "opticalObservations": [string, string, string],
  "summary": string,
  "recommendation": string
}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { inline_data: { mime_type: mimeType, data: imageBase64 } },
            { text: prompt },
          ],
        }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 800 },
      }),
    });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`Gemini Vision HTTP ${res.status}`);
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
    return JSON.parse(cleaned);
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

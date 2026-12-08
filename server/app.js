import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import { 
  getStoredPreferences, 
  saveStoredPreferences, 
  getStoredAlarmConfig, 
  saveStoredAlarmConfig,
  getAllReminders,
  upsertReminder,
  deleteReminderById,
  getAllExposureLogs,
  addExposureLog,
  deleteExposureLogById
} from './db.js';
import { fetchLiveAirQuality, fetchLiveStations, BENGALURU_COORDS } from './airQuality.js';
import { geocodeLocation, planRouteAlternatives } from './routing.js';
import { chatWithVayu, generateRouteBriefing, analyzeSkyImage, getGeminiApiKey } from './gemini.js';
import { evaluateAlarmBriefing, suggestBestActivityTime } from './alarm.js';

export const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Health check & integration readiness endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Vayu Sethu Backend Intelligence API',
    timestamp: new Date().toISOString(),
    geminiConfigured: Boolean(getGeminiApiKey()),
    googlePlacesConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY),
    waqiConfigured: Boolean(process.env.WAQI_TOKEN || process.env.VITE_WAQI_TOKEN),
    database: 'SQLite (node:sqlite) Active',
  });
});

// ---------------------------------------------------------------------------
// 1. User Preferences & Personalization
// ---------------------------------------------------------------------------
app.get('/api/preferences', (req, res) => {
  try {
    const prefs = getStoredPreferences();
    res.json({ success: true, preferences: prefs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/preferences', (req, res) => {
  try {
    const prefs = req.body;
    if (!prefs || typeof prefs !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid preferences payload' });
    }
    const merged = saveStoredPreferences(prefs);
    res.json({ success: true, preferences: merged, message: 'Preferences saved successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 2. Automatic Air Quality & Weather Telemetry
// ---------------------------------------------------------------------------
app.get('/api/air-quality', async (req, res) => {
  try {
    const lat = req.query.lat ? parseFloat(req.query.lat) : BENGALURU_COORDS.latitude;
    const lon = req.query.lon ? parseFloat(req.query.lon) : BENGALURU_COORDS.longitude;

    if (isNaN(lat) || isNaN(lon)) {
      return res.status(400).json({ error: 'Valid numeric lat and lon parameters required' });
    }

    const data = await fetchLiveAirQuality(lat, lon);
    res.json(data);
  } catch (err) {
    console.error('Error in /api/air-quality:', err);
    res.status(502).json({ error: 'Failed to retrieve atmospheric telemetry', details: err.message });
  }
});

app.get('/api/stations', async (req, res) => {
  try {
    const lat = req.query.lat ? parseFloat(req.query.lat) : BENGALURU_COORDS.latitude;
    const lon = req.query.lon ? parseFloat(req.query.lon) : BENGALURU_COORDS.longitude;
    const stations = await fetchLiveStations(lat, lon);
    res.json({ count: stations.length, stations });
  } catch (err) {
    console.error('Error in /api/stations:', err);
    res.status(502).json({ error: 'Failed to retrieve physical stations', details: err.message });
  }
});

// ---------------------------------------------------------------------------
// 3. Specific Place Geocoding & Real Route Optimization
// ---------------------------------------------------------------------------
app.get('/api/routes/geocode', async (req, res) => {
  try {
    const q = req.query.q;
    if (!q || typeof q !== 'string') {
      return res.json([]);
    }
    const userLat = req.query.lat ? parseFloat(req.query.lat) : BENGALURU_COORDS.latitude;
    const userLon = req.query.lon ? parseFloat(req.query.lon) : BENGALURU_COORDS.longitude;

    const results = await geocodeLocation(q, userLat, userLon);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: 'Geocoding failed', details: err.message });
  }
});

app.post('/api/routes/plan', async (req, res) => {
  try {
    const { origin, destination, mode, preference } = req.body;

    if (!origin || !origin.coordinates || !destination || !destination.coordinates) {
      return res.status(400).json({ error: 'Origin and destination coordinates are required' });
    }

    const travelMode = ['walking', 'cycling', 'driving'].includes(mode) ? mode : 'cycling';
    const prefMode = ['clean', 'fast', 'balanced'].includes(preference) ? preference : 'clean';

    const plan = await planRouteAlternatives(origin, destination, travelMode, prefMode);
    res.json(plan);
  } catch (err) {
    console.error('Error in /api/routes/plan:', err);
    res.status(502).json({ error: err.message || 'Route calculation failed' });
  }
});

// ---------------------------------------------------------------------------
// 4. Gemini AI Integration
// ---------------------------------------------------------------------------
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, context, history } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    const storedPrefs = getStoredPreferences();

    // Auto-enrich live telemetry if frontend omitted AQI or weather
    let enrichedContext = { ...context };
    if (enrichedContext.aqi == null) {
      const lat = enrichedContext.coordinates?.[0] ?? BENGALURU_COORDS.latitude;
      const lon = enrichedContext.coordinates?.[1] ?? BENGALURU_COORDS.longitude;
      const live = await fetchLiveAirQuality(lat, lon).catch(() => null);
      if (live) {
        enrichedContext = {
          ...enrichedContext,
          aqi: live.aqi,
          category: live.category,
          dominantPollutant: live.dominantPollutant,
          pm25: live.current?.pm2_5,
          pm10: live.current?.pm10,
          temperature: live.current?.temperature,
          humidity: live.current?.humidity,
          weatherCondition: live.current?.weather_condition,
          dataSource: live.metadata?.airQualityProvider,
        };
      }
    }

    enrichedContext.userInterests = storedPrefs?.interests || enrichedContext.userInterests;

    const reply = await chatWithVayu(message, enrichedContext, history);
    res.json({
      reply,
      geminiConfigured: Boolean(getGeminiApiKey()),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error in /api/ai/chat:', err);
    res.status(500).json({ error: 'AI processing failed', details: err.message });
  }
});

app.post('/api/ai/route-briefing', async (req, res) => {
  try {
    const briefing = await generateRouteBriefing(req.body);
    res.json({ briefing });
  } catch (err) {
    console.error('Error in /api/ai/route-briefing:', err);
    res.status(500).json({ error: 'Route briefing failed', details: err.message });
  }
});

app.post('/api/ai/analyze-sky', async (req, res) => {
  try {
    const { imageBase64, mimeType, locationName } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: 'imageBase64 payload is required' });
    }
    const analysis = await analyzeSkyImage(imageBase64, mimeType, locationName);
    res.json(analysis);
  } catch (err) {
    console.error('Error in /api/ai/analyze-sky:', err);
    res.status(502).json({ error: err.message || 'Sky image analysis unavailable' });
  }
});

// ---------------------------------------------------------------------------
// 5. Smart Alarm, AI Preparation & User Reminders (Mode A + Mode B)
// ---------------------------------------------------------------------------
app.get('/api/alarm/config', (req, res) => {
  try {
    const config = getStoredAlarmConfig();
    res.json({ success: true, config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/alarm/config', (req, res) => {
  try {
    const config = req.body;
    if (!config || typeof config !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid alarm configuration' });
    }
    saveStoredAlarmConfig(config);
    res.json({ success: true, message: 'Alarm config saved' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/alarm/briefing', async (req, res) => {
  try {
    const briefingResult = await evaluateAlarmBriefing(req.body?.config || req.body);
    res.json(briefingResult);
  } catch (err) {
    console.error('Error in /api/alarm/briefing:', err);
    res.status(502).json({ error: 'Alarm briefing evaluation failed', details: err.message });
  }
});

app.post('/api/alarm/best-time', async (req, res) => {
  try {
    const suggestion = await suggestBestActivityTime(req.body || {});
    res.json(suggestion);
  } catch (err) {
    console.error('Error in /api/alarm/best-time:', err);
    res.status(502).json({ error: 'Best time suggestion failed', details: err.message });
  }
});

// Reminders CRUD for Mode A (My Reminder)
app.get('/api/reminders', (req, res) => {
  try {
    const reminders = getAllReminders();
    res.json({ success: true, reminders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/reminders', (req, res) => {
  try {
    const reminder = req.body;
    if (!reminder || !reminder.title || !reminder.time) {
      return res.status(400).json({ success: false, error: 'Reminder title and time are required' });
    }
    const saved = upsertReminder(reminder);
    res.json({ success: true, reminder: saved });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/reminders/:id', (req, res) => {
  try {
    const deleted = deleteReminderById(req.params.id);
    res.json({ success: true, deleted });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Environmental Exposure History CRUD (never accepts demo data)
app.get('/api/exposure', (req, res) => {
  try {
    const logs = getAllExposureLogs();
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/exposure', (req, res) => {
  try {
    const entry = req.body;
    if (!entry || entry.isDemo || !entry.activity || !entry.locationName) {
      return res.status(400).json({ success: false, error: 'Valid non-demo activity and locationName required' });
    }
    const saved = addExposureLog(entry);
    res.json({ success: true, log: saved });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/exposure/:id', (req, res) => {
  try {
    const deleted = deleteExposureLogById(req.params.id);
    res.json({ success: true, deleted });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Ensure unknown /api routes always return structured JSON (never HTML)
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global JSON error handler for malformed payloads or uncaught server errors
app.use((err, _req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  console.error('Unhandled backend error:', err);
  const status = err?.status || err?.statusCode || 500;
  res.status(status).json({
    success: false,
    error: err?.message || 'Internal server error',
  });
});

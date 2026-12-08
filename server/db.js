import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

// Ensure data directory exists
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'vayusethu.db');
const db = new DatabaseSync(dbPath);

// Initialize database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS preferences (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS alarm_config (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS telemetry_cache (
    cache_key TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exposure_logs (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

/**
 * Get user preferences from SQLite
 */
export function getStoredPreferences(id = 'default_user') {
  try {
    const row = db.prepare('SELECT data FROM preferences WHERE id = ?').get(id);
    if (!row || !row.data) return null;
    return JSON.parse(row.data);
  } catch (err) {
    console.error('[DB] Failed to read preferences:', err);
    return null;
  }
}

/**
 * Save user preferences (merges safely with existing stored keys so partial updates don't wipe fields)
 */
export function saveStoredPreferences(partialOrFullData, id = 'default_user') {
  try {
    const existing = getStoredPreferences(id) || {};
    const merged = { ...existing, ...partialOrFullData };
    const now = new Date().toISOString();
    const jsonStr = JSON.stringify(merged);
    db.prepare(`
      INSERT INTO preferences (id, data, updated_at) 
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).run(id, jsonStr, now);
    return merged;
  } catch (err) {
    console.error('[DB] Failed to save preferences:', err);
    return null;
  }
}

/**
 * Get smart alarm configuration
 */
export function getStoredAlarmConfig(id = 'default_alarm') {
  try {
    const row = db.prepare('SELECT data FROM alarm_config WHERE id = ?').get(id);
    if (!row || !row.data) return null;
    return JSON.parse(row.data);
  } catch (err) {
    console.error('[DB] Failed to read alarm config:', err);
    return null;
  }
}

/**
 * Save smart alarm configuration
 */
export function saveStoredAlarmConfig(data, id = 'default_alarm') {
  try {
    const now = new Date().toISOString();
    const jsonStr = JSON.stringify(data);
    db.prepare(`
      INSERT INTO alarm_config (id, data, updated_at) 
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).run(id, jsonStr, now);
    return true;
  } catch (err) {
    console.error('[DB] Failed to save alarm config:', err);
    return false;
  }
}

/**
 * Reminders CRUD (Mode A & saved Mode B reminders)
 */
export function getAllReminders() {
  try {
    const rows = db.prepare('SELECT data FROM reminders ORDER BY updated_at DESC').all();
    return rows.map((r) => JSON.parse(r.data));
  } catch (err) {
    console.error('[DB] Failed to read reminders:', err);
    return [];
  }
}

export function upsertReminder(reminder) {
  try {
    const now = new Date().toISOString();
    const id = reminder.id || `rem-${Date.now()}`;
    const record = { ...reminder, id, updatedAt: now };
    db.prepare(`
      INSERT INTO reminders (id, data, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).run(id, JSON.stringify(record), now);
    return record;
  } catch (err) {
    console.error('[DB] Failed to save reminder:', err);
    return null;
  }
}

export function deleteReminderById(id) {
  try {
    const info = db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
    return info.changes > 0;
  } catch (err) {
    console.error('[DB] Failed to delete reminder:', err);
    return false;
  }
}

/**
 * Cache helper for external APIs
 */
export function getCachedTelemetry(key) {
  try {
    const now = Date.now();
    const row = db.prepare('SELECT data, expires_at FROM telemetry_cache WHERE cache_key = ?').get(key);
    if (row && row.expires_at > now) {
      return JSON.parse(row.data);
    }
    return null;
  } catch {
    return null;
  }
}

export function setCachedTelemetry(key, data, ttlSeconds = 300) {
  try {
    const expiresAt = Date.now() + ttlSeconds * 1000;
    const jsonStr = JSON.stringify(data);
    db.prepare(`
      INSERT INTO telemetry_cache (cache_key, data, expires_at)
      VALUES (?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at
    `).run(key, jsonStr, expiresAt);
  } catch (err) {
    console.error('[DB] Failed to write cache:', err);
  }
}

/**
 * Exposure History Logs CRUD (strictly recorded real or user-logged activities — never demo data)
 */
export function getAllExposureLogs() {
  try {
    const rows = db.prepare('SELECT data FROM exposure_logs ORDER BY created_at DESC LIMIT 60').all();
    return rows.map((r) => JSON.parse(r.data));
  } catch (err) {
    console.error('[DB] Failed to read exposure logs:', err);
    return [];
  }
}

export function addExposureLog(entry) {
  try {
    const createdAt = entry.createdAt || new Date().toISOString();
    const id = entry.id || `exp-${Date.now()}`;
    const record = { ...entry, id, createdAt, isEstimated: true };
    db.prepare(`
      INSERT INTO exposure_logs (id, data, created_at)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, created_at = excluded.created_at
    `).run(id, JSON.stringify(record), createdAt);
    return record;
  } catch (err) {
    console.error('[DB] Failed to save exposure log:', err);
    return null;
  }
}

export function deleteExposureLogById(id) {
  try {
    const info = db.prepare('DELETE FROM exposure_logs WHERE id = ?').run(id);
    return info.changes > 0;
  } catch (err) {
    console.error('[DB] Failed to delete exposure log:', err);
    return false;
  }
}

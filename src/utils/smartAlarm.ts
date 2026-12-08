import type { HourlyForecastItem, OpenMeteoCurrentData } from '../types/openMeteo';

export interface SmartAlarmConfig {
  enabled: boolean;
  briefingTime: string;
  departureTime: string;
  activityType: 'commute' | 'cycling' | 'running' | 'walking' | 'school';
  locationName: string;
  coordinates?: [number, number];
  criticalAlertsOnly: boolean;
  notificationsEnabled: boolean;
}

export interface PreparationAdviceItem {
  id: string;
  title: string;
  recommendation: string;
  reason: string;
  iconName: string;
  badge: string;
  severity: 'positive' | 'caution' | 'warning';
}

export interface ChecklistItemRecord {
  id: string;
  text: string;
  reason?: string;
  checked: boolean;
  source?: 'personal' | 'ai';
}

export interface UserReminder {
  id: string;
  title: string;
  date?: string; // YYYY-MM-DD in IST
  time: string; // HH:MM (24h)
  days: string[]; // ['Mon', 'Wed', 'Fri']
  locationName?: string;
  locationFullName?: string;
  coordinates?: [number, number];
  activity: string;
  checklist: ChecklistItemRecord[];
  enabled: boolean;
  notificationsEnabled: boolean;
  mode: 'manual' | 'ai-saved' | 'unified';
  lastTriggeredKey?: string;
  snoozeUntil?: number | null;
}

export interface SmartAlertDraft {
  title?: string;
  activity?: string;
  locationName?: string;
  locationFullName?: string;
  coordinates?: [number, number];
  date?: string;
  time?: string;
  checklistItems?: Array<{ text: string; checked?: boolean; source?: 'personal' | 'ai' }>;
}

const STORAGE_KEY = 'vayu_sethu_smart_alarm_settings_v1';
const REMINDERS_STORAGE_KEY = 'vayu_sethu_user_reminders_v1';

export const DEFAULT_ALARM_CONFIG: SmartAlarmConfig = {
  enabled: true,
  briefingTime: '07:30',
  departureTime: '08:30',
  activityType: 'commute',
  locationName: 'Bengaluru Central',
  coordinates: [12.9716, 77.5946],
  criticalAlertsOnly: false,
  notificationsEnabled: false,
};

/**
 * Returns accurate local date/time strictly in Asia/Kolkata (IST) timezone.
 */
export function getISTDateAndTime(now: Date = new Date()): {
  dateIso: string;
  dayShort: string;
  timeHHMM: string;
  totalMinutes: number;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }

  const hour = map.hour === '24' ? '00' : map.hour;
  const minute = map.minute;
  const dateIso = `${map.year}-${map.month}-${map.day}`;
  const timeHHMM = `${hour}:${minute}`;
  const totalMinutes = parseInt(hour, 10) * 60 + parseInt(minute, 10);

  return {
    dateIso,
    dayShort: map.weekday,
    timeHHMM,
    totalMinutes,
  };
}

export function getISTFutureDateIso(daysAhead = 0): string {
  return getISTDateAndTime(new Date(Date.now() + daysAhead * 86400000)).dateIso;
}

export function parseHHMMToMinutes(timeStr: string): number | null {
  const [hh, mm] = (timeStr || '').split(':').map((n) => parseInt(n, 10));
  if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Computes human-readable status / next trigger description for a reminder.
 */
export function getReminderStatusLabel(rem: UserReminder, nowMs = Date.now()): string {
  if (!rem.enabled) return 'Paused';
  if (rem.snoozeUntil && rem.snoozeUntil > nowMs) {
    const minsLeft = Math.max(1, Math.ceil((rem.snoozeUntil - nowMs) / 60000));
    return `Snoozed (${minsLeft}m left)`;
  }

  const ist = getISTDateAndTime(new Date(nowMs));
  const schedMin = parseHHMMToMinutes(rem.time);
  if (schedMin == null) return 'Scheduled';

  const triggerKey = `${ist.dateIso}-${rem.time}`;
  const hasDays = Array.isArray(rem.days) && rem.days.length > 0;
  const matchesTodayDate = !rem.date || rem.date === ist.dateIso;
  const matchesTodayDay = !hasDays || rem.days.includes(ist.dayShort);

  if (matchesTodayDate && matchesTodayDay) {
    if (rem.lastTriggeredKey === triggerKey) return 'Triggered today';
    const diff = schedMin - ist.totalMinutes;
    if (diff > 0) {
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      return hrs > 0 ? `In ${hrs}h ${mins}m` : `In ${mins} min`;
    }
    if (diff >= -15) return 'Due now';
  }

  if (rem.date && rem.date > ist.dateIso) {
    return `Upcoming (${rem.date})`;
  }
  if (hasDays) {
    return `Repeats: ${rem.days.join(', ')}`;
  }
  return 'Scheduled';
}

export function loadSmartAlarmConfig(): SmartAlarmConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ALARM_CONFIG;
    return { ...DEFAULT_ALARM_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ALARM_CONFIG;
  }
}

export function saveSmartAlarmConfig(config: SmartAlarmConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (err) {
    console.error('Failed to save alarm config:', err);
  }

  fetch('/api/alarm/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Reminders Persistence (SQLite + localStorage offline cache + event broadcast)
// ---------------------------------------------------------------------------
export function notifyRemindersUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vayu-reminders-updated'));
  }
}

export function loadLocalReminders(): UserReminder[] {
  try {
    const raw = localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalReminders(list: UserReminder[]): void {
  try {
    localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export async function fetchRemindersFromBackend(): Promise<UserReminder[]> {
  try {
    const res = await fetch('/api/reminders', { cache: 'no-store' });
    if (!res.ok) return loadLocalReminders();
    const json = await res.json();
    if (json.success && Array.isArray(json.reminders)) {
      saveLocalReminders(json.reminders);
      return json.reminders;
    }
  } catch {
    // Fallback strictly when offline / unreachable
  }
  return loadLocalReminders();
}

export async function saveReminderToBackend(reminder: UserReminder): Promise<UserReminder> {
  const existing = loadLocalReminders();
  const idx = existing.findIndex((r) => r.id === reminder.id);
  const next =
    idx >= 0
      ? existing.map((r) => (r.id === reminder.id ? reminder : r))
      : [reminder, ...existing];
  saveLocalReminders(next);
  notifyRemindersUpdated();

  try {
    const res = await fetch('/api/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reminder),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.reminder) {
        notifyRemindersUpdated();
        return json.reminder;
      }
    }
  } catch {
    // Offline fallback already cached cleanly
  }
  return reminder;
}

export async function deleteReminderFromBackend(id: string): Promise<void> {
  const next = loadLocalReminders().filter((r) => r.id !== id);
  saveLocalReminders(next);
  notifyRemindersUpdated();
  try {
    await fetch(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notifyRemindersUpdated();
  } catch {
    // Offline deletion tracked locally
  }
}

/**
 * Evaluates actual hourly forecast telemetry locally when backend briefing isn't queried yet.
 */
export function evaluateDailyPreparation(
  hourly: HourlyForecastItem[],
  current: OpenMeteoCurrentData | null,
  config: SmartAlarmConfig
): PreparationAdviceItem[] {
  const adviceList: PreparationAdviceItem[] = [];
  if (!hourly || hourly.length === 0) return adviceList;

  const departureHourNum = parseInt(config.departureTime.split(':')[0], 10) || 8;
  const departureStep =
    hourly.find((h) => {
      const dt = new Date(h.time);
      return dt.getHours() === departureHourNum;
    }) || hourly[0];

  const depAqi =
    departureStep.hourly_cpcb_subindex_proxy ?? departureStep.us_aqi ?? current?.us_aqi ?? null;
  const depPm25 = departureStep.pm2_5 ?? current?.pm2_5 ?? null;
  const depTemp = departureStep.temperature ?? current?.temperature ?? null;
  const depPrecipProb = departureStep.precipitation_probability ?? 0;

  if (depPrecipProb >= 35 || (current?.precipitation && current.precipitation > 0.2)) {
    adviceList.push({
      id: 'rain-advice',
      title: 'Carry an Umbrella',
      recommendation: `Rain probability is ${depPrecipProb}% around ${config.departureTime}.`,
      reason: 'Forecast shows possible showers during your scheduled window.',
      iconName: 'CloudRain',
      badge: 'Weather Precaution',
      severity: 'caution',
    });
  }

  if ((depAqi != null && depAqi > 120) || (depPm25 != null && depPm25 > 55)) {
    adviceList.push({
      id: 'mask-advice',
      title: 'Wear a Well-Fitting Mask',
      recommendation: 'Pack an N95/FFP2 respirator before stepping out.',
      reason: `Air index reaches AQI ~${depAqi ?? 'N/A'} around ${config.departureTime}.`,
      iconName: 'ShieldAlert',
      badge: 'Respiratory Protection',
      severity: 'warning',
    });
  }

  if (depTemp != null && depTemp >= 30) {
    adviceList.push({
      id: 'heat-advice',
      title: 'Pack Water & Stay Cool',
      recommendation: `Warm conditions (${Math.round(depTemp)}°C) expected around ${config.departureTime}.`,
      reason: 'Carrying water helps prevent dehydration during outdoor travel.',
      iconName: 'Sun',
      badge: 'Warm Weather',
      severity: 'caution',
    });
  }

  if (adviceList.length === 0 && depAqi != null) {
    adviceList.push({
      id: 'clean-reassurance',
      title: 'Comfortable Outdoor Conditions',
      recommendation: 'Air quality and weather look pleasant for your scheduled departure.',
      reason: `Forecast AQI is ~${depAqi}${depTemp != null ? ` at ${Math.round(depTemp)}°C` : ''}.`,
      iconName: 'Smile',
      badge: 'Favorable',
      severity: 'positive',
    });
  }

  return adviceList;
}

/**
 * Triggers browser notification via Service Worker when registered (reliable for background tabs),
 * falling back cleanly to window.Notification.
 */
export async function dispatchBrowserNotification(
  title: string,
  body: string,
  tag = 'vayu-alert'
): Promise<{ sent: boolean; permission: NotificationPermission | 'unsupported'; reason?: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      sent: false,
      permission: 'unsupported',
      reason:
        'System notifications are unsupported in this browser. The in-app alarm popup still activates while Vayu Sethu is open.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  if (permission !== 'granted') {
    return {
      sent: false,
      permission,
      reason:
        'Notification permission is blocked or denied. Enable Notifications in browser site settings (click the lock icon next to the URL).',
    };
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/vayu-emblem.png',
          badge: '/vayu-emblem.png',
          tag,
          requireInteraction: true,
        });
        return { sent: true, permission };
      }
    }

    new Notification(title, {
      body,
      icon: '/vayu-emblem.png',
      tag,
      requireInteraction: true,
    });
    return { sent: true, permission };
  } catch {
    return {
      sent: false,
      permission,
      reason: 'Browser notification popup failed; in-app alarm overlay remains active.',
    };
  }
}

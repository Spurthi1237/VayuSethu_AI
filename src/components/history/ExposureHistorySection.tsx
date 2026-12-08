import React, { useState, useEffect } from 'react';
import {
  Clock,
  MapPin,
  Plus,
  Trash2,
  Activity,
  Info,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { LiveAirQualityState, HourlyForecastItem } from '../../types/openMeteo';
import type { UserPreferences } from '../../utils/personalization';
import { saveUserPreferences } from '../../utils/personalization';
import { getISTDateAndTime } from '../../utils/smartAlarm';
import { getCPCBNAQICategory } from '../../utils/cpcbAqiCalculator';

interface ExposureLogEntry {
  id: string;
  dateIso: string;
  timeHHMM: string;
  activity: string;
  locationName: string;
  durationMinutes: number;
  estimatedAqi: number | null;
  aqiCategory: string;
  weatherCondition: string;
  isEstimated: boolean;
}

interface ExposureHistorySectionProps {
  liveData: LiveAirQualityState | null;
  activeLocationName: string;
  preferences: UserPreferences;
  onPreferencesChange: (prefs: UserPreferences) => void;
  isDemoMode?: boolean;
}

export const ExposureHistorySection: React.FC<ExposureHistorySectionProps> = ({
  liveData,
  activeLocationName,
  preferences,
  onPreferencesChange,
  isDemoMode = false,
}) => {
  const [logs, setLogs] = useState<ExposureLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activity, setActivity] = useState('Walking');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [saving, setSaving] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const trackingEnabled = preferences.trackExposureHistory !== false;

  useEffect(() => {
    let active = true;
    fetch('/api/exposure', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((json) => {
        if (active && Array.isArray(json.logs)) {
          setLogs(json.logs);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentAqi =
    liveData?.cpcbScientificResult?.aqi ?? liveData?.current?.us_aqi ?? null;
  const currentCat =
    currentAqi != null ? getCPCBNAQICategory(currentAqi).category : 'Unavailable';

  const handleToggleTracking = () => {
    const updated: UserPreferences = {
      ...preferences,
      trackExposureHistory: !trackingEnabled,
    };
    saveUserPreferences(updated);
    onPreferencesChange(updated);
  };

  const handleRecordActivity = async () => {
    if (isDemoMode || !trackingEnabled || currentAqi == null) return;
    setSaving(true);
    setStatusNote('');
    const ist = getISTDateAndTime();
    try {
      const res = await fetch('/api/exposure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateIso: ist.dateIso,
          timeHHMM: ist.timeHHMM,
          activity,
          locationName: activeLocationName,
          durationMinutes: Math.max(5, Number(durationMinutes) || 20),
          estimatedAqi: Math.round(currentAqi),
          aqiCategory: currentCat,
          weatherCondition: liveData?.current?.weather_condition || 'Available Telemetry',
          isDemo: false,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      const json = await res.json();
      if (json.log) {
        setLogs((prev) => [json.log, ...prev]);
        setStatusNote(`Logged ${activity} (${durationMinutes} min at AQI ${Math.round(currentAqi)}).`);
      }
    } catch {
      setStatusNote('Could not record session right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    try {
      await fetch(`/api/exposure/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setLogs((prev) => prev.filter((l) => l.id !== id));
    } catch {
      // Ignore transient delete errors
    }
  };

  // Compute honest interpretation from actual recorded DB rows
  const interpretation = (() => {
    if (logs.length === 0) {
      return 'No outdoor sessions recorded yet. Log an outing below using real telemetry to track estimated air conditions over time.';
    }
    const counts: Record<string, number> = {};
    for (const l of logs) {
      counts[l.aqiCategory] = (counts[l.aqiCategory] || 0) + 1;
    }
    const topCategory = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'varied';
    return `Your ${logs.length} recorded outdoor session${logs.length === 1 ? '' : 's'} occurred mostly during ${topCategory.toLowerCase()} air-quality conditions.`;
  })();

  const hourlyTimeline = (liveData?.hourlyNext24h || []).slice(0, 16);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      {/* Header & Honest Estimate Disclosure */}
      <section className="p-6 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-mist text-teal-deep text-[11px] font-bold mb-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-teal-ocean" />
              Optional Exposure Estimate Log
            </span>
            <h2
              className="text-xl sm:text-2xl font-bold font-serif text-teal-deep"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Environmental Exposure History
            </h2>
            <p className="text-xs sm:text-sm text-teal-storm mt-1">
              Tracks estimated ambient air conditions during your recorded outdoor activities.
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleTracking}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors self-start ${
              trackingEnabled
                ? 'bg-teal-deep text-white border-teal-deep'
                : 'bg-teal-cloudWhite text-teal-storm border-teal-blueGrey'
            }`}
          >
            {trackingEnabled ? 'History Tracking: Enabled' : 'History Tracking: Paused'}
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-teal-mist/60 border border-teal-blueGrey/50 flex items-start gap-2.5 text-xs text-teal-deep">
          <Info className="w-4 h-4 text-teal-ocean flex-shrink-0 mt-0.5" />
          <span>
            <strong>Important note:</strong> Values shown here are ambient environmental estimates based on available AQI, location, and duration—not measured personal inhaled dose or medical indicators.
          </span>
        </div>

        {/* Summary interpretation */}
        <p className="text-sm font-medium text-teal-deep bg-teal-cloudWhite p-4 rounded-2xl border border-teal-mist">
          {interpretation}
        </p>
      </section>

      {/* Log a Session from Real Telemetry */}
      {trackingEnabled && (
        <section className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm space-y-4">
          <h3 className="text-base font-bold font-serif text-teal-deep">
            Record Current Outdoor Session
          </h3>

          {isDemoMode ? (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 flex-shrink-0" />
              <span>
                Recording is disabled while Demo Mode is active so synthetic data never mixes into your real history.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-teal-storm mb-1">
                  Activity
                </label>
                <select
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-xs font-semibold text-teal-deep"
                >
                  <option value="Walking">Walking</option>
                  <option value="Jogging">Jogging</option>
                  <option value="Running">Running</option>
                  <option value="Cycling">Cycling</option>
                  <option value="Commuting">Commuting</option>
                  <option value="Outdoor Outing">Outdoor Outing</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-teal-storm mb-1">
                  Duration (minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-xs font-mono font-bold text-teal-deep"
                />
              </div>

              <div className="px-3 py-2 rounded-xl bg-teal-mist/60 border border-teal-blueGrey/40 text-xs">
                <div className="font-bold text-teal-deep truncate">{activeLocationName}</div>
                <div className="text-[11px] text-teal-storm">
                  Live Est. AQI: {currentAqi ?? 'Unavailable'} ({currentCat})
                </div>
              </div>

              <button
                type="button"
                onClick={handleRecordActivity}
                disabled={saving || currentAqi == null}
                className="px-4 py-2.5 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Log Session'}</span>
              </button>
            </div>
          )}

          {statusNote && (
            <p className="text-xs font-semibold text-emerald-800">{statusNote}</p>
          )}
        </section>
      )}

      {/* Today's Available Timeline (never fabricated) */}
      <section className="p-6 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold font-serif text-teal-deep">
            Today&apos;s Available AQI Curve ({activeLocationName})
          </h3>
          <span className="text-[11px] font-mono text-teal-storm">
            Next {hourlyTimeline.length}h forecast window
          </span>
        </div>

        {hourlyTimeline.length === 0 ? (
          <p className="text-xs text-teal-storm italic py-4">
            Historical and upcoming hourly timeline is currently unavailable.
          </p>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyTimeline} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="historyTealGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0B5265" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#EAF1F4" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="hourLabel" stroke="#496779" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#496779" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload as HourlyForecastItem;
                      return (
                        <div className="bg-white border border-teal-blueGrey rounded-xl p-2.5 shadow-sm text-xs">
                          <div className="font-bold text-teal-deep">
                            {d.hourLabel} • Est. AQI {d.hourly_cpcb_subindex_proxy ?? d.us_aqi}
                          </div>
                          <div className="text-teal-storm text-[11px]">
                            {d.weather_text || ''} {d.temperature != null ? `• ${Math.round(d.temperature)}°C` : ''}
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="hourly_cpcb_subindex_proxy"
                  stroke="#073B4C"
                  strokeWidth={2}
                  fill="url(#historyTealGrad)"
                  dot={{ r: 2.5, fill: '#073B4C' }}
                  activeDot={{ r: 4.5, fill: '#073B4C' }}
                  connectNulls
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Recorded Sessions List */}
      <section className="space-y-3">
        <h3 className="text-base font-bold font-serif text-teal-deep">
          Recorded Outing Sessions ({logs.length})
        </h3>
        {loading ? (
          <div className="p-6 rounded-3xl bg-white border border-teal-mist animate-pulse h-24" />
        ) : logs.length === 0 ? (
          <div className="p-6 rounded-3xl bg-white border border-teal-blueGrey/40 text-xs text-teal-storm">
            No recorded outdoor activities yet. Use &quot;Log Session&quot; above whenever you head out.
          </div>
        ) : (
          <div className="space-y-2.5">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-4 rounded-2xl bg-white border border-teal-blueGrey/40 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Activity className="w-4 h-4 text-teal-ocean" />
                    <span className="font-bold text-sm text-teal-deep">{log.activity}</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-teal-mist text-teal-deep">
                      Est. AQI {log.estimatedAqi ?? '—'} ({log.aqiCategory})
                    </span>
                    <span className="text-[11px] text-teal-storm">
                      {log.durationMinutes} min
                    </span>
                  </div>
                  <div className="text-xs text-teal-storm flex items-center gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-teal-atmospheric" />
                      {log.locationName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-teal-atmospheric" />
                      {log.dateIso} • {log.timeHHMM} IST
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteLog(log.id)}
                  className="p-1.5 text-teal-storm hover:text-rose-600"
                  title="Delete recorded session"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

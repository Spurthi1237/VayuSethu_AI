import React, { useState, useEffect } from 'react';
import { 
  X, 
  Bell, 
  Clock, 
  Check, 
  Plus, 
  Trash2, 
  Sparkles, 
  Search, 
  MapPin, 
  CheckSquare, 
  Square, 
  RefreshCw, 
  Calendar,
  Edit2,
  CheckCircle2,
  AlertCircle,
  BookmarkPlus
} from 'lucide-react';
import { 
  type SmartAlarmConfig, 
  type PreparationAdviceItem, 
  type UserReminder,
  type ChecklistItemRecord,
  fetchRemindersFromBackend,
  saveReminderToBackend,
  deleteReminderFromBackend,
  dispatchBrowserNotification,
  getISTDateAndTime
} from '../../utils/smartAlarm';
import { unlockAlarmAudio, supportsVibration, isAudioUnlocked } from '../../utils/alarmSound';
import { SmartAlarmVisual } from '../visuals/SectionVisuals';

interface SmartAlarmModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: SmartAlarmConfig;
  onConfigChange: (newConfig: SmartAlarmConfig) => void;
  adviceList: PreparationAdviceItem[];
  currentAqi: number;
  onTriggerAlarmNow?: (reminder: UserReminder) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface PlaceMatch {
  name: string;
  fullName: string;
  coordinates: [number, number];
}

interface AiPrepResponse {
  locationName: string;
  targetTime: string;
  activity: string;
  currentAqi: number | null;
  departureWeather: {
    temperature: number | null;
    precipitationProb: number;
    uvIndex: number | null;
    weatherText: string;
  };
  dataSource: string;
  checklist: Array<{ id: string; item: string; reason: string; checked: boolean }>;
  adviceList: PreparationAdviceItem[];
}

export const SmartAlarmModal: React.FC<SmartAlarmModalProps> = ({
  isOpen,
  onClose,
  onTriggerAlarmNow,
}) => {
  const [mode, setMode] = useState<'my-reminder' | 'ai-prep'>('my-reminder');

  // ---------------------------------------------------------------------------
  // MODE A: MY REMINDER STATE (User-controlled, SQLite persisted)
  // ---------------------------------------------------------------------------
  const [reminders, setReminders] = useState<UserReminder[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('06:00');
  const [remDate, setRemDate] = useState('');
  const [remDays, setRemDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [remLocationName, setRemLocationName] = useState('');
  const [remLocationCoords, setRemLocationCoords] = useState<[number, number] | undefined>(undefined);
  const [remActivity, setRemActivity] = useState('Jogging');
  const [remChecklist, setRemChecklist] = useState<ChecklistItemRecord[]>([
    { id: 'init-1', text: 'Water bottle', checked: false },
    { id: 'init-2', text: 'Comfortable shoes', checked: false },
  ]);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [remNotifEnabled, setRemNotifEnabled] = useState(true);

  // ---------------------------------------------------------------------------
  // MODE B: AI-ADVISED PREPARATION STATE
  // ---------------------------------------------------------------------------
  const [aiPlaceQuery, setAiPlaceQuery] = useState('Cubbon Park, Bengaluru');
  const [aiSelectedPlace, setAiSelectedPlace] = useState<PlaceMatch>({
    name: 'Cubbon Park',
    fullName: 'Cubbon Park, Bengaluru',
    coordinates: [12.9760, 77.5990],
  });
  const [rawAiPlaceResults, setRawAiPlaceResults] = useState<PlaceMatch[]>([]);
  const [showAiPlaceResults, setShowAiPlaceResults] = useState(false);
  const aiPlaceResults = !showAiPlaceResults || aiPlaceQuery.trim().length < 3 ? [] : rawAiPlaceResults;
  const [aiActivity, setAiActivity] = useState<'jogging' | 'cycling' | 'walking' | 'commute' | 'visiting'>('jogging');
  const [aiTime, setAiTime] = useState('06:30');
  const [aiDate, setAiDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [aiPrepResult, setAiPrepResult] = useState<AiPrepResponse | null>(null);
  const [aiChecklistChecked, setAiChecklistChecked] = useState<Record<string, boolean>>({});
  const [loadingAiPrep, setLoadingAiPrep] = useState(false);
  const [loadingBestTime, setLoadingBestTime] = useState(false);
  const [bestTimeSuggestion, setBestTimeSuggestion] = useState<{
    recommendedTime: string;
    recommendedLabel: string;
    reason: string;
    estimatedAqi: number;
  } | null>(null);
  const [savedBanner, setSavedBanner] = useState<string>('');
  const [notificationFeedback, setNotificationFeedback] = useState<string>('');

  // Load saved Mode A reminders from SQLite on open
  useEffect(() => {
    if (isOpen) {
      fetchRemindersFromBackend().then(setReminders);
    }
  }, [isOpen]);

  // Autocomplete search for Mode B location
  useEffect(() => {
    const q = aiPlaceQuery.trim();
    if (!showAiPlaceResults || q.length < 3) return;
    const timer = setTimeout(() => {
      fetch(`/api/routes/geocode?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setRawAiPlaceResults(data.slice(0, 6));
        })
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [aiPlaceQuery, showAiPlaceResults]);

  if (!isOpen) return null;

  // Mode A handlers
  const resetForm = () => {
    setEditingId(null);
    setRemTitle('');
    setRemTime('06:00');
    setRemDate('');
    setRemDays(['Mon', 'Wed', 'Fri']);
    setRemLocationName('');
    setRemLocationCoords(undefined);
    setRemActivity('Jogging');
    setRemChecklist([
      { id: `c-${Date.now()}-1`, text: 'Water bottle', checked: false },
      { id: `c-${Date.now()}-2`, text: 'Running shoes', checked: false },
    ]);
    setRemNotifEnabled(true);
    setShowForm(false);
  };

  const handleEditReminder = (r: UserReminder) => {
    setEditingId(r.id);
    setRemTitle(r.title);
    setRemTime(r.time);
    setRemDate(r.date || '');
    setRemDays(r.days || []);
    setRemLocationName(r.locationName || '');
    setRemLocationCoords(r.coordinates);
    setRemActivity(r.activity || 'Jogging');
    setRemChecklist(r.checklist || []);
    setRemNotifEnabled(r.notificationsEnabled);
    setShowForm(true);
  };

  const handleSaveReminder = async () => {
    if (!remTitle.trim() || !remTime) return;
    await unlockAlarmAudio();
    if (remNotifEnabled && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    const record: UserReminder = {
      id: editingId || `rem-${Date.now()}`,
      title: remTitle.trim(),
      date: remDate || undefined,
      time: remTime,
      days: remDays,
      locationName: remLocationName.trim() || undefined,
      coordinates: remLocationCoords,
      activity: remActivity,
      checklist: remChecklist,
      enabled: true,
      notificationsEnabled: remNotifEnabled,
      mode: 'manual',
      lastTriggeredKey: undefined,
      snoozeUntil: null,
    };
    const saved = await saveReminderToBackend(record);
    setReminders((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      return idx >= 0 ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
    });
    resetForm();
  };

  const handleSetOneMinuteFromNow = () => {
    const plusOne = new Date(Date.now() + 60000);
    const { timeHHMM } = getISTDateAndTime(plusOne);
    setRemTime(timeHHMM);
    if (!remTitle.trim()) setRemTitle('Quick Alarm Check');
  };

  const handleToggleReminderEnabled = async (r: UserReminder) => {
    await unlockAlarmAudio();
    const updated = { ...r, enabled: !r.enabled, snoozeUntil: null };
    await saveReminderToBackend(updated);
    setReminders((prev) => prev.map((item) => (item.id === r.id ? updated : item)));
  };

  const handleToggleChecklistItemInReminder = async (r: UserReminder, itemId: string) => {
    const updated: UserReminder = {
      ...r,
      checklist: r.checklist.map((c) => (c.id === itemId ? { ...c, checked: !c.checked } : c)),
    };
    await saveReminderToBackend(updated);
    setReminders((prev) => prev.map((item) => (item.id === r.id ? updated : item)));
  };

  const handleDeleteReminder = async (id: string) => {
    await deleteReminderFromBackend(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleTestReminderNotification = async () => {
    await unlockAlarmAudio();
    const res = await dispatchBrowserNotification(
      'Vayu Sethu • Alarm & Notification Check',
      'Notifications, sound, and reminders are active!',
      'vayu-test-alarm'
    );
    setNotificationFeedback(
      res.sent
        ? 'Browser notification sent! Permission is granted.'
        : res.reason || 'In-app alarm overlay remains active while Vayu Sethu is open.'
    );
  };

  const handleTestFullAlarm = async () => {
    await unlockAlarmAudio();
    const sample: UserReminder = reminders[0] || {
      id: `test-alarm-${Date.now()}`,
      title: remTitle.trim() || 'Morning Jog Test',
      time: getISTDateAndTime().timeHHMM,
      days: [],
      locationName: remLocationName.trim() || 'Cubbon Park',
      activity: remActivity || 'Morning Jog',
      checklist: remChecklist.length > 0 ? remChecklist : [
        { id: 't1', text: 'Water bottle', checked: false },
        { id: 't2', text: 'Running shoes', checked: false },
      ],
      enabled: true,
      notificationsEnabled: true,
      mode: 'manual',
    };
    if (onTriggerAlarmNow) {
      onTriggerAlarmNow(sample);
    } else {
      window.dispatchEvent(new CustomEvent('vayu-trigger-alarm', { detail: sample }));
    }
  };

  // Mode B handlers (AI-Advised Preparation backed by real Open-Meteo forecast)
  const handleFetchAiPreparation = async () => {
    setLoadingAiPrep(true);
    setSavedBanner('');
    try {
      const res = await fetch('/api/alarm/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: aiSelectedPlace.name,
          coordinates: aiSelectedPlace.coordinates,
          time: aiTime,
          date: aiDate,
          activityType: aiActivity,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setAiPrepResult(json);
      setAiChecklistChecked({});
    } catch (err) {
      console.error('AI preparation fetch error:', err);
    } finally {
      setLoadingAiPrep(false);
    }
  };

  const handleSuggestBestTime = async () => {
    setLoadingBestTime(true);
    setBestTimeSuggestion(null);
    try {
      const res = await fetch('/api/alarm/best-time', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coordinates: aiSelectedPlace.coordinates,
          locationName: aiSelectedPlace.name,
          activityType: aiActivity,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBestTimeSuggestion(data);
      if (data.recommendedTime) {
        setAiTime(data.recommendedTime);
      }
    } catch (err) {
      console.error('Best time suggestion error:', err);
    } finally {
      setLoadingBestTime(false);
    }
  };

  const handleSaveAiChecklistAsReminder = async () => {
    if (!aiPrepResult) return;
    const record: UserReminder = {
      id: `rem-ai-${Date.now()}`,
      title: `${aiActivity.charAt(0).toUpperCase() + aiActivity.slice(1)} at ${aiSelectedPlace.name}`,
      date: aiDate,
      time: aiTime,
      days: [],
      locationName: aiSelectedPlace.name,
      coordinates: aiSelectedPlace.coordinates,
      activity: aiActivity,
      checklist: aiPrepResult.checklist.map((c) => ({
        id: c.id,
        text: c.item,
        reason: c.reason,
        checked: Boolean(aiChecklistChecked[c.id]),
      })),
      enabled: true,
      notificationsEnabled: true,
      mode: 'ai-saved',
    };
    const saved = await saveReminderToBackend(record);
    setReminders((prev) => [saved, ...prev]);
    setSavedBanner(`Saved "${saved.title}" to My Reminders!`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-teal-950/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white border border-teal-mist rounded-3xl sm:rounded-4xl max-w-2xl w-full shadow-nature-lg overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header with Modest Illustration */}
        <div className="p-5 sm:p-6 border-b border-teal-mist/60 bg-teal-cloudWhite flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <SmartAlarmVisual className="w-16 h-12 hidden sm:block flex-shrink-0" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 
                  className="text-xl font-bold text-teal-deep font-serif leading-none"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Smart Alarm & Preparation
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-deep text-white font-bold">
                  Vayu Alert
                </span>
              </div>
              <p className="text-xs text-teal-storm mt-1">
                Create personal reminders or let Vayu build a forecast-backed step-out checklist
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-teal-storm hover:text-teal-deep hover:bg-teal-mist/40 transition-colors flex-shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Distinct Mode Tabs: MODE A vs MODE B */}
        <div className="grid grid-cols-2 border-b border-teal-mist/60 bg-teal-cloudWhite/60 p-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('my-reminder')}
            className={`py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              mode === 'my-reminder'
                ? 'bg-teal-deep text-white shadow-sm'
                : 'bg-white text-teal-storm border border-teal-mist hover:text-teal-deep'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>Mode A: My Reminder</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('ai-prep')}
            className={`py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              mode === 'ai-prep'
                ? 'bg-teal-deep text-white shadow-sm'
                : 'bg-white text-teal-storm border border-teal-mist hover:text-teal-deep'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Mode B: AI-Advised Prep</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 text-sm text-teal-deep">
          
          {/* =================================================================
              MODE A: MY REMINDER (100% User-Controlled Custom Reminders)
              ================================================================= */}
          {mode === 'my-reminder' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-teal-storm">
                  Your personal reminders & checklists. Vayu will never modify your custom checklists.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestReminderNotification}
                    className="px-3 py-1.5 rounded-xl bg-teal-cloudWhite border border-teal-mist text-xs font-semibold text-teal-deep hover:border-teal-deep"
                  >
                    Test Notification
                  </button>
                  <button
                    type="button"
                    onClick={handleTestFullAlarm}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    Test Alarm Ring
                  </button>
                  {!showForm && (
                    <button
                      type="button"
                      onClick={() => {
                        unlockAlarmAudio();
                        setShowForm(true);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-storm shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Reminder
                    </button>
                  )}
                </div>
              </div>

              {/* Device Capabilities & Permission Status */}
              <div className="p-3 rounded-2xl bg-teal-cloudWhite border border-teal-mist flex flex-wrap items-center justify-between gap-2 text-[11px] text-teal-storm">
                <span>
                  Notifications:{' '}
                  <strong className="text-teal-deep">
                    {typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'}
                  </strong>
                </span>
                <span>
                  Audio:{' '}
                  <strong className="text-teal-deep">
                    {isAudioUnlocked() ? 'Unlocked' : 'Auto-unlocks on Save / Test'}
                  </strong>
                </span>
                <span>
                  Vibration:{' '}
                  <strong className="text-teal-deep">
                    {supportsVibration() ? 'Supported' : 'Unsupported on desktop browser'}
                  </strong>
                </span>
              </div>

              {notificationFeedback && (
                <div className="p-3 rounded-2xl bg-teal-cloudWhite border border-teal-mist text-xs flex items-center gap-2 text-teal-deep">
                  <AlertCircle className="w-4 h-4 text-teal-atmospheric flex-shrink-0" />
                  <span>{notificationFeedback}</span>
                </div>
              )}

              {/* Create / Edit Reminder Form */}
              {showForm && (
                <div className="p-4 sm:p-5 rounded-3xl bg-teal-cloudWhite border border-teal-mist space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono">
                      {editingId ? 'Edit Reminder' : 'Create Personal Reminder'}
                    </h3>
                    <button type="button" onClick={resetForm} className="text-xs text-teal-storm hover:text-teal-deep">
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-teal-deep mb-1">Reminder Name *</label>
                      <input
                        type="text"
                        value={remTitle}
                        onChange={(e) => setRemTitle(e.target.value)}
                        placeholder="e.g. Morning Jog"
                        className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs font-medium"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-teal-deep">Exact Time (IST) *</label>
                        <button
                          type="button"
                          onClick={handleSetOneMinuteFromNow}
                          className="text-[10px] font-bold text-teal-atmospheric hover:text-teal-deep underline"
                        >
                          +1 min from now
                        </button>
                      </div>
                      <input
                        type="time"
                        value={remTime}
                        onChange={(e) => setRemTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-teal-deep mb-1">Specific Date (Optional)</label>
                      <input
                        type="date"
                        value={remDate}
                        onChange={(e) => setRemDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-teal-deep mb-1">Location (Optional)</label>
                      <input
                        type="text"
                        value={remLocationName}
                        onChange={(e) => setRemLocationName(e.target.value)}
                        placeholder="e.g. Cubbon Park"
                        className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs"
                      />
                    </div>
                  </div>

                  {/* Recurring Days */}
                  <div>
                    <label className="block text-[11px] font-bold text-teal-deep mb-1.5">Recurring Days</label>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS.map((day) => {
                        const active = remDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() =>
                              setRemDays((prev) => (active ? prev.filter((d) => d !== day) : [...prev, day]))
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                              active ? 'bg-teal-deep text-white border-teal-deep' : 'bg-white text-teal-storm border-teal-mist'
                            }`}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Checklist Items Builder */}
                  <div>
                    <label className="block text-[11px] font-bold text-teal-deep mb-1.5">Your Checklist Items</label>
                    <div className="space-y-1.5 mb-2">
                      {remChecklist.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white border border-teal-mist">
                          <span className="text-xs text-teal-deep">{item.text}</span>
                          <button
                            type="button"
                            onClick={() => setRemChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                            className="text-teal-storm hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newChecklistText}
                        onChange={(e) => setNewChecklistText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newChecklistText.trim()) {
                            e.preventDefault();
                            setRemChecklist((prev) => [
                              ...prev,
                              { id: `c-${Date.now()}`, text: newChecklistText.trim(), checked: false },
                            ]);
                            setNewChecklistText('');
                          }
                        }}
                        placeholder="Add item (e.g. Earphones, Mask)..."
                        className="flex-1 px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newChecklistText.trim()) return;
                          setRemChecklist((prev) => [
                            ...prev,
                            { id: `c-${Date.now()}`, text: newChecklistText.trim(), checked: false },
                          ]);
                          setNewChecklistText('');
                        }}
                        className="px-3 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-teal-mist">
                    <label className="flex items-center gap-2 text-xs text-teal-deep cursor-pointer">
                      <input
                        type="checkbox"
                        checked={remNotifEnabled}
                        onChange={(e) => setRemNotifEnabled(e.target.checked)}
                        className="accent-[#003F50]"
                      />
                      <span>Send notification at reminder time</span>
                    </label>

                    <button
                      type="button"
                      onClick={handleSaveReminder}
                      disabled={!remTitle.trim()}
                      className="px-5 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-storm disabled:opacity-40"
                    >
                      Save Reminder
                    </button>
                  </div>
                </div>
              )}

              {/* Saved Reminders List */}
              {reminders.length === 0 && !showForm ? (
                <div className="p-6 rounded-3xl bg-teal-cloudWhite border border-teal-mist text-center space-y-2">
                  <p className="text-sm font-bold text-teal-deep">No personal reminders yet</p>
                  <p className="text-xs text-teal-storm">
                    Create a reminder with your exact time, recurring days, and checklist — or save one from AI-Advised Prep.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reminders.map((r) => (
                    <div
                      key={r.id}
                      className={`p-4 rounded-3xl border transition-all space-y-3 ${
                        r.enabled ? 'bg-white border-teal-mist shadow-nature-sm' : 'bg-teal-cloudWhite/50 border-teal-mist/50 opacity-70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-serif font-bold text-base text-teal-deep">{r.title}</span>
                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-teal-cloudWhite border border-teal-mist text-teal-deep">
                              {r.time}
                            </span>
                            {r.mode === 'ai-saved' && (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-mist/60 text-teal-deep">
                                Saved from AI Prep
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-teal-storm flex flex-wrap items-center gap-2 mt-1">
                            {r.locationName && (
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-teal-atmospheric" />
                                {r.locationName}
                              </span>
                            )}
                            {r.days && r.days.length > 0 && (
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-teal-atmospheric" />
                                {r.days.join(', ')}
                              </span>
                            )}
                            {r.date && <span>Date: {r.date}</span>}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleReminderEnabled(r)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                              r.enabled ? 'bg-teal-deep text-white border-teal-deep' : 'bg-white text-teal-storm border-teal-mist'
                            }`}
                          >
                            {r.enabled ? 'On' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditReminder(r)}
                            className="p-1.5 text-teal-storm hover:text-teal-deep"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReminder(r.id)}
                            className="p-1.5 text-teal-storm hover:text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Interactive Checklist */}
                      {r.checklist && r.checklist.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                          {r.checklist.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleToggleChecklistItemInReminder(r, item.id)}
                              className={`px-3 py-1.5 rounded-xl border text-left text-xs flex items-center gap-2 transition-all ${
                                item.checked
                                  ? 'bg-teal-cloudWhite border-teal-mist text-teal-storm line-through'
                                  : 'bg-white border-teal-mist/80 text-teal-deep hover:border-teal-deep/40'
                              }`}
                            >
                              {item.checked ? (
                                <CheckSquare className="w-3.5 h-3.5 text-teal-deep flex-shrink-0" />
                              ) : (
                                <Square className="w-3.5 h-3.5 text-teal-atmospheric flex-shrink-0" />
                              )}
                              <span className="truncate">{item.text}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              MODE B: AI-ADVISED PREPARATION (Location & Forecast Grounded)
              ================================================================= */}
          {mode === 'ai-prep' && (
            <div className="space-y-5">
              <p className="text-xs text-teal-storm">
                Search any destination (park, store branch, college, cycling loop) and let Vayu evaluate real weather and air forecasts to recommend the best window and step-out checklist.
              </p>

              {/* Step 1: Specific Location Search */}
              <div className="p-4 rounded-3xl bg-teal-cloudWhite border border-teal-mist space-y-3">
                <div className="relative">
                  <label className="block text-[11px] font-bold text-teal-deep mb-1">
                    Specific Location / Destination
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-teal-storm absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={aiPlaceQuery}
                      onChange={(e) => {
                        setAiPlaceQuery(e.target.value);
                        setShowAiPlaceResults(true);
                      }}
                      onFocus={() => setShowAiPlaceResults(true)}
                      placeholder="e.g. Lalbagh Botanical Garden, D-Mart Indiranagar, Christ University..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-teal-mist bg-white text-xs text-teal-deep font-medium"
                    />
                  </div>

                  {showAiPlaceResults && aiPlaceResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-teal-mist rounded-2xl shadow-nature-lg z-30 max-h-48 overflow-y-auto divide-y divide-teal-mist/40">
                      {aiPlaceResults.map((place, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setAiSelectedPlace(place);
                            setAiPlaceQuery(place.name);
                            setShowAiPlaceResults(false);
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs hover:bg-teal-cloudWhite flex flex-col"
                        >
                          <span className="font-bold text-teal-deep">{place.name}</span>
                          <span className="text-[10px] text-teal-storm truncate">{place.fullName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Activity & Date/Time */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-teal-deep mb-1">Activity</label>
                    <select
                      value={aiActivity}
                      onChange={(e) => setAiActivity(e.target.value as typeof aiActivity)}
                      className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs font-medium text-teal-deep"
                    >
                      <option value="jogging">Jogging</option>
                      <option value="cycling">Cycling</option>
                      <option value="walking">Walking</option>
                      <option value="commute">Commuting</option>
                      <option value="visiting">Visiting</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-teal-deep mb-1">Date</label>
                    <input
                      type="date"
                      value={aiDate}
                      onChange={(e) => setAiDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs text-teal-deep"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-teal-deep mb-1">Planned Time</label>
                    <input
                      type="time"
                      value={aiTime}
                      onChange={(e) => setAiTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs font-mono font-bold text-teal-deep"
                    />
                  </div>
                </div>

                {/* Action Buttons: Suggest Best Time & Generate Checklist */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSuggestBestTime}
                    disabled={loadingBestTime}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-teal-deep text-teal-deep text-xs font-bold hover:bg-teal-mist/40 transition-all"
                  >
                    {loadingBestTime ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
                    <span>Suggest the Best Time</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFetchAiPreparation}
                    disabled={loadingAiPrep}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-storm shadow-sm transition-all"
                  >
                    {loadingAiPrep ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-teal-mist" />}
                    <span>Generate Forecast Checklist</span>
                  </button>
                </div>

                {/* Best Time Suggestion Result */}
                {bestTimeSuggestion && (
                  <div className="p-3.5 rounded-2xl bg-white border border-teal-atmospheric/50 text-xs space-y-1">
                    <div className="font-bold text-teal-deep flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>
                        Suggested Window: {bestTimeSuggestion.recommendedLabel} (Forecast AQI ~{bestTimeSuggestion.estimatedAqi})
                      </span>
                    </div>
                    <p className="text-teal-storm">{bestTimeSuggestion.reason}</p>
                  </div>
                )}
              </div>

              {/* Generated Forecast-Backed Checklist */}
              {aiPrepResult && (
                <div className="p-5 rounded-3xl bg-white border border-teal-mist shadow-nature-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-teal-mist/60">
                    <div>
                      <h4 className="font-serif font-bold text-base text-teal-deep">
                        {aiActivity.charAt(0).toUpperCase() + aiActivity.slice(1)} at {aiPrepResult.locationName}
                      </h4>
                      <span className="text-[11px] text-teal-storm">
                        Time: {aiPrepResult.targetTime} • AQI: {aiPrepResult.currentAqi ?? 'Available'} • Temp:{' '}
                        {aiPrepResult.departureWeather?.temperature != null
                          ? `${Math.round(aiPrepResult.departureWeather.temperature)}°C`
                          : 'N/A'}{' '}
                        • {aiPrepResult.departureWeather?.weatherText}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleFetchAiPreparation}
                      className="text-xs font-semibold text-teal-deep hover:underline flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Refresh
                    </button>
                  </div>

                  {/* Checklist Items with Real Data Explanations */}
                  <div className="space-y-2">
                    {aiPrepResult.checklist.map((item) => {
                      const isChecked = Boolean(aiChecklistChecked[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setAiChecklistChecked((prev) => ({ ...prev, [item.id]: !isChecked }))}
                          className={`w-full p-3 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                            isChecked
                              ? 'bg-teal-cloudWhite border-teal-deep/40 text-teal-storm line-through'
                              : 'bg-white border-teal-mist text-teal-deep hover:border-teal-blueGrey'
                          }`}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-teal-deep mt-0.5 flex-shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-teal-atmospheric mt-0.5 flex-shrink-0" />
                          )}
                          <div>
                            <div className="text-xs sm:text-sm font-bold">{item.item}</div>
                            <div className="text-[11px] text-teal-storm mt-0.5">{item.reason}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] text-teal-storm font-mono">
                      Source: {aiPrepResult.dataSource}
                    </span>

                    <button
                      type="button"
                      onClick={handleSaveAiChecklistAsReminder}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-storm shadow-sm"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save Checklist as Reminder</span>
                    </button>
                  </div>

                  {savedBanner && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>{savedBanner}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-teal-mist/60 bg-teal-cloudWhite flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-storm transition-all flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            Done
          </button>
        </div>

      </div>
    </div>
  );
};

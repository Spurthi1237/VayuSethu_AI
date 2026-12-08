import React, { useState, useEffect, useCallback } from 'react';
import {
  BellRing,
  MapPin,
  Clock,
  Calendar,
  Sparkles,
  Search,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Square,
  RefreshCw,
  Volume2,
  Smartphone,
  Bell,
  Play,
  Info,
  CheckCircle2,
  AlertCircle,
  Footprints,
  Bike,
  Activity,
  Navigation,
  ShoppingBag,
  Sun,
  Compass,
} from 'lucide-react';
import {
  type UserReminder,
  type ChecklistItemRecord,
  type SmartAlertDraft,
  fetchRemindersFromBackend,
  saveReminderToBackend,
  deleteReminderFromBackend,
  dispatchBrowserNotification,
  getISTDateAndTime,
  getReminderStatusLabel,
} from '../../utils/smartAlarm';
import { unlockAlarmAudio, supportsVibration, isAudioUnlocked } from '../../utils/alarmSound';
import type { SavedPlace } from '../../utils/personalization';
import { VayuIllustration, type VayuIllustrationKind } from '../visuals/VayuIllustrations';
import { VayuContextHint } from '../guide/VayuContextHint';

interface SmartAlertsSectionProps {
  activeLocationName: string;
  activeCoordinates: [number, number];
  savedPlaces: SavedPlace[];
  draftFromHealth?: SmartAlertDraft | null;
  onClearDraft?: () => void;
  focusReminderId?: string | null;
  onClearFocusReminder?: () => void;
  onTriggerAlarmNow: (reminder: UserReminder) => void;
}

interface PlaceMatch {
  name: string;
  fullName: string;
  coordinates: [number, number];
}

interface StagedSuggestion {
  id: string;
  text: string;
  reason: string;
  selected: boolean;
}

interface BriefingResponse {
  locationName: string;
  targetTime: string;
  activity: string;
  currentAqi: number | null;
  departureWeather: {
    temperature: number | null;
    precipitationProb: number;
    uvIndex: number | null;
    windSpeed: number | null;
    weatherText: string;
  };
  dataSource: string;
  checklist: Array<{ id: string; item: string; reason: string }>;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const ACTIVITY_OPTIONS = [
  { id: 'Walking', label: 'Walking', icon: Footprints },
  { id: 'Jogging', label: 'Jogging', icon: Activity },
  { id: 'Running', label: 'Running', icon: Activity },
  { id: 'Cycling', label: 'Cycling', icon: Bike },
  { id: 'College / Commuting', label: 'College / Commuting', icon: Navigation },
  { id: 'Travel', label: 'Travel', icon: Compass },
  { id: 'Shopping / Errands', label: 'Shopping / Errands', icon: ShoppingBag },
  { id: 'Outdoor activities', label: 'Outdoor activities', icon: Sun },
  { id: 'Custom', label: 'Custom activity', icon: Edit2 },
];

export const SmartAlertsSection: React.FC<SmartAlertsSectionProps> = ({
  activeLocationName,
  activeCoordinates,
  savedPlaces,
  draftFromHealth,
  onClearDraft,
  focusReminderId,
  onClearFocusReminder,
  onTriggerAlarmNow,
}) => {
  // Saved reminders list
  const [reminders, setReminders] = useState<UserReminder[]>([]);
  const [loadingReminders, setLoadingReminders] = useState<boolean>(true);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);

  // Step 1: Activity
  const [selectedActivity, setSelectedActivity] = useState<string>('Jogging');
  const [customActivityText, setCustomActivityText] = useState<string>('');
  const effectiveActivity =
    selectedActivity === 'Custom'
      ? customActivityText.trim() || 'Custom Outing'
      : selectedActivity;

  // Step 2: Location (real autocomplete search)
  const [locationQuery, setLocationQuery] = useState<string>(activeLocationName);
  const [selectedLocation, setSelectedLocation] = useState<PlaceMatch>({
    name: activeLocationName,
    fullName: activeLocationName,
    coordinates: activeCoordinates,
  });
  const [rawLocationResults, setRawLocationResults] = useState<PlaceMatch[]>([]);
  const [showLocationDropdown, setShowLocationDropdown] = useState<boolean>(false);
  const locationResults = !showLocationDropdown || locationQuery.trim().length < 2 ? [] : rawLocationResults;
  const [searchingLocation, setSearchingLocation] = useState<boolean>(false);

  // Step 3: Date, time, recurring days & AI Best Time
  const [date, setDate] = useState<string>(() => getISTDateAndTime().dateIso);
  const [time, setTime] = useState<string>('06:30');
  const [days, setDays] = useState<string[]>([]);
  const [loadingBestTime, setLoadingBestTime] = useState<boolean>(false);
  const [bestTimeResult, setBestTimeResult] = useState<{
    recommendedTime: string;
    recommendedLabel: string;
    estimatedAqi: number;
    temperature: number | null;
    precipProb: number;
    uvIndex: number | null;
    weatherText: string;
    reason: string;
    dataSource?: string;
  } | null>(null);

  // Step 4: Unified Checklist (personal items preserved & never overwritten by AI)
  const [checklist, setChecklist] = useState<ChecklistItemRecord[]>([
    { id: 'p-1', text: 'Water bottle', checked: false, source: 'personal' },
  ]);
  const [newPersonalItem, setNewPersonalItem] = useState<string>('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemText, setEditingItemText] = useState<string>('');

  // Step 5 & 6: Friendly AI Suggestion Prompt & Temporary Staging Review
  const [aiDecision, setAiDecision] = useState<'pending' | 'declined' | 'reviewing' | 'confirmed'>(
    'pending'
  );
  const [loadingAiSuggestions, setLoadingAiSuggestions] = useState<boolean>(false);
  const [aiBriefingMeta, setAiBriefingMeta] = useState<BriefingResponse | null>(null);
  const [stagedSuggestions, setStagedSuggestions] = useState<StagedSuggestion[]>([]);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editingStageText, setEditingStageText] = useState<string>('');
  const [newStageText, setNewStageText] = useState<string>('');

  // Step 7: Final Reminder Metadata & Device Status
  const [reminderTitle, setReminderTitle] = useState<string>('');
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => isAudioUnlocked());
  const [showSetupInfo, setShowSetupInfo] = useState<boolean>(false);

  const loadAllReminders = useCallback(async () => {
    setLoadingReminders(true);
    const list = await fetchRemindersFromBackend();
    setReminders(list);
    setLoadingReminders(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadAllReminders());
    const onUpdated = () => {
      fetchRemindersFromBackend().then(setReminders);
    };
    window.addEventListener('vayu-reminders-updated', onUpdated);
    return () => window.removeEventListener('vayu-reminders-updated', onUpdated);
  }, [loadAllReminders]);

  // Apply transferred checklist draft from Health Advisor seamlessly
  useEffect(() => {
    if (!draftFromHealth) return;
    const draft = draftFromHealth;
    const timer = setTimeout(() => {
      if (draft.activity) {
        const matchedOpt = ACTIVITY_OPTIONS.find(
          (o) => o.label.toLowerCase() === draft.activity?.toLowerCase()
        );
        if (matchedOpt) {
          setSelectedActivity(matchedOpt.id);
        } else {
          setSelectedActivity('Custom');
          setCustomActivityText(draft.activity);
        }
      }
      if (draft.locationName && draft.coordinates) {
        setSelectedLocation({
          name: draft.locationName,
          fullName: draft.locationFullName || draft.locationName,
          coordinates: draft.coordinates,
        });
        setLocationQuery(draft.locationName);
      }
      if (draft.date) setDate(draft.date);
      if (draft.time) setTime(draft.time);
      if (draft.title) setReminderTitle(draft.title);
      if (draft.checklistItems && draft.checklistItems.length > 0) {
        setChecklist(
          draft.checklistItems.map((c, idx) => ({
            id: `hc-${Date.now()}-${idx}`,
            text: c.text,
            checked: Boolean(c.checked),
            source: c.source || 'personal',
          }))
        );
      }
      setEditingReminderId(null);
      setAiDecision('pending');
      setFeedbackBanner(
        'Transferred checklist and conditions from Health Advisor. Review or schedule your reminder below.'
      );
      onClearDraft?.();
    }, 0);
    return () => clearTimeout(timer);
  }, [draftFromHealth, onClearDraft]);

  // Scroll to focused reminder if opened from AlarmOverlay "View Checklist"
  useEffect(() => {
    if (!focusReminderId) return;
    const el = document.getElementById(`reminder-card-${focusReminderId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    onClearFocusReminder?.();
  }, [focusReminderId, reminders, onClearFocusReminder]);

  // Real location autocomplete search via /api/routes/geocode
  useEffect(() => {
    const q = locationQuery.trim();
    if (!showLocationDropdown || q.length < 2) return;
    const timer = setTimeout(() => {
      setSearchingLocation(true);
      fetch(
        `/api/routes/geocode?q=${encodeURIComponent(q)}&lat=${activeCoordinates[0]}&lon=${activeCoordinates[1]}`
      )
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setRawLocationResults(data.slice(0, 7));
        })
        .catch(() => {})
        .finally(() => setSearchingLocation(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [locationQuery, showLocationDropdown, activeCoordinates]);

  // Checklist actions (Step 4 — Personal items stay untouched by AI)
  const handleAddPersonalItem = () => {
    const text = newPersonalItem.trim();
    if (!text) return;
    setChecklist((prev) => [
      ...prev,
      { id: `p-${Date.now()}`, text, checked: false, source: 'personal' },
    ]);
    setNewPersonalItem('');
  };

  const handleSaveEditChecklistItem = (id: string) => {
    const text = editingItemText.trim();
    if (!text) return;
    setChecklist((prev) => prev.map((c) => (c.id === id ? { ...c, text } : c)));
    setEditingItemId(null);
    setEditingItemText('');
  };

  const handleMoveChecklistItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= checklist.length) return;
    setChecklist((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  // Step 3: Recommend best time from actual Open-Meteo + WAQI forecast
  const handleRecommendBestTime = async () => {
    setLoadingBestTime(true);
    setErrorBanner('');
    setBestTimeResult(null);
    try {
      const res = await fetch('/api/alarm/best-time', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coordinates: selectedLocation.coordinates,
          locationName: selectedLocation.name,
          activityType: effectiveActivity,
          date,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBestTimeResult(data);
      if (data.recommendedTime) {
        setTime(data.recommendedTime);
      }
    } catch {
      setErrorBanner('Could not fetch real forecast for time recommendation. Please retry.');
    } finally {
      setLoadingBestTime(false);
    }
  };

  // Step 5 -> Step 6: Request AI Suggestions into temporary review staging screen
  const handleRequestAiSuggestions = async () => {
    setLoadingAiSuggestions(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/alarm/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: selectedLocation.name,
          coordinates: selectedLocation.coordinates,
          date,
          time,
          activityType: effectiveActivity,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: BriefingResponse = await res.json();
      setAiBriefingMeta(json);
      setStagedSuggestions(
        (json.checklist || []).map((c, idx) => ({
          id: `stg-${Date.now()}-${idx}`,
          text: c.item,
          reason: c.reason,
          selected: true,
        }))
      );
      setAiDecision('reviewing');
    } catch {
      setErrorBanner('Unable to load forecast-backed suggestions right now. Your personal checklist is preserved.');
    } finally {
      setLoadingAiSuggestions(false);
    }
  };

  // Step 6: Confirm ONLY explicitly selected suggestions into the unified checklist
  const handleConfirmSelectedSuggestions = () => {
    const selectedItems = stagedSuggestions.filter((s) => s.selected && s.text.trim());
    setChecklist((prev) => {
      const existingLower = new Set(prev.map((p) => p.text.trim().toLowerCase()));
      const additions: ChecklistItemRecord[] = [];
      for (const s of selectedItems) {
        if (!existingLower.has(s.text.trim().toLowerCase())) {
          additions.push({
            id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: s.text.trim(),
            reason: s.reason,
            checked: false,
            source: 'ai',
          });
          existingLower.add(s.text.trim().toLowerCase());
        }
      }
      return [...prev, ...additions];
    });
    setAiDecision('confirmed');
    setFeedbackBanner(
      selectedItems.length > 0
        ? `Added ${selectedItems.length} selected suggestion(s) alongside your personal checklist.`
        : 'Kept only your personal checklist items.'
    );
  };

  // Step 7: Save or update reminder in SQLite
  const resetBuilder = () => {
    setEditingReminderId(null);
    setReminderTitle('');
    setDays([]);
    setAiDecision('pending');
    setStagedSuggestions([]);
    setAiBriefingMeta(null);
    setBestTimeResult(null);
  };

  const handleSaveReminder = async () => {
    setErrorBanner('');
    setSaving(true);
    try {
      const unlocked = await unlockAlarmAudio();
      setAudioUnlocked(unlocked);

      if (notificationsEnabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        setPermissionState(perm);
      }

      const computedTitle =
        reminderTitle.trim() || `${effectiveActivity} at ${selectedLocation.name}`;

      const record: UserReminder = {
        id: editingReminderId || `rem-${Date.now()}`,
        title: computedTitle,
        date: date || undefined,
        time,
        days,
        locationName: selectedLocation.name,
        locationFullName: selectedLocation.fullName,
        coordinates: selectedLocation.coordinates,
        activity: effectiveActivity,
        checklist,
        enabled: true,
        notificationsEnabled,
        mode: 'unified',
        lastTriggeredKey: undefined, // re-arm schedule cleanly when saved/rescheduled
        snoozeUntil: null,
      };

      const saved = await saveReminderToBackend(record);
      setReminders((prev) => {
        const exists = prev.some((r) => r.id === saved.id);
        return exists ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev];
      });

      setFeedbackBanner(
        editingReminderId
          ? `Updated "${saved.title}" (${saved.time} IST).`
          : `Saved "${saved.title}" for ${saved.time} IST!`
      );
      resetBuilder();
    } catch {
      setErrorBanner('Failed to save reminder to database. Please retry.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditExistingReminder = (rem: UserReminder) => {
    setEditingReminderId(rem.id);
    setReminderTitle(rem.title);
    const matchedAct = ACTIVITY_OPTIONS.find(
      (o) => o.label.toLowerCase() === (rem.activity || '').toLowerCase()
    );
    if (matchedAct) {
      setSelectedActivity(matchedAct.id);
      setCustomActivityText('');
    } else {
      setSelectedActivity('Custom');
      setCustomActivityText(rem.activity || '');
    }
    if (rem.locationName) {
      setSelectedLocation({
        name: rem.locationName,
        fullName: rem.locationFullName || rem.locationName,
        coordinates: rem.coordinates || activeCoordinates,
      });
      setLocationQuery(rem.locationName);
    }
    setDate(rem.date || '');
    setTime(rem.time);
    setDays(rem.days || []);
    setChecklist(rem.checklist || []);
    setNotificationsEnabled(rem.notificationsEnabled !== false);
    setAiDecision('pending');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleReminderEnabled = async (rem: UserReminder) => {
    const unlocked = await unlockAlarmAudio();
    setAudioUnlocked(unlocked);
    const updated: UserReminder = {
      ...rem,
      enabled: !rem.enabled,
      snoozeUntil: null,
      lastTriggeredKey: !rem.enabled ? undefined : rem.lastTriggeredKey,
    };
    await saveReminderToBackend(updated);
    setReminders((prev) => prev.map((r) => (r.id === rem.id ? updated : r)));
  };

  const handleToggleSavedChecklistItem = async (rem: UserReminder, itemId: string) => {
    const updated: UserReminder = {
      ...rem,
      checklist: rem.checklist.map((c) => (c.id === itemId ? { ...c, checked: !c.checked } : c)),
    };
    await saveReminderToBackend(updated);
    setReminders((prev) => prev.map((r) => (r.id === rem.id ? updated : r)));
  };

  const handleDeleteReminder = async (id: string) => {
    await deleteReminderFromBackend(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
    if (editingReminderId === id) resetBuilder();
  };

  const handleSetOneMinuteTest = async () => {
    const unlocked = await unlockAlarmAudio();
    setAudioUnlocked(unlocked);
    const plusOne = new Date(Date.now() + 60000);
    const ist = getISTDateAndTime(plusOne);
    setDate(ist.dateIso);
    setTime(ist.timeHHMM);
    setDays([]);
    if (!reminderTitle.trim()) {
      setReminderTitle(`${effectiveActivity} Quick Alarm`);
    }
    setFeedbackBanner(
      `Time set to ${ist.timeHHMM} IST (1 minute from now). Click "Save Reminder" to arm it!`
    );
  };

  const handleTestNotification = async () => {
    const unlocked = await unlockAlarmAudio();
    setAudioUnlocked(unlocked);
    const res = await dispatchBrowserNotification(
      'Vayu Sethu • Smart Alert Check',
      `Notifications active for ${selectedLocation.name} (${effectiveActivity}).`,
      'vayu-test-notif'
    );
    setPermissionState(res.permission);
    if (res.sent) {
      setFeedbackBanner('System notification sent! Permission is granted.');
      setErrorBanner('');
    } else {
      setErrorBanner(res.reason || 'Notification unavailable.');
    }
  };

  const handleTestAlarm = async () => {
    const unlocked = await unlockAlarmAudio();
    setAudioUnlocked(unlocked);
    const sample: UserReminder = {
      id: editingReminderId || `test-${Date.now()}`,
      title: reminderTitle.trim() || `${effectiveActivity} Test Alert`,
      date,
      time: getISTDateAndTime().timeHHMM,
      days,
      locationName: selectedLocation.name,
      coordinates: selectedLocation.coordinates,
      activity: effectiveActivity,
      checklist:
        checklist.length > 0
          ? checklist
          : [{ id: 'test-c1', text: 'Water bottle', checked: false, source: 'personal' }],
      enabled: true,
      notificationsEnabled: true,
      mode: 'unified',
    };
    onTriggerAlarmNow(sample);
  };

  const vibrationSupported = supportsVibration();

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <VayuContextHint
        hintId="smart-alerts-prep"
        title="How Smart Alerts preparation checklists work"
        message="Your personal checklist items are never overwritten. Review AI suggestions anytime and choose only the ones you want to add."
      />

      {/* 1. Device Readiness, Test Controls & Background Honesty Bar */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <VayuIllustration
              kind={
                (selectedActivity === 'jogging' || selectedActivity === 'running'
                  ? 'running'
                  : ['walking', 'cycling', 'commuting'].includes(selectedActivity)
                  ? selectedActivity
                  : 'checklist') as VayuIllustrationKind
              }
              className="w-12 h-12 rounded-2xl flex-shrink-0 hidden sm:block"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-mist text-teal-deep text-[11px] font-bold">
                  <BellRing className="w-3.5 h-3.5 text-teal-ocean" />
                  Smart Alerts &amp; Unified Checklist
                </span>
                <button
                  type="button"
                  onClick={() => setShowSetupInfo(!showSetupInfo)}
                  className="text-xs font-semibold text-teal-storm hover:text-teal-deep inline-flex items-center gap-1 underline"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>{showSetupInfo ? 'Hide setup info' : 'Notification & background limits'}</span>
                </button>
              </div>
              <p className="text-xs sm:text-sm text-teal-storm mt-1.5">
                Plan outings with one personal + AI-approved checklist and automatic alarm reminders.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSetOneMinuteTest}
              className="px-3 py-2 rounded-xl bg-teal-mist text-teal-deep text-xs font-bold hover:bg-teal-blueGrey/40 transition-colors"
            >
              +1 Min Quick Schedule
            </button>
            <button
              type="button"
              onClick={handleTestNotification}
              className="px-3 py-2 rounded-xl bg-white border border-teal-blueGrey text-teal-deep text-xs font-bold hover:bg-teal-cloudWhite transition-colors flex items-center gap-1.5"
            >
              <Bell className="w-3.5 h-3.5 text-teal-atmospheric" />
              <span>Test Notification</span>
            </button>
            <button
              type="button"
              onClick={handleTestAlarm}
              className="px-3.5 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean shadow-sm transition-colors flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Test Alarm</span>
            </button>
          </div>
        </div>

        {/* Status pills */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-teal-mist text-xs text-teal-storm">
          <span className="inline-flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-teal-atmospheric" />
            Notifications:{' '}
            <strong className="text-teal-deep capitalize">{permissionState}</strong>
            {permissionState === 'default' && (
              <button
                type="button"
                onClick={handleTestNotification}
                className="ml-1 text-teal-ocean underline font-semibold"
              >
                Enable
              </button>
            )}
          </span>
          <span className="text-teal-blueGrey">•</span>
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-teal-atmospheric" />
            Audio:{' '}
            <strong className="text-teal-deep">
              {audioUnlocked ? 'Unlocked & Ready' : 'Unlocks on tap / Save'}
            </strong>
          </span>
          <span className="text-teal-blueGrey">•</span>
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-teal-atmospheric" />
            Vibration:{' '}
            <strong className="text-teal-deep">
              {vibrationSupported ? 'Supported on device' : 'Not supported on this desktop/browser'}
            </strong>
          </span>
        </div>

        {showSetupInfo && (
          <div className="p-4 rounded-2xl bg-teal-mist/70 border border-teal-blueGrey/50 text-xs text-teal-deep space-y-1.5 leading-relaxed">
            <p>
              <strong>How alarms run reliably:</strong> While Vayu Sethu is open (in the active tab or a background tab), our Web Worker heartbeat checks your SQLite reminders every 5 seconds with a 15-minute catch-up window and fires the in-app overlay, audible chime, and Service Worker notification.
            </p>
            <p>
              <strong>Browser notification setup:</strong> If permission shows <em>denied</em>, click the lock/tune icon in your browser&apos;s address bar, set <em>Notifications → Allow</em>, and reload.
            </p>
            <p>
              <strong>Browser-closed limitation:</strong> Web apps cannot ring audio or run client timers after the browser app is completely closed without a server-side Web Push subscription over HTTPS with VAPID keys configured.
            </p>
          </div>
        )}

        {feedbackBanner && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{feedbackBanner}</span>
            </div>
            <button type="button" onClick={() => setFeedbackBanner('')} aria-label="Close notice">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-950 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button type="button" onClick={() => setErrorBanner('')} aria-label="Close error">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* 2. UNIFIED 7-STEP SMART ALERT & CHECKLIST BUILDER */}
      <section className="p-6 sm:p-8 rounded-3xl bg-white border border-teal-blueGrey/50 shadow-nature space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-teal-mist pb-4">
          <div>
            <h2
              className="text-xl sm:text-2xl font-bold text-teal-deep font-serif"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {editingReminderId ? 'Edit Smart Alert' : 'Create Smart Alert & Unified Checklist'}
            </h2>
            <p className="text-xs text-teal-storm mt-0.5">
              One seamless checklist combining your own items and optional forecast-backed suggestions you approve.
            </p>
          </div>
          {editingReminderId && (
            <button
              type="button"
              onClick={resetBuilder}
              className="text-xs font-semibold text-teal-storm hover:text-teal-deep underline"
            >
              Cancel Editing
            </button>
          )}
        </div>

        {/* STEP 1: CHOOSE ACTIVITY */}
        <div className="space-y-2.5">
          <label className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono block">
            Step 1 — Choose Activity
          </label>
          <div className="flex flex-wrap gap-2">
            {ACTIVITY_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedActivity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedActivity(opt.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all touch-manipulation ${
                    active
                      ? 'bg-teal-deep text-white border-teal-deep shadow-sm'
                      : 'bg-teal-cloudWhite text-teal-deep border-teal-blueGrey/50 hover:border-teal-atmospheric'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          {selectedActivity === 'Custom' && (
            <input
              type="text"
              value={customActivityText}
              onChange={(e) => setCustomActivityText(e.target.value)}
              placeholder="Enter custom activity (e.g. Dog Walk, Badminton, Market Visit)..."
              className="w-full sm:max-w-md px-3.5 py-2 rounded-xl border border-teal-deep bg-white text-xs text-teal-deep font-medium"
            />
          )}
        </div>

        {/* STEP 2: CHOOSE EXACT LOCATION (ANY PLACE VIA GEOCODE AUTOCOMPLETE) */}
        <div className="space-y-2.5 relative">
          <label className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono block">
            Step 2 — Choose Exact Destination or Area
          </label>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-7 relative">
              <Search className="w-4 h-4 text-teal-storm absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={locationQuery}
                onChange={(e) => {
                  setLocationQuery(e.target.value);
                  setShowLocationDropdown(true);
                }}
                onFocus={() => setShowLocationDropdown(true)}
                placeholder="Search any park, D-Mart, college, hospital, street, restaurant..."
                className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-xs sm:text-sm text-teal-deep font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-deep"
              />
              {searchingLocation && (
                <RefreshCw className="w-3.5 h-3.5 text-teal-atmospheric animate-spin absolute right-3 top-3" />
              )}

              {showLocationDropdown && (locationResults.length > 0 || savedPlaces.length > 0) && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setShowLocationDropdown(false)}
                  />
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-teal-blueGrey/60 rounded-2xl shadow-nature-lg z-30 max-h-64 overflow-y-auto divide-y divide-teal-mist">
                    {locationResults.length > 0 && (
                      <div>
                        <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-teal-storm bg-teal-cloudWhite">
                          Search Results
                        </div>
                        {locationResults.map((place, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setSelectedLocation(place);
                              setLocationQuery(place.name);
                              setShowLocationDropdown(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-teal-mist/60 flex flex-col"
                          >
                            <span className="font-bold text-teal-deep">{place.name}</span>
                            <span className="text-[11px] text-teal-storm truncate">
                              {place.fullName}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div>
                      <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-teal-storm bg-teal-cloudWhite">
                        Current & Saved Places
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLocation({
                            name: activeLocationName,
                            fullName: activeLocationName,
                            coordinates: activeCoordinates,
                          });
                          setLocationQuery(activeLocationName);
                          setShowLocationDropdown(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs font-semibold text-teal-deep hover:bg-teal-mist/60"
                      >
                        📍 Current Active Location ({activeLocationName})
                      </button>
                      {savedPlaces.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedLocation({
                              name: p.name,
                              fullName: p.address || p.name,
                              coordinates: p.coordinates,
                            });
                            setLocationQuery(p.name);
                            setShowLocationDropdown(false);
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs text-teal-storm hover:bg-teal-mist/60 hover:text-teal-deep"
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="md:col-span-5 px-3.5 py-2.5 rounded-xl bg-teal-mist/70 border border-teal-blueGrey/40 text-xs flex items-center gap-2">
              <MapPin className="w-4 h-4 text-teal-ocean flex-shrink-0" />
              <div className="min-w-0">
                <div className="font-bold text-teal-deep truncate">{selectedLocation.name}</div>
                <div className="text-[10px] font-mono text-teal-storm">
                  {selectedLocation.coordinates[0].toFixed(4)},{' '}
                  {selectedLocation.coordinates[1].toFixed(4)} (Exact forecast coordinates)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* STEP 3: DATE, EXACT TIME, RECURRING DAYS & BEST TIME SUGGESTION */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono">
              Step 3 — Date, Time & Recurring Days
            </label>
            <button
              type="button"
              onClick={handleRecommendBestTime}
              disabled={loadingBestTime}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-mist border border-teal-atmospheric/50 text-teal-deep text-xs font-bold hover:bg-teal-blueGrey/40 transition-colors"
            >
              {loadingBestTime ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-teal-ocean" />
              )}
              <span>Ask AI to Recommend Best Time</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-teal-storm mb-1">
                Date (Optional if recurring)
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Calendar className="w-3.5 h-3.5 text-teal-atmospheric absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-2 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-xs font-medium text-teal-deep"
                  />
                </div>
                {date && (
                  <button
                    type="button"
                    onClick={() => setDate('')}
                    className="px-2 py-2 rounded-xl text-[11px] text-teal-storm hover:text-teal-deep bg-teal-mist/60"
                    title="Clear date (use recurring days)"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-teal-storm mb-1">
                Alarm Time (IST) *
              </label>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-teal-atmospheric absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-xs font-mono font-bold text-teal-deep"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-teal-storm mb-1">
                Recurring Days
              </label>
              <div className="flex flex-wrap gap-1">
                {WEEKDAYS.map((day) => {
                  const active = days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setDays((prev) =>
                          active ? prev.filter((d) => d !== day) : [...prev, day]
                        )
                      }
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                        active
                          ? 'bg-teal-deep text-white border-teal-deep'
                          : 'bg-white text-teal-storm border-teal-blueGrey/50'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {bestTimeResult && (
            <div className="p-3.5 rounded-2xl bg-teal-mist/70 border border-teal-atmospheric/50 text-xs space-y-1">
              <div className="font-bold text-teal-deep flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>
                  Recommended Window: {bestTimeResult.recommendedLabel} (Forecast AQI ~
                  {bestTimeResult.estimatedAqi} • {bestTimeResult.weatherText})
                </span>
              </div>
              <p className="text-teal-storm">{bestTimeResult.reason}</p>
              <div className="text-[10px] font-mono text-teal-storm">
                Source: {bestTimeResult.dataSource || 'Open-Meteo Forecast'} • Applied automatically to alarm time
              </div>
            </div>
          )}
        </div>

        {/* STEP 4: UNIFIED CHECKLIST (PERSONAL ITEMS PROTECTED) */}
        <div className="space-y-3 pt-2 border-t border-teal-mist">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono">
              Step 4 — Your Unified Preparation Checklist ({checklist.length})
            </label>
            <span className="text-[11px] text-teal-storm">
              Personal items are always preserved and never overwritten by AI.
            </span>
          </div>

          <div className="space-y-2">
            {checklist.length === 0 ? (
              <p className="text-xs text-teal-storm italic p-3 rounded-xl bg-teal-cloudWhite border border-teal-mist">
                No items added yet. Add your personal checklist items below.
              </p>
            ) : (
              checklist.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-2.5 sm:p-3 rounded-2xl bg-teal-cloudWhite border border-teal-blueGrey/40 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        setChecklist((prev) =>
                          prev.map((c) =>
                            c.id === item.id ? { ...c, checked: !c.checked } : c
                          )
                        )
                      }
                      aria-label="Toggle checklist item"
                      aria-pressed={item.checked}
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                        item.checked
                          ? 'bg-teal-deep border-teal-deep text-white shadow-sm'
                          : 'bg-white border-teal-atmospheric/70 text-transparent hover:border-teal-deep'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </button>

                    {editingItemId === item.id ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingItemText}
                          onChange={(e) => setEditingItemText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEditChecklistItem(item.id);
                            }
                          }}
                          className="flex-1 px-2.5 py-1 rounded-lg border border-teal-deep bg-white text-xs text-teal-deep"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditChecklistItem(item.id)}
                          className="px-2 py-1 rounded-lg bg-teal-deep text-white text-[11px] font-bold"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="min-w-0 flex-1">
                        <span
                          className={`text-xs sm:text-sm font-medium block truncate ${
                            item.checked ? 'line-through text-teal-storm' : 'text-teal-deep'
                          }`}
                        >
                          {item.text}
                        </span>
                        {item.reason && (
                          <span className="text-[10px] text-teal-storm block truncate">
                            {item.reason}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <span
                      className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded ${
                        item.source === 'ai'
                          ? 'bg-teal-mist text-teal-ocean font-bold'
                          : 'bg-white border border-teal-blueGrey/50 text-teal-storm'
                      }`}
                    >
                      {item.source === 'ai' ? 'AI Added' : 'Personal'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMoveChecklistItem(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 text-teal-storm hover:text-teal-deep disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveChecklistItem(idx, 1)}
                      disabled={idx === checklist.length - 1}
                      className="p-1 text-teal-storm hover:text-teal-deep disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItemId(item.id);
                        setEditingItemText(item.text);
                      }}
                      className="p-1 text-teal-storm hover:text-teal-deep"
                      title="Edit item"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setChecklist((prev) => prev.filter((c) => c.id !== item.id))
                      }
                      className="p-1 text-teal-storm hover:text-rose-600"
                      title="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newPersonalItem}
              onChange={(e) => setNewPersonalItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPersonalItem();
                }
              }}
              placeholder="Add personal checklist item (e.g. House keys, Water bottle, Inhaler)..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-teal-blueGrey/60 bg-white text-xs sm:text-sm text-teal-deep"
            />
            <button
              type="button"
              onClick={handleAddPersonalItem}
              className="px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* STEP 5: FRIENDLY AI SUGGESTION PROMPT */}
        <div className="p-4 sm:p-5 rounded-2xl bg-teal-mist/60 border border-teal-blueGrey/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-deep text-white flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-teal-deep">
                Would you like a few suggestions to help you prepare for your outing?
              </p>
              <p className="text-xs text-teal-storm mt-0.5">
                Tailored to {effectiveActivity}, {selectedLocation.name} ({time}), real weather &amp; air quality.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleRequestAiSuggestions}
              disabled={loadingAiSuggestions}
              className="px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean shadow-sm flex items-center gap-1.5"
            >
              {loadingAiSuggestions ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Yes, suggest some</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAiDecision('declined');
                setStagedSuggestions([]);
              }}
              className={`px-4 py-2 rounded-xl border text-xs font-bold transition-colors ${
                aiDecision === 'declined'
                  ? 'bg-teal-deep text-white border-teal-deep'
                  : 'bg-white text-teal-deep border-teal-blueGrey hover:bg-teal-cloudWhite'
              }`}
            >
              No, continue
            </button>
          </div>
        </div>

        {/* STEP 6: TEMPORARY AI SUGGESTION REVIEW SCREEN (NEVER AUTO-ADDED) */}
        {aiDecision === 'reviewing' && (
          <div className="p-5 sm:p-6 rounded-3xl bg-amber-50/50 border-2 border-teal-atmospheric/60 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-teal-blueGrey/40">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-950 mb-1.5">
                  These suggestions have not been added to your checklist yet.
                </div>
                <h3 className="text-lg font-bold font-serif text-teal-deep">
                  AI Preparation Suggestions
                </h3>
                <p className="text-xs text-teal-storm mt-0.5">
                  Activity: <strong>{effectiveActivity}</strong> • Location:{' '}
                  <strong>{selectedLocation.name}</strong> • Time: <strong>{time}</strong>
                  {aiBriefingMeta?.currentAqi != null && (
                    <> • Forecast AQI: ~{aiBriefingMeta.currentAqi}</>
                  )}
                  {aiBriefingMeta?.departureWeather?.weatherText && (
                    <> • {aiBriefingMeta.departureWeather.weatherText}</>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setAiDecision('pending')}
                className="text-xs font-semibold text-teal-storm hover:text-teal-deep"
              >
                Close Review
              </button>
            </div>

            <div className="space-y-2">
              {stagedSuggestions.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-2xl border flex items-start justify-between gap-3 transition-colors ${
                    item.selected
                      ? 'bg-white border-teal-ocean shadow-sm'
                      : 'bg-white/60 border-teal-blueGrey/40 opacity-65'
                  }`}
                >
                  <div className="flex items-start gap-2.5 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        setStagedSuggestions((prev) =>
                          prev.map((s) =>
                            s.id === item.id ? { ...s, selected: !s.selected } : s
                          )
                        )
                      }
                      className="mt-0.5 text-teal-deep flex-shrink-0"
                    >
                      {item.selected ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4 text-teal-storm" />
                      )}
                    </button>

                    {editingStageId === item.id ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingStageText}
                          onChange={(e) => setEditingStageText(e.target.value)}
                          className="flex-1 px-2.5 py-1 rounded-lg border border-teal-deep text-xs text-teal-deep"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingStageText.trim()) {
                              setStagedSuggestions((prev) =>
                                prev.map((s) =>
                                  s.id === item.id
                                    ? { ...s, text: editingStageText.trim() }
                                    : s
                                )
                              );
                            }
                            setEditingStageId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-teal-deep text-white text-[11px] font-bold"
                        >
                          Done
                        </button>
                      </div>
                    ) : (
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold text-teal-deep">
                          {item.text}
                        </div>
                        <div className="text-[11px] text-teal-storm">{item.reason}</div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStageId(item.id);
                        setEditingStageText(item.text);
                      }}
                      className="p-1 text-teal-storm hover:text-teal-deep"
                      title="Edit suggestion"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStagedSuggestions((prev) =>
                          prev.filter((s) => s.id !== item.id)
                        )
                      }
                      className="p-1 text-teal-storm hover:text-rose-600"
                      title="Remove suggestion"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add own suggestion while reviewing */}
            <div className="flex gap-2">
              <input
                type="text"
                value={newStageText}
                onChange={(e) => setNewStageText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newStageText.trim()) {
                    e.preventDefault();
                    setStagedSuggestions((prev) => [
                      ...prev,
                      {
                        id: `stg-custom-${Date.now()}`,
                        text: newStageText.trim(),
                        reason: 'Added by you during review',
                        selected: true,
                      },
                    ]);
                    setNewStageText('');
                  }
                }}
                placeholder="Add another item to review before confirming..."
                className="flex-1 px-3 py-2 rounded-xl border border-teal-blueGrey/60 bg-white text-xs text-teal-deep"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newStageText.trim()) return;
                  setStagedSuggestions((prev) => [
                    ...prev,
                    {
                      id: `stg-custom-${Date.now()}`,
                      text: newStageText.trim(),
                      reason: 'Added by you during review',
                      selected: true,
                    },
                  ]);
                  setNewStageText('');
                }}
                className="px-3 py-2 rounded-xl bg-white border border-teal-deep text-teal-deep text-xs font-bold"
              >
                + Add
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-[11px] font-mono text-teal-storm">
                Source: {aiBriefingMeta?.dataSource || 'Open-Meteo Forecast'}
              </span>
              <button
                type="button"
                onClick={handleConfirmSelectedSuggestions}
                className="px-5 py-2.5 rounded-xl bg-teal-deep text-white text-xs font-bold uppercase tracking-wider hover:bg-teal-ocean shadow-sm flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>
                  Confirm &amp; Add Selected (
                  {stagedSuggestions.filter((s) => s.selected).length})
                </span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 7: FINAL REMINDER TITLE & SAVE */}
        <div className="pt-4 border-t border-teal-mist flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex-1 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-teal-deep font-mono">
              Reminder Title &amp; Save
            </label>
            <input
              type="text"
              value={reminderTitle}
              onChange={(e) => setReminderTitle(e.target.value)}
              placeholder={`${effectiveActivity} at ${selectedLocation.name}`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-sm font-medium text-teal-deep"
            />
            <label className="inline-flex items-center gap-2 text-xs text-teal-storm cursor-pointer">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="accent-[#073B4C]"
              />
              <span>Send browser notification &amp; sound alarm when due</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleSaveReminder}
            disabled={saving || !time}
            className="px-6 py-3 rounded-2xl bg-teal-deep text-white text-sm font-bold hover:bg-teal-ocean shadow-nature transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <BellRing className="w-4 h-4" />
            <span>{editingReminderId ? 'Update Reminder' : 'Save Reminder'}</span>
          </button>
        </div>
      </section>

      {/* 3. UPCOMING & SAVED REMINDERS LIST (PERSISTED IN SQLITE) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3
            className="text-lg sm:text-xl font-bold font-serif text-teal-deep"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Upcoming &amp; Saved Alerts ({reminders.length})
          </h3>
          <span className="text-[11px] font-mono text-teal-storm">
            Persisted in SQLite • IST (Asia/Kolkata)
          </span>
        </div>

        {loadingReminders ? (
          <div className="p-6 rounded-3xl bg-white border border-teal-mist animate-pulse h-28" />
        ) : reminders.length === 0 ? (
          <div className="p-8 rounded-3xl bg-white border border-teal-blueGrey/40 text-center space-y-2">
            <Bell className="w-8 h-8 text-teal-atmospheric mx-auto" />
            <p className="text-sm font-bold text-teal-deep">No reminders scheduled yet</p>
            <p className="text-xs text-teal-storm max-w-md mx-auto">
              Configure your activity, exact destination, time, and unified checklist above—or transfer one straight from Health Advisory.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reminders.map((r) => {
              const statusLabel = getReminderStatusLabel(r);
              return (
                <div
                  key={r.id}
                  id={`reminder-card-${r.id}`}
                  className={`p-5 rounded-3xl border transition-all space-y-3 ${
                    r.enabled
                      ? 'bg-white border-teal-blueGrey/60 shadow-nature-sm'
                      : 'bg-teal-cloudWhite border-teal-mist opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-serif font-bold text-lg text-teal-deep">
                          {r.title}
                        </span>
                        <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-teal-mist text-teal-deep">
                          {r.time} IST
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            statusLabel.startsWith('In ') || statusLabel === 'Due now'
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                              : statusLabel.startsWith('Snoozed')
                              ? 'bg-amber-50 text-amber-900 border border-amber-200'
                              : 'bg-teal-cloudWhite text-teal-storm border border-teal-mist'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-teal-storm">
                        {r.activity && <span className="font-medium">{r.activity}</span>}
                        {r.locationName && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-teal-atmospheric" />
                            {r.locationName}
                          </span>
                        )}
                        {r.date && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-teal-atmospheric" />
                            {r.date}
                          </span>
                        )}
                        {r.days && r.days.length > 0 && <span>Repeats: {r.days.join(', ')}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onTriggerAlarmNow(r)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-mist text-teal-deep hover:bg-teal-blueGrey/50"
                        title="Test this alarm now"
                      >
                        Ring Now
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleReminderEnabled(r)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                          r.enabled
                            ? 'bg-teal-deep text-white border-teal-deep'
                            : 'bg-white text-teal-storm border-teal-blueGrey'
                        }`}
                      >
                        {r.enabled ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditExistingReminder(r)}
                        className="p-1.5 text-teal-storm hover:text-teal-deep"
                        title="Edit & reschedule"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReminder(r.id)}
                        className="p-1.5 text-teal-storm hover:text-rose-600"
                        title="Delete reminder"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {r.checklist && r.checklist.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-teal-mist">
                      {r.checklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleToggleSavedChecklistItem(r, item.id)}
                          className={`px-3 py-2 rounded-xl border text-left text-xs flex items-center gap-2 transition-colors ${
                            item.checked
                              ? 'bg-teal-cloudWhite border-teal-mist text-teal-storm line-through'
                              : 'bg-white border-teal-blueGrey/40 text-teal-deep hover:border-teal-atmospheric'
                          }`}
                        >
                          {item.checked ? (
                            <CheckSquare className="w-3.5 h-3.5 text-teal-deep flex-shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-teal-atmospheric flex-shrink-0" />
                          )}
                          <span className="truncate flex-1">{item.text}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

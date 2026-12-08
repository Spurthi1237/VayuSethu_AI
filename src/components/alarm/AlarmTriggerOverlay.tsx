import React from 'react';
import {
  BellRing,
  MapPin,
  Clock,
  CheckSquare,
  Square,
  Volume2,
  Smartphone,
  CheckCircle2,
  AlarmClockOff,
  ListChecks,
} from 'lucide-react';
import type { UserReminder } from '../../utils/smartAlarm';
import { VayuAvatar } from '../ai/VayuAvatar';
import { supportsVibration } from '../../utils/alarmSound';

interface AlarmTriggerOverlayProps {
  reminder: UserReminder | null;
  audioBlocked?: boolean;
  onUnlockAudio?: () => Promise<void> | void;
  onSnooze: (minutes: number) => void;
  onDismiss: () => void;
  onViewChecklist: (reminder: UserReminder) => void;
  onToggleChecklistItem: (itemId: string) => void;
}

export const AlarmTriggerOverlay: React.FC<AlarmTriggerOverlayProps> = ({
  reminder,
  audioBlocked = false,
  onUnlockAudio,
  onSnooze,
  onDismiss,
  onViewChecklist,
  onToggleChecklistItem,
}) => {
  if (!reminder) return null;

  const hasVibration = supportsVibration();
  const activityLabel = reminder.activity
    ? reminder.activity.toLowerCase()
    : reminder.title.toLowerCase();

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#04222C]/85 backdrop-blur-md animate-in fade-in duration-200"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="vayu-alarm-heading"
    >
      <div className="bg-white border-2 border-teal-deep rounded-3xl sm:rounded-4xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col">
        {/* Ringing Header */}
        <div className="p-6 bg-gradient-to-br from-[#073B4C] to-[#0B5265] text-white flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-mono uppercase tracking-wider font-bold">
              <BellRing className="w-3.5 h-3.5 animate-bounce text-amber-300" />
              <span>Vayu Smart Alert</span>
            </div>
            <h2
              id="vayu-alarm-heading"
              className="text-xl sm:text-2xl font-bold font-serif leading-snug"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Time to get ready for {activityLabel}!
            </h2>
          </div>

          <div className="flex-shrink-0">
            <VayuAvatar
              mood="happy"
              size="sm"
              onClick={() => onUnlockAudio && onUnlockAudio()}
            />
          </div>
        </div>

        {/* Details & Checklist */}
        <div className="p-6 space-y-4 text-teal-deep max-h-[58vh] overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-teal-storm">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-mist border border-teal-blueGrey/40 text-teal-deep font-bold">
              <Clock className="w-3.5 h-3.5 text-teal-atmospheric" />
              {reminder.time}
            </span>
            <span className="font-bold text-teal-deep text-sm">{reminder.title}</span>
            {reminder.locationName && (
              <span className="inline-flex items-center gap-1 text-teal-deep">
                <MapPin className="w-3.5 h-3.5 text-teal-atmospheric" />
                {reminder.locationName}
              </span>
            )}
          </div>

          {audioBlocked && (
            <button
              type="button"
              onClick={() => onUnlockAudio && onUnlockAudio()}
              className="w-full p-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold flex items-center justify-center gap-2 hover:bg-amber-100 transition-colors"
            >
              <Volume2 className="w-4 h-4 text-amber-700 animate-pulse" />
              <span>Browser paused autoplay sound — Tap to play alarm chime</span>
            </button>
          )}

          {/* Interactive Preparation Checklist */}
          {reminder.checklist && reminder.checklist.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase font-bold tracking-wider text-teal-storm block">
                Preparation Checklist ({reminder.checklist.filter((i) => i.checked).length}/
                {reminder.checklist.length})
              </span>
              <div className="space-y-2">
                {reminder.checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onToggleChecklistItem(item.id)}
                    className={`w-full p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                      item.checked
                        ? 'bg-teal-cloudWhite border-teal-mist text-teal-storm line-through'
                        : 'bg-white border-teal-blueGrey/60 text-teal-deep hover:border-teal-deep'
                    }`}
                  >
                    {item.checked ? (
                      <CheckSquare className="w-4 h-4 text-teal-deep flex-shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-teal-atmospheric flex-shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-semibold">{item.text}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Audio & Vibration Status Strip */}
          <div className="p-3 rounded-2xl bg-teal-cloudWhite border border-teal-mist flex flex-wrap items-center justify-between gap-2 text-[11px] text-teal-storm">
            <button
              type="button"
              onClick={() => onUnlockAudio && onUnlockAudio()}
              className="flex items-center gap-1.5 text-teal-deep font-semibold hover:underline"
            >
              <Volume2 className="w-3.5 h-3.5 text-teal-atmospheric" />
              <span>{audioBlocked ? 'Tap to start chime' : 'Audible chime ringing'}</span>
            </button>
            <span className="flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5 text-teal-atmospheric" />
              <span>
                {hasVibration ? 'Device vibration active' : 'Vibration unsupported on desktop'}
              </span>
            </span>
          </div>
        </div>

        {/* Action Buttons: Snooze, View Checklist, Dismiss */}
        <div className="p-5 border-t border-teal-mist bg-teal-cloudWhite space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSnooze(5)}
              className="py-3 px-4 rounded-2xl bg-white border border-teal-deep text-teal-deep text-xs sm:text-sm font-bold hover:bg-teal-mist transition-all shadow-sm flex items-center justify-center gap-1.5"
            >
              <Clock className="w-4 h-4" />
              <span>Snooze 5 min</span>
            </button>

            <button
              type="button"
              onClick={() => onViewChecklist(reminder)}
              className="py-3 px-4 rounded-2xl bg-white border border-teal-blueGrey text-teal-deep text-xs sm:text-sm font-bold hover:bg-teal-mist transition-all shadow-sm flex items-center justify-center gap-1.5"
            >
              <ListChecks className="w-4 h-4 text-teal-atmospheric" />
              <span>View Checklist</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onDismiss}
              className="py-3 px-4 rounded-2xl bg-teal-deep text-white text-xs sm:text-sm font-bold hover:bg-teal-ocean transition-all shadow-nature flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              <span>I&apos;m Ready</span>
            </button>

            <button
              type="button"
              onClick={onDismiss}
              className="py-3 px-4 rounded-2xl bg-white border border-rose-200 text-rose-700 text-xs sm:text-sm font-bold hover:bg-rose-50 transition-all flex items-center justify-center gap-1.5"
            >
              <AlarmClockOff className="w-4 h-4" />
              <span>Dismiss</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

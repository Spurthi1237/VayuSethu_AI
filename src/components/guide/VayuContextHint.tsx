import React, { useState } from 'react';
import { X, HelpCircle } from 'lucide-react';
import { VayuAvatar } from '../ai/VayuAvatar';

const HINTS_DISABLED_KEY = 'vayu_sethu_hints_disabled_v1';
const DISMISSED_HINTS_KEY = 'vayu_sethu_hints_dismissed_v1';

function readDismissedMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(DISMISSED_HINTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function areAllHintsDisabled(): boolean {
  try {
    return localStorage.getItem(HINTS_DISABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

interface VayuContextHintProps {
  hintId: string;
  title: string;
  message: string;
  learnMorePrompt?: string;
  onAskVayu?: (prompt: string) => void;
}

export const VayuContextHint: React.FC<VayuContextHintProps> = ({
  hintId,
  title,
  message,
  learnMorePrompt,
  onAskVayu,
}) => {
  const [hidden, setHidden] = useState<boolean>(() => {
    if (areAllHintsDisabled()) return true;
    const map = readDismissedMap();
    return Boolean(map[hintId]);
  });

  if (hidden) return null;

  const handleDismiss = () => {
    setHidden(true);
    try {
      const next = { ...readDismissedMap(), [hintId]: true };
      localStorage.setItem(DISMISSED_HINTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleDisableAll = () => {
    setHidden(true);
    try {
      localStorage.setItem(HINTS_DISABLED_KEY, 'true');
    } catch {
      // Ignore storage error
    }
  };

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-teal-blueGrey/60 shadow-nature-sm flex items-start justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div className="flex-shrink-0 pt-0.5">
          <VayuAvatar mood="idle" size="sm" interactive={false} />
        </div>
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-bold text-teal-deep flex items-center gap-1.5">
            <span>{title}</span>
          </div>
          <p className="text-xs text-teal-storm leading-relaxed">{message}</p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {learnMorePrompt && onAskVayu && (
              <button
                type="button"
                onClick={() => onAskVayu(learnMorePrompt)}
                className="text-[11px] font-bold text-teal-ocean hover:text-teal-deep inline-flex items-center gap-1"
              >
                <HelpCircle className="w-3 h-3" />
                <span>What does this mean?</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDisableAll}
              className="text-[11px] text-teal-storm/80 hover:text-teal-deep underline"
            >
              Disable tips
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss tip"
        className="p-1 rounded-lg text-teal-storm hover:text-teal-deep hover:bg-teal-mist/50 flex-shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

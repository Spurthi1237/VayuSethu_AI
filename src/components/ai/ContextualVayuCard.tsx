import React, { useState } from 'react';
import { X, MessageCircle, Sparkles } from 'lucide-react';
import { VayuAvatar, type VayuMood } from './VayuAvatar';

interface ContextualVayuCardProps {
  mood?: VayuMood;
  title: string;
  message: string;
  quickPrompts?: string[];
  onAskVayu: (prompt: string) => void;
  dismissible?: boolean;
  className?: string;
}

export const ContextualVayuCard: React.FC<ContextualVayuCardProps> = ({
  mood = 'idle',
  title,
  message,
  quickPrompts = [
    'Is it okay to go outside?',
    'Should I wear a mask?',
    'Should I carry an umbrella?',
  ],
  onAskVayu,
  dismissible = true,
  className = '',
}) => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div
      className={`p-4 sm:p-5 rounded-3xl bg-teal-cloudWhite border border-teal-mist shadow-nature-sm flex flex-col sm:flex-row items-start sm:items-center gap-4 relative transition-all animate-in fade-in duration-300 ${className}`}
    >
      {dismissible && (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss Vayu tip"
          className="absolute top-3 right-3 p-1.5 rounded-xl text-teal-storm hover:text-teal-deep hover:bg-teal-mist/50 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className="flex-shrink-0">
        <VayuAvatar mood={mood} size="md" onClick={() => onAskVayu(quickPrompts[0] || 'Explain current conditions')} />
      </div>

      <div className="flex-1 min-w-0 pr-6 space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-deep text-white font-bold">
            <Sparkles className="w-3 h-3 text-teal-mist" />
            Vayu Assistant
          </span>
          <h4 className="font-serif font-bold text-sm sm:text-base text-teal-deep">
            {title}
          </h4>
        </div>

        <p className="text-xs sm:text-sm text-teal-storm leading-relaxed">
          {message}
        </p>

        {/* Quick Action Prompts */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onAskVayu(prompt)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-teal-blueGrey/60 hover:border-teal-deep text-[11px] font-medium text-teal-deep transition-all shadow-sm touch-manipulation"
            >
              <MessageCircle className="w-3 h-3 text-teal-atmospheric" />
              <span>{prompt}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

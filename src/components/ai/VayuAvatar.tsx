import React, { useState } from 'react';

export type VayuMood =
  | 'idle'
  | 'happy'
  | 'thinking'
  | 'speaking'
  | 'concerned'
  | 'listening'
  | 'tour';

interface VayuAvatarProps {
  mood?: VayuMood;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  interactive?: boolean;
  className?: string;
  onClick?: () => void;
}

export const VayuAvatar: React.FC<VayuAvatarProps> = ({
  mood = 'idle',
  size = 'md',
  interactive = true,
  className = "",
  onClick,
}) => {
  const [isWinking, setIsWinking] = useState(false);

  // Dimension scaling
  const sizeClasses = {
    sm: 'w-10 h-10',
    md: 'w-16 h-16',
    lg: 'w-24 h-24',
    xl: 'w-32 h-32',
  }[size];

  const handleClick = () => {
    if (interactive) {
      setIsWinking(true);
      setTimeout(() => setIsWinking(false), 800);
      if (onClick) onClick();
    }
  };

  return (
    <div 
      onClick={handleClick}
      className={`relative inline-flex items-center justify-center select-none ${sizeClasses} ${
        interactive ? 'cursor-pointer hover:scale-105 active:scale-95 transition-transform' : ''
      } ${className}`}
      title="Vayu — Your Environmental AI Companion"
    >
      {/* Ambient Breathing Cloud Aura */}
      <div 
        className={`absolute inset-0 rounded-full blur-xl transition-all duration-500 ${
          mood === 'thinking' 
            ? 'bg-teal-atmospheric/40 animate-pulse' 
            : mood === 'happy'
            ? 'bg-emerald-400/30'
            : mood === 'concerned'
            ? 'bg-amber-400/25'
            : 'bg-teal-mist/50'
        }`}
      />

      {/* Floating Animated Character Body */}
      <div className="relative w-full h-full animate-mascot-float">
        <svg 
          viewBox="0 0 120 120" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full filter drop-shadow-md"
        >
          <defs>
            {/* Ethereal Vayu Gradient */}
            <linearGradient id="vayuCloudGrad" x1="20%" y1="10%" x2="80%" y2="90%">
              <stop offset="0%" stopColor="#F5F7F6" />
              <stop offset="60%" stopColor="#DCE8E9" />
              <stop offset="100%" stopColor="#B6C9CE" />
            </linearGradient>

            <linearGradient id="vayuBreezeWing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#508F9F" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#003F50" stopOpacity="0.6" />
            </linearGradient>

            <linearGradient id="vayuThinkingRing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#508F9F" />
              <stop offset="100%" stopColor="#003F50" />
            </linearGradient>
          </defs>

          {/* Whimsical Breeze Antenna / Sprout on Head */}
          <path 
            d="M 60 26 C 58 14, 70 8, 76 14 C 82 20, 72 24, 60 26 Z" 
            fill="url(#vayuBreezeWing)" 
          />
          <path 
            d="M 60 26 C 60 16, 52 12, 48 16 C 44 20, 52 24, 60 26 Z" 
            fill="#508F9F" 
            opacity="0.7"
          />

          {/* Thinking Orbit Rings (active when mood === 'thinking') */}
          {mood === 'thinking' && (
            <circle
              cx="60"
              cy="60"
              r="48"
              stroke="url(#vayuThinkingRing)"
              strokeWidth="2"
              strokeDasharray="8 12"
              className="animate-spin"
              style={{ animationDuration: '6s', transformOrigin: '60px 60px' }}
            />
          )}

          {/* Listening Pulse Rings */}
          {mood === 'listening' && (
            <circle
              cx="60"
              cy="62"
              r="47"
              stroke="#508F9F"
              strokeWidth="2"
              strokeDasharray="6 6"
              className="animate-pulse"
            />
          )}

          {/* Friendly Cloud Body Puffs */}
          <circle cx="60" cy="62" r="34" fill="url(#vayuCloudGrad)" />
          <circle cx="34" cy="68" r="18" fill="url(#vayuCloudGrad)" />
          <circle cx="86" cy="68" r="18" fill="url(#vayuCloudGrad)" />
          <circle cx="60" cy="80" r="16" fill="url(#vayuCloudGrad)" />

          {/* Tour Guiding Wave Gesture Puff */}
          {mood === 'tour' && (
            <g>
              <circle cx="101" cy="54" r="7.5" fill="url(#vayuCloudGrad)" stroke="#508F9F" strokeWidth="1.2" />
              <path d="M 105 42 L 111 36 M 109 49 L 116 46" stroke="#508F9F" strokeWidth="2" strokeLinecap="round" />
            </g>
          )}

          {/* Sleek Teal Companion Headset Band & Earpiece */}
          <path
            d="M 55 28 C 79 25, 97 41, 96 63"
            stroke="#508F9F"
            strokeWidth="4.2"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="94" cy="62" rx="7" ry="9" fill="#508F9F" stroke="#003F50" strokeWidth="1.4" />
          <ellipse cx="95.5" cy="62" rx="4" ry="5.5" fill="#B6C9CE" />
          <path
            d="M 92 70 C 86 77, 77 79, 69 78"
            stroke="#003F50"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="67" cy="78" rx="3.8" ry="2.6" fill="#003F50" />

          {/* Cute Rosy Cheeks */}
          <ellipse cx="41" cy="69" rx="5.5" ry="3.4" fill="#F29C9F" opacity={mood === 'happy' || mood === 'tour' ? 0.65 : 0.45} />
          <ellipse cx="79" cy="69" rx="5.5" ry="3.4" fill="#F29C9F" opacity={mood === 'happy' || mood === 'tour' ? 0.65 : 0.45} />

          {/* EYES */}
          <g className="animate-mascot-blink">
            {isWinking ? (
              <>
                {/* Winking right eye, open left eye */}
                <circle cx="49" cy="58" r="4.2" fill="#003F50" />
                <circle cx="50.5" cy="56.5" r="1.5" fill="#FFFFFF" />
                <path d="M 68 59 Q 73 54 78 59" stroke="#003F50" strokeWidth="2.5" strokeLinecap="round" />
              </>
            ) : mood === 'thinking' ? (
              <>
                {/* Eyes looking thoughtfully up and right */}
                <circle cx="51" cy="54" r="4.2" fill="#003F50" />
                <circle cx="52.5" cy="52.5" r="1.5" fill="#FFFFFF" />
                <circle cx="73" cy="54" r="4.2" fill="#003F50" />
                <circle cx="74.5" cy="52.5" r="1.5" fill="#FFFFFF" />
              </>
            ) : mood === 'happy' ? (
              <>
                {/* Cheerful inverted arch eyes */}
                <path d="M 44 60 Q 49 53 54 60" stroke="#003F50" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M 66 60 Q 71 53 76 60" stroke="#003F50" strokeWidth="3" strokeLinecap="round" fill="none" />
              </>
            ) : mood === 'concerned' ? (
              <>
                {/* Attentive, slightly wider eyes with slight brow furrow */}
                <circle cx="48" cy="58" r="4.5" fill="#003F50" />
                <circle cx="49.5" cy="56.5" r="1.8" fill="#FFFFFF" />
                <circle cx="72" cy="58" r="4.5" fill="#003F50" />
                <circle cx="73.5" cy="56.5" r="1.8" fill="#FFFFFF" />
                <path d="M 44 51 Q 48 53 52 52" stroke="#406070" strokeWidth="1.8" strokeLinecap="round" fill="none" />
                <path d="M 68 52 Q 72 53 76 51" stroke="#406070" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                {/* Friendly standard open eyes with sparkle */}
                <circle cx="48" cy="58" r="4" fill="#003F50" />
                <circle cx="49.5" cy="56.5" r="1.5" fill="#FFFFFF" />
                <circle cx="72" cy="58" r="4" fill="#003F50" />
                <circle cx="73.5" cy="56.5" r="1.5" fill="#FFFFFF" />
              </>
            )}
          </g>

          {/* MOUTH */}
          {mood === 'happy' ? (
            <path d="M 54 69 Q 60 76 66 69" stroke="#003F50" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          ) : mood === 'speaking' ? (
            <>
              <ellipse cx="60" cy="70" rx="4.2" ry="3.4" fill="#073B4C" />
              <path d="M 96 56 Q 103 60 96 66" stroke="#568A9A" strokeWidth="2" strokeLinecap="round" fill="none" />
              <path d="M 102 52 Q 111 60 102 70" stroke="#B9CFD7" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            </>
          ) : mood === 'thinking' ? (
            <ellipse cx="60" cy="70" rx="2.5" ry="3" fill="#003F50" />
          ) : mood === 'concerned' ? (
            <path d="M 55 72 Q 60 68 65 72" stroke="#003F50" strokeWidth="2" strokeLinecap="round" fill="none" />
          ) : (
            <path d="M 55 69 Q 60 74 65 69" stroke="#003F50" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          )}

          {/* Little Floating Wind Wisps Behind Mascot */}
          <path 
            d="M 22 82 C 16 84, 18 90, 24 90 C 30 90, 32 86, 26 84" 
            stroke="#508F9F" 
            strokeWidth="1.5" 
            strokeLinecap="round" 
            opacity="0.6" 
          />
          <path 
            d="M 98 82 C 104 84, 102 90, 96 90 C 90 90, 88 86, 94 84" 
            stroke="#508F9F" 
            strokeWidth="1.5" 
            strokeLinecap="round" 
            opacity="0.6" 
          />
        </svg>
      </div>
    </div>
  );
};

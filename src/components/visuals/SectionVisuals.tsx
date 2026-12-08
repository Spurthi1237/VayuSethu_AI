import React from 'react';

interface VisualProps {
  className?: string;
}

/**
 * Modest atmospheric clouds & skyline visual in Deep Teal / Mist palette
 */
export const AirAtmosphereVisual: React.FC<VisualProps> = ({ className = 'w-24 h-20' }) => (
  <svg viewBox="0 0 120 90" fill="none" className={className} aria-hidden="true">
    <rect width="120" height="90" rx="16" fill="#DCE8E9" fillOpacity="0.6" />
    <circle cx="88" cy="26" r="14" fill="#508F9F" fillOpacity="0.25" />
    <path d="M22 58 C14 58, 10 50, 16 44 C20 35, 34 34, 42 40 C49 30, 66 31, 72 42 C82 40, 90 47, 88 56 C86 60, 80 62, 74 62 L26 62 Z" fill="#FFFFFF" />
    <path d="M16 74 Q 44 68 72 74 T 106 72" stroke="#406070" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.4" />
    <path d="M26 80 Q 52 75 84 80" stroke="#003F50" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.3" />
  </svg>
);

/**
 * Tree-lined road & cycling route visual
 */
export const CleanRouteVisual: React.FC<VisualProps> = ({ className = 'w-24 h-20' }) => (
  <svg viewBox="0 0 120 90" fill="none" className={className} aria-hidden="true">
    <rect width="120" height="90" rx="16" fill="#DCE8E9" fillOpacity="0.65" />
    <path d="M18 76 C 36 52, 62 62, 86 26" stroke="#003F50" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 0" />
    <path d="M18 76 C 36 52, 62 62, 86 26" stroke="#F5F7F6" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="4 5" />
    <circle cx="18" cy="76" r="5" fill="#003F50" stroke="#FFFFFF" strokeWidth="2" />
    <circle cx="86" cy="26" r="5" fill="#508F9F" stroke="#FFFFFF" strokeWidth="2" />
    <circle cx="32" cy="34" r="10" fill="#508F9F" fillOpacity="0.3" />
    <circle cx="88" cy="64" r="12" fill="#406070" fillOpacity="0.22" />
    <path d="M32 30 C35 34, 35 40, 32 44 C29 40, 29 34, 32 30 Z" fill="#003F50" fillOpacity="0.55" />
  </svg>
);

/**
 * Everyday wellness & protective shield visual for Health Advisory
 */
export const HealthWellbeingVisual: React.FC<VisualProps> = ({ className = 'w-24 h-20' }) => (
  <svg viewBox="0 0 120 90" fill="none" className={className} aria-hidden="true">
    <rect width="120" height="90" rx="16" fill="#DCE8E9" fillOpacity="0.6" />
    <path d="M60 14 L88 25 V47 C88 64 75 75 60 80 C45 75 32 64 32 47 V25 L60 14 Z" fill="#FFFFFF" stroke="#508F9F" strokeWidth="2" />
    <path d="M51 47 C51 39, 60 32, 69 32 C69 42, 63 52, 54 54 C52 52, 51 50, 51 47 Z" fill="#508F9F" fillOpacity="0.35" />
    <path d="M48 48 L56 56 L73 39" stroke="#003F50" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Morning preparation & weather readiness visual for Smart Alarm
 */
export const SmartAlarmVisual: React.FC<VisualProps> = ({ className = 'w-24 h-20' }) => (
  <svg viewBox="0 0 120 90" fill="none" className={className} aria-hidden="true">
    <rect width="120" height="90" rx="16" fill="#DCE8E9" fillOpacity="0.6" />
    <circle cx="48" cy="48" r="22" fill="#FFFFFF" stroke="#003F50" strokeWidth="2.5" />
    <path d="M48 36 V48 L56 53" stroke="#003F50" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M31 24 L25 30 M65 24 L71 30" stroke="#406070" strokeWidth="2.5" strokeLinecap="round" />
    {/* Mini Umbrella motif */}
    <path d="M76 48 C76 37, 98 37, 98 48 Z" fill="#508F9F" />
    <path d="M87 48 V61 C87 64, 83 64, 83 61" stroke="#003F50" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/**
 * Explore city & sensor pins visual
 */
export const ExploreCityVisual: React.FC<VisualProps> = ({ className = 'w-24 h-20' }) => (
  <svg viewBox="0 0 120 90" fill="none" className={className} aria-hidden="true">
    <rect width="120" height="90" rx="16" fill="#DCE8E9" fillOpacity="0.6" />
    <rect x="20" y="42" width="16" height="34" rx="3" fill="#B6C9CE" />
    <rect x="42" y="28" width="20" height="48" rx="3" fill="#406070" fillOpacity="0.7" />
    <rect x="68" y="38" width="18" height="38" rx="3" fill="#508F9F" fillOpacity="0.6" />
    <circle cx="94" cy="30" r="10" fill="#FFFFFF" stroke="#003F50" strokeWidth="2" />
    <circle cx="94" cy="30" r="3" fill="#003F50" />
  </svg>
);

import React from 'react';

export type VayuIllustrationKind =
  // Weather
  | 'sunny'
  | 'cloudy'
  | 'rain'
  | 'mist'
  | 'heat'
  | 'wind'
  | 'night'
  // Activities
  | 'walking'
  | 'running'
  | 'cycling'
  | 'commuting'
  | 'outdoor'
  | 'travel'
  // Precautions
  | 'mask'
  | 'water'
  | 'sunscreen'
  | 'umbrella'
  | 'raincoat'
  | 'hat'
  | 'shoes'
  | 'indoor'
  // Locations
  | 'park'
  | 'garden'
  | 'green-space'
  | 'city'
  | 'road'
  | 'lake'
  // Concepts
  | 'air-quality'
  | 'forecast'
  | 'route'
  | 'reminder'
  | 'checklist';

interface VayuIllustrationProps {
  kind: VayuIllustrationKind;
  className?: string;
}

/**
 * Cohesive Vayu Sethu environmental vector illustration system.
 * Palette: Deep Teal (#003F50), Storm Blue (#406070), Atmospheric Teal (#508F9F),
 * Blue Grey (#B6C9CE), Mist (#DCE8E9), Cloud White (#F5F7F6) + subtle sky/leaf accents.
 */
export const VayuIllustration: React.FC<VayuIllustrationProps> = ({
  kind,
  className = 'w-14 h-14',
}) => {
  const renderArtwork = () => {
    switch (kind) {
      case 'sunny':
      case 'heat':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="32" cy="30" r="15" fill="#F59E0B" fillOpacity="0.22" />
            <circle cx="32" cy="30" r="10.5" fill="#FBBF24" />
            <g stroke="#003F50" strokeWidth="1.8" strokeLinecap="round" opacity="0.7">
              <line x1="32" y1="12" x2="32" y2="15.5" />
              <line x1="32" y1="44.5" x2="32" y2="48" />
              <line x1="14" y1="30" x2="17.5" y2="30" />
              <line x1="46.5" y1="30" x2="50" y2="30" />
              <line x1="19" y1="17" x2="21.5" y2="19.5" />
              <line x1="42.5" y1="40.5" x2="45" y2="43" />
              <line x1="45" y1="17" x2="42.5" y2="19.5" />
              <line x1="21.5" y1="40.5" x2="19" y2="43" />
            </g>
            <path d="M14 52 Q32 47 50 52" stroke="#508F9F" strokeWidth="2" strokeLinecap="round" />
          </>
        );

      case 'cloudy':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="43" cy="22" r="8" fill="#FBBF24" opacity="0.85" />
            <path
              d="M17 44 C12 44, 10 38, 14.5 34.5 C16.5 27.5, 25 25, 31.5 29 C35 23, 45 23.5, 48 30.5 C53 31, 55 36.5, 52.5 41 C51 43.2, 48.5 44, 45 44 Z"
              fill="#F5F7F6"
              stroke="#B6C9CE"
              strokeWidth="1.5"
            />
            <path d="M20 51 Q34 48 46 51" stroke="#406070" strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />
          </>
        );

      case 'rain':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#073B4C" />
            <path
              d="M16 34 C12 34, 10 29, 14 26 C16 20, 24 18, 30 21 C34 16, 43 16.5, 46 23 C51 23.5, 53 28.5, 50 32.5 C49 33.6, 47 34, 44 34 Z"
              fill="#DCE8E9"
            />
            <g stroke="#7DD3FC" strokeWidth="2.2" strokeLinecap="round">
              <line x1="22" y1="39" x2="19.5" y2="46" />
              <line x1="31" y1="39" x2="28.5" y2="48" />
              <line x1="40" y1="39" x2="37.5" y2="46" />
              <line x1="26" y1="49" x2="24" y2="54" />
              <line x1="35" y1="50" x2="33" y2="55" />
            </g>
          </>
        );

      case 'mist':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="32" cy="24" r="9" fill="#508F9F" fillOpacity="0.25" />
            <g stroke="#406070" strokeWidth="2.4" strokeLinecap="round">
              <line x1="14" y1="26" x2="46" y2="26" opacity="0.55" />
              <line x1="18" y1="34" x2="50" y2="34" opacity="0.75" />
              <line x1="12" y1="42" x2="44" y2="42" opacity="0.6" />
              <line x1="20" y1="50" x2="48" y2="50" opacity="0.4" />
            </g>
          </>
        );

      case 'wind':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <path d="M12 25 H40 C44.5 25, 46 19, 41.5 17.5 C38 16.5, 36.5 19.5, 38 21" stroke="#003F50" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M10 35 H46 C51 35, 52.5 42, 47.5 43.5 C44 44.5, 42 41.5, 43.5 39.5" stroke="#508F9F" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M16 45 H34 C38 45, 39 50, 35 51.5" stroke="#406070" strokeWidth="2" strokeLinecap="round" fill="none" />
          </>
        );

      case 'night':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#04222C" />
            <path d="M37 16 A14 14 0 1 0 49 36 A11 11 0 1 1 37 16 Z" fill="#FDE68A" />
            <circle cx="20" cy="22" r="1.5" fill="#DCE8E9" />
            <circle cx="48" cy="20" r="1.3" fill="#B6C9CE" />
            <circle cx="24" cy="46" r="1.2" fill="#DCE8E9" />
          </>
        );

      case 'cycling':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="20" cy="41" r="8.5" stroke="#003F50" strokeWidth="2.3" fill="#F5F7F6" />
            <circle cx="44" cy="41" r="8.5" stroke="#003F50" strokeWidth="2.3" fill="#F5F7F6" />
            <path d="M20 41 L30 27 H40 L44 41 M30 27 L33 41 H20" stroke="#508F9F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M38 23 H43" stroke="#003F50" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M26 24 H32" stroke="#003F50" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );

      case 'walking':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="33" cy="17" r="4.5" fill="#003F50" />
            <path d="M32 23 L29 36 L22 49 M29 36 L38 48" stroke="#003F50" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M31 26 L23 33 M31 26 L40 32" stroke="#508F9F" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <path d="M14 53 Q32 49 50 53" stroke="#406070" strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />
          </>
        );

      case 'running':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="36" cy="16" r="4.5" fill="#003F50" />
            <path d="M34 22 L30 34 L41 42 L39 50 M30 34 L21 44 L16 42" stroke="#003F50" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M32 25 L43 27 M32 25 L23 29" stroke="#508F9F" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <line x1="12" y1="22" x2="21" y2="22" stroke="#508F9F" strokeWidth="2" strokeLinecap="round" />
          </>
        );

      case 'commuting':
      case 'road':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <rect x="16" y="18" width="32" height="26" rx="7" fill="#003F50" />
            <rect x="20" y="23" width="24" height="11" rx="3" fill="#DCE8E9" />
            <circle cx="22" cy="39" r="2.2" fill="#FDE68A" />
            <circle cx="42" cy="39" r="2.2" fill="#FDE68A" />
            <rect x="20" y="44" width="5" height="4" rx="1.5" fill="#406070" />
            <rect x="39" y="44" width="5" height="4" rx="1.5" fill="#406070" />
            <path d="M14 53 H50" stroke="#508F9F" strokeWidth="2" strokeLinecap="round" />
          </>
        );

      case 'travel':
      case 'outdoor':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="32" cy="32" r="17" fill="#F5F7F6" stroke="#003F50" strokeWidth="2" />
            <polygon points="32,20 36.5,32 32,44 27.5,32" fill="#508F9F" />
            <polygon points="32,20 36.5,32 27.5,32" fill="#003F50" />
            <circle cx="32" cy="32" r="2" fill="#F5F7F6" />
          </>
        );

      case 'mask':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#073B4C" />
            <path d="M20 28 C20 23, 44 23, 44 28 L42 40 C38 45, 26 45, 22 40 Z" fill="#F5F7F6" />
            <path d="M20 29 C13 29, 13 38, 21 38" stroke="#B6C9CE" strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M44 29 C51 29, 51 38, 43 38" stroke="#B6C9CE" strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M27 34 H37" stroke="#508F9F" strokeWidth="2" strokeLinecap="round" />
          </>
        );

      case 'water':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <rect x="23" y="19" width="18" height="31" rx="6" fill="#003F50" />
            <rect x="27" y="13" width="10" height="6" rx="2" fill="#508F9F" />
            <path d="M32 28 C28.5 32.5, 28 38, 32 38 C36 38, 35.5 32.5, 32 28 Z" fill="#7DD3FC" />
          </>
        );

      case 'sunscreen':
      case 'hat':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <ellipse cx="32" cy="38" rx="20" ry="6" fill="#B9A47A" />
            <path d="M21 37 C21 25, 43 25, 43 37 Z" fill="#F5F7F6" stroke="#406070" strokeWidth="1.8" />
            <path d="M21 35 H43" stroke="#003F50" strokeWidth="3" strokeLinecap="round" />
            <circle cx="48" cy="17" r="5" fill="#FBBF24" />
          </>
        );

      case 'umbrella':
      case 'raincoat':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#054A82" />
            <path d="M16 32 C16 19, 48 19, 48 32 Z" fill="#FACC15" />
            <path d="M32 17 V45 C32 49, 27 49, 27 45" stroke="#F5F7F6" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            <circle cx="20" cy="40" r="1.6" fill="#E0F2FE" />
            <circle cx="44" cy="42" r="1.6" fill="#E0F2FE" />
          </>
        );

      case 'shoes':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <path d="M16 39 C16 33, 21 28, 25 27 L31 33 C37 35, 46 36, 48 42 V45 H16 Z" fill="#003F50" />
            <rect x="16" y="43" width="32" height="4" rx="2" fill="#F5F7F6" />
          </>
        );

      case 'indoor':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <path d="M16 31 L32 17 L48 31 V49 H16 Z" fill="#F5F7F6" stroke="#003F50" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M27 37 C27 33, 32 30, 37 30 C37 35, 34 40, 29 41 C28 40, 27 39, 27 37 Z" fill="#508F9F" />
          </>
        );

      case 'park':
      case 'garden':
      case 'green-space':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="46" cy="18" r="6" fill="#FBBF24" opacity="0.85" />
            <rect x="24" y="37" width="4" height="14" rx="1.5" fill="#406070" />
            <circle cx="26" cy="29" r="11" fill="#5B8260" />
            <rect x="41" y="40" width="3.5" height="11" rx="1.5" fill="#406070" />
            <circle cx="43" cy="34" r="8" fill="#508F9F" />
            <path d="M10 51 Q32 47 54 51" stroke="#003F50" strokeWidth="2" strokeLinecap="round" />
          </>
        );

      case 'lake':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <circle cx="45" cy="19" r="6" fill="#FBBF24" opacity="0.85" />
            <path d="M12 36 Q22 32 32 36 T52 36" stroke="#0B5265" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M14 44 Q24 40 34 44 T50 44" stroke="#508F9F" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <circle cx="21" cy="26" r="7" fill="#5B8260" />
            <rect x="19.5" y="30" width="3" height="6" fill="#406070" />
          </>
        );

      case 'city':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <rect x="14" y="29" width="11" height="22" rx="2" fill="#B6C9CE" />
            <rect x="27" y="19" width="13" height="32" rx="2" fill="#406070" />
            <rect x="42" y="26" width="10" height="25" rx="2" fill="#508F9F" />
            <rect x="31" y="24" width="2" height="3" fill="#F5F7F6" />
            <rect x="35" y="24" width="2" height="3" fill="#F5F7F6" />
            <rect x="31" y="30" width="2" height="3" fill="#F5F7F6" />
            <rect x="35" y="30" width="2" height="3" fill="#F5F7F6" />
          </>
        );

      case 'route':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <path d="M18 48 C24 34, 40 36, 46 18" stroke="#003F50" strokeWidth="4" strokeLinecap="round" fill="none" />
            <path d="M18 48 C24 34, 40 36, 46 18" stroke="#F5F7F6" strokeWidth="1.4" strokeDasharray="3 4" strokeLinecap="round" fill="none" />
            <circle cx="18" cy="48" r="4.5" fill="#003F50" stroke="#F5F7F6" strokeWidth="2" />
            <circle cx="46" cy="18" r="4.5" fill="#5B8260" stroke="#F5F7F6" strokeWidth="2" />
          </>
        );

      case 'reminder':
      case 'checklist':
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <rect x="17" y="14" width="30" height="36" rx="6" fill="#F5F7F6" stroke="#B6C9CE" strokeWidth="1.5" />
            <circle cx="25" cy="25" r="3" fill="#003F50" />
            <line x1="31" y1="25" x2="41" y2="25" stroke="#406070" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="25" cy="34" r="3" fill="#508F9F" />
            <line x1="31" y1="34" x2="41" y2="34" stroke="#406070" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="25" cy="43" r="3" stroke="#508F9F" strokeWidth="1.6" fill="none" />
            <line x1="31" y1="43" x2="39" y2="43" stroke="#B6C9CE" strokeWidth="2.2" strokeLinecap="round" />
          </>
        );

      case 'air-quality':
      case 'forecast':
      default:
        return (
          <>
            <rect width="64" height="64" rx="16" fill="#DCE8E9" />
            <path
              d="M17 39 C12 39, 10 33, 14.5 29.5 C16.5 23, 25 20.5, 31 24.5 C34.5 19, 44.5 19.5, 47 26.5 C52 27, 54 32.5, 51 36.5 C49.5 38.2, 47.5 39, 44 39 Z"
              fill="#F5F7F6"
            />
            <path d="M16 47 Q28 43 38 47 T52 46" stroke="#003F50" strokeWidth="2" strokeLinecap="round" fill="none" />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {renderArtwork()}
    </svg>
  );
};

import React from 'react';
import {
  resolveWeatherAtmosphere,
  getWeatherStageClasses,
  type AtmosphereTheme,
  type AtmosphericCondition,
} from '../../utils/atmosphereSettings';

export type { AtmosphericCondition };

interface AtmosphericBackgroundProps {
  theme?: AtmosphereTheme;
  condition?: AtmosphericCondition;
  aqi?: number | null;
  pm10?: number | null;
  pm25?: number | null;
  dominantPollutant?: string | null;
  weatherText?: string | null;
  className?: string;
}

export const AtmosphericBackground: React.FC<AtmosphericBackgroundProps> = ({
  theme = 'automatic',
  condition: forcedCondition,
  aqi,
  pm10,
  pm25,
  weatherText,
  className = '',
}) => {
  const effectiveMode = resolveWeatherAtmosphere(theme, weatherText, forcedCondition);
  const stage = getWeatherStageClasses(effectiveMode);

  // Separate data-backed particulate cue (only when particulate telemetry supports it)
  const isDustSupportedByData = pm10 != null && pm10 > 120;
  const isHighPollutionSupportedByData = (aqi != null && aqi > 150) || (pm25 != null && pm25 > 90);

  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none bg-gradient-to-br ${stage.surfaceGradient} transition-all duration-700 ${className}`}
      aria-hidden="true"
      data-atmosphere-mode={effectiveMode}
    >
      {/* 1. SUNNY / CLEAR — Radiant warm sun disc & golden light glow */}
      {effectiveMode === 'clear' && (
        <>
          <div
            className="absolute -top-24 -right-16 w-[500px] h-[500px] rounded-full blur-[95px] animate-sun-glow"
            style={{
              background:
                'radial-gradient(circle, rgba(251, 191, 36, 0.58) 0%, rgba(234, 88, 12, 0.25) 45%, transparent 72%)',
            }}
          />
          <div
            className="hidden sm:block absolute top-10 right-12 w-36 h-36 rounded-full opacity-85 shadow-2xl"
            style={{
              background: 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 52%, #EA580C 100%)',
            }}
          />
          <svg className="absolute inset-0 w-full h-full opacity-20 stroke-[#FDE68A]" xmlns="http://www.w3.org/2000/svg">
            <line x1="88%" y1="-5%" x2="54%" y2="95%" strokeWidth="1.4" strokeDasharray="8 16" />
            <line x1="94%" y1="6%" x2="68%" y2="100%" strokeWidth="1.8" strokeDasharray="10 18" />
          </svg>
        </>
      )}

      {/* 2. CLOUDY / OVERCAST — Soft multi-layered drifting clouds */}
      {effectiveMode === 'cloudy' && (
        <div className="absolute inset-0 overflow-hidden">
          <div
            className="absolute -top-20 -left-16 w-[560px] h-[300px] rounded-full blur-[90px] opacity-35"
            style={{ background: 'radial-gradient(ellipse, #EAF1F4 0%, #B9CFD7 70%, transparent 100%)' }}
          />
          <div className="absolute top-6 w-[360px] opacity-25 animate-cloud-drift-slow">
            <svg viewBox="0 0 340 120" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M 50 92 C 28 92, 12 76, 22 52 C 32 28, 70 22, 95 36 C 118 12, 174 12, 198 36 C 224 22, 260 28, 270 52 C 280 76, 260 92, 240 92 Z"
                fill="#EAF1F4"
              />
            </svg>
          </div>
          <div
            className="absolute top-32 w-[300px] opacity-20 animate-cloud-drift-fast"
            style={{ animationDelay: '-18s' }}
          >
            <svg viewBox="0 0 280 100" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M 40 76 C 20 76, 6 60, 16 40 C 26 20, 62 15, 82 26 C 102 6, 144 6, 164 26 C 184 15, 218 20, 228 40 C 238 60, 218 76, 200 76 Z"
                fill="#B9CFD7"
              />
            </svg>
          </div>
          <div
            className="absolute bottom-14 w-[400px] opacity-15 animate-cloud-drift-slow"
            style={{ animationDelay: '-29s' }}
          >
            <svg viewBox="0 0 340 120" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M 50 92 C 28 92, 12 76, 22 52 C 32 28, 70 22, 95 36 C 118 12, 174 12, 198 36 C 224 22, 260 28, 270 52 C 280 76, 260 92, 240 92 Z"
                fill="#F8FAFB"
              />
            </svg>
          </div>
        </div>
      )}

      {/* 3. RAIN — Lightweight realistic rain layers & subtle wet ambient glow */}
      {effectiveMode === 'rainy' && (
        <div className="absolute inset-0 overflow-hidden">
          <div
            className="absolute inset-0 opacity-25"
            style={{
              background:
                'radial-gradient(ellipse at 50% 100%, rgba(86, 138, 154, 0.45) 0%, transparent 65%)',
            }}
          />
          <div className="absolute inset-0 animate-rain-fall">
            <svg className="w-full h-full opacity-45 stroke-[#B9CFD7]" xmlns="http://www.w3.org/2000/svg">
              <line x1="8%" y1="0%" x2="4%" y2="28%" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="12 24" />
              <line x1="19%" y1="10%" x2="15%" y2="48%" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="14 26" />
              <line x1="33%" y1="0%" x2="29%" y2="40%" strokeWidth="1" strokeLinecap="round" strokeDasharray="10 28" />
              <line x1="47%" y1="8%" x2="43%" y2="52%" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="16 24" />
              <line x1="61%" y1="0%" x2="57%" y2="44%" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="12 26" />
              <line x1="76%" y1="6%" x2="72%" y2="50%" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="14 22" />
              <line x1="91%" y1="0%" x2="87%" y2="42%" strokeWidth="1.1" strokeLinecap="round" strokeDasharray="11 28" />
            </svg>
          </div>
          <div
            className="absolute inset-0 animate-rain-fall-slow"
            style={{ animationDelay: '-0.7s' }}
          >
            <svg className="w-full h-full opacity-30 stroke-[#EAF1F4]" xmlns="http://www.w3.org/2000/svg">
              <line x1="14%" y1="45%" x2="10%" y2="92%" strokeWidth="1.1" strokeLinecap="round" strokeDasharray="10 30" />
              <line x1="39%" y1="40%" x2="35%" y2="95%" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="14 28" />
              <line x1="66%" y1="35%" x2="62%" y2="92%" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="12 32" />
              <line x1="84%" y1="42%" x2="80%" y2="96%" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="14 28" />
            </svg>
          </div>
        </div>
      )}

      {/* 4. MIST / FOG — Layered slowly moving diffused atmospheric banks */}
      {effectiveMode === 'mist' && (
        <>
          <div
            className="absolute -bottom-16 -left-24 w-[760px] h-[360px] rounded-full blur-[85px] animate-mist-roll"
            style={{ background: 'radial-gradient(ellipse, #EAF1F4 0%, #B9CFD7 55%, transparent 100%)' }}
          />
          <div
            className="absolute top-12 -right-12 w-[560px] h-[280px] rounded-full blur-[80px] animate-mist-roll"
            style={{
              background: 'radial-gradient(ellipse, #F8FAFB 0%, #B9CFD7 60%, transparent 100%)',
              animationDelay: '-6s',
            }}
          />
          <div
            className="absolute top-1/2 left-1/4 w-[620px] h-[220px] rounded-full blur-[90px] opacity-30 animate-mist-roll"
            style={{
              background: 'radial-gradient(ellipse, #EAF1F4 0%, transparent 72%)',
              animationDelay: '-10s',
            }}
          />
        </>
      )}

      {/* 5. NIGHT — Deep navy sky & subtle ambient starlight */}
      {effectiveMode === 'night' && (
        <>
          <div
            className="absolute -top-24 right-1/4 w-[420px] h-[420px] rounded-full blur-[110px] opacity-35"
            style={{ background: 'radial-gradient(circle, #568A9A 0%, #0B5265 55%, transparent 80%)' }}
          />
          <svg className="absolute inset-0 w-full h-full animate-night-twinkle" xmlns="http://www.w3.org/2000/svg">
            <circle cx="14%" cy="20%" r="1.5" fill="#EAF1F4" />
            <circle cx="29%" cy="12%" r="1" fill="#B9CFD7" />
            <circle cx="46%" cy="24%" r="1.4" fill="#EAF1F4" />
            <circle cx="67%" cy="15%" r="1.8" fill="#F8FAFB" />
            <circle cx="81%" cy="26%" r="1.2" fill="#B9CFD7" />
            <circle cx="91%" cy="14%" r="1.5" fill="#EAF1F4" />
            <circle cx="22%" cy="38%" r="1" fill="#B9CFD7" />
            <circle cx="74%" cy="42%" r="1.1" fill="#EAF1F4" />
          </svg>
        </>
      )}

      {/* 6. NEUTRAL FALLBACK (Weather unavailable — calm ocean teal glow) */}
      {effectiveMode === 'neutral' && (
        <div
          className="absolute -top-20 left-1/3 w-[480px] h-[480px] rounded-full blur-[110px] opacity-25"
          style={{ background: 'radial-gradient(circle, #568A9A 0%, #B9CFD7 65%, transparent 100%)' }}
        />
      )}

      {/* 7. DATA-SUPPORTED PARTICULATE / DUST LAYER (Strictly separated from clouds/weather) */}
      {theme === 'automatic' && isDustSupportedByData && (
        <svg className="absolute inset-0 w-full h-full opacity-[0.05]" xmlns="http://www.w3.org/2000/svg">
          <filter id="vayuDustNoise">
            <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#vayuDustNoise)" />
        </svg>
      )}

      {isHighPollutionSupportedByData && (
        <div
          className="absolute -bottom-10 right-0 w-96 h-96 rounded-full blur-[110px] opacity-20"
          style={{ background: 'radial-gradient(circle, rgba(178, 78, 56, 0.38) 0%, transparent 70%)' }}
        />
      )}
    </div>
  );
};

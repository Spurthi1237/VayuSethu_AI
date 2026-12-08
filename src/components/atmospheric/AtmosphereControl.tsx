import React, { useState } from 'react';
import {
  Sparkles,
  Sun,
  Cloud,
  CloudRain,
  CloudFog,
  Moon,
  Compass,
  ChevronDown,
} from 'lucide-react';
import {
  ATMOSPHERE_OPTIONS,
  type AtmosphereTheme,
  saveAtmosphereTheme,
} from '../../utils/atmosphereSettings';

interface AtmosphereControlProps {
  currentTheme: AtmosphereTheme;
  onThemeChange: (theme: AtmosphereTheme) => void;
  variant?: 'pill' | 'expanded';
  className?: string;
}

export const AtmosphereControl: React.FC<AtmosphereControlProps> = ({
  currentTheme,
  onThemeChange,
  variant = 'pill',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const activeOption =
    ATMOSPHERE_OPTIONS.find((opt) => opt.id === currentTheme) || ATMOSPHERE_OPTIONS[0];

  const handleSelect = (theme: AtmosphereTheme) => {
    saveAtmosphereTheme(theme);
    onThemeChange(theme);
    setIsOpen(false);
  };

  const getThemeIcon = (id: AtmosphereTheme, size = 'w-3.5 h-3.5') => {
    switch (id) {
      case 'clear':
        return <Sun className={size} />;
      case 'cloudy':
        return <Cloud className={size} />;
      case 'rainy':
        return <CloudRain className={size} />;
      case 'mist':
        return <CloudFog className={size} />;
      case 'night':
        return <Moon className={size} />;
      case 'neutral':
        return <Compass className={size} />;
      default:
        return <Sparkles className={size} />;
    }
  };

  if (variant === 'expanded') {
    return (
      <div className={`space-y-2.5 ${className}`}>
        <label className="block text-xs font-bold uppercase tracking-wider text-teal-deep font-mono">
          Visual Atmosphere Mode
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ATMOSPHERE_OPTIONS.map((opt) => {
            const isSelected = opt.id === currentTheme;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelect(opt.id)}
                className={`p-3 rounded-2xl border text-left flex items-start gap-3 transition-all touch-manipulation ${
                  isSelected
                    ? 'bg-teal-cloudWhite border-teal-deep shadow-nature-sm'
                    : 'bg-white border-teal-mist hover:border-teal-blueGrey text-teal-storm'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    isSelected ? 'bg-teal-deep text-white' : 'bg-teal-mist text-teal-deep'
                  }`}
                >
                  {getThemeIcon(opt.id, 'w-4 h-4')}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${isSelected ? 'text-teal-deep' : 'text-teal-storm'}`}>
                      {opt.label}
                    </span>
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-teal-deep" />}
                  </div>
                  <p className="text-[11px] text-teal-storm/90 leading-tight mt-0.5">{opt.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/90 hover:bg-white border border-teal-blueGrey/50 text-[11px] sm:text-xs font-medium text-teal-deep shadow-nature-sm transition-colors touch-manipulation"
        title="Change visual atmosphere mode"
      >
        <span className="text-teal-atmospheric">{getThemeIcon(currentTheme)}</span>
        <span className="hidden sm:inline font-medium">Atmosphere:</span>
        <span className="font-bold truncate">{activeOption.label}</span>
        <ChevronDown className="w-3 h-3 text-teal-storm flex-shrink-0" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-teal-blueGrey/40 shadow-nature-lg py-2 z-50">
            <div className="px-3 py-1 text-[10px] font-bold text-teal-storm uppercase tracking-wider border-b border-teal-mist">
              Atmosphere Background
            </div>
            <div className="p-1.5 space-y-1">
              {ATMOSPHERE_OPTIONS.map((opt) => {
                const isSelected = opt.id === currentTheme;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelect(opt.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl flex items-start gap-2.5 transition-all ${
                      isSelected
                        ? 'bg-teal-mist text-teal-deep font-semibold'
                        : 'text-teal-storm hover:bg-teal-cloudWhite hover:text-teal-deep'
                    }`}
                  >
                    <div
                      className={`mt-0.5 p-1.5 rounded-lg ${
                        isSelected ? 'bg-teal-deep text-white' : 'bg-teal-mist text-teal-deep'
                      }`}
                    >
                      {getThemeIcon(opt.id, 'w-3.5 h-3.5')}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-none mb-1">{opt.label}</div>
                      <div className="text-[10px] text-teal-storm leading-tight">{opt.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

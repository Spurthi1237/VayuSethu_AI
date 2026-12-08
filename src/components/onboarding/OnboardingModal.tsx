import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Navigation,
  Search,
  Bell,
  Footprints,
  Activity,
  Bike,
  Compass,
  Wind,
  Check,
  ArrowRight,
  X,
} from 'lucide-react';
import {
  saveUserPreferences,
  type UserInterestId,
  type UserPreferences,
} from '../../utils/personalization';
import type { ActiveLocationInfo } from '../../hooks/useAirQualityData';
import { VayuSethuEmblem } from '../brand/Logo';

interface OnboardingModalProps {
  isOpen: boolean;
  preferences: UserPreferences;
  activeLocation: ActiveLocationInfo;
  gpsStatus: 'idle' | 'detecting' | 'granted' | 'denied';
  onDetectGps: () => void;
  onSelectLocation: (loc: ActiveLocationInfo) => void;
  onComplete: (updatedPrefs: UserPreferences) => void;
}

const ONBOARDING_INTERESTS: Array<{
  id: UserInterestId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'walking', label: 'Walking', icon: Footprints },
  { id: 'running', label: 'Running', icon: Activity },
  { id: 'cycling', label: 'Cycling', icon: Bike },
  { id: 'commuting', label: 'Commuting', icon: Navigation },
  { id: 'travel', label: 'Travel', icon: Compass },
  { id: 'monitoring', label: 'General air-quality awareness', icon: Wind },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  preferences,
  activeLocation,
  gpsStatus,
  onDetectGps,
  onSelectLocation,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedInterests, setSelectedInterests] = useState<UserInterestId[]>(
    preferences.interests
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [rawSearchResults, setRawSearchResults] = useState<
    Array<{ name: string; fullName: string; coordinates: [number, number] }>
  >([]);
  const searchResults = !isOpen || searchQuery.trim().length < 2 ? [] : rawSearchResults;
  const [notifStatus, setNotifStatus] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    const q = searchQuery.trim();
    if (!isOpen || q.length < 2) return;
    const timer = setTimeout(() => {
      fetch(`/api/routes/geocode?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setRawSearchResults(data.slice(0, 5));
        })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, isOpen]);

  if (!isOpen) return null;

  const finishOnboarding = (interestsOverride?: UserInterestId[]) => {
    const updated: UserPreferences = {
      ...preferences,
      interests:
        interestsOverride && interestsOverride.length > 0
          ? interestsOverride
          : selectedInterests.length > 0
          ? selectedInterests
          : preferences.interests,
      hasOnboarded: true,
    };
    saveUserPreferences(updated);
    onComplete(updated);
  };

  const toggleInterest = (id: UserInterestId) => {
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleEnableNotifications = async () => {
    if (typeof Notification !== 'undefined') {
      try {
        const res = await Notification.requestPermission();
        setNotifStatus(res);
      } catch {
        // Permission prompt skipped or unsupported
      }
    }
    finishOnboarding();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04222C]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vayu-onboarding-heading"
    >
      <div className="bg-white border border-teal-blueGrey/60 rounded-3xl sm:rounded-4xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col">
        {/* Clean Header */}
        <div className="p-5 sm:p-6 bg-teal-cloudWhite border-b border-teal-mist flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <VayuSethuEmblem className="w-9 h-9" />
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-teal-ocean font-bold block">
                Step {step} of 3 • Quick Setup
              </span>
              <h2
                id="vayu-onboarding-heading"
                className="text-lg sm:text-xl font-bold font-serif text-teal-deep leading-tight"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Welcome to Vayu Sethu
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => finishOnboarding()}
            className="text-xs font-semibold text-teal-storm hover:text-teal-deep inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-teal-mist/50"
            aria-label="Skip setup"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 text-teal-deep">
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#4E7E80] flex items-center justify-center flex-shrink-0 shadow-sm">
                  <svg viewBox="0 0 64 64" className="w-11 h-11" fill="none" aria-hidden="true">
                    <path d="M18 40c-5 0-9-3.8-9-8.6 0-4.4 3.3-8 7.6-8.5C18.4 17 24 13 30.8 13c7.8 0 14.2 6 14.7 13.6 4 .7 7 4.2 7 8.4 0 4.8-3.9 8.6-8.7 8.6H18Z" fill="#FFFFFF" />
                    <path d="M32 23c-3.9 0-7 3.1-7 7 0 5.1 7 12.2 7 12.2S39 35.1 39 30c0-3.9-3.1-7-7-7Z" stroke="#4E7E80" strokeWidth="2.4" fill="#EAF1F4" />
                    <circle cx="32" cy="30" r="2.3" fill="#073B4C" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-bold text-base text-teal-deep">Your Location</h3>
                  <p className="text-xs sm:text-sm text-teal-storm leading-relaxed">
                    Your location helps Vayu Sethu provide nearby AQI, weather and outdoor activity advice. You can skip and search manually anytime.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onDetectGps();
                  setStep(2);
                }}
                className="w-full py-3 px-4 rounded-2xl bg-teal-deep text-white text-sm font-bold hover:bg-teal-ocean shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Navigation className="w-4 h-4" />
                <span>
                  {gpsStatus === 'detecting' ? 'Detecting location...' : 'Enable Current Location'}
                </span>
              </button>

              <div className="space-y-2 pt-1">
                <label className="block text-xs font-semibold text-teal-storm">
                  Or search your area manually ({activeLocation.name}):
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-teal-storm absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="e.g. Indiranagar, Jayanagar, Koramangala..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-teal-blueGrey/60 bg-teal-cloudWhite text-xs sm:text-sm text-teal-deep"
                  />
                </div>

                {searchResults.length > 0 && (
                  <div className="rounded-2xl border border-teal-blueGrey/50 divide-y divide-teal-mist max-h-40 overflow-y-auto bg-white">
                    {searchResults.map((res, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onSelectLocation({
                            name: res.name,
                            coordinates: res.coordinates,
                            isCurrentGps: false,
                          });
                          setStep(2);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-teal-mist/50 flex items-center gap-2"
                      >
                        <MapPin className="w-3.5 h-3.5 text-teal-atmospheric flex-shrink-0" />
                        <span className="font-semibold text-teal-deep truncate">{res.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#EAF4EE] border border-[#B6DEC3] flex items-center justify-center flex-shrink-0">
                  <svg viewBox="0 0 64 64" className="w-11 h-11" fill="none" aria-hidden="true">
                    <circle cx="22" cy="24" r="9" fill="#7CA88A" />
                    <rect x="20.5" y="32" width="3" height="14" rx="1.5" fill="#4B6F57" />
                    <circle cx="44" cy="27" r="7" fill="#568A9A" opacity="0.8" />
                    <rect x="42.8" y="33" width="2.4" height="13" rx="1.2" fill="#0B5265" />
                    <path d="M10 47h44" stroke="#B9CFD7" strokeWidth="2.5" strokeLinecap="round" />
                    <circle cx="33" cy="22" r="3" fill="#073B4C" />
                    <path d="M33 26l-3 9m3-9l4 6m-4 3l-4 8m4-8l5 7" stroke="#073B4C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-bold text-base text-teal-deep">What Matters to You?</h3>
                  <p className="text-xs sm:text-sm text-teal-storm leading-relaxed">
                    Choose your outdoor interests so Health Advisory and Routes prioritize relevant conditions.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ONBOARDING_INTERESTS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedInterests.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleInterest(opt.id)}
                      className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'bg-teal-mist border-teal-deep text-teal-deep font-bold'
                          : 'bg-white border-teal-blueGrey/50 text-teal-storm hover:border-teal-atmospheric'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-xs sm:text-sm">
                        <Icon className="w-4 h-4 text-teal-ocean flex-shrink-0" />
                        <span>{opt.label}</span>
                      </span>
                      {active && <Check className="w-4 h-4 text-teal-deep flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-teal-mist/70 border border-teal-blueGrey/50 flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#E1F3F4] border border-[#9CD1D6] flex items-center justify-center flex-shrink-0">
                  <svg viewBox="0 0 64 64" className="w-11 h-11" fill="none" aria-hidden="true">
                    <path d="M32 14c-8.5 0-14 6.2-14 14.5v8.5l-3.5 5h35l-3.5-5v-8.5C46 20.2 40.5 14 32 14Z" fill="#5BB6BA" stroke="#073B4C" strokeWidth="2.5" strokeLinejoin="round" />
                    <path d="M27.5 45a4.5 4.5 0 0 0 9 0" stroke="#073B4C" strokeWidth="2.5" strokeLinecap="round" />
                    <path d="M14 21l-3-3M50 21l3-3" stroke="#568A9A" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="text-xs sm:text-sm text-teal-deep space-y-1">
                  <p className="font-bold">Smart Alerts &amp; Notifications</p>
                  <p className="text-teal-storm leading-relaxed">
                    Smart Alerts remind you ahead of runs, walks, or commutes with weather and AQI checklists. Only enable notifications if you want browser alerts.
                  </p>
                </div>
              </div>

              <div className="text-xs text-teal-storm">
                Current permission status:{' '}
                <strong className="text-teal-deep capitalize">{notifStatus}</strong>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-teal-cloudWhite border-t border-teal-mist flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((step - 1) as 1 | 2)}
              className="text-xs font-semibold text-teal-storm hover:text-teal-deep"
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="text-xs font-semibold text-teal-storm hover:text-teal-deep"
            >
              Skip location for now
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((step + 1) as 2 | 3)}
              className="px-5 py-2.5 rounded-xl bg-teal-deep text-white text-xs sm:text-sm font-bold hover:bg-teal-ocean inline-flex items-center gap-1.5"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => finishOnboarding()}
                className="px-4 py-2.5 rounded-xl border border-teal-blueGrey text-teal-storm text-xs font-bold hover:text-teal-deep"
              >
                Maybe Later
              </button>
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="px-5 py-2.5 rounded-xl bg-teal-deep text-white text-xs sm:text-sm font-bold hover:bg-teal-ocean inline-flex items-center gap-1.5"
              >
                <Bell className="w-4 h-4" />
                <span>Enable &amp; Finish</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

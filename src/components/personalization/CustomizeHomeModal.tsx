import React, { useState, useEffect } from 'react';
import { 
  X, 
  Check, 
  MapPin, 
  Plus, 
  Trash2, 
  Sliders, 
  Sparkles, 
  Heart, 
  Bike, 
  Navigation, 
  Activity, 
  Compass, 
  Wind,
  Footprints,
  Briefcase,
  Home,
  GraduationCap,
  Dumbbell,
  Clock,
  Bell,
  Search,
  Edit2
} from 'lucide-react';
import { 
  AVAILABLE_INTERESTS, 
  type UserInterestId, 
  type SavedPlace, 
  type HomeSectionId,
  type UserPreferences,
  type AlertPreferences,
  saveUserPreferences
} from '../../utils/personalization';

interface CustomizeHomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onPreferencesChange: (newPrefs: UserPreferences) => void;
}

interface PlaceSearchResult {
  placeId?: string;
  name: string;
  fullName: string;
  coordinates: [number, number];
}

export const CustomizeHomeModal: React.FC<CustomizeHomeModalProps> = ({
  isOpen,
  onClose,
  preferences,
  onPreferencesChange,
}) => {
  const [activeTab, setActiveTab] = useState<'interests' | 'places' | 'alerts' | 'sections'>('interests');
  
  const [selectedInterests, setSelectedInterests] = useState<UserInterestId[]>(preferences.interests);
  const [customInterest, setCustomInterest] = useState<string>(preferences.customInterestText || '');
  const [preferredTime, setPreferredTime] = useState<UserPreferences['preferredActivityTime']>(preferences.preferredActivityTime || 'early-morning');
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(preferences.savedPlaces);
  const [sections, setSections] = useState(preferences.sections);
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(preferences.alertPreferences || {
    pollution: true, rain: true, heat: true, uv: true, cold: true,
  });

  // Add / Rename Saved Place with Place Search Autocomplete (No Manual Station Selection!)
  const [showAddPlaceForm, setShowAddPlaceForm] = useState(false);
  const [newPlaceLabel, setNewPlaceLabel] = useState('');
  const [newPlaceTag, setNewPlaceTag] = useState<SavedPlace['tag']>('home');
  const [placeSearchQuery, setPlaceSearchQuery] = useState('');
  const [rawPlaceResults, setRawPlaceResults] = useState<PlaceSearchResult[]>([]);
  const placeResults = placeSearchQuery.trim().length < 2 ? [] : rawPlaceResults;
  const [selectedSearchResult, setSelectedSearchResult] = useState<PlaceSearchResult | null>(null);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [editingPlaceName, setEditingPlaceName] = useState('');

  useEffect(() => {
    const q = placeSearchQuery.trim();
    if (q.length < 2) return;

    const timer = setTimeout(() => {
      setSearchingPlaces(true);
      fetch(`/api/routes/geocode?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setRawPlaceResults(data);
        })
        .catch(() => {})
        .finally(() => setSearchingPlaces(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [placeSearchQuery]);

  if (!isOpen) return null;

  const toggleInterest = (id: UserInterestId) => {
    setSelectedInterests((prev) => 
      prev.includes(id) 
        ? prev.filter((item) => item !== id)
        : [...prev, id]
    );
  };

  const toggleSection = (id: HomeSectionId) => {
    setSections((prev) => 
      prev.map((sec) => 
        sec.id === id && !sec.required 
          ? { ...sec, enabled: !sec.enabled }
          : sec
      )
    );
  };

  const handleAddPlace = () => {
    if (!selectedSearchResult) return;
    const label = newPlaceLabel.trim() || selectedSearchResult.name;
    const newPlace: SavedPlace = {
      id: `place-${Date.now()}`,
      name: label,
      address: selectedSearchResult.fullName,
      placeId: selectedSearchResult.placeId,
      coordinates: selectedSearchResult.coordinates,
      tag: newPlaceTag,
      isPrimary: savedPlaces.length === 0,
    };
    setSavedPlaces((prev) => [...prev, newPlace]);
    setNewPlaceLabel('');
    setPlaceSearchQuery('');
    setSelectedSearchResult(null);
    setRawPlaceResults([]);
    setShowAddPlaceForm(false);
  };

  const handleSetPrimary = (id: string) => {
    setSavedPlaces((prev) => prev.map((p) => ({ ...p, isPrimary: p.id === id })));
  };

  const handleSaveRename = (id: string) => {
    if (!editingPlaceName.trim()) return;
    setSavedPlaces((prev) => prev.map((p) => (p.id === id ? { ...p, name: editingPlaceName.trim() } : p)));
    setEditingPlaceId(null);
  };

  const handleRemovePlace = (id: string) => {
    setSavedPlaces((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSaveAll = () => {
    const updated: UserPreferences = {
      ...preferences,
      interests: selectedInterests.length > 0 ? selectedInterests : ['monitoring'],
      customInterestText: customInterest,
      preferredActivityTime: preferredTime,
      savedPlaces,
      sections,
      alertPreferences: alertPrefs,
      hasOnboarded: true,
    };
    saveUserPreferences(updated);
    onPreferencesChange(updated);
    onClose();
  };

  const getInterestIcon = (iconName: string) => {
    switch (iconName) {
      case 'Bike': return <Bike className="w-4 h-4" />;
      case 'Footprints': return <Footprints className="w-4 h-4" />;
      case 'Activity': return <Activity className="w-4 h-4" />;
      case 'Navigation': return <Navigation className="w-4 h-4" />;
      case 'Compass': return <Compass className="w-4 h-4" />;
      case 'Heart': return <Heart className="w-4 h-4" />;
      case 'Wind': return <Wind className="w-4 h-4" />;
      default: return <Sparkles className="w-4 h-4" />;
    }
  };

  const getPlaceIcon = (tag: SavedPlace['tag']) => {
    switch (tag) {
      case 'home': return <Home className="w-4 h-4 text-teal-deep" />;
      case 'work': return <Briefcase className="w-4 h-4 text-teal-deep" />;
      case 'college': return <GraduationCap className="w-4 h-4 text-teal-deep" />;
      case 'gym': return <Dumbbell className="w-4 h-4 text-teal-deep" />;
      case 'cycling': return <Bike className="w-4 h-4 text-teal-deep" />;
      default: return <MapPin className="w-4 h-4 text-teal-deep" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-teal-950/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white border border-teal-mist rounded-3xl sm:rounded-4xl max-w-xl w-full shadow-nature-lg overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-6 border-b border-teal-mist/60 flex items-center justify-between bg-teal-cloudWhite">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-deep text-white flex items-center justify-center shadow-nature-sm">
              <Sliders className="w-5 h-5 text-teal-mist" />
            </div>
            <div>
              <h2 
                className="text-xl font-bold text-teal-deep font-serif leading-none"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Personalize Vayu Sethu
              </h2>
              <p className="text-xs text-teal-storm mt-1">
                Tailor interests, preferred activity hours, saved places & alerts
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-teal-storm hover:text-teal-deep hover:bg-teal-mist/40 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-teal-mist/60 bg-teal-cloudWhite px-4 sm:px-6 pt-2 overflow-x-auto">
          {[
            { id: 'interests', label: 'Interests & Time' },
            { id: 'places', label: `Saved Places (${savedPlaces.length})` },
            { id: 'alerts', label: 'Alert Settings' },
            { id: 'sections', label: 'Home Layout' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`pb-3 px-3.5 text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === t.id
                  ? 'text-teal-deep border-b-2 border-teal-deep'
                  : 'text-teal-storm hover:text-teal-deep'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm text-teal-deep">
          
          {/* TAB 1: INTERESTS & ACTIVITY TIME */}
          {activeTab === 'interests' && (
            <div className="space-y-5">
              <div>
                <p className="text-xs text-teal-storm leading-relaxed mb-3">
                  Select as many interests as you like. Your homepage prioritizes relevant guidance without hiding any section.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {AVAILABLE_INTERESTS.map((opt) => {
                    const isChecked = selectedInterests.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleInterest(opt.id)}
                        className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 touch-manipulation ${
                          isChecked
                            ? 'bg-teal-cloudWhite border-teal-deep shadow-nature-sm'
                            : 'bg-white border-teal-mist/80 hover:border-teal-blueGrey text-teal-storm'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                          isChecked ? 'bg-teal-deep text-white' : 'bg-teal-mist/40 text-teal-storm'
                        }`}>
                          {getInterestIcon(opt.iconName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className={`text-xs font-bold ${isChecked ? 'text-teal-deep' : 'text-teal-storm'}`}>
                              {opt.label}
                            </span>
                            {isChecked && <Check className="w-3.5 h-3.5 text-teal-deep flex-shrink-0" />}
                          </div>
                          <p className="text-[11px] text-teal-storm/90 leading-tight mt-1 line-clamp-2">
                            {opt.summary}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedInterests.includes('custom') && (
                <div>
                  <label className="block text-xs font-bold text-teal-deep mb-1">
                    Custom Interest Description:
                  </label>
                  <input
                    type="text"
                    value={customInterest}
                    onChange={(e) => setCustomInterest(e.target.value)}
                    placeholder="e.g. Evening walk with elderly parents around 5 PM"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-teal-mist text-xs focus:outline-none focus:ring-2 focus:ring-teal-deep text-teal-deep"
                  />
                </div>
              )}

              {/* Preferred Activity Times */}
              <div className="pt-2 border-t border-teal-mist/60">
                <label className="block text-xs font-bold text-teal-deep mb-2 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-teal-atmospheric" />
                  Preferred Outdoor / Commute Window:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'early-morning', label: 'Morning (5–10 AM)' },
                    { id: 'midday', label: 'Midday (11–4 PM)' },
                    { id: 'evening', label: 'Evening (4–8 PM)' },
                    { id: 'flexible', label: 'Flexible Anytime' },
                  ].map((win) => (
                    <button
                      key={win.id}
                      type="button"
                      onClick={() => setPreferredTime(win.id as UserPreferences['preferredActivityTime'])}
                      className={`p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                        preferredTime === win.id
                          ? 'bg-teal-deep text-white border-teal-deep shadow-sm'
                          : 'bg-white border-teal-mist text-teal-storm hover:border-teal-blueGrey'
                      }`}
                    >
                      {win.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SAVED LOCATIONS (SPECIFIC PLACE AUTOCOMPLETE, AUTOMATIC DATA SOURCE) */}
          {activeTab === 'places' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-teal-storm">
                  Search any specific place, campus, park, or store. Vayu Sethu automatically resolves live air & weather for its coordinates.
                </p>
                {!showAddPlaceForm && (
                  <button
                    type="button"
                    onClick={() => setShowAddPlaceForm(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-deep text-white text-xs font-semibold hover:bg-teal-storm transition-colors shadow-nature-sm flex-shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Place
                  </button>
                )}
              </div>

              {/* Add Place Form with Real Autocomplete */}
              {showAddPlaceForm && (
                <div className="p-4 rounded-2xl bg-teal-cloudWhite border border-teal-mist space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-deep font-mono">
                    Search & Save Any Location
                  </h4>

                  <div>
                    <label className="block text-[11px] font-medium text-teal-storm mb-1">
                      Search specific place (e.g. D-Mart, Lalbagh, Christ University, office)
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-teal-storm absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={placeSearchQuery}
                        onChange={(e) => {
                          setPlaceSearchQuery(e.target.value);
                          setSelectedSearchResult(null);
                        }}
                        placeholder="Type place, street, branch or landmark..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-teal-mist bg-white text-xs text-teal-deep focus:ring-1 focus:ring-teal-deep focus:outline-none"
                      />
                    </div>

                    {searchingPlaces && (
                      <div className="text-[11px] text-teal-storm mt-1.5 px-1">Searching places...</div>
                    )}

                    {placeResults.length > 0 && !selectedSearchResult && (
                      <div className="mt-1.5 bg-white border border-teal-mist rounded-xl max-h-40 overflow-y-auto shadow-sm divide-y divide-teal-mist/40">
                        {placeResults.map((res, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setSelectedSearchResult(res);
                              setPlaceSearchQuery(res.name);
                              if (!newPlaceLabel) setNewPlaceLabel(res.name);
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-teal-cloudWhite flex flex-col"
                          >
                            <span className="font-bold text-teal-deep">{res.name}</span>
                            <span className="text-[10px] text-teal-storm truncate">{res.fullName}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {selectedSearchResult && (
                      <div className="mt-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 flex items-center justify-between">
                        <span className="truncate">Selected: <strong>{selectedSearchResult.name}</strong></span>
                        <span className="text-[10px] font-mono">Auto-telemetry ready</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-teal-storm mb-1">Shortcut Label</label>
                      <input
                        type="text"
                        value={newPlaceLabel}
                        onChange={(e) => setNewPlaceLabel(e.target.value)}
                        placeholder="e.g. Home, My Gym, Office"
                        className="w-full px-3 py-2 rounded-xl border border-teal-mist bg-white text-xs focus:ring-1 focus:ring-teal-deep"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-teal-storm mb-1">Category</label>
                      <select
                        value={newPlaceTag}
                        onChange={(e) => setNewPlaceTag(e.target.value as SavedPlace['tag'])}
                        className="w-full px-3 py-2 rounded-xl border border-teal-mist text-xs focus:ring-1 focus:ring-teal-deep bg-white"
                      >
                        <option value="home">Home</option>
                        <option value="work">Work / Office</option>
                        <option value="college">College / Campus</option>
                        <option value="cycling">Cycling Spot</option>
                        <option value="gym">Gym / Fitness</option>
                        <option value="custom">Custom Place</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddPlaceForm(false);
                        setSelectedSearchResult(null);
                      }}
                      className="px-3 py-1.5 text-xs text-teal-storm hover:text-teal-deep font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPlace}
                      disabled={!selectedSearchResult}
                      className="px-4 py-1.5 rounded-xl bg-teal-deep text-white text-xs font-semibold hover:bg-teal-storm disabled:opacity-40"
                    >
                      Save Location
                    </button>
                  </div>
                </div>
              )}

              {/* Saved Places List */}
              <div className="space-y-2.5">
                {savedPlaces.map((place) => (
                  <div
                    key={place.id}
                    className="p-3.5 rounded-2xl bg-white border border-teal-mist/80 flex items-center justify-between gap-3 shadow-nature-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-xl bg-teal-cloudWhite border border-teal-mist flex items-center justify-center flex-shrink-0">
                        {getPlaceIcon(place.tag)}
                      </div>
                      <div className="min-w-0 flex-1">
                        {editingPlaceId === place.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingPlaceName}
                              onChange={(e) => setEditingPlaceName(e.target.value)}
                              className="px-2 py-1 text-xs border border-teal-deep rounded-lg w-40"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRename(place.id)}
                              className="text-xs font-bold text-teal-deep px-2 py-1 bg-teal-mist rounded-lg"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-teal-deep truncate">
                              {place.name}
                            </span>
                            {place.isPrimary && (
                              <span className="text-[9px] font-mono uppercase bg-teal-deep text-white px-2 py-0.5 rounded-full font-bold">
                                Primary
                              </span>
                            )}
                          </div>
                        )}
                        <span className="text-[11px] text-teal-storm flex items-center gap-1 mt-0.5 truncate">
                          <MapPin className="w-3 h-3 text-teal-atmospheric flex-shrink-0" />
                          {place.address || `${place.coordinates[0].toFixed(3)}, ${place.coordinates[1].toFixed(3)}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      {!place.isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(place.id)}
                          className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-teal-cloudWhite text-teal-deep hover:bg-teal-mist"
                          title="Set as Primary Home Location"
                        >
                          Set Primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlaceId(place.id);
                          setEditingPlaceName(place.name);
                        }}
                        className="p-1.5 text-teal-storm hover:text-teal-deep"
                        title="Rename place"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePlace(place.id)}
                        className="p-1.5 text-teal-storm hover:text-rose-600 transition-colors"
                        title="Remove place"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: ALERT PREFERENCES */}
          {activeTab === 'alerts' && (
            <div className="space-y-3">
              <p className="text-xs text-teal-storm">
                Choose which environmental precautions Vayu highlights before you step outdoors.
              </p>

              <div className="space-y-2.5 pt-1">
                {[
                  { key: 'pollution', label: 'Elevated Air Pollution & Dust Alerts', desc: 'Reminds you about masks or low-exposure routes when particulates rise.' },
                  { key: 'rain', label: 'Rain & Shower Advisories', desc: 'Notifies you to pack an umbrella when precipitation is forecasted.' },
                  { key: 'heat', label: 'Warm Weather & Hydration Reminders', desc: 'Prompts you to carry water during warm afternoons.' },
                  { key: 'uv', label: 'High UV Sun Protection', desc: 'Advises sunscreen or eyewear when UV index reaches elevated levels.' },
                  { key: 'cold', label: 'Cool Morning Layering Hints', desc: 'Recommends a light windbreaker when temperatures drop below 19°C.' },
                ].map((item) => {
                  const k = item.key as keyof AlertPreferences;
                  const enabled = alertPrefs[k];
                  return (
                    <label
                      key={item.key}
                      className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 cursor-pointer transition-all ${
                        enabled ? 'bg-teal-cloudWhite border-teal-deep/30' : 'bg-white border-teal-mist text-teal-storm'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          enabled ? 'bg-teal-deep text-white' : 'bg-teal-mist/40 text-teal-storm'
                        }`}>
                          <Bell className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-teal-deep">{item.label}</div>
                          <div className="text-[11px] text-teal-storm mt-0.5">{item.desc}</div>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => setAlertPrefs((prev) => ({ ...prev, [k]: !prev[k] }))}
                        className="mt-1 accent-[#003F50] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: SECTIONS CONFIG */}
          {activeTab === 'sections' && (
            <div className="space-y-3">
              <p className="text-xs text-teal-storm">
                Choose which modules appear on your home screen. You can always reach all features from navigation.
              </p>

              <div className="space-y-2 pt-2">
                {sections.map((sec) => (
                  <label
                    key={sec.id}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                      sec.enabled
                        ? 'bg-teal-cloudWhite border-teal-deep/30'
                        : 'bg-white border-teal-mist text-teal-storm'
                    } ${sec.required ? 'opacity-80 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-5 h-5 rounded-lg flex items-center justify-center text-xs ${
                        sec.enabled ? 'bg-teal-deep text-white' : 'border border-teal-mist bg-white'
                      }`}>
                        {sec.enabled && <Check className="w-3.5 h-3.5" />}
                      </div>
                      <span className="text-xs font-semibold text-teal-deep">
                        {sec.label}
                      </span>
                    </div>

                    {sec.required ? (
                      <span className="text-[10px] font-mono uppercase text-teal-storm">Always visible</span>
                    ) : (
                      <input
                        type="checkbox"
                        checked={sec.enabled}
                        onChange={() => toggleSection(sec.id)}
                        className="sr-only"
                      />
                    )}
                  </label>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 sm:p-6 border-t border-teal-mist/60 bg-teal-cloudWhite flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-teal-storm hover:text-teal-deep transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            className="px-6 py-2.5 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-storm transition-all shadow-nature"
          >
            Apply & Save
          </button>
        </div>

      </div>
    </div>
  );
};

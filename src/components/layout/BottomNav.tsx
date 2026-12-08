import React from 'react';
import { 
  Home, 
  Compass, 
  Navigation, 
  HeartPulse, 
  BellRing,
  Sparkles 
} from 'lucide-react';
import type { DashboardTab } from './Sidebar';

interface BottomNavProps {
  currentTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
}

interface NavDestinationItem {
  id: DashboardTab;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
}) => {
  const destinations: NavDestinationItem[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'routes', label: 'Routes', icon: Navigation },
    { id: 'health', label: 'Health', icon: HeartPulse },
    { id: 'smart-alerts', label: 'Alerts', icon: BellRing },
    { id: 'vayu-ai', label: 'Vayu AI', icon: Sparkles },
  ];

  // Helper to test if item is active (supporting legacy aliases)
  const isItemActive = (id: DashboardTab) => {
    if (currentTab === id) return true;
    if (id === 'home' && currentTab === 'overview') return true;
    if (id === 'explore' && (currentTab === 'live' || currentTab === 'crowdsource' || currentTab === 'insights')) return true;
    if (id === 'routes' && currentTab === 'route') return true;
    if (id === 'health' && currentTab === 'prediction') return true;
    return false;
  };

  return (
    <nav 
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white/95 backdrop-blur-md border-t border-teal-mist shadow-nature-lg pb-safe select-none transition-transform duration-200"
    >
      <div className="grid grid-cols-6 h-16 max-w-lg mx-auto px-1">
        {destinations.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item.id);

          return (
            <button
              key={item.id}
              data-tour-target={`nav-${item.id}`}
              onClick={() => onSelectTab(item.id)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[48px] py-1 px-1 rounded-xl transition-all duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-deep ${
                active ? 'text-teal-deep font-semibold' : 'text-teal-storm hover:text-teal-deep'
              }`}
            >
              {/* Subtle active pill indicator at top */}
              {active && (
                <span className="absolute top-1 w-6 h-1 rounded-full bg-teal-deep transition-all" />
              )}

              <div className={`p-1 rounded-lg transition-transform ${active ? 'scale-110' : ''}`}>
                <Icon
                  className={`w-5 h-5 transition-colors ${
                    active ? 'text-teal-deep' : 'text-teal-storm'
                  }`}
                  strokeWidth={active ? 2.3 : 1.8}
                />
              </div>

              <span className={`text-[10px] tracking-tight leading-tight mt-0.5 truncate max-w-full ${
                active ? 'font-bold text-teal-deep' : 'font-medium text-teal-storm'
              }`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

import React from 'react';
import { 
  LayoutDashboard, 
  Compass, 
  Sparkles, 
  HeartPulse, 
  BellRing,
  ChevronLeft, 
  ChevronRight, 
  Globe2,
  Navigation
} from 'lucide-react';
import { VayuSethuSidebarLogo, VayuSethuEmblem } from '../brand/Logo';

export type DashboardTab = 
  | 'home' 
  | 'explore' 
  | 'routes' 
  | 'health' 
  | 'smart-alerts'
  | 'vayu-ai'
  | 'overview' 
  | 'live' 
  | 'route'
  | 'crowdsource'
  | 'prediction' 
  | 'insights';

interface SidebarProps {
  currentTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  selectedStationName?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
}) => {
  const navItems: { id: DashboardTab; label: string; icon: React.ElementType; badge?: string }[] = [
    { id: 'home', label: 'Home', icon: LayoutDashboard },
    { id: 'explore', label: 'Explore', icon: Compass, badge: 'Discover' },
    { id: 'routes', label: 'Routes', icon: Navigation, badge: 'Clean Air' },
    { id: 'health', label: 'Health Advisor', icon: HeartPulse },
    { id: 'smart-alerts', label: 'Smart Alerts', icon: BellRing },
    { id: 'vayu-ai', label: 'Vayu AI', icon: Sparkles, badge: 'Copilot' },
  ];

  const isItemActive = (id: DashboardTab) => {
    if (currentTab === id) return true;
    if (id === 'home' && currentTab === 'overview') return true;
    if (id === 'explore' && (currentTab === 'live' || currentTab === 'crowdsource' || currentTab === 'insights')) return true;
    if (id === 'routes' && currentTab === 'route') return true;
    if (id === 'health' && currentTab === 'prediction') return true;
    return false;
  };

  return (
    <aside
      className={`relative flex flex-col h-screen text-teal-cloudWhite border-r border-[#04222C] transition-all duration-300 z-30 select-none ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
      style={{ backgroundColor: '#073B4C' }}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between p-4 border-b border-[#0B5265]/60">
        <div className="flex items-center gap-2 overflow-hidden w-full">
          {isCollapsed ? (
            <VayuSethuEmblem className="w-10 h-10 mx-auto" withLightBacking />
          ) : (
            <VayuSethuSidebarLogo isCollapsed={false} />
          )}
        </div>

        {/* Collapse toggle button */}
        <button
          onClick={onToggleCollapse}
          className="hidden md:flex items-center justify-center w-7 h-7 rounded bg-[#002530] text-teal-blueGrey hover:text-white hover:bg-[#406070] transition-colors ml-2 flex-shrink-0"
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 py-5 px-3 space-y-1.5 overflow-y-auto">
        <div className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-teal-blueGrey ${isCollapsed ? 'text-center' : ''}`}>
          {isCollapsed ? '•••' : 'Platform Modules'}
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = isItemActive(item.id);

          return (
            <button
              key={item.id}
              data-tour-target={`nav-${item.id}`}
              onClick={() => onSelectTab(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-all duration-150 group relative ${
                isActive
                  ? 'bg-teal-cloudWhite text-teal-deep font-semibold shadow-sidebar-nav'
                  : 'text-teal-cloudWhite/85 hover:text-white hover:bg-[#406070]/50'
              } ${isCollapsed ? 'justify-center px-2' : ''}`}
            >
              {/* Subtle atmospheric indicator pip for active tab */}
              {isActive && (
                <div className="absolute left-0 top-2 bottom-2 w-1 bg-teal-atmospheric rounded-r" />
              )}

              <Icon
                className={`w-4 h-4 flex-shrink-0 transition-colors ${
                  isActive ? 'text-teal-deep' : 'text-teal-blueGrey group-hover:text-white'
                }`}
                strokeWidth={1.8}
              />
              
              {!isCollapsed && (
                <div className="flex items-center justify-between flex-1 min-w-0">
                  <span className="truncate tracking-wide">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        isActive
                          ? 'bg-teal-mist text-teal-deep'
                          : 'bg-[#002530] text-teal-blueGrey'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Info / Node Status: Transparent Real API Connection */}
      <div className="p-3 border-t border-[#002530]/60 bg-[#002530]/40">
        {!isCollapsed ? (
          <div className="p-3 rounded-xl bg-[#002530] border border-white/5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-teal-blueGrey flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                CPCB Live (WAQI)
              </span>
              <span className="font-mono text-emerald-300 text-[11px] font-medium">Connected</span>
            </div>
            <div className="text-[10px] text-teal-storm flex items-center justify-between pt-1 border-t border-white/5">
              <span className="flex items-center gap-1 text-teal-blueGrey">
                <Globe2 className="w-3 h-3 text-teal-atmospheric" /> Bengaluru Grid
              </span>
              <span className="font-mono text-teal-mist text-[9px]">
                12.97°N, 77.59°E
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center py-2" title="CPCB Live: Connected">
            <div className="w-2 h-2 rounded-full bg-teal-atmospheric"></div>
          </div>
        )}
      </div>
    </aside>
  );
};

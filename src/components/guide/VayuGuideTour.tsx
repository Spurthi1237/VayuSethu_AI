import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, X, RotateCcw, Sparkles, Compass } from 'lucide-react';
import { VayuAvatar, type VayuMood } from '../ai/VayuAvatar';
import type { DashboardTab } from '../layout/Sidebar';
import { markVayuTourCompleted } from '../../utils/vayuTour';

interface TourStep {
  id: string;
  title: string;
  body: string;
  mood: VayuMood;
  targetId: string | null;
  tabToShow?: DashboardTab;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: "Hi! I'm Vayu, your environmental companion",
    body: 'I help you understand the air and weather around you, discover places outdoors, plan cleaner routes, and prepare before you head outside.',
    mood: 'happy',
    targetId: null,
    tabToShow: 'home',
  },
  {
    id: 'home',
    title: 'Your Atmospheric Home',
    body: "This is your Home. It shows the weather and air conditions around your location. The atmosphere shifts smoothly depending on what's happening outside.",
    mood: 'tour',
    targetId: 'home-hero',
    tabToShow: 'home',
  },
  {
    id: 'explore',
    title: 'Explore Places Around You',
    body: 'Want to discover somewhere to go? Explore helps you find parks, green spaces, and nearby outdoor destinations along with their live air and weather conditions.',
    mood: 'tour',
    targetId: 'nav-explore',
  },
  {
    id: 'health',
    title: 'Health Advisory & Activity Readiness',
    body: "Before walking, running, cycling, or spending time outdoors, check here. I'll show whether conditions suit your activity and what precautions help most.",
    mood: 'tour',
    targetId: 'nav-health',
  },
  {
    id: 'routes',
    title: 'Clean-Air Route Comparison',
    body: 'Planning to go somewhere? Compare road routes side by side for travel time and estimated pollution exposure, and pick the path that suits your trip.',
    mood: 'tour',
    targetId: 'nav-routes',
  },
  {
    id: 'smart-alerts',
    title: 'Smart Alerts & Outing Prep',
    body: "Planning an activity later? Set a gentle reminder and preparation checklist tailored to your destination's forecast air and weather.",
    mood: 'tour',
    targetId: 'nav-smart-alerts',
  },
  {
    id: 'vayu-ai',
    title: 'Ask Vayu Anytime',
    body: "Have a question? Ask me anything about your air quality, weather, activities, precautions, or the places you're planning to visit.",
    mood: 'speaking',
    targetId: 'nav-vayu-ai',
  },
  {
    id: 'ready',
    title: "You're ready to breathe easy!",
    body: "Explore at your own pace. You can always replay this guided tour from Home whenever you'd like a refresher.",
    mood: 'happy',
    targetId: null,
  },
];

interface VayuGuideTourProps {
  isOpen: boolean;
  onClose: (completed: boolean) => void;
  onNavigateTab: (tab: DashboardTab) => void;
  onAskVayu: (prompt?: string) => void;
}

interface HighlightBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const VayuGuideTour: React.FC<VayuGuideTourProps> = ({
  isOpen,
  onClose,
  onNavigateTab,
  onAskVayu,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [highlightBox, setHighlightBox] = useState<HighlightBox | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const currentStep = TOUR_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  const measureTarget = useCallback(() => {
    if (!isOpen) return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    const tId = currentStep.targetId;
    if (!tId) {
      setHighlightBox(null);
      return;
    }

    const candidates = Array.from(
      document.querySelectorAll(`[data-tour-target="${tId}"]`)
    ) as HTMLElement[];

    // Find visible element (supports responsive switch between desktop Sidebar and mobile BottomNav)
    const visibleEl = candidates.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });

    if (!visibleEl) {
      setHighlightBox(null);
      return;
    }

    if (tId !== 'home-hero') {
      visibleEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    const rect = visibleEl.getBoundingClientRect();
    setHighlightBox({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [isOpen, currentStep.targetId]);

  useEffect(() => {
    if (!isOpen) return;
    if (currentStep.tabToShow) {
      onNavigateTab(currentStep.tabToShow);
    }
    const raf = requestAnimationFrame(() => measureTarget());
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isOpen, stepIdx, currentStep.tabToShow, onNavigateTab, measureTarget]);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) {
      setStepIdx(0);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        markVayuTourCompleted(false);
        onClose(false);
      } else if (e.key === 'ArrowRight' && stepIdx < TOUR_STEPS.length - 1) {
        setStepIdx((s) => s + 1);
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        setStepIdx((s) => s - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stepIdx, onClose]);

  if (!isOpen) return null;

  const finishTour = (completed: boolean, destTab?: DashboardTab) => {
    markVayuTourCompleted(true);
    if (destTab) onNavigateTab(destTab);
    onClose(completed);
  };

  // Responsive card placement: beside sidebar on desktop, bottom/top sheet on mobile or centered for intro/outro
  const isMobile = viewport.w < 768;
  const cardWidth = Math.min(390, viewport.w - 32);

  let cardStyle: React.CSSProperties;
  let arrowSide: 'left' | 'bottom' | 'top' | 'none' = 'none';

  if (!highlightBox) {
    cardStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: `${cardWidth}px`,
    };
  } else if (isMobile) {
    // On mobile, place cleanly opposite the highlighted region so controls are never covered
    const highlightIsLowerHalf = highlightBox.top > viewport.h * 0.52;
    cardStyle = highlightIsLowerHalf
      ? {
          bottom: `${Math.max(84, viewport.h - highlightBox.top + 14)}px`,
          left: '50%',
          transform: 'translateX(-50%)',
          width: `${cardWidth}px`,
        }
      : {
          bottom: '84px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: `${cardWidth}px`,
        };
    arrowSide = highlightIsLowerHalf ? 'bottom' : 'none';
  } else if (currentStep.targetId === 'home-hero') {
    cardStyle = {
      top: `${Math.min(viewport.h - 300, Math.max(96, highlightBox.top + 28))}px`,
      left: `${Math.min(viewport.w - cardWidth - 28, Math.max(28, highlightBox.left + highlightBox.width - cardWidth - 28))}px`,
      width: `${cardWidth}px`,
    };
    arrowSide = 'none';
  } else {
    // Desktop sidebar nav spotlight -> float cleanly to the right of sidebar
    const desiredTop = Math.min(viewport.h - 280, Math.max(84, highlightBox.top - 24));
    const desiredLeft = Math.min(viewport.w - cardWidth - 24, highlightBox.left + highlightBox.width + 18);
    cardStyle = {
      top: `${desiredTop}px`,
      left: `${desiredLeft}px`,
      width: `${cardWidth}px`,
    };
    arrowSide = 'left';
  }

  return (
    <div
      className="fixed inset-0 z-[70] pointer-events-none"
      role="dialog"
      aria-modal="false"
      aria-label="Vayu Guided Tour"
    >
      {/* Dimmed Spotlight Layer */}
      {highlightBox ? (
        <div
          className="fixed rounded-2xl transition-all duration-300 ease-out pointer-events-none"
          style={{
            top: `${highlightBox.top - 6}px`,
            left: `${highlightBox.left - 6}px`,
            width: `${highlightBox.width + 12}px`,
            height: `${highlightBox.height + 12}px`,
            boxShadow: '0 0 0 9999px rgba(4, 34, 44, 0.48), 0 0 0 3px #508F9F',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[#04222C]/45 backdrop-blur-[2px] pointer-events-auto" />
      )}

      {/* Guided Popover Card */}
      <div
        className="fixed z-[75] pointer-events-auto rounded-3xl bg-white border border-teal-blueGrey/70 shadow-nature-lg p-5 sm:p-6 transition-all duration-300"
        style={cardStyle}
      >
        {/* Callout Pointer Arrow (Desktop sidebar alignment) */}
        {arrowSide === 'left' && highlightBox && (
          <div
            className="hidden md:block absolute -left-2 top-8 w-4 h-4 bg-white border-l border-b border-teal-blueGrey/70 rotate-45"
            aria-hidden="true"
          />
        )}
        {arrowSide === 'bottom' && (
          <div
            className="md:hidden absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-white border-r border-b border-teal-blueGrey/70 rotate-45"
            aria-hidden="true"
          />
        )}

        {/* Top Bar: Step badge & End Tour */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-teal-mist text-teal-deep text-[11px] font-mono font-bold">
              Step {stepIdx + 1} / {TOUR_STEPS.length}
            </span>
            <div className="flex items-center gap-1">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  aria-label={`Go to step ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIdx ? 'w-4 bg-teal-deep' : 'w-1.5 bg-teal-blueGrey/70 hover:bg-teal-atmospheric'
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => finishTour(false)}
            className="p-1.5 rounded-full text-teal-storm hover:text-teal-deep hover:bg-teal-mist/60 transition-colors"
            title="Exit tour"
            aria-label="Exit tour"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mascot + Message */}
        <div className="flex items-start gap-3.5">
          <div className="flex-shrink-0">
            <VayuAvatar mood={currentStep.mood} size="md" interactive={false} />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h3
              className="text-base sm:text-lg font-bold text-teal-deep font-serif leading-snug"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {currentStep.title}
            </h3>
            <p className="text-xs sm:text-sm text-teal-storm leading-relaxed">
              {currentStep.body}
            </p>
          </div>
        </div>

        {/* Action Row */}
        {isLast ? (
          <div className="mt-5 pt-3 border-t border-teal-mist flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setStepIdx(0)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-teal-storm hover:text-teal-deep hover:bg-teal-mist/50 inline-flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  finishTour(true);
                  onAskVayu();
                }}
                className="px-3.5 py-2 rounded-xl bg-teal-mist text-teal-deep text-xs font-bold hover:bg-teal-blueGrey/40 inline-flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask Vayu</span>
              </button>
              <button
                type="button"
                onClick={() => finishTour(true, 'explore')}
                className="px-4 py-2 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Start exploring</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 pt-3 border-t border-teal-mist flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => finishTour(false)}
              className="text-xs font-semibold text-teal-storm hover:text-teal-deep px-2 py-1.5 rounded-lg hover:bg-teal-mist/40 transition-colors"
            >
              Skip tour
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
                  className="px-3 py-1.5 rounded-xl border border-teal-blueGrey text-teal-deep text-xs font-semibold hover:bg-teal-cloudWhite inline-flex items-center gap-1 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setStepIdx((s) => Math.min(TOUR_STEPS.length - 1, s + 1))}
                className="px-4 py-1.5 rounded-xl bg-teal-deep text-white text-xs font-bold hover:bg-teal-ocean inline-flex items-center gap-1 shadow-sm transition-colors"
              >
                <span>{isFirst ? 'Start Tour' : 'Next'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

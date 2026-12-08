import React from 'react';

interface LogoProps {
  className?: string;
  variant?: 'full' | 'horizontal' | 'emblem' | 'sidebar';
  lightText?: boolean;
}

/**
 * Official Vayu Sethu Interwoven Atmospheric Emblem (/vayu-emblem.png, cropped strictly from official logo asset)
 * Preserves exact original proportions without distortion or redrawing.
 */
export const VayuSethuEmblem: React.FC<{ className?: string; withLightBacking?: boolean }> = ({
  className = 'w-10 h-10',
  withLightBacking = false,
}) => {
  return (
    <div
      className={`relative inline-flex items-center justify-center flex-shrink-0 select-none ${
        withLightBacking ? 'rounded-xl bg-[#F8FAFB] p-1 shadow-sm ring-1 ring-[#B9CFD7]/40' : ''
      } ${className}`}
    >
      <img
        src="/vayu-emblem.png"
        alt="Vayu Sethu Logo"
        className="w-full h-full object-contain transition-transform duration-300"
        loading="eager"
        draggable={false}
      />
    </div>
  );
};

/**
 * Full Official Vayu Sethu Lockup (/vayu-logo-full.png, cropped from official supplied asset)
 * Includes interwoven symbol + VAYU SETU wordmark + AIR QUALITY TRACKING tagline.
 */
export const VayuSethuOfficialLockup: React.FC<{
  className?: string;
  framed?: boolean;
}> = ({ className = 'w-48 sm:w-56', framed = true }) => {
  return (
    <div
      className={`inline-flex items-center justify-center select-none ${
        framed
          ? 'rounded-3xl bg-[#F8FAFB]/95 px-6 py-4 shadow-nature border border-[#B9CFD7]/60 backdrop-blur-sm'
          : ''
      }`}
    >
      <img
        src="/vayu-logo-full.png"
        alt="Vayu Sethu — Air Quality Tracking"
        className={`${className} h-auto object-contain`}
        loading="eager"
        draggable={false}
      />
    </div>
  );
};

/**
 * Horizontal Logo for Headers & Footers:
 * Official Emblem + Brand Wordmark in Deep Navy Teal (#073B4C)
 */
export const VayuSethuHorizontalLogo: React.FC<{
  className?: string;
  lightText?: boolean;
  showMotto?: boolean;
}> = ({
  className = 'h-12',
  lightText = false,
  showMotto = true,
}) => {
  const primaryTextColor = lightText ? '#F8FAFB' : '#073B4C';
  const subTextColor = lightText ? '#B9CFD7' : '#496779';

  return (
    <div className={`flex items-center gap-3 ${className} select-none`}>
      <VayuSethuEmblem className="h-full aspect-square p-0.5" withLightBacking={lightText} />

      <div className="flex flex-col justify-center min-w-0">
        <span
          className="text-lg sm:text-xl font-extrabold uppercase tracking-[0.14em] leading-none"
          style={{
            color: primaryTextColor,
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
          }}
        >
          VAYU SETU
        </span>
        {showMotto && (
          <span
            className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.22em] mt-1 truncate"
            style={{ color: subTextColor }}
          >
            AIR QUALITY TRACKING
          </span>
        )}
      </div>
    </div>
  );
};

/**
 * Compact Logo for Sidebar Navigation
 */
export const VayuSethuSidebarLogo: React.FC<{
  isCollapsed: boolean;
}> = ({ isCollapsed }) => {
  if (isCollapsed) {
    return (
      <div className="flex items-center justify-center w-full py-1">
        <VayuSethuEmblem className="w-9 h-9" withLightBacking />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 w-full py-1 select-none">
      <VayuSethuEmblem className="w-10 h-10" withLightBacking />
      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm sm:text-base font-extrabold uppercase tracking-[0.14em] text-[#F8FAFB] truncate">
            VAYU SETU
          </span>
        </div>
        <div className="text-[9px] font-semibold tracking-[0.18em] text-[#B9CFD7] uppercase truncate mt-0.5">
          Air Quality Tracking
        </div>
      </div>
    </div>
  );
};

/**
 * Main Logo Export
 */
export const Logo: React.FC<LogoProps> = ({
  className = 'h-12',
  variant = 'horizontal',
  lightText = false,
}) => {
  switch (variant) {
    case 'emblem':
      return <VayuSethuEmblem className={className} withLightBacking={lightText} />;
    case 'sidebar':
      return <VayuSethuSidebarLogo isCollapsed={false} />;
    case 'full':
      return <VayuSethuOfficialLockup className={className} />;
    case 'horizontal':
    default:
      return <VayuSethuHorizontalLogo className={className} lightText={lightText} showMotto />;
  }
};

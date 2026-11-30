import { useState } from 'react';

interface AcademyLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const OFFICIAL_LOGO_PATH = '/assets/aistudio/file_00000000a6dc82119a20d7a550a7835e_4efcaccf.png';

const IMAGE_HEIGHT_CLASSES: Record<NonNullable<AcademyLogoProps['size']>, string> = {
  sm: 'h-8 w-auto',
  md: 'h-11 w-auto',
  lg: 'h-16 w-auto',
  xl: 'h-24 w-auto',
};

const FRAME_CLASSES: Record<NonNullable<AcademyLogoProps['size']>, string> = {
  sm: 'rounded-lg px-1.5 py-1',
  md: 'rounded-xl px-2 py-1.5',
  lg: 'rounded-xl px-2.5 py-2',
  xl: 'rounded-2xl px-3.5 py-2.5',
};

/**
 * Displays the official uploaded Maayer Doya Academy logo directly from
 * /assets/aistudio/file_00000000a6dc82119a20d7a550a7835e_4efcaccf.png
 * preserving original proportions, typography, and colors.
 */
export function AcademyLogo({ className = '', size = 'md' }: AcademyLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        aria-label="Maayer Doya Academy Emblem"
        className={`${IMAGE_HEIGHT_CLASSES[size]} ${FRAME_CLASSES[size]} ${className} inline-flex items-center justify-center border border-[#22D3EE]/35 bg-[#0B3D91]/40 text-white font-display font-bold tracking-tight shrink-0 select-none`}
      >
        <span className={size === 'sm' ? 'text-xs' : size === 'xl' ? 'text-xl' : 'text-sm'}>
          MDA
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center bg-white shadow-sm ring-1 ring-white/20 shrink-0 select-none ${FRAME_CLASSES[size]} ${className}`}
    >
      <img
        src={OFFICIAL_LOGO_PATH}
        alt="Maayer Doya Academy Official Logo"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${IMAGE_HEIGHT_CLASSES[size]} object-contain`}
      />
    </div>
  );
}

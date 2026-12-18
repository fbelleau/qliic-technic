import React, { useEffect, useState } from 'react';
import { TECHNIC_COLORS } from '../data/colors';
import { renderPartThumbnail, renderStepThumbnail } from '../three/thumbnailService';
import type { TechnicColorId, TechnicProject } from '../types/technic';

interface PartThumbnailProps {
  partId: string;
  color: TechnicColorId;
  alt: string;
  className?: string;
}

export const PartThumbnail: React.FC<PartThumbnailProps> = ({
  partId,
  color,
  alt,
  className = 'w-full h-36',
}) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const url = renderPartThumbnail(partId, color);
      if (active && url) setSrc(url);
    }, 12);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [partId, color]);

  const swatch = TECHNIC_COLORS[color]?.hex ?? '#9CA3AF';

  if (src) {
    return (
      <div className={`relative overflow-hidden bg-[#F3F4F7] ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#F3F4F7] flex items-center justify-center ${className}`}
      aria-label={alt}
    >
      <svg
        viewBox="0 0 120 60"
        className="w-2/3 h-2/3 opacity-75"
        aria-hidden="true"
      >
        <rect
          x="14"
          y="18"
          width="92"
          height="24"
          rx="12"
          fill={swatch}
          stroke="#1E293B"
          strokeOpacity="0.18"
          strokeWidth="2"
        />
        <circle cx="30" cy="30" r="6" fill="#F3F4F7" />
        <circle cx="60" cy="30" r="6" fill="#F3F4F7" />
        <circle cx="90" cy="30" r="6" fill="#F3F4F7" />
      </svg>
    </div>
  );
};

interface StepThumbnailProps {
  project: TechnicProject;
  stepNumber: number;
  highlightCurrent?: boolean;
  className?: string;
}

export const StepThumbnail: React.FC<StepThumbnailProps> = ({
  project,
  stepNumber,
  highlightCurrent = true,
  className = 'w-full aspect-[4/3]',
}) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const url = renderStepThumbnail(project, stepNumber, highlightCurrent);
      if (active && url) setSrc(url);
    }, stepNumber * 20);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [project, stepNumber, highlightCurrent]);

  if (src) {
    return (
      <div className={`relative overflow-hidden bg-[#ECEFF4] ${className}`}>
        <img
          src={src}
          alt={
            highlightCurrent
              ? `${project.title} — Étape ${stepNumber}`
              : project.title
          }
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#ECEFF4] flex items-center justify-center ${className}`}
    >
      <span className="font-mono text-xs text-slate-400 tabular-nums">
        Rendu 3D · {highlightCurrent ? `Étape ${stepNumber}` : project.code}
      </span>
    </div>
  );
};

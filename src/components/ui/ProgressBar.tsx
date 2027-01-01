'use client';

import { motion, useReducedMotion } from 'framer-motion';

interface ProgressBarProps {
  /** Progress value between 0 and 1 (clamped cleanly). */
  progress: number;
  overLimit?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function ProgressBar({
  progress,
  overLimit = false,
  className = '',
  ariaLabel,
}: ProgressBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className={`h-[7px] w-full overflow-hidden rounded-full bg-white/[0.09] ${className}`}
    >
      <motion.div
        initial={prefersReducedMotion ? { scaleX: clamped } : { scaleX: 0 }}
        animate={{ scaleX: clamped }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
        }
        style={{
          transformOrigin: 'left center',
          backgroundColor: overLimit ? undefined : 'var(--accent-primary)',
        }}
        className={`h-full w-full rounded-full will-change-transform ${
          overLimit ? 'bg-rose-400' : ''
        }`}
      />
    </div>
  );
}

'use client';

import { type ReactNode } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

export function GlassCard({ children, className = '', delay = 0 }: GlassCardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.28, delay, ease: [0.22, 1, 0.36, 1] }
      }
      className={`glass-card backdrop-blur-2xl rounded-[18px] p-3.5 ${className}`}
    >
      {children}
    </motion.section>
  );
}

interface ActionButtonProps
  extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: ReactNode;
  variant?: 'primary' | 'ghost';
}

export function ActionButton({
  children,
  className = '',
  variant = 'primary',
  disabled,
  ...props
}: ActionButtonProps) {
  const prefersReducedMotion = useReducedMotion();

  const variantClasses =
    variant === 'primary'
      ? 'bg-[#b91c1c] hover:bg-[#a31818] text-white shadow-crimson'
      : 'bg-white/[0.06] hover:bg-white/[0.1] text-white/90 border border-white/10';

  return (
    <motion.button
      whileTap={prefersReducedMotion || disabled ? undefined : { scale: 0.975 }}
      transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.6 }}
      disabled={disabled}
      className={`min-h-[42px] w-full rounded-[12px] px-3.5 py-2.5 text-[14px] font-semibold tracking-[-0.01em] transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${variantClasses} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}

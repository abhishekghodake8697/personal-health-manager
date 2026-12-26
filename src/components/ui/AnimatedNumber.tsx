'use client';

import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}: AnimatedNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const previousValueRef = useRef<number>(safeTarget);

  useEffect(() => {
    if (prefersReducedMotion) {
      previousValueRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const from = previousValueRef.current;
    if (Math.abs(from - safeTarget) < 1e-4) {
      setDisplayValue(safeTarget);
      return;
    }

    const controls = animate(from, safeTarget, {
      duration: 0.48,
      ease: [0.22, 1, 0.36, 1],
      onUpdate(latest) {
        setDisplayValue(latest);
      },
      onComplete() {
        previousValueRef.current = safeTarget;
        setDisplayValue(safeTarget);
      },
    });

    return () => {
      previousValueRef.current = safeTarget;
      controls.stop();
    };
  }, [safeTarget, prefersReducedMotion]);

  const formatted = displayValue.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

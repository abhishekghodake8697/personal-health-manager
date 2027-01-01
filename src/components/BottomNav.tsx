'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { TabId } from '@/types/tracker';

interface BottomNavProps {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'log', label: 'Log' },
  { id: 'deficit', label: 'Deficit' },
  { id: 'steps', label: 'Steps' },
  { id: 'progress', label: 'Progress' },
];

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <nav
      aria-label="Primary navigation"
      style={{ paddingBottom: 'var(--app-safe-bottom)' }}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[400px] px-3.5"
    >
      <div className="glass-dock backdrop-blur-2xl grid grid-cols-5 items-center rounded-[18px] p-1">
        {TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <motion.button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex min-h-[40px] items-center justify-center rounded-[14px] px-1 text-[12px] font-medium whitespace-nowrap transition-colors focus:outline-none"
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 450, damping: 34, mass: 0.7 }
                  }
                  className="absolute inset-0 rounded-[14px] bg-white/[0.08]"
                />
              )}
              <span
                style={isActive ? { color: 'var(--accent-light)' } : undefined}
                className={`relative z-10 transition-colors ${
                  isActive ? '' : 'text-white/75 hover:text-white'
                }`}
              >
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}

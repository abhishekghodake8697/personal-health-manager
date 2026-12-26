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
  { id: 'progress', label: 'Progress' },
  { id: 'goal', label: 'Goal' },
];

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-4 pb-[max(16px,env(safe-area-inset-bottom))]"
    >
      <div className="glass-dock backdrop-blur-2xl grid grid-cols-4 items-center rounded-[22px] p-1.5">
        {TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <motion.button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex min-h-[48px] items-center justify-center rounded-[16px] px-2 text-[14px] font-medium transition-colors focus:outline-none"
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 450, damping: 34, mass: 0.7 }
                  }
                  className="absolute inset-0 rounded-[16px] bg-white/[0.06]"
                />
              )}
              <span
                className={`relative z-10 transition-colors ${
                  isActive ? 'text-[#f87171]' : 'text-white/75 hover:text-white'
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

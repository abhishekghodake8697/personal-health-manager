'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Palette } from 'lucide-react';
import { GLASS_THEMES, GlassThemeId, getGlassTheme } from '@/lib/themes';

interface ThemeSwitcherProps {
  activeTheme: GlassThemeId;
  onSelectTheme: (id: GlassThemeId) => void;
}

export function ThemeSwitcher({
  activeTheme,
  onSelectTheme,
}: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const current = getGlassTheme(activeTheme);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <motion.button
        type="button"
        onClick={() => setOpen((v) => !v)}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
        aria-label="Change glass UI theme"
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/85 backdrop-blur-xl transition-colors hover:bg-white/[0.12] hover:text-white"
      >
        <Palette className="h-4 w-4" />
        <span
          aria-hidden="true"
          style={{ backgroundColor: current.accentLight }}
          className="absolute right-1 bottom-1 h-2 w-2 rounded-full ring-1 ring-black/60"
        />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Glass themes"
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.95, y: -6 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, scale: 0.96, y: -4 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
            }
            className="glass-dock backdrop-blur-2xl absolute right-0 top-11 z-50 w-[244px] rounded-[18px] p-2.5 shadow-2xl"
          >
            <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-white/55">
              Glass Theme
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {GLASS_THEMES.map((theme, idx) => {
                const selected = theme.id === activeTheme;
                const spanFull =
                  GLASS_THEMES.length % 2 === 1 &&
                  idx === GLASS_THEMES.length - 1;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      onSelectTheme(theme.id);
                      setOpen(false);
                    }}
                    style={
                      selected
                        ? {
                            borderColor: theme.accentLight,
                            backgroundColor: 'rgba(255, 255, 255, 0.11)',
                          }
                        : undefined
                    }
                    className={`flex items-center justify-between gap-1.5 rounded-[12px] border px-2 py-2 text-left text-[11px] font-medium transition-colors ${
                      spanFull ? 'col-span-2' : ''
                    } ${
                      selected
                        ? 'text-white'
                        : 'border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        style={{
                          background: `radial-gradient(circle at 30% 30%, ${theme.accentLight}, ${theme.accentPrimary})`,
                        }}
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                      />
                      <span className="truncate">{theme.name}</span>
                    </span>
                    {selected && (
                      <Check
                        style={{ color: theme.accentLight }}
                        className="h-3 w-3 shrink-0 stroke-[3]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

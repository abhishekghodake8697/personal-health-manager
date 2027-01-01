import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export type GlassThemeId =
  | 'cobalt'
  | 'crimson'
  | 'emerald'
  | 'violet'
  | 'amber'
  | 'cyan'
  | 'slate';

export interface GlassThemeDefinition {
  id: GlassThemeId;
  name: string;
  bgBase: string;
  accentPrimary: string;
  accentPrimaryHover: string;
  accentLight: string;
  accentSoft: string;
  accentGlow: string;
  chartStroke: string;
  chartFill: string;
  ambient1: string;
  ambient2: string;
  ambient3: string;
  ambient4: string;
  cardTintBottom: string;
  cardBorder: string;
  cardBottomGlow: string;
  dockTintBottom: string;
  dockBorder: string;
  inputBg: string;
  inputBgFocus: string;
  inputBorderFocus: string;
}

export const DEFAULT_GLASS_THEME: GlassThemeId = 'cobalt';

export const GLASS_THEMES: GlassThemeDefinition[] = [
  {
    id: 'cobalt',
    name: 'Cobalt Blue',
    bgBase: '#060911',
    accentPrimary: '#1d4ed8',
    accentPrimaryHover: '#1e40af',
    accentLight: '#60a5fa',
    accentSoft: '#93c5fd',
    accentGlow: 'rgba(29, 78, 216, 0.38)',
    chartStroke: '#3b82f6',
    chartFill: '#2563eb',
    ambient1: 'rgba(29, 78, 216, 0.48)',
    ambient2: 'rgba(2, 132, 199, 0.34)',
    ambient3: 'rgba(30, 58, 138, 0.34)',
    ambient4: 'rgba(37, 99, 235, 0.30)',
    cardTintBottom: 'rgba(12, 18, 34, 0.48)',
    cardBorder: 'rgba(191, 219, 254, 0.15)',
    cardBottomGlow: 'rgba(147, 197, 253, 0.05)',
    dockTintBottom: 'rgba(12, 19, 36, 0.68)',
    dockBorder: 'rgba(191, 219, 254, 0.17)',
    inputBg: 'rgba(8, 12, 22, 0.58)',
    inputBgFocus: 'rgba(11, 16, 30, 0.76)',
    inputBorderFocus: 'rgba(96, 165, 250, 0.72)',
  },
  {
    id: 'crimson',
    name: 'Crimson Ember',
    bgBase: '#080609',
    accentPrimary: '#b91c1c',
    accentPrimaryHover: '#991b1b',
    accentLight: '#f87171',
    accentSoft: '#fca5a5',
    accentGlow: 'rgba(185, 28, 28, 0.38)',
    chartStroke: '#ef4444',
    chartFill: '#dc2626',
    ambient1: 'rgba(153, 27, 27, 0.48)',
    ambient2: 'rgba(220, 38, 38, 0.32)',
    ambient3: 'rgba(127, 29, 29, 0.34)',
    ambient4: 'rgba(185, 28, 28, 0.30)',
    cardTintBottom: 'rgba(26, 12, 16, 0.48)',
    cardBorder: 'rgba(254, 202, 202, 0.15)',
    cardBottomGlow: 'rgba(252, 165, 165, 0.05)',
    dockTintBottom: 'rgba(24, 12, 16, 0.68)',
    dockBorder: 'rgba(254, 202, 202, 0.17)',
    inputBg: 'rgba(16, 9, 12, 0.58)',
    inputBgFocus: 'rgba(22, 12, 16, 0.76)',
    inputBorderFocus: 'rgba(248, 113, 113, 0.72)',
  },
  {
    id: 'emerald',
    name: 'Emerald Mist',
    bgBase: '#050b09',
    accentPrimary: '#047857',
    accentPrimaryHover: '#065f46',
    accentLight: '#34d399',
    accentSoft: '#6ee7b7',
    accentGlow: 'rgba(4, 120, 87, 0.38)',
    chartStroke: '#10b981',
    chartFill: '#059669',
    ambient1: 'rgba(4, 120, 87, 0.46)',
    ambient2: 'rgba(13, 148, 136, 0.34)',
    ambient3: 'rgba(6, 78, 59, 0.36)',
    ambient4: 'rgba(16, 185, 129, 0.28)',
    cardTintBottom: 'rgba(10, 26, 21, 0.48)',
    cardBorder: 'rgba(167, 243, 208, 0.15)',
    cardBottomGlow: 'rgba(110, 231, 183, 0.05)',
    dockTintBottom: 'rgba(10, 26, 21, 0.68)',
    dockBorder: 'rgba(167, 243, 208, 0.17)',
    inputBg: 'rgba(7, 17, 14, 0.58)',
    inputBgFocus: 'rgba(10, 23, 19, 0.76)',
    inputBorderFocus: 'rgba(52, 211, 153, 0.72)',
  },
  {
    id: 'violet',
    name: 'Royal Violet',
    bgBase: '#080611',
    accentPrimary: '#6d28d9',
    accentPrimaryHover: '#5b21b6',
    accentLight: '#a78bfa',
    accentSoft: '#c4b5fd',
    accentGlow: 'rgba(109, 40, 217, 0.38)',
    chartStroke: '#8b5cf6',
    chartFill: '#7c3aed',
    ambient1: 'rgba(109, 40, 217, 0.48)',
    ambient2: 'rgba(147, 51, 234, 0.34)',
    ambient3: 'rgba(76, 29, 149, 0.34)',
    ambient4: 'rgba(124, 58, 237, 0.30)',
    cardTintBottom: 'rgba(20, 14, 36, 0.48)',
    cardBorder: 'rgba(221, 214, 254, 0.15)',
    cardBottomGlow: 'rgba(196, 181, 253, 0.05)',
    dockTintBottom: 'rgba(18, 13, 32, 0.68)',
    dockBorder: 'rgba(221, 214, 254, 0.17)',
    inputBg: 'rgba(13, 10, 24, 0.58)',
    inputBgFocus: 'rgba(17, 13, 32, 0.76)',
    inputBorderFocus: 'rgba(167, 139, 250, 0.72)',
  },
  {
    id: 'amber',
    name: 'Amber Gold',
    bgBase: '#0b0805',
    accentPrimary: '#b45309',
    accentPrimaryHover: '#92400e',
    accentLight: '#fbbf24',
    accentSoft: '#fde68a',
    accentGlow: 'rgba(180, 83, 9, 0.38)',
    chartStroke: '#f59e0b',
    chartFill: '#d97706',
    ambient1: 'rgba(180, 83, 9, 0.46)',
    ambient2: 'rgba(234, 88, 12, 0.32)',
    ambient3: 'rgba(120, 53, 15, 0.34)',
    ambient4: 'rgba(217, 119, 6, 0.28)',
    cardTintBottom: 'rgba(28, 19, 10, 0.48)',
    cardBorder: 'rgba(253, 230, 138, 0.15)',
    cardBottomGlow: 'rgba(253, 230, 138, 0.05)',
    dockTintBottom: 'rgba(26, 18, 10, 0.68)',
    dockBorder: 'rgba(253, 230, 138, 0.17)',
    inputBg: 'rgba(18, 13, 7, 0.58)',
    inputBgFocus: 'rgba(24, 17, 9, 0.76)',
    inputBorderFocus: 'rgba(251, 191, 36, 0.72)',
  },
  {
    id: 'cyan',
    name: 'Arctic Cyan',
    bgBase: '#050a0d',
    accentPrimary: '#0e7490',
    accentPrimaryHover: '#155e75',
    accentLight: '#22d3ee',
    accentSoft: '#67e8f9',
    accentGlow: 'rgba(14, 116, 144, 0.38)',
    chartStroke: '#06b6d4',
    chartFill: '#0891b2',
    ambient1: 'rgba(14, 116, 144, 0.46)',
    ambient2: 'rgba(2, 132, 199, 0.34)',
    ambient3: 'rgba(22, 78, 99, 0.34)',
    ambient4: 'rgba(8, 145, 178, 0.28)',
    cardTintBottom: 'rgba(10, 24, 32, 0.48)',
    cardBorder: 'rgba(165, 243, 252, 0.15)',
    cardBottomGlow: 'rgba(103, 232, 249, 0.05)',
    dockTintBottom: 'rgba(10, 22, 30, 0.68)',
    dockBorder: 'rgba(165, 243, 252, 0.17)',
    inputBg: 'rgba(7, 16, 22, 0.58)',
    inputBgFocus: 'rgba(10, 21, 28, 0.76)',
    inputBorderFocus: 'rgba(34, 211, 238, 0.72)',
  },
  {
    id: 'slate',
    name: 'Neutral Gray',
    bgBase: '#08090b',
    accentPrimary: '#52525b',
    accentPrimaryHover: '#3f3f46',
    accentLight: '#d4d4d8',
    accentSoft: '#f4f4f5',
    accentGlow: 'rgba(161, 161, 170, 0.28)',
    chartStroke: '#d4d4d8',
    chartFill: '#71717a',
    ambient1: 'rgba(161, 161, 170, 0.28)',
    ambient2: 'rgba(113, 113, 122, 0.24)',
    ambient3: 'rgba(82, 82, 91, 0.26)',
    ambient4: 'rgba(161, 161, 170, 0.20)',
    cardTintBottom: 'rgba(24, 24, 27, 0.48)',
    cardBorder: 'rgba(244, 244, 245, 0.16)',
    cardBottomGlow: 'rgba(255, 255, 255, 0.05)',
    dockTintBottom: 'rgba(24, 24, 27, 0.70)',
    dockBorder: 'rgba(244, 244, 245, 0.18)',
    inputBg: 'rgba(14, 14, 18, 0.58)',
    inputBgFocus: 'rgba(20, 20, 26, 0.76)',
    inputBorderFocus: 'rgba(212, 212, 216, 0.72)',
  },
];

const THEME_STORAGE_KEY = 'pht:theme:v1';

export function getGlassTheme(id: GlassThemeId): GlassThemeDefinition {
  return GLASS_THEMES.find((t) => t.id === id) ?? GLASS_THEMES[0];
}

export function isGlassThemeId(value: string | null | undefined): value is GlassThemeId {
  return GLASS_THEMES.some((t) => t.id === value);
}

export function applyGlassThemeToDocument(themeId: GlassThemeId): void {
  if (typeof document === 'undefined') return;
  const theme = getGlassTheme(themeId);
  const root = document.documentElement;
  root.style.setProperty('--bg-base', theme.bgBase);
  root.style.setProperty('--accent-primary', theme.accentPrimary);
  root.style.setProperty('--accent-primary-hover', theme.accentPrimaryHover);
  root.style.setProperty('--accent-light', theme.accentLight);
  root.style.setProperty('--accent-soft', theme.accentSoft);
  root.style.setProperty('--accent-glow', theme.accentGlow);
  root.style.setProperty('--chart-stroke', theme.chartStroke);
  root.style.setProperty('--chart-fill', theme.chartFill);
  root.style.setProperty('--ambient-1', theme.ambient1);
  root.style.setProperty('--ambient-2', theme.ambient2);
  root.style.setProperty('--ambient-3', theme.ambient3);
  root.style.setProperty('--ambient-4', theme.ambient4);
  root.style.setProperty('--card-tint-bottom', theme.cardTintBottom);
  root.style.setProperty('--card-border', theme.cardBorder);
  root.style.setProperty('--card-bottom-glow', theme.cardBottomGlow);
  root.style.setProperty('--dock-tint-bottom', theme.dockTintBottom);
  root.style.setProperty('--dock-border', theme.dockBorder);
  root.style.setProperty('--input-bg', theme.inputBg);
  root.style.setProperty('--input-bg-focus', theme.inputBgFocus);
  root.style.setProperty('--input-border-focus', theme.inputBorderFocus);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.bgBase);
  }
}

export async function loadSavedGlassTheme(): Promise<GlassThemeId> {
  if (typeof window !== 'undefined' && window.localStorage) {
    const cached = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isGlassThemeId(cached)) {
      return cached;
    }
  }
  try {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: THEME_STORAGE_KEY });
      if (isGlassThemeId(value)) {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(THEME_STORAGE_KEY, value);
        }
        return value;
      }
    }
  } catch {
    // Ignore Preferences read error
  }
  return DEFAULT_GLASS_THEME;
}

export async function saveGlassTheme(themeId: GlassThemeId): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  }
  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key: THEME_STORAGE_KEY, value: themeId });
    }
  } catch {
    // Ignore Preferences write error
  }
}

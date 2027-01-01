'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, CalendarRange, User } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { TodayScreen } from '@/components/screens/TodayScreen';
import { LogScreen } from '@/components/screens/LogScreen';
import { DeficitScreen } from '@/components/screens/DeficitScreen';
import { StepsScreen } from '@/components/screens/StepsScreen';
import { ProgressScreen } from '@/components/screens/ProgressScreen';
import { WeeklyOverviewScreen } from '@/components/screens/WeeklyOverviewScreen';
import { GoalScreen } from '@/components/screens/GoalScreen';
import { useTrackerStore } from '@/hooks/useTrackerStore';
import {
  DEFAULT_GLASS_THEME,
  GlassThemeId,
  applyGlassThemeToDocument,
  getGlassTheme,
  loadSavedGlassTheme,
  saveGlassTheme,
} from '@/lib/themes';
import { SyncStatus, TabId } from '@/types/tracker';

const SCREEN_TITLES: Record<TabId, string> = {
  today: 'Today',
  log: 'Log',
  deficit: 'Deficit',
  steps: 'Steps',
  progress: 'Progress',
  weekly: 'Weekly overview',
  goal: 'Your goal',
};

function SyncBadge({
  status,
  onRetry,
}: {
  status: SyncStatus;
  onRetry: () => void;
}) {
  if (status.state === 'unconfigured') return null;

  let label = 'Synced';
  let dotClass = 'bg-emerald-400';
  let dotStyle: { backgroundColor?: string } | undefined;

  if (status.state === 'syncing') {
    label = 'Syncing';
    dotClass = 'animate-pulse';
    dotStyle = { backgroundColor: 'var(--accent-light)' };
  } else if (status.state === 'offline_queued') {
    label =
      status.pendingCount > 0
        ? `Queued (${status.pendingCount})`
        : 'Offline';
    dotClass = 'bg-amber-400';
  } else if (status.state === 'error') {
    label = 'Sync retry';
    dotClass = 'bg-rose-400';
  } else if (status.state === 'idle') {
    label = 'Ready';
    dotClass = 'bg-white/40';
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      title={status.errorMessage || 'Tap to sync with repository'}
      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/65 hover:bg-white/[0.08] hover:text-white"
    >
      <span
        style={dotStyle}
        className={`h-1.5 w-1.5 rounded-full ${dotClass}`}
      />
      <span>{label}</span>
    </button>
  );
}

function TrackerShell() {
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [themeId, setThemeId] = useState<GlassThemeId>(DEFAULT_GLASS_THEME);
  const lastMainTabRef = useRef<TabId>('today');
  const prefersReducedMotion = useReducedMotion();
  const store = useTrackerStore(activeTab, handleNavigateFromStore);

  const activeTheme = useMemo(() => getGlassTheme(themeId), [themeId]);

  useEffect(() => {
    let active = true;
    void loadSavedGlassTheme().then((saved) => {
      if (!active) return;
      setThemeId(saved);
      applyGlassThemeToDocument(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleChangeTheme(next: GlassThemeId) {
    setThemeId(next);
    applyGlassThemeToDocument(next);
    void saveGlassTheme(next);
  }

  function handleSelectTab(next: TabId) {
    if (next !== 'goal' && next !== 'weekly') {
      lastMainTabRef.current = next;
    }
    setActiveTab(next);
  }

  function handleNavigateFromStore(next: TabId) {
    if (next === 'weekly') {
      if (activeTab !== 'goal' && activeTab !== 'weekly') {
        lastMainTabRef.current = activeTab;
      }
      setActiveTab('weekly');
      return;
    }
    if (next === 'today' && (activeTab === 'goal' || activeTab === 'weekly')) {
      setActiveTab(lastMainTabRef.current);
      return;
    }
    handleSelectTab(next);
  }

  function handleToggleWeeklyOverview() {
    if (activeTab === 'weekly') {
      setActiveTab(lastMainTabRef.current);
    } else {
      if (activeTab !== 'goal') {
        lastMainTabRef.current = activeTab;
      }
      setActiveTab('weekly');
    }
  }

  function handleToggleGoalProfile() {
    if (activeTab === 'goal') {
      setActiveTab(lastMainTabRef.current);
    } else {
      if (activeTab !== 'weekly') {
        lastMainTabRef.current = activeTab;
      }
      setActiveTab('goal');
    }
  }

  const isGoalOpen = activeTab === 'goal';
  const isWeeklyOpen = activeTab === 'weekly';
  const isOverlayScreen = isGoalOpen || isWeeklyOpen;

  return (
    <div
      style={{
        paddingTop: 'var(--app-safe-top)',
        paddingBottom: 'calc(88px + var(--app-safe-bottom))',
      }}
      className="mx-auto min-h-[100dvh] max-w-[400px] px-3.5"
    >
      <header className="mb-4 flex items-center justify-between gap-2 pt-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {isOverlayScreen && (
            <button
              type="button"
              onClick={() => setActiveTab(lastMainTabRef.current)}
              aria-label={
                isWeeklyOpen
                  ? 'Back from weekly overview'
                  : 'Back from goal settings'
              }
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/80 hover:bg-white/[0.1] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <h1 className="truncate text-[22px] sm:text-[26px] font-bold leading-none tracking-[-0.03em] text-white">
            {SCREEN_TITLES[activeTab]}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <SyncBadge
            status={store.syncStatus}
            onRetry={() => void store.retrySync()}
          />
          <motion.button
            type="button"
            onClick={handleToggleWeeklyOverview}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
            aria-label="Open weekly overview"
            aria-pressed={isWeeklyOpen}
            style={
              isWeeklyOpen
                ? {
                    borderColor: activeTheme.accentLight,
                    backgroundColor: activeTheme.accentGlow,
                    color: activeTheme.accentLight,
                  }
                : undefined
            }
            className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-xl transition-colors ${
              isWeeklyOpen
                ? ''
                : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/[0.12] hover:text-white'
            }`}
          >
            <CalendarRange className="h-4 w-4" />
          </motion.button>
          <ThemeSwitcher
            activeTheme={themeId}
            onSelectTheme={handleChangeTheme}
          />
          <motion.button
            type="button"
            onClick={handleToggleGoalProfile}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
            aria-label="Open goal and profile settings"
            aria-pressed={isGoalOpen}
            style={
              isGoalOpen
                ? {
                    borderColor: activeTheme.accentLight,
                    backgroundColor: activeTheme.accentGlow,
                    color: activeTheme.accentLight,
                  }
                : undefined
            }
            className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-xl transition-colors ${
              isGoalOpen
                ? ''
                : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/[0.12] hover:text-white'
            }`}
          >
            <User className="h-4 w-4" />
          </motion.button>
        </div>
      </header>

      <main>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
            }
          >
            {activeTab === 'today' && (
              <TodayScreen
                summary={store.todaySummary}
                weeklyLossKg={store.profile.weeklyLossKg}
              />
            )}

            {activeTab === 'log' && (
              <LogScreen
                selectedDate={store.selectedLogDate}
                todayDate={store.todayDate}
                onSelectDate={store.setSelectedLogDate}
                currentWeightValue={store.selectedDateWeight}
                fallbackWeight={store.todaySummary.currentWeightKg}
                calorieEntries={store.calorieEntries}
                stepEntry={store.selectedDateSteps}
                healthStatus={store.healthStatus}
                isSyncingSteps={store.isSyncingSteps}
                onSaveWeight={(d, w) => void store.saveWeight(d, w)}
                onAddCalories={(d, c, f) => void store.addCalories(d, c, f)}
                onUpdateCalories={(id, c, f) =>
                  void store.updateCalories(id, c, f)
                }
                onDeleteCalories={(id) => void store.deleteCalories(id)}
                onRequestStepsPermission={store.requestStepsPermission}
                onSyncSteps={store.syncSteps}
                onSaveManualSteps={(d, s) => void store.saveManualSteps(d, s)}
              />
            )}

            {activeTab === 'deficit' && (
              <DeficitScreen
                summary={store.weeklyDeficitSummary}
                weeklyLossKg={store.profile.weeklyLossKg}
                mode={store.deficitMode}
                weekOffset={store.deficitWeekOffset}
                onChangeMode={store.setDeficitMode}
                onChangeWeekOffset={store.setDeficitWeekOffset}
              />
            )}

            {activeTab === 'steps' && (
              <StepsScreen
                summary={store.stepsHistorySummary}
                mode={store.stepsMode}
                weekOffset={store.stepsWeekOffset}
                isSyncingSteps={store.isSyncingSteps}
                theme={activeTheme}
                onChangeMode={store.setStepsMode}
                onChangeWeekOffset={store.setStepsWeekOffset}
                onSyncSteps={store.syncSteps}
              />
            )}

            {activeTab === 'progress' && (
              <ProgressScreen
                summary={store.progressSummary}
                goalWeightKg={store.profile.goalWeightKg}
                theme={activeTheme}
                onOpenWeeklyOverview={() => handleNavigateFromStore('weekly')}
              />
            )}

            {activeTab === 'weekly' && (
              <WeeklyOverviewScreen
                summary={store.weeklyOverviewSummary}
                weeklyLossKg={store.profile.weeklyLossKg}
                mode={store.weeklyOverviewMode}
                weekOffset={store.weeklyOverviewOffset}
                onChangeMode={store.setWeeklyOverviewMode}
                onChangeWeekOffset={store.setWeeklyOverviewOffset}
                notificationSettings={store.notificationSettings}
                notificationPermission={store.notificationPermission}
                onUpdateNotificationSettings={store.updateNotificationSettings}
                onRequestNotificationPermission={
                  store.requestNotificationPermission
                }
                onSendTestNotification={store.sendTestWeeklyOverviewNotification}
              />
            )}

            {activeTab === 'goal' && (
              <GoalScreen
                profile={store.profile}
                weightEntries={store.weightEntries}
                calorieEntries={store.calorieEntries}
                todayDate={store.todayDate}
                onSaveProfile={(next) => void store.saveProfile(next)}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomNav activeTab={activeTab} onChange={handleSelectTab} />
    </div>
  );
}

export default function HomePage() {
  return (
    <MotionConfig reducedMotion="user">
      <TrackerShell />
    </MotionConfig>
  );
}

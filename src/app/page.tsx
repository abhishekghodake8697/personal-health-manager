'use client';

import { useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { BottomNav } from '@/components/BottomNav';
import { TodayScreen } from '@/components/screens/TodayScreen';
import { LogScreen } from '@/components/screens/LogScreen';
import { DeficitScreen } from '@/components/screens/DeficitScreen';
import { ProgressScreen } from '@/components/screens/ProgressScreen';
import { GoalScreen } from '@/components/screens/GoalScreen';
import { useTrackerStore } from '@/hooks/useTrackerStore';
import { SyncStatus, TabId } from '@/types/tracker';

const SCREEN_TITLES: Record<TabId, string> = {
  today: 'Today',
  log: 'Log',
  deficit: 'Deficit',
  progress: 'Progress',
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
  let dotColor = 'bg-emerald-400';

  if (status.state === 'syncing') {
    label = 'Syncing';
    dotColor = 'bg-[#60a5fa] animate-pulse';
  } else if (status.state === 'offline_queued') {
    label =
      status.pendingCount > 0
        ? `Queued (${status.pendingCount})`
        : 'Offline';
    dotColor = 'bg-amber-400';
  } else if (status.state === 'error') {
    label = 'Sync retry';
    dotColor = 'bg-rose-400';
  } else if (status.state === 'idle') {
    label = 'Ready';
    dotColor = 'bg-white/40';
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      title={status.errorMessage || 'Tap to sync with repository'}
      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/65 hover:bg-white/[0.08] hover:text-white"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      <span>{label}</span>
    </button>
  );
}

function TrackerShell() {
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const prefersReducedMotion = useReducedMotion();
  const store = useTrackerStore(activeTab, setActiveTab);

  return (
    <div
      style={{
        paddingTop: 'var(--app-safe-top)',
        paddingBottom: 'calc(88px + var(--app-safe-bottom))',
      }}
      className="mx-auto min-h-[100dvh] max-w-[400px] px-3.5"
    >
      <header className="mb-4 flex items-center justify-between pt-2">
        <h1 className="text-[26px] font-bold leading-none tracking-[-0.03em] text-white">
          {SCREEN_TITLES[activeTab]}
        </h1>
        <SyncBadge status={store.syncStatus} onRetry={() => void store.retrySync()} />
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

            {activeTab === 'progress' && (
              <ProgressScreen
                summary={store.progressSummary}
                goalWeightKg={store.profile.goalWeightKg}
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

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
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

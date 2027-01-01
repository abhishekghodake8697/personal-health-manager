'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  calculateAdaptiveMaintenance,
  calculateProgressSummary,
  calculateStepsHistorySummary,
  calculateTodaySummary,
  calculateWeeklyDeficitSummary,
  calculateWeeklyOverviewSummary,
} from '@/lib/calculations';
import { addDays, getLocalTodayKey, getMonthKey } from '@/lib/date';
import {
  flushSyncQueue,
  getGitHubConfig,
  GitHubSyncCallbacks,
  pullRemoteState,
} from '@/lib/githubSync';
import {
  addWeeklyNotificationTapListener,
  checkWeeklyNotificationPermission,
  DEFAULT_WEEKLY_NOTIFICATION_SETTINGS,
  loadWeeklyNotificationSettings,
  NotificationPermissionState,
  requestWeeklyNotificationPermission,
  saveWeeklyNotificationSettings,
  syncSundayWeeklyNotification,
  triggerTestWeeklyNotification,
} from '@/lib/notifications';
import {
  anchorHealthConnectTodaySteps,
  fetchHealthConnectSteps,
  mergeSyncedStepsWithExisting,
  requestStepsPermission,
  startRealtimeStepUpdates,
  StepsAvailabilityState,
} from '@/lib/steps';
import {
  DEFAULT_PROFILE,
  dequeueSyncItem,
  enqueueSyncItem,
  ensureMonthInMap,
  flattenMonthEntries,
  loadLocalState,
  LocalTrackerState,
  saveLastSyncedAt,
  saveMonthLocally,
  saveProfileLocally,
  saveQueueLocally,
  saveShasLocally,
} from '@/lib/storage';
import {
  CalorieEntry,
  DeficitWeekMode,
  MonthDataFile,
  StepEntry,
  SyncStatus,
  TabId,
  UserProfile,
  WeeklyNotificationSettings,
} from '@/types/tracker';

const FOREGROUND_HC_POLL_MS = 20_000;
const REALTIME_STEP_SYNC_DELTA = 150;
const REALTIME_STEP_SYNC_INTERVAL_MS = 5 * 60_000;

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function useTrackerStore(activeTab: TabId, onChangeTab: (tab: TabId) => void) {
  const [todayDate, setTodayDate] = useState<string>(() => getLocalTodayKey());
  const [selectedLogDate, setSelectedLogDate] = useState<string>(() =>
    getLocalTodayKey(),
  );
  const [deficitMode, setDeficitMode] = useState<DeficitWeekMode>('rolling7');
  const [deficitWeekOffset, setDeficitWeekOffset] = useState<number>(0);
  const [stepsMode, setStepsMode] = useState<DeficitWeekMode>('rolling7');
  const [stepsWeekOffset, setStepsWeekOffset] = useState<number>(0);
  const [weeklyOverviewMode, setWeeklyOverviewMode] =
    useState<DeficitWeekMode>('calendar_week');
  const [weeklyOverviewOffset, setWeeklyOverviewOffset] = useState<number>(0);
  const [notificationSettings, setNotificationSettings] =
    useState<WeeklyNotificationSettings>(DEFAULT_WEEKLY_NOTIFICATION_SETTINGS);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>('prompt');
  const [hydrated, setHydrated] = useState(false);

  const [state, setState] = useState<LocalTrackerState>({
    profile: DEFAULT_PROFILE,
    months: {},
    shas: {},
    queue: [],
  });
  const stateRef = useRef<LocalTrackerState>(state);

  const githubConfig = useMemo(() => getGitHubConfig(), []);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => ({
    state: githubConfig ? 'idle' : 'unconfigured',
    pendingCount: 0,
  }));

  const [healthStatus, setHealthStatus] =
    useState<StepsAvailabilityState>('checking');
  const [isSyncingSteps, setIsSyncingSteps] = useState(false);

  const syncLockRef = useRef<Promise<void> | null>(null);
  const stepsSyncLockRef = useRef<Promise<void> | null>(null);
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const onChangeTabRef = useRef(onChangeTab);
  onChangeTabRef.current = onChangeTab;
  const notificationPromptedRef = useRef(false);

  const lastStepPushRef = useRef<{ steps: number; atMs: number }>({
    steps: 0,
    atMs: 0,
  });

  const updateState = useCallback(
    (updater: (prev: LocalTrackerState) => LocalTrackerState) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
      return next;
    },
    [],
  );

  const buildSyncCallbacks = useCallback(
    (): GitHubSyncCallbacks => ({
      getProfile: () => stateRef.current.profile,
      setProfile: async (profile) => {
        updateState((prev) => ({ ...prev, profile }));
        await saveProfileLocally(profile);
      },
      getMonth: (month) => stateRef.current.months[month],
      setMonth: async (monthData) => {
        updateState((prev) => ({
          ...prev,
          months: { ...prev.months, [monthData.month]: monthData },
        }));
        await saveMonthLocally(monthData);
      },
      getSha: (path) => stateRef.current.shas[path],
      setSha: async (path, sha) => {
        const nextShas = { ...stateRef.current.shas, [path]: sha };
        updateState((prev) => ({ ...prev, shas: nextShas }));
        await saveShasLocally(nextShas);
      },
      getQueue: () => stateRef.current.queue,
      removeFromQueue: async (id) => {
        const nextQueue = dequeueSyncItem(stateRef.current.queue, id);
        updateState((prev) => ({ ...prev, queue: nextQueue }));
        await saveQueueLocally(nextQueue);
      },
      setLastSyncedAt: async (iso) => {
        updateState((prev) => ({ ...prev, lastSyncedAt: iso }));
        await saveLastSyncedAt(iso);
      },
    }),
    [updateState],
  );

  const runGitHubSync = useCallback(
    async (options?: { pullRemote?: boolean }) => {
      if (!githubConfig) {
        setSyncStatus({
          state: 'unconfigured',
          pendingCount: stateRef.current.queue.length,
        });
        return;
      }

      if (syncLockRef.current) {
        await syncLockRef.current;
      }

      const task = (async () => {
        const pendingBefore = stateRef.current.queue.length;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setSyncStatus({
            state: 'offline_queued',
            pendingCount: pendingBefore,
            lastSyncedAt: stateRef.current.lastSyncedAt,
          });
          return;
        }

        setSyncStatus({
          state: 'syncing',
          pendingCount: pendingBefore,
          lastSyncedAt: stateRef.current.lastSyncedAt,
        });

        try {
          const callbacks = buildSyncCallbacks();
          if (stateRef.current.queue.length > 0) {
            await flushSyncQueue(githubConfig, callbacks);
          }
          if (options?.pullRemote) {
            await pullRemoteState(githubConfig, callbacks);
          }
          setSyncStatus({
            state: 'synced',
            pendingCount: stateRef.current.queue.length,
            lastSyncedAt: stateRef.current.lastSyncedAt,
          });
        } catch (err) {
          const isOffline =
            (typeof navigator !== 'undefined' && navigator.onLine === false) ||
            (err instanceof TypeError && /fetch|network/i.test(err.message));

          setSyncStatus({
            state:
              isOffline || stateRef.current.queue.length > 0
                ? 'offline_queued'
                : 'error',
            pendingCount: stateRef.current.queue.length,
            lastSyncedAt: stateRef.current.lastSyncedAt,
            errorMessage:
              err instanceof Error ? err.message : 'GitHub sync failed',
          });
        }
      })();

      syncLockRef.current = task.finally(() => {
        syncLockRef.current = null;
      });
      await syncLockRef.current;
    },
    [buildSyncCallbacks, githubConfig],
  );

  const persistAndQueueMonth = useCallback(
    async (
      monthData: MonthDataFile,
      options?: { skipRemotePush?: boolean },
    ) => {
      const nextQueue = enqueueSyncItem(stateRef.current.queue, {
        id: `month:${monthData.month}`,
        kind: 'month',
        month: monthData.month,
      });

      updateState((prev) => ({
        ...prev,
        months: { ...prev.months, [monthData.month]: monthData },
        queue: nextQueue,
      }));

      await Promise.all([
        saveMonthLocally(monthData),
        saveQueueLocally(nextQueue),
      ]);

      if (!options?.skipRemotePush) {
        void runGitHubSync();
      }
    },
    [runGitHubSync, updateState],
  );

  const applyRealtimeStepUpdate = useCallback(
    async (date: string, liveSteps: number) => {
      const monthKey = getMonthKey(date);
      const baseMonth = ensureMonthInMap(stateRef.current.months, monthKey);
      const existing = baseMonth.stepEntries.find((e) => e.date === date);

      if (existing?.source === 'manual' && !existing.deletedAt && liveSteps <= 0) {
        return;
      }
      if (existing && !existing.deletedAt && existing.steps === liveSteps) {
        return;
      }

      const nowIso = new Date().toISOString();
      const filtered = baseMonth.stepEntries.filter((e) => e.date !== date);
      const nextEntry: StepEntry = {
        id: `steps:${date}`,
        date,
        steps: Math.max(0, Math.round(liveSteps)),
        source: 'health_connect',
        updatedAt: nowIso,
      };
      const nextMonth: MonthDataFile = {
        ...baseMonth,
        updatedAt: nowIso,
        stepEntries: [...filtered, nextEntry],
      };

      const nowMs = Date.now();
      const shouldPushNow =
        Math.abs(liveSteps - lastStepPushRef.current.steps) >=
          REALTIME_STEP_SYNC_DELTA ||
        nowMs - lastStepPushRef.current.atMs >= REALTIME_STEP_SYNC_INTERVAL_MS;

      if (shouldPushNow) {
        lastStepPushRef.current = { steps: liveSteps, atMs: nowMs };
        await persistAndQueueMonth(nextMonth);
      } else {
        // Save locally immediately; queue without hammering GitHub on every single step
        const nextQueue = enqueueSyncItem(stateRef.current.queue, {
          id: `month:${nextMonth.month}`,
          kind: 'month',
          month: nextMonth.month,
        });
        updateState((prev) => ({
          ...prev,
          months: { ...prev.months, [nextMonth.month]: nextMonth },
          queue: nextQueue,
        }));
        await Promise.all([
          saveMonthLocally(nextMonth),
          saveQueueLocally(nextQueue),
        ]);
      }
    },
    [persistAndQueueMonth, updateState],
  );

  const syncSteps = useCallback(
    async (options?: { requestIfNeeded?: boolean; todayOnly?: boolean }) => {
      if (stepsSyncLockRef.current) {
        await stepsSyncLockRef.current;
        return;
      }

      const task = (async () => {
        setIsSyncingSteps(true);
        try {
          const now = new Date();
          const currentTodayKey = getLocalTodayKey(now);
          const res = await fetchHealthConnectSteps({
            daysBack: 30,
            todayOnly: options?.todayOnly ?? false,
            now,
            requestIfNeeded: options?.requestIfNeeded ?? false,
          });
          setHealthStatus(res.status);

          if (res.samples.length === 0) return;

          const nowIso = now.toISOString();
          const touchedMonths = new Map<string, MonthDataFile>();

          for (const sample of res.samples) {
            let finalSteps = sample.steps;
            if (sample.date === currentTodayKey) {
              finalSteps = await anchorHealthConnectTodaySteps(
                sample.date,
                sample.steps,
              );
            }

            const monthKey = getMonthKey(sample.date);
            const baseMonth =
              touchedMonths.get(monthKey) ??
              ensureMonthInMap(stateRef.current.months, monthKey);
            const existing = baseMonth.stepEntries.find(
              (e) => e.date === sample.date,
            );
            const mergedEntry = mergeSyncedStepsWithExisting(
              existing,
              { date: sample.date, steps: finalSteps },
              nowIso,
            );
            if (!mergedEntry) continue;

            const filtered = baseMonth.stepEntries.filter(
              (e) => e.date !== sample.date,
            );
            touchedMonths.set(monthKey, {
              ...baseMonth,
              updatedAt: nowIso,
              stepEntries: [...filtered, mergedEntry],
            });
          }

          for (const monthData of touchedMonths.values()) {
            await persistAndQueueMonth(monthData);
          }
        } finally {
          setIsSyncingSteps(false);
        }
      })();

      stepsSyncLockRef.current = task.finally(() => {
        stepsSyncLockRef.current = null;
      });
      await stepsSyncLockRef.current;
    },
    [persistAndQueueMonth],
  );

  // Initial hydration + open sync (GitHub + Health Connect + live step sensor)
  useEffect(() => {
    let active = true;
    let stopRealtime: (() => Promise<void>) | undefined;
    let stopNotificationListener: (() => Promise<void>) | undefined;

    async function init() {
      const [local, savedNotifSettings, initialNotifPerm] = await Promise.all([
        loadLocalState(),
        loadWeeklyNotificationSettings(),
        checkWeeklyNotificationPermission(),
      ]);
      if (!active) return;

      setNotificationSettings(savedNotifSettings);
      setNotificationPermission(initialNotifPerm);

      // Ensure any locally cached months/profile from earlier unconfigured sessions get queued to sync
      let enrichedQueue = [...local.queue];
      if (githubConfig) {
        if (
          local.profile.updatedAt !== DEFAULT_PROFILE.updatedAt &&
          !local.shas['profile.json']
        ) {
          enrichedQueue = enqueueSyncItem(enrichedQueue, {
            id: 'profile',
            kind: 'profile',
          });
        }
        for (const [monthKey, m] of Object.entries(local.months)) {
          const hasData =
            m.calorieEntries.length > 0 ||
            m.weightEntries.length > 0 ||
            m.stepEntries.length > 0;
          if (hasData && !local.shas[`data/${monthKey}.json`]) {
            enrichedQueue = enqueueSyncItem(enrichedQueue, {
              id: `month:${monthKey}`,
              kind: 'month',
              month: monthKey,
            });
          }
        }
        if (enrichedQueue.length !== local.queue.length) {
          await saveQueueLocally(enrichedQueue);
        }
      }

      const initialState: LocalTrackerState = {
        ...local,
        queue: enrichedQueue,
      };
      stateRef.current = initialState;
      setState(initialState);
      setHydrated(true);

      setSyncStatus({
        state: githubConfig
          ? initialState.queue.length > 0
            ? 'offline_queued'
            : 'idle'
          : 'unconfigured',
        pendingCount: initialState.queue.length,
        lastSyncedAt: initialState.lastSyncedAt,
      });

      await Promise.all([
        runGitHubSync({ pullRemote: true }),
        syncSteps({ requestIfNeeded: true, todayOnly: false }),
      ]);

      if (!active) return;

      const realtime = await startRealtimeStepUpdates(
        (event) => {
          void applyRealtimeStepUpdate(event.date, event.steps);
        },
        { requestPermission: true },
      );
      stopRealtime = realtime.stop;
      if (realtime.initialEvent && realtime.initialEvent.steps > 0) {
        void applyRealtimeStepUpdate(
          realtime.initialEvent.date,
          realtime.initialEvent.steps,
        );
      }

      const tapHandle = await addWeeklyNotificationTapListener(() => {
        onChangeTabRef.current('weekly');
      });
      stopNotificationListener = tapHandle
        ? async () => {
            await tapHandle.remove();
          }
        : undefined;
    }

    void init();

    return () => {
      active = false;
      void stopRealtime?.();
      void stopNotificationListener?.();
    };
  }, [applyRealtimeStepUpdate, githubConfig, runGitHubSync, syncSteps]);

  // Periodic foreground Health Connect polling while active
  useEffect(() => {
    if (!hydrated || healthStatus !== 'granted') return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncSteps({ requestIfNeeded: false, todayOnly: true });
      }
    }, FOREGROUND_HC_POLL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [hydrated, healthStatus, syncSteps]);

  // Sync on app resume, window visibility, online recovery, and Android back button
  useEffect(() => {
    const handleResume = () => {
      const freshToday = getLocalTodayKey();
      setTodayDate((prev) => {
        if (prev !== freshToday) {
          setSelectedLogDate((sel) => (sel === prev ? freshToday : sel));
        }
        return freshToday;
      });
      void syncSteps({ requestIfNeeded: false, todayOnly: false });
      void runGitHubSync({ pullRemote: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleResume();
      } else {
        // Flush any pending live step updates when going to background
        void runGitHubSync();
      }
    };

    const handleOnline = () => {
      void runGitHubSync();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    let appStateHandle: { remove: () => Promise<void> } | undefined;
    let backButtonHandle: { remove: () => Promise<void> } | undefined;

    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          handleResume();
        } else {
          void runGitHubSync();
        }
      }).then((h) => {
        appStateHandle = h;
      });

      void CapApp.addListener('backButton', () => {
        if (activeTabRef.current !== 'today') {
          onChangeTab('today');
        } else {
          void CapApp.exitApp();
        }
      }).then((h) => {
        backButtonHandle = h;
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      void appStateHandle?.remove();
      void backButtonHandle?.remove();
    };
  }, [onChangeTab, runGitHubSync, syncSteps]);

  const flatEntries = useMemo(
    () => flattenMonthEntries(state.months),
    [state.months],
  );

  // Persist adaptive maintenance estimate locally whenever a fresh adaptive result is available
  useEffect(() => {
    if (!hydrated) return;
    const adaptive = calculateAdaptiveMaintenance({
      profile: state.profile,
      weightEntries: flatEntries.weightEntries,
      calorieEntries: flatEntries.calorieEntries,
      endDate: addDays(todayDate, -1),
    });
    if (
      adaptive.source === 'adaptive' &&
      state.profile.lastEstimatedMaintenanceKcal !== adaptive.maintenanceKcal
    ) {
      const nextProfile: UserProfile = {
        ...state.profile,
        lastEstimatedMaintenanceKcal: adaptive.maintenanceKcal,
      };
      stateRef.current = { ...stateRef.current, profile: nextProfile };
      setState(stateRef.current);
      void saveProfileLocally(nextProfile);
    }
  }, [
    hydrated,
    flatEntries.calorieEntries,
    flatEntries.weightEntries,
    state.profile,
    todayDate,
  ]);

  const todaySummary = useMemo(
    () =>
      calculateTodaySummary({
        profile: state.profile,
        calorieEntries: flatEntries.calorieEntries,
        weightEntries: flatEntries.weightEntries,
        stepEntries: flatEntries.stepEntries,
        todayDate,
      }),
    [state.profile, flatEntries, todayDate],
  );

  const progressSummary = useMemo(
    () =>
      calculateProgressSummary({
        profile: state.profile,
        calorieEntries: flatEntries.calorieEntries,
        weightEntries: flatEntries.weightEntries,
        stepEntries: flatEntries.stepEntries,
        todayDate,
      }),
    [state.profile, flatEntries, todayDate],
  );

  const weeklyDeficitSummary = useMemo(
    () =>
      calculateWeeklyDeficitSummary({
        profile: state.profile,
        calorieEntries: flatEntries.calorieEntries,
        weightEntries: flatEntries.weightEntries,
        todayDate,
        mode: deficitMode,
        weekOffset: deficitWeekOffset,
      }),
    [state.profile, flatEntries, todayDate, deficitMode, deficitWeekOffset],
  );

  const stepsHistorySummary = useMemo(
    () =>
      calculateStepsHistorySummary({
        stepGoal: state.profile.stepGoal,
        stepEntries: flatEntries.stepEntries,
        todayDate,
        mode: stepsMode,
        weekOffset: stepsWeekOffset,
      }),
    [state.profile.stepGoal, flatEntries.stepEntries, todayDate, stepsMode, stepsWeekOffset],
  );

  const weeklyOverviewSummary = useMemo(
    () =>
      calculateWeeklyOverviewSummary({
        profile: state.profile,
        calorieEntries: flatEntries.calorieEntries,
        weightEntries: flatEntries.weightEntries,
        stepEntries: flatEntries.stepEntries,
        todayDate,
        mode: weeklyOverviewMode,
        weekOffset: weeklyOverviewOffset,
      }),
    [
      state.profile,
      flatEntries,
      todayDate,
      weeklyOverviewMode,
      weeklyOverviewOffset,
    ],
  );

  const currentSundaySnapshot = useMemo(
    () =>
      calculateWeeklyOverviewSummary({
        profile: state.profile,
        calorieEntries: flatEntries.calorieEntries,
        weightEntries: flatEntries.weightEntries,
        stepEntries: flatEntries.stepEntries,
        todayDate,
        mode: 'calendar_week',
        weekOffset: 0,
      }),
    [state.profile, flatEntries, todayDate],
  );

  // Sync the recurring Sunday weekly overview local notification
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    const shouldPromptOnce =
      notificationSettings.enabled && !notificationPromptedRef.current;
    notificationPromptedRef.current = true;

    void syncSundayWeeklyNotification(
      notificationSettings,
      currentSundaySnapshot,
      { requestIfPrompt: shouldPromptOnce },
    ).then((perm) => {
      if (active) {
        setNotificationPermission(perm);
      }
    });

    return () => {
      active = false;
    };
  }, [hydrated, notificationSettings, currentSundaySnapshot]);

  const saveWeight = useCallback(
    async (date: string, weightKg: number) => {
      const nowIso = new Date().toISOString();
      const monthKey = getMonthKey(date);
      const baseMonth = ensureMonthInMap(stateRef.current.months, monthKey);
      const filtered = baseMonth.weightEntries.filter((w) => w.date !== date);
      const nextMonth: MonthDataFile = {
        ...baseMonth,
        updatedAt: nowIso,
        weightEntries: [
          ...filtered,
          {
            id: `weight:${date}`,
            date,
            weightKg,
            updatedAt: nowIso,
          },
        ],
      };

      await persistAndQueueMonth(nextMonth);

      if (date >= todayDate) {
        const nextProfile: UserProfile = {
          ...stateRef.current.profile,
          currentWeightKg: weightKg,
          updatedAt: nowIso,
        };
        const nextQueue = enqueueSyncItem(stateRef.current.queue, {
          id: 'profile',
          kind: 'profile',
        });
        updateState((prev) => ({
          ...prev,
          profile: nextProfile,
          queue: nextQueue,
        }));
        await Promise.all([
          saveProfileLocally(nextProfile),
          saveQueueLocally(nextQueue),
        ]);
        void runGitHubSync();
      }
    },
    [persistAndQueueMonth, runGitHubSync, todayDate, updateState],
  );

  const addCalories = useCallback(
    async (date: string, calories: number, foodName?: string) => {
      const nowIso = new Date().toISOString();
      const monthKey = getMonthKey(date);
      const baseMonth = ensureMonthInMap(stateRef.current.months, monthKey);
      const entry: CalorieEntry = {
        id: generateId(),
        date,
        foodName,
        calories: Math.round(calories),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const nextMonth: MonthDataFile = {
        ...baseMonth,
        updatedAt: nowIso,
        calorieEntries: [...baseMonth.calorieEntries, entry],
      };
      await persistAndQueueMonth(nextMonth);
    },
    [persistAndQueueMonth],
  );

  const updateCalories = useCallback(
    async (id: string, calories: number, foodName?: string) => {
      const nowIso = new Date().toISOString();
      for (const monthData of Object.values(stateRef.current.months)) {
        const idx = monthData.calorieEntries.findIndex((e) => e.id === id);
        if (idx === -1) continue;
        const updatedEntries = [...monthData.calorieEntries];
        updatedEntries[idx] = {
          ...updatedEntries[idx],
          calories: Math.round(calories),
          foodName,
          updatedAt: nowIso,
        };
        await persistAndQueueMonth({
          ...monthData,
          updatedAt: nowIso,
          calorieEntries: updatedEntries,
        });
        return;
      }
    },
    [persistAndQueueMonth],
  );

  const deleteCalories = useCallback(
    async (id: string) => {
      const nowIso = new Date().toISOString();
      for (const monthData of Object.values(stateRef.current.months)) {
        const idx = monthData.calorieEntries.findIndex((e) => e.id === id);
        if (idx === -1) continue;
        const updatedEntries = [...monthData.calorieEntries];
        updatedEntries[idx] = {
          ...updatedEntries[idx],
          updatedAt: nowIso,
          deletedAt: nowIso,
        };
        await persistAndQueueMonth({
          ...monthData,
          updatedAt: nowIso,
          calorieEntries: updatedEntries,
        });
        return;
      }
    },
    [persistAndQueueMonth],
  );

  const saveManualSteps = useCallback(
    async (date: string, steps: number) => {
      const nowIso = new Date().toISOString();
      const monthKey = getMonthKey(date);
      const baseMonth = ensureMonthInMap(stateRef.current.months, monthKey);
      const filtered = baseMonth.stepEntries.filter((s) => s.date !== date);
      const entry: StepEntry = {
        id: `steps:${date}`,
        date,
        steps: Math.max(0, Math.round(steps)),
        source: 'manual',
        updatedAt: nowIso,
      };
      await persistAndQueueMonth({
        ...baseMonth,
        updatedAt: nowIso,
        stepEntries: [...filtered, entry],
      });
    },
    [persistAndQueueMonth],
  );

  const saveProfile = useCallback(
    async (nextProfile: UserProfile) => {
      const nextQueue = enqueueSyncItem(stateRef.current.queue, {
        id: 'profile',
        kind: 'profile',
      });
      updateState((prev) => ({
        ...prev,
        profile: nextProfile,
        queue: nextQueue,
      }));
      await Promise.all([
        saveProfileLocally(nextProfile),
        saveQueueLocally(nextQueue),
      ]);
      void runGitHubSync();
    },
    [runGitHubSync, updateState],
  );

  const handleRequestStepsPermission = useCallback(async () => {
    const nextStatus = await requestStepsPermission();
    setHealthStatus(nextStatus);
    if (nextStatus === 'granted') {
      await syncSteps({ requestIfNeeded: false, todayOnly: false });
    }
  }, [syncSteps]);

  const updateNotificationSettings = useCallback(
    async (next: WeeklyNotificationSettings) => {
      setNotificationSettings(next);
      await saveWeeklyNotificationSettings(next);
      const perm = await syncSundayWeeklyNotification(
        next,
        currentSundaySnapshot,
        { requestIfPrompt: next.enabled },
      );
      setNotificationPermission(perm);
    },
    [currentSundaySnapshot],
  );

  const handleRequestNotificationPermission = useCallback(async () => {
    const perm = await requestWeeklyNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted' && notificationSettings.enabled) {
      await syncSundayWeeklyNotification(
        notificationSettings,
        currentSundaySnapshot,
      );
    }
    return perm;
  }, [currentSundaySnapshot, notificationSettings]);

  const sendTestWeeklyOverviewNotification = useCallback(async () => {
    const result = await triggerTestWeeklyNotification(currentSundaySnapshot);
    setNotificationPermission(result.permission);
    return result;
  }, [currentSundaySnapshot]);

  const selectedDateWeight = useMemo(() => {
    const entry = flatEntries.weightEntries.find(
      (w) => !w.deletedAt && w.date === selectedLogDate,
    );
    return entry?.weightKg ?? null;
  }, [flatEntries.weightEntries, selectedLogDate]);

  const selectedDateSteps = useMemo(() => {
    return (
      flatEntries.stepEntries.find(
        (s) => !s.deletedAt && s.date === selectedLogDate,
      ) ?? null
    );
  }, [flatEntries.stepEntries, selectedLogDate]);

  return {
    hydrated,
    todayDate,
    selectedLogDate,
    setSelectedLogDate,
    profile: state.profile,
    calorieEntries: flatEntries.calorieEntries,
    weightEntries: flatEntries.weightEntries,
    selectedDateWeight,
    selectedDateSteps,
    todaySummary,
    progressSummary,
    deficitMode,
    setDeficitMode,
    deficitWeekOffset,
    setDeficitWeekOffset,
    weeklyDeficitSummary,
    stepsMode,
    setStepsMode,
    stepsWeekOffset,
    setStepsWeekOffset,
    stepsHistorySummary,
    weeklyOverviewMode,
    setWeeklyOverviewMode,
    weeklyOverviewOffset,
    setWeeklyOverviewOffset,
    weeklyOverviewSummary,
    notificationSettings,
    notificationPermission,
    updateNotificationSettings,
    requestNotificationPermission: handleRequestNotificationPermission,
    sendTestWeeklyOverviewNotification,
    syncStatus,
    healthStatus,
    isSyncingSteps,
    saveWeight,
    addCalories,
    updateCalories,
    deleteCalories,
    saveManualSteps,
    saveProfile,
    requestStepsPermission: handleRequestStepsPermission,
    syncSteps: () => syncSteps({ requestIfNeeded: true, todayOnly: false }),
    retrySync: () => runGitHubSync({ pullRemote: true }),
  };
}

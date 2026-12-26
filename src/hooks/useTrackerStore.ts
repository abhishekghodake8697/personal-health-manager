'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  calculateAdaptiveMaintenance,
  calculateProgressSummary,
  calculateTodaySummary,
} from '@/lib/calculations';
import { addDays, getLocalTodayKey, getMonthKey } from '@/lib/date';
import {
  flushSyncQueue,
  getGitHubConfig,
  GitHubSyncCallbacks,
  pullRemoteState,
} from '@/lib/githubSync';
import {
  fetchHealthConnectSteps,
  requestStepsPermission,
  StepsAvailabilityState,
  mergeSyncedStepsWithExisting,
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
  MonthDataFile,
  StepEntry,
  SyncStatus,
  TabId,
  UserProfile,
} from '@/types/tracker';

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
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;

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
            state: isOffline || stateRef.current.queue.length > 0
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
    async (monthData: MonthDataFile) => {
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

      void runGitHubSync();
    },
    [runGitHubSync, updateState],
  );

  const syncSteps = useCallback(
    async (requestIfNeeded: boolean) => {
      setIsSyncingSteps(true);
      try {
        const res = await fetchHealthConnectSteps({
          daysBack: 30,
          now: new Date(),
          requestIfNeeded,
        });
        setHealthStatus(res.status);

        if (res.samples.length === 0) return;

        const nowIso = new Date().toISOString();
        const touchedMonths = new Map<string, MonthDataFile>();

        for (const sample of res.samples) {
          const monthKey = getMonthKey(sample.date);
          const baseMonth =
            touchedMonths.get(monthKey) ??
            ensureMonthInMap(stateRef.current.months, monthKey);
          const existing = baseMonth.stepEntries.find(
            (e) => e.date === sample.date,
          );
          const mergedEntry = mergeSyncedStepsWithExisting(
            existing,
            sample,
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
    },
    [persistAndQueueMonth],
  );

  // Initial hydration + open sync (GitHub + Health Connect)
  useEffect(() => {
    let active = true;

    async function init() {
      const local = await loadLocalState();
      if (!active) return;

      stateRef.current = local;
      setState(local);
      setHydrated(true);

      setSyncStatus({
        state: githubConfig
          ? local.queue.length > 0
            ? 'offline_queued'
            : 'idle'
          : 'unconfigured',
        pendingCount: local.queue.length,
        lastSyncedAt: local.lastSyncedAt,
      });

      await Promise.all([
        runGitHubSync({ pullRemote: true }),
        syncSteps(true),
      ]);
    }

    void init();

    return () => {
      active = false;
    };
  }, [githubConfig, runGitHubSync, syncSteps]);

  // Sync on app resume, window focus/visibility, online recovery, and handle Android back button
  useEffect(() => {
    const handleResume = () => {
      const freshToday = getLocalTodayKey();
      setTodayDate((prev) => {
        if (prev !== freshToday) {
          setSelectedLogDate((sel) => (sel === prev ? freshToday : sel));
        }
        return freshToday;
      });
      void syncSteps(false);
      void runGitHubSync({ pullRemote: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleResume();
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
  }, [hydrated, flatEntries.calorieEntries, flatEntries.weightEntries, state.profile, todayDate]);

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

      // Keep profile.currentWeightKg synced with today's/latest weigh-in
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
      await syncSteps(false);
    }
  }, [syncSteps]);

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
    syncSteps: () => syncSteps(false),
    retrySync: () => runGitHubSync({ pullRemote: true }),
  };
}

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Health } from '@capgo/capacitor-health';
import type { AggregatedSample, HealthSample } from '@capgo/capacitor-health';
import { addDays, getLocalTodayKey, parseDateKey, toLocalDateKey } from '@/lib/date';
import { StepEntry } from '@/types/tracker';

export type StepsAvailabilityState =
  | 'checking'
  | 'granted'
  | 'permission_required'
  | 'unavailable';

export interface DailyStepSample {
  date: string;
  steps: number;
}

export interface StepsSyncResult {
  status: StepsAvailabilityState;
  samples: DailyStepSample[];
  historyAuthorized?: boolean;
  errorMessage?: string;
}

export interface RealtimeStepsEvent {
  date: string;
  steps: number;
}

interface RealtimeStepsPluginContract {
  isSupported(): Promise<{ supported: boolean; permissionGranted: boolean }>;
  requestPermission(): Promise<{ supported: boolean; permissionGranted: boolean }>;
  startListening(): Promise<{
    started: boolean;
    date?: string;
    steps?: number;
    reason?: string;
  }>;
  stopListening(): Promise<void>;
  anchorHealthConnectSteps(options: {
    date: string;
    steps: number;
  }): Promise<{ date: string; steps: number }>;
  addListener(
    eventName: 'realtimeSteps',
    listenerFunc: (event: RealtimeStepsEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const RealtimeSteps = registerPlugin<RealtimeStepsPluginContract>('RealtimeSteps');

export function isAndroidNative(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Converts aggregated Health Connect daily buckets into local YYYY-MM-DD step counts.
 * Uses the midpoint of each bucket so DST shifts never shift a day's bucket date.
 */
export function mapAggregatedSamplesToDailySteps(
  samples: AggregatedSample[],
): DailyStepSample[] {
  const byDate = new Map<string, number>();

  for (const sample of samples) {
    const startMs = Date.parse(sample.startDate);
    const endMs = Date.parse(sample.endDate);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    const midpoint = new Date((startMs + endMs) / 2);
    const dateKey = toLocalDateKey(midpoint);
    const count = Math.max(0, Math.round(sample.value));
    byDate.set(dateKey, (byDate.get(dateKey) ?? 0) + count);
  }

  return Array.from(byDate.entries())
    .map(([date, steps]) => ({ date, steps }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Fallback single-source step summation if queryAggregated returns empty for today.
 * Groups raw samples by sourceId and takes the highest single-source sum to avoid
 * double-counting overlapping step writers (phone + watch).
 */
export function sumTodaySamplesWithoutDoubleCount(samples: HealthSample[]): number {
  if (samples.length === 0) return 0;
  const bySource = new Map<string, number>();
  for (const sample of samples) {
    const key = sample.sourceId || sample.sourceName || 'default';
    bySource.set(key, (bySource.get(key) ?? 0) + Math.max(0, sample.value));
  }
  let maxTotal = 0;
  for (const total of bySource.values()) {
    if (total > maxTotal) maxTotal = total;
  }
  return Math.round(maxTotal);
}

export async function checkStepsAvailabilityAndPermission(): Promise<{
  status: StepsAvailabilityState;
  historyAuthorized: boolean;
}> {
  if (!isAndroidNative()) {
    return { status: 'unavailable', historyAuthorized: false };
  }

  try {
    const availability = await Health.isAvailable();
    if (!availability.available) {
      return { status: 'unavailable', historyAuthorized: false };
    }

    const auth = await Health.checkAuthorization({
      read: ['steps'],
      requestHistoryAccess: true,
    });
    return {
      status: auth.readAuthorized.includes('steps')
        ? 'granted'
        : 'permission_required',
      historyAuthorized: Boolean(auth.historyAccessAuthorized),
    };
  } catch {
    return { status: 'unavailable', historyAuthorized: false };
  }
}

export async function requestStepsPermission(): Promise<StepsAvailabilityState> {
  if (!isAndroidNative()) {
    return 'unavailable';
  }

  try {
    const availability = await Health.isAvailable();
    if (!availability.available) {
      return 'unavailable';
    }

    const auth = await Health.requestAuthorization({
      read: ['steps'],
      requestHistoryAccess: true,
    });
    await RealtimeSteps.requestPermission().catch(() => null);
    return auth.readAuthorized.includes('steps')
      ? 'granted'
      : 'permission_required';
  } catch {
    return 'permission_required';
  }
}

export async function openHealthConnectSettings(): Promise<void> {
  if (!isAndroidNative()) return;
  await Health.openHealthConnectSettings();
}

function getLocalMidnight(dateKey: string): Date {
  const parsed = parseDateKey(dateKey);
  return new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
    0,
    0,
    0,
    0,
  );
}

/**
 * Fetches today's steps and historical daily steps from Health Connect.
 * Queries today separately from past days so a 30-day history cap on older
 * providers never prevents today's live step count from syncing.
 */
export async function fetchHealthConnectSteps(params?: {
  daysBack?: number;
  todayOnly?: boolean;
  now?: Date;
  requestIfNeeded?: boolean;
}): Promise<StepsSyncResult> {
  const requestedDaysBack = params?.daysBack ?? 30;
  const todayOnly = params?.todayOnly ?? false;
  const now = params?.now ?? new Date();
  const requestIfNeeded = params?.requestIfNeeded ?? false;

  if (!isAndroidNative()) {
    return { status: 'unavailable', samples: [] };
  }

  let { status, historyAuthorized } = await checkStepsAvailabilityAndPermission();
  if (status === 'permission_required' && requestIfNeeded) {
    status = await requestStepsPermission();
    if (status === 'granted') {
      const recheck = await checkStepsAvailabilityAndPermission();
      historyAuthorized = recheck.historyAuthorized;
    }
  }

  if (status !== 'granted') {
    return { status, samples: [], historyAuthorized };
  }

  const todayKey = getLocalTodayKey(now);
  const todayMidnight = getLocalMidnight(todayKey);
  const collected = new Map<string, number>();
  let todayError: string | undefined;

  // 1. Query today's steps first (never blocked by >30d history window)
  try {
    const todayAgg = await Health.queryAggregated({
      dataType: 'steps',
      startDate: todayMidnight.toISOString(),
      endDate: now.toISOString(),
      bucket: 'day',
      aggregation: 'sum',
    });

    const mappedToday = mapAggregatedSamplesToDailySteps(todayAgg.samples ?? []);
    let todayTotal =
      mappedToday.find((s) => s.date === todayKey)?.steps ?? 0;

    if (todayTotal === 0) {
      const rawToday = await Health.readSamples({
        dataType: 'steps',
        startDate: todayMidnight.toISOString(),
        endDate: now.toISOString(),
        limit: 500,
        ascending: true,
      });
      const fallbackSum = sumTodaySamplesWithoutDoubleCount(
        rawToday.samples ?? [],
      );
      if (fallbackSum > 0) {
        todayTotal = fallbackSum;
      }
    }

    if (todayTotal > 0) {
      collected.set(todayKey, todayTotal);
    }
  } catch (err) {
    todayError =
      err instanceof Error ? err.message : 'Failed to read today steps';
  }

  // 2. Query past days separately (capped to 28 days when history permission isn't granted)
  if (!todayOnly && requestedDaysBack > 1) {
    const safePastDays = historyAuthorized
      ? requestedDaysBack - 1
      : Math.min(requestedDaysBack - 1, 27);
    const pastStartKey = addDays(todayKey, -safePastDays);
    const pastStartMidnight = getLocalMidnight(pastStartKey);

    try {
      const pastAgg = await Health.queryAggregated({
        dataType: 'steps',
        startDate: pastStartMidnight.toISOString(),
        endDate: todayMidnight.toISOString(),
        bucket: 'day',
        aggregation: 'sum',
      });
      for (const item of mapAggregatedSamplesToDailySteps(pastAgg.samples ?? [])) {
        if (item.date < todayKey && item.steps > 0) {
          collected.set(item.date, item.steps);
        }
      }
    } catch {
      // Preserve today's result even if historical range fails on older provider
    }
  }

  const samples = Array.from(collected.entries())
    .map(([date, steps]) => ({ date, steps }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    status: 'granted',
    samples,
    historyAuthorized,
    errorMessage: todayError,
  };
}

export async function startRealtimeStepUpdates(
  onUpdate: (event: RealtimeStepsEvent) => void,
  options?: { requestPermission?: boolean },
): Promise<{
  supported: boolean;
  initialEvent?: RealtimeStepsEvent;
  stop: () => Promise<void>;
}> {
  if (!isAndroidNative()) {
    return {
      supported: false,
      stop: async () => {},
    };
  }

  try {
    const support = await RealtimeSteps.isSupported();
    if (!support.supported) {
      return { supported: false, stop: async () => {} };
    }

    if (!support.permissionGranted && options?.requestPermission) {
      const req = await RealtimeSteps.requestPermission();
      if (!req.permissionGranted) {
        return { supported: true, stop: async () => {} };
      }
    }

    const listener = await RealtimeSteps.addListener('realtimeSteps', onUpdate);
    const started = await RealtimeSteps.startListening();

    const initialEvent =
      started.started && started.date && typeof started.steps === 'number'
        ? { date: started.date, steps: started.steps }
        : undefined;

    return {
      supported: true,
      initialEvent,
      stop: async () => {
        await listener.remove().catch(() => {});
        await RealtimeSteps.stopListening().catch(() => {});
      },
    };
  } catch {
    return {
      supported: false,
      stop: async () => {},
    };
  }
}

export async function anchorHealthConnectTodaySteps(
  date: string,
  steps: number,
): Promise<number> {
  if (!isAndroidNative()) return steps;
  try {
    const res = await RealtimeSteps.anchorHealthConnectSteps({ date, steps });
    return typeof res.steps === 'number' ? res.steps : steps;
  } catch {
    return steps;
  }
}

/**
 * Merges synced Health Connect step totals against existing step entries without
 * clobbering manual fallback entries with zero values.
 */
export function mergeSyncedStepsWithExisting(
  existing: StepEntry | undefined,
  sample: DailyStepSample,
  timestamp: string,
): StepEntry | null {
  if (sample.steps <= 0 && existing?.source === 'manual' && !existing.deletedAt) {
    return null;
  }

  if (
    existing &&
    !existing.deletedAt &&
    existing.source === 'health_connect' &&
    existing.steps === sample.steps
  ) {
    return null;
  }

  return {
    id: `steps:${sample.date}`,
    date: sample.date,
    steps: sample.steps,
    source: 'health_connect',
    updatedAt: timestamp,
  };
}

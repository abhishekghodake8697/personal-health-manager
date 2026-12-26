import { Capacitor } from '@capacitor/core';
import { Health } from '@capgo/capacitor-health';
import type { AggregatedSample } from '@capgo/capacitor-health';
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
  errorMessage?: string;
}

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

export async function checkStepsAvailabilityAndPermission(): Promise<StepsAvailabilityState> {
  if (!isAndroidNative()) {
    return 'unavailable';
  }

  try {
    const availability = await Health.isAvailable();
    if (!availability.available) {
      return 'unavailable';
    }

    const auth = await Health.checkAuthorization({
      read: ['steps'],
      requestHistoryAccess: true,
    });
    return auth.readAuthorized.includes('steps')
      ? 'granted'
      : 'permission_required';
  } catch {
    return 'unavailable';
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

export async function fetchHealthConnectSteps(params?: {
  daysBack?: number;
  now?: Date;
  requestIfNeeded?: boolean;
}): Promise<StepsSyncResult> {
  const daysBack = params?.daysBack ?? 30;
  const now = params?.now ?? new Date();
  const requestIfNeeded = params?.requestIfNeeded ?? false;

  if (!isAndroidNative()) {
    return { status: 'unavailable', samples: [] };
  }

  let status = await checkStepsAvailabilityAndPermission();
  if (status === 'permission_required' && requestIfNeeded) {
    status = await requestStepsPermission();
  }

  if (status !== 'granted') {
    return { status, samples: [] };
  }

  const todayKey = getLocalTodayKey(now);
  const startKey = addDays(todayKey, -(daysBack - 1));
  const startParsed = parseDateKey(startKey);
  const startMidnight = new Date(
    startParsed.getFullYear(),
    startParsed.getMonth(),
    startParsed.getDate(),
    0,
    0,
    0,
    0,
  );

  try {
    const result = await Health.queryAggregated({
      dataType: 'steps',
      startDate: startMidnight.toISOString(),
      endDate: now.toISOString(),
      bucket: 'day',
      aggregation: 'sum',
    });

    return {
      status: 'granted',
      samples: mapAggregatedSamplesToDailySteps(result.samples ?? []),
    };
  } catch (err) {
    return {
      status: 'granted',
      samples: [],
      errorMessage:
        err instanceof Error ? err.message : 'Failed to read Health Connect steps',
    };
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

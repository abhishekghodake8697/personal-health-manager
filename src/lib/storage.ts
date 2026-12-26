import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import {
  CalorieEntry,
  MonthDataFile,
  PendingSyncItem,
  StepEntry,
  UserProfile,
  WeightEntry,
} from '@/types/tracker';
import { getMonthKey } from '@/lib/date';

const STORAGE_KEYS = {
  profile: 'pht:profile:v1',
  monthsIndex: 'pht:months_index:v1',
  monthPrefix: 'pht:month:v1:',
  shas: 'pht:github_shas:v1',
  queue: 'pht:sync_queue:v1',
  lastSyncedAt: 'pht:last_synced_at:v1',
} as const;

export const DEFAULT_PROFILE: UserProfile = {
  heightCm: 175,
  age: 30,
  sex: 'male',
  activityLevel: 'light',
  startingWeightKg: 84.0,
  currentWeightKg: 84.0,
  goalWeightKg: 75.0,
  weeklyLossKg: 0.75,
  stepGoal: 10000,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export interface LocalTrackerState {
  profile: UserProfile;
  months: Record<string, MonthDataFile>;
  shas: Record<string, string>;
  queue: PendingSyncItem[];
  lastSyncedAt?: string;
}

export function createEmptyMonthData(
  month: string,
  updatedAt: string = new Date().toISOString(),
): MonthDataFile {
  return {
    schemaVersion: 1,
    month,
    updatedAt,
    calorieEntries: [],
    weightEntries: [],
    stepEntries: [],
  };
}

function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function readStorageValue(key: string): Promise<string | null> {
  if (typeof window !== 'undefined' && window.localStorage) {
    const cached = window.localStorage.getItem(key);
    if (cached !== null) {
      return cached;
    }
  }
  if (isNativeCapacitor()) {
    try {
      const { value } = await Preferences.get({ key });
      if (value !== null && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
      return value;
    } catch {
      return null;
    }
  }
  return null;
}

async function writeStorageValue(key: string, value: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
  }
  if (isNativeCapacitor()) {
    try {
      await Preferences.set({ key, value });
    } catch {
      // Keep localStorage copy even if Preferences fails
    }
  }
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function loadLocalState(): Promise<LocalTrackerState> {
  const [profileRaw, monthsIndexRaw, shasRaw, queueRaw, lastSyncedAt] =
    await Promise.all([
      readStorageValue(STORAGE_KEYS.profile),
      readStorageValue(STORAGE_KEYS.monthsIndex),
      readStorageValue(STORAGE_KEYS.shas),
      readStorageValue(STORAGE_KEYS.queue),
      readStorageValue(STORAGE_KEYS.lastSyncedAt),
    ]);

  const profile = safeParseJson<UserProfile>(profileRaw) ?? DEFAULT_PROFILE;
  const monthKeys = safeParseJson<string[]>(monthsIndexRaw) ?? [];
  const shas = safeParseJson<Record<string, string>>(shasRaw) ?? {};
  const queue = safeParseJson<PendingSyncItem[]>(queueRaw) ?? [];

  const months: Record<string, MonthDataFile> = {};
  await Promise.all(
    monthKeys.map(async (month) => {
      const raw = await readStorageValue(`${STORAGE_KEYS.monthPrefix}${month}`);
      const parsed = safeParseJson<MonthDataFile>(raw);
      if (parsed && parsed.month === month) {
        months[month] = parsed;
      }
    }),
  );

  return {
    profile,
    months,
    shas,
    queue,
    lastSyncedAt: lastSyncedAt ?? undefined,
  };
}

export async function saveProfileLocally(profile: UserProfile): Promise<void> {
  await writeStorageValue(STORAGE_KEYS.profile, JSON.stringify(profile));
}

export async function saveMonthLocally(monthData: MonthDataFile): Promise<void> {
  await writeStorageValue(
    `${STORAGE_KEYS.monthPrefix}${monthData.month}`,
    JSON.stringify(monthData),
  );
  const existingIndex =
    safeParseJson<string[]>(await readStorageValue(STORAGE_KEYS.monthsIndex)) ??
    [];
  if (!existingIndex.includes(monthData.month)) {
    const nextIndex = [...existingIndex, monthData.month].sort();
    await writeStorageValue(
      STORAGE_KEYS.monthsIndex,
      JSON.stringify(nextIndex),
    );
  }
}

export async function saveShasLocally(
  shas: Record<string, string>,
): Promise<void> {
  await writeStorageValue(STORAGE_KEYS.shas, JSON.stringify(shas));
}

export async function saveQueueLocally(
  queue: PendingSyncItem[],
): Promise<void> {
  await writeStorageValue(STORAGE_KEYS.queue, JSON.stringify(queue));
}

export async function saveLastSyncedAt(timestamp: string): Promise<void> {
  await writeStorageValue(STORAGE_KEYS.lastSyncedAt, timestamp);
}

export function enqueueSyncItem(
  queue: PendingSyncItem[],
  item: Omit<PendingSyncItem, 'queuedAt'>,
): PendingSyncItem[] {
  const existingIdx = queue.findIndex((q) => q.id === item.id);
  const entry: PendingSyncItem = {
    ...item,
    queuedAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) {
    const next = [...queue];
    next[existingIdx] = entry;
    return next;
  }
  return [...queue, entry];
}

export function dequeueSyncItem(
  queue: PendingSyncItem[],
  id: string,
): PendingSyncItem[] {
  return queue.filter((q) => q.id !== id);
}

export function flattenMonthEntries(months: Record<string, MonthDataFile>): {
  calorieEntries: CalorieEntry[];
  weightEntries: WeightEntry[];
  stepEntries: StepEntry[];
} {
  const calorieEntries: CalorieEntry[] = [];
  const weightEntries: WeightEntry[] = [];
  const stepEntries: StepEntry[] = [];

  for (const monthKey of Object.keys(months).sort()) {
    const m = months[monthKey];
    calorieEntries.push(...m.calorieEntries);
    weightEntries.push(...m.weightEntries);
    stepEntries.push(...m.stepEntries);
  }

  return { calorieEntries, weightEntries, stepEntries };
}

export function ensureMonthInMap(
  months: Record<string, MonthDataFile>,
  dateOrMonth: string,
): MonthDataFile {
  const month = dateOrMonth.length === 7 ? dateOrMonth : getMonthKey(dateOrMonth);
  return months[month] ?? createEmptyMonthData(month);
}

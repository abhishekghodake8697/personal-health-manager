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

async function readPreferenceValue(key: string): Promise<string | null> {
  if (!isNativeCapacitor()) return null;
  try {
    const { value } = await Preferences.get({ key });
    return value;
  } catch {
    return null;
  }
}

async function readStorageValue(key: string): Promise<string | null> {
  if (typeof window !== 'undefined' && window.localStorage) {
    const cached = window.localStorage.getItem(key);
    if (cached !== null) {
      return cached;
    }
  }
  const prefVal = await readPreferenceValue(key);
  if (prefVal !== null && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, prefVal);
  }
  return prefVal;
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

async function discoverAllMonthKeys(indexedKeys: string[]): Promise<string[]> {
  const keys = new Set<string>(indexedKeys);

  if (typeof window !== 'undefined' && window.localStorage) {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(STORAGE_KEYS.monthPrefix)) {
        keys.add(k.slice(STORAGE_KEYS.monthPrefix.length));
      }
    }
  }

  if (isNativeCapacitor()) {
    try {
      const { keys: prefKeys } = await Preferences.keys();
      for (const k of prefKeys) {
        if (k.startsWith(STORAGE_KEYS.monthPrefix)) {
          keys.add(k.slice(STORAGE_KEYS.monthPrefix.length));
        }
      }
    } catch {
      // Ignore Preferences.keys failure
    }
  }

  return Array.from(keys)
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
    .sort();
}

function pickFresherMonth(
  a: MonthDataFile | null,
  b: MonthDataFile | null,
): MonthDataFile | null {
  if (!a) return b;
  if (!b) return a;
  const countA =
    a.calorieEntries.length + a.weightEntries.length + a.stepEntries.length;
  const countB =
    b.calorieEntries.length + b.weightEntries.length + b.stepEntries.length;
  if (b.updatedAt > a.updatedAt) return b;
  if (a.updatedAt > b.updatedAt) return a;
  return countB > countA ? b : a;
}

export async function loadLocalState(): Promise<LocalTrackerState> {
  const [profileRaw, prefProfileRaw, monthsIndexRaw, shasRaw, queueRaw, lastSyncedAt] =
    await Promise.all([
      readStorageValue(STORAGE_KEYS.profile),
      readPreferenceValue(STORAGE_KEYS.profile),
      readStorageValue(STORAGE_KEYS.monthsIndex),
      readStorageValue(STORAGE_KEYS.shas),
      readStorageValue(STORAGE_KEYS.queue),
      readStorageValue(STORAGE_KEYS.lastSyncedAt),
    ]);

  const parsedLocalProfile = safeParseJson<UserProfile>(profileRaw);
  const parsedPrefProfile = safeParseJson<UserProfile>(prefProfileRaw);
  const profile =
    parsedLocalProfile && parsedPrefProfile
      ? parsedPrefProfile.updatedAt > parsedLocalProfile.updatedAt
        ? parsedPrefProfile
        : parsedLocalProfile
      : parsedLocalProfile ?? parsedPrefProfile ?? DEFAULT_PROFILE;

  const indexedMonths = safeParseJson<string[]>(monthsIndexRaw) ?? [];
  const monthKeys = await discoverAllMonthKeys(indexedMonths);
  const shas = safeParseJson<Record<string, string>>(shasRaw) ?? {};
  const queue = safeParseJson<PendingSyncItem[]>(queueRaw) ?? [];

  const months: Record<string, MonthDataFile> = {};
  await Promise.all(
    monthKeys.map(async (month) => {
      const storageKey = `${STORAGE_KEYS.monthPrefix}${month}`;
      const lsRaw =
        typeof window !== 'undefined' && window.localStorage
          ? window.localStorage.getItem(storageKey)
          : null;
      const prefRaw = await readPreferenceValue(storageKey);

      const parsedLs = safeParseJson<MonthDataFile>(lsRaw);
      const parsedPref = safeParseJson<MonthDataFile>(prefRaw);
      const chosen = pickFresherMonth(
        parsedLs && parsedLs.month === month ? parsedLs : null,
        parsedPref && parsedPref.month === month ? parsedPref : null,
      );
      if (chosen) {
        months[month] = chosen;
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

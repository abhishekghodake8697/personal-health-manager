import {
  MonthDataFile,
  PendingSyncItem,
  UserProfile,
} from '@/types/tracker';

export interface GitHubConfig {
  owner: string;
  repo: string;
  token: string;
  branch: string;
}

export interface RemoteFileResult<T> {
  exists: boolean;
  sha?: string;
  data?: T;
}

export interface GitHubSyncCallbacks {
  getProfile: () => UserProfile;
  setProfile: (profile: UserProfile) => Promise<void>;
  getMonth: (month: string) => MonthDataFile | undefined;
  setMonth: (monthData: MonthDataFile) => Promise<void>;
  getSha: (path: string) => string | undefined;
  setSha: (path: string, sha: string) => Promise<void>;
  getQueue: () => PendingSyncItem[];
  removeFromQueue: (id: string) => Promise<void>;
  setLastSyncedAt: (iso: string) => Promise<void>;
}

export type FetchLike = typeof fetch;

const MAX_CONFLICT_RETRIES = 3;

export function getGitHubConfig(
  env: Record<string, string | undefined> = process.env,
): GitHubConfig | null {
  let fullRepo = (
    env.NEXT_PUBLIC_GITHUB_REPO ??
    env.GITHUB_REPO ??
    ''
  ).trim();
  const token = (
    env.NEXT_PUBLIC_GITHUB_TOKEN ??
    env.GITHUB_TOKEN ??
    ''
  ).trim();
  const branch = (
    env.NEXT_PUBLIC_GITHUB_BRANCH ??
    env.GITHUB_BRANCH ??
    'main'
  ).trim();

  if (!fullRepo || !token) return null;

  // Support either "owner/repo" or "https://github.com/owner/repo(.git)"
  fullRepo = fullRepo
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const parts = fullRepo.split('/').filter(Boolean);
  if (parts.length !== 2) return null;

  return {
    owner: parts[0],
    repo: parts[1],
    token,
    branch: branch || 'main',
  };
}

export function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function compareTimestamps(a: string, b: string): number {
  const timeA = Date.parse(a);
  const timeB = Date.parse(b);
  if (Number.isFinite(timeA) && Number.isFinite(timeB)) {
    if (timeA > timeB) return 1;
    if (timeA < timeB) return -1;
    return 0;
  }
  return a.localeCompare(b);
}

/**
 * Merges two arrays of versioned entries by `id` and `updatedAt`, keeping deletions
 * (`deletedAt` tombstones). When timestamps match, deletions win so removed items
 * never reappear on conflict retry.
 */
export function mergeEntriesByIdAndTimestamp<
  T extends { id: string; updatedAt: string; deletedAt?: string },
>(local: T[], remote: T[]): T[] {
  const merged = new Map<string, T>();

  for (const item of remote) {
    merged.set(item.id, item);
  }

  for (const localItem of local) {
    const existing = merged.get(localItem.id);
    if (!existing) {
      merged.set(localItem.id, localItem);
      continue;
    }

    const cmp = compareTimestamps(localItem.updatedAt, existing.updatedAt);
    if (cmp > 0) {
      merged.set(localItem.id, localItem);
    } else if (cmp === 0) {
      // Tie-breaker: preserve deletions
      if (localItem.deletedAt && !existing.deletedAt) {
        merged.set(localItem.id, localItem);
      }
    }
  }

  return Array.from(merged.values()).sort((a, b) => a.id.localeCompare(b.id));
}

export function mergeMonthData(
  local: MonthDataFile,
  remote: MonthDataFile,
): MonthDataFile {
  const latestUpdatedAt =
    compareTimestamps(local.updatedAt, remote.updatedAt) >= 0
      ? local.updatedAt
      : remote.updatedAt;

  return {
    schemaVersion: 1,
    month: local.month || remote.month,
    updatedAt: latestUpdatedAt,
    calorieEntries: mergeEntriesByIdAndTimestamp(
      local.calorieEntries,
      remote.calorieEntries,
    ),
    weightEntries: mergeEntriesByIdAndTimestamp(
      local.weightEntries,
      remote.weightEntries,
    ),
    stepEntries: mergeEntriesByIdAndTimestamp(
      local.stepEntries,
      remote.stepEntries,
    ),
  };
}

export function mergeProfile(
  local: UserProfile,
  remote: UserProfile,
): UserProfile {
  return compareTimestamps(local.updatedAt, remote.updatedAt) >= 0
    ? local
    : remote;
}

function buildContentsUrl(config: GitHubConfig, filePath: string, withRef = false): string {
  const encodedPath = filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const base = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${encodedPath}`;
  return withRef ? `${base}?ref=${encodeURIComponent(config.branch)}` : base;
}

function buildHeaders(config: GitHubConfig): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${config.token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

export async function fetchGitHubJsonFile<T>(
  config: GitHubConfig,
  filePath: string,
  fetchFn: FetchLike = fetch,
): Promise<RemoteFileResult<T>> {
  const url = buildContentsUrl(config, filePath, true);
  const res = await fetchFn(url, {
    method: 'GET',
    headers: buildHeaders(config),
    cache: 'no-store',
  });

  if (res.status === 404) {
    return { exists: false };
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GitHub GET ${filePath} failed (${res.status}): ${body}`);
  }

  const json = (await res.json()) as { sha?: string; content?: string };
  if (!json.content) {
    return { exists: true, sha: json.sha };
  }

  const decoded = decodeBase64ToUtf8(json.content);
  const data = JSON.parse(decoded) as T;
  return {
    exists: true,
    sha: json.sha,
    data,
  };
}

export async function listRemoteDataMonths(
  config: GitHubConfig,
  fetchFn: FetchLike = fetch,
): Promise<string[]> {
  const url = buildContentsUrl(config, 'data', true);
  const res = await fetchFn(url, {
    method: 'GET',
    headers: buildHeaders(config),
    cache: 'no-store',
  });

  if (res.status === 404) {
    return [];
  }

  if (!res.ok) {
    throw new Error(`GitHub GET data directory failed (${res.status})`);
  }

  const items = (await res.json()) as Array<{ name: string; type: string }>;
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => item.type === 'file' && /^\d{4}-\d{2}\.json$/.test(item.name))
    .map((item) => item.name.replace(/\.json$/, ''))
    .sort();
}

async function putGitHubJsonFile<T>(
  config: GitHubConfig,
  filePath: string,
  data: T,
  sha: string | undefined,
  commitMessage: string,
  fetchFn: FetchLike = fetch,
): Promise<{ ok: true; sha: string } | { ok: false; conflict: boolean; status: number; message: string }> {
  const url = buildContentsUrl(config, filePath, false);
  const content = encodeUtf8ToBase64(`${JSON.stringify(data, null, 2)}\n`);

  const payload: Record<string, string> = {
    message: commitMessage,
    content,
    branch: config.branch,
  };
  if (sha) {
    payload.sha = sha;
  }

  const res = await fetchFn(url, {
    method: 'PUT',
    headers: buildHeaders(config),
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  if (res.ok) {
    const body = (await res.json()) as { content?: { sha?: string } };
    return { ok: true, sha: body.content?.sha ?? sha ?? '' };
  }

  const errorText = await res.text().catch(() => '');
  const isConflict = res.status === 409 || res.status === 422;
  return {
    ok: false,
    conflict: isConflict,
    status: res.status,
    message: `GitHub PUT ${filePath} failed (${res.status}): ${errorText}`,
  };
}

/**
 * Pushes a JSON file to GitHub using its known SHA. On 409/422 conflict, re-fetches
 * the remote file, merges by entry ID & timestamp (keeping deletions), persists the
 * merged state locally, and retries up to MAX_CONFLICT_RETRIES times.
 */
export async function pushFileWithMergeRetry<T>(params: {
  config: GitHubConfig;
  filePath: string;
  commitMessage: string;
  getLocal: () => T;
  applyMerged: (merged: T) => Promise<void>;
  merge: (local: T, remote: T) => T;
  getSha: () => string | undefined;
  setSha: (sha: string) => Promise<void>;
  fetchFn?: FetchLike;
}): Promise<string> {
  const {
    config,
    filePath,
    commitMessage,
    getLocal,
    applyMerged,
    merge,
    getSha,
    setSha,
    fetchFn = fetch,
  } = params;

  let currentSha = getSha();

  // If we have no SHA cached locally yet, check remote first so we merge instead of overwriting
  if (!currentSha) {
    const remote = await fetchGitHubJsonFile<T>(config, filePath, fetchFn);
    if (remote.exists) {
      if (remote.sha) {
        currentSha = remote.sha;
        await setSha(remote.sha);
      }
      if (remote.data !== undefined) {
        const merged = merge(getLocal(), remote.data);
        await applyMerged(merged);
      }
    }
  }

  for (let attempt = 0; attempt <= MAX_CONFLICT_RETRIES; attempt += 1) {
    const dataToPush = getLocal();
    const putResult = await putGitHubJsonFile(
      config,
      filePath,
      dataToPush,
      currentSha,
      commitMessage,
      fetchFn,
    );

    if (putResult.ok) {
      await setSha(putResult.sha);
      return putResult.sha;
    }

    if (!putResult.conflict || attempt === MAX_CONFLICT_RETRIES) {
      throw new Error(putResult.message);
    }

    // Conflict: re-fetch latest remote file, merge by ID & timestamp, and retry with new SHA
    const latestRemote = await fetchGitHubJsonFile<T>(config, filePath, fetchFn);
    if (latestRemote.exists && latestRemote.sha) {
      currentSha = latestRemote.sha;
      await setSha(latestRemote.sha);
    }
    if (latestRemote.exists && latestRemote.data !== undefined) {
      const merged = merge(getLocal(), latestRemote.data);
      await applyMerged(merged);
    }
  }

  throw new Error(`Exceeded conflict retries for ${filePath}`);
}

export async function flushSyncQueue(
  config: GitHubConfig,
  callbacks: GitHubSyncCallbacks,
  fetchFn: FetchLike = fetch,
): Promise<{ syncedCount: number }> {
  const queue = [...callbacks.getQueue()];
  let syncedCount = 0;

  for (const item of queue) {
    if (item.kind === 'profile') {
      await pushFileWithMergeRetry<UserProfile>({
        config,
        filePath: 'profile.json',
        commitMessage: 'Sync profile.json',
        getLocal: callbacks.getProfile,
        applyMerged: callbacks.setProfile,
        merge: mergeProfile,
        getSha: () => callbacks.getSha('profile.json'),
        setSha: (sha) => callbacks.setSha('profile.json', sha),
        fetchFn,
      });
      await callbacks.removeFromQueue(item.id);
      syncedCount += 1;
    } else if (item.kind === 'month' && item.month) {
      const monthKey = item.month;
      const monthData = callbacks.getMonth(monthKey);
      if (!monthData) {
        await callbacks.removeFromQueue(item.id);
        continue;
      }

      const filePath = `data/${monthKey}.json`;
      await pushFileWithMergeRetry<MonthDataFile>({
        config,
        filePath,
        commitMessage: `Sync ${filePath}`,
        getLocal: () => callbacks.getMonth(monthKey) ?? monthData,
        applyMerged: callbacks.setMonth,
        merge: mergeMonthData,
        getSha: () => callbacks.getSha(filePath),
        setSha: (sha) => callbacks.setSha(filePath, sha),
        fetchFn,
      });
      await callbacks.removeFromQueue(item.id);
      syncedCount += 1;
    }
  }

  await callbacks.setLastSyncedAt(new Date().toISOString());
  return { syncedCount };
}

export async function pullRemoteState(
  config: GitHubConfig,
  callbacks: GitHubSyncCallbacks,
  fetchFn: FetchLike = fetch,
): Promise<void> {
  const remoteProfile = await fetchGitHubJsonFile<UserProfile>(
    config,
    'profile.json',
    fetchFn,
  );
  if (remoteProfile.exists) {
    if (remoteProfile.sha) {
      await callbacks.setSha('profile.json', remoteProfile.sha);
    }
    if (remoteProfile.data) {
      const mergedProfile = mergeProfile(
        callbacks.getProfile(),
        remoteProfile.data,
      );
      await callbacks.setProfile(mergedProfile);
    }
  }

  const remoteMonths = await listRemoteDataMonths(config, fetchFn);
  for (const month of remoteMonths) {
    const filePath = `data/${month}.json`;
    const remoteMonth = await fetchGitHubJsonFile<MonthDataFile>(
      config,
      filePath,
      fetchFn,
    );
    if (remoteMonth.exists) {
      if (remoteMonth.sha) {
        await callbacks.setSha(filePath, remoteMonth.sha);
      }
      if (remoteMonth.data) {
        const localMonth = callbacks.getMonth(month);
        const merged = localMonth
          ? mergeMonthData(localMonth, remoteMonth.data)
          : remoteMonth.data;
        await callbacks.setMonth(merged);
      }
    }
  }

  await callbacks.setLastSyncedAt(new Date().toISOString());
}

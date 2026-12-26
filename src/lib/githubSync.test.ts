import { describe, expect, it, vi } from 'vitest';
import {
  decodeBase64ToUtf8,
  encodeUtf8ToBase64,
  flushSyncQueue,
  getGitHubConfig,
  mergeEntriesByIdAndTimestamp,
  mergeMonthData,
  pushFileWithMergeRetry,
} from '@/lib/githubSync';
import {
  CalorieEntry,
  MonthDataFile,
  PendingSyncItem,
  UserProfile,
} from '@/types/tracker';

describe('GitHub config & UTF-8 Base64 encoding', () => {
  it('reads repo and token from environment variables and validates format', () => {
    expect(getGitHubConfig({})).toBeNull();
    expect(getGitHubConfig({ NEXT_PUBLIC_GITHUB_REPO: 'invalid' })).toBeNull();
    expect(
      getGitHubConfig({
        NEXT_PUBLIC_GITHUB_REPO: 'user/private-tracker',
        NEXT_PUBLIC_GITHUB_TOKEN: 'github_pat_123',
      }),
    ).toEqual({
      owner: 'user',
      repo: 'private-tracker',
      token: 'github_pat_123',
      branch: 'main',
    });
  });

  it('round-trips UTF-8 strings including food emojis and accents', () => {
    const original = JSON.stringify({ foodName: 'Café & Salad 🥗' });
    const encoded = encodeUtf8ToBase64(original);
    expect(decodeBase64ToUtf8(encoded)).toBe(original);
  });
});

describe('Merge by entry ID and timestamp (keeping deletions)', () => {
  it('keeps newer updates and preserves deleted tombstones across conflicts', () => {
    const local: CalorieEntry[] = [
      {
        id: '1',
        date: '2026-12-27',
        foodName: 'Oatmeal',
        calories: 350,
        createdAt: '2026-12-27T08:00:00Z',
        updatedAt: '2026-12-27T08:30:00Z', // newer edit locally
      },
      {
        id: '2',
        date: '2026-12-27',
        foodName: 'Snack',
        calories: 200,
        createdAt: '2026-12-27T10:00:00Z',
        updatedAt: '2026-12-27T10:15:00Z',
        deletedAt: '2026-12-27T10:15:00Z', // deleted locally after remote saw it
      },
    ];

    const remote: CalorieEntry[] = [
      {
        id: '1',
        date: '2026-12-27',
        foodName: 'Oats',
        calories: 300,
        createdAt: '2026-12-27T08:00:00Z',
        updatedAt: '2026-12-27T08:00:00Z',
      },
      {
        id: '2',
        date: '2026-12-27',
        foodName: 'Snack',
        calories: 200,
        createdAt: '2026-12-27T10:00:00Z',
        updatedAt: '2026-12-27T10:00:00Z',
      },
      {
        id: '3',
        date: '2026-12-27',
        foodName: 'Coffee',
        calories: 40,
        createdAt: '2026-12-27T09:00:00Z',
        updatedAt: '2026-12-27T09:00:00Z',
      },
    ];

    const merged = mergeEntriesByIdAndTimestamp(local, remote);
    expect(merged).toHaveLength(3);
    expect(merged.find((e) => e.id === '1')?.calories).toBe(350);
    expect(merged.find((e) => e.id === '2')?.deletedAt).toBe(
      '2026-12-27T10:15:00Z',
    );
    expect(merged.find((e) => e.id === '3')?.foodName).toBe('Coffee');
  });

  it('prefers deletion on equal timestamps so deletes are never resurrected', () => {
    const local: CalorieEntry[] = [
      {
        id: 'a',
        date: '2026-12-27',
        calories: 100,
        createdAt: '2026-12-27T10:00:00Z',
        updatedAt: '2026-12-27T10:00:00Z',
        deletedAt: '2026-12-27T10:00:00Z',
      },
    ];
    const remote: CalorieEntry[] = [
      {
        id: 'a',
        date: '2026-12-27',
        calories: 100,
        createdAt: '2026-12-27T10:00:00Z',
        updatedAt: '2026-12-27T10:00:00Z',
      },
    ];
    const merged = mergeEntriesByIdAndTimestamp(local, remote);
    expect(merged[0].deletedAt).toBe('2026-12-27T10:00:00Z');
  });
});

describe('Conflict retry & offline queue flush', () => {
  it('on 409 SHA conflict, re-fetches remote, merges entries, updates SHA, and retries', async () => {
    const config = {
      owner: 'me',
      repo: 'data',
      token: 'pat_token',
      branch: 'main',
    };

    let localMonth: MonthDataFile = {
      schemaVersion: 1,
      month: '2026-12',
      updatedAt: '2026-12-27T12:00:00Z',
      calorieEntries: [
        {
          id: 'local-1',
          date: '2026-12-27',
          foodName: 'Lunch',
          calories: 520,
          createdAt: '2026-12-27T12:00:00Z',
          updatedAt: '2026-12-27T12:00:00Z',
        },
      ],
      weightEntries: [],
      stepEntries: [],
    };

    const remoteMonth: MonthDataFile = {
      schemaVersion: 1,
      month: '2026-12',
      updatedAt: '2026-12-27T11:30:00Z',
      calorieEntries: [
        {
          id: 'remote-1',
          date: '2026-12-27',
          foodName: 'Breakfast',
          calories: 400,
          createdAt: '2026-12-27T08:00:00Z',
          updatedAt: '2026-12-27T08:00:00Z',
        },
      ],
      weightEntries: [],
      stepEntries: [],
    };

    let sha = 'sha-stale';
    let putCount = 0;

    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        putCount += 1;
        const body = JSON.parse(String(init.body)) as {
          sha?: string;
          content: string;
        };
        if (body.sha === 'sha-stale') {
          return new Response(JSON.stringify({ message: 'Conflict' }), {
            status: 409,
          });
        }
        const pushed = JSON.parse(decodeBase64ToUtf8(body.content)) as MonthDataFile;
        expect(pushed.calorieEntries.map((e) => e.id).sort()).toEqual([
          'local-1',
          'remote-1',
        ]);
        return new Response(
          JSON.stringify({ content: { sha: 'sha-new-2' } }),
          { status: 200 },
        );
      }

      // GET re-fetch on conflict
      return new Response(
        JSON.stringify({
          sha: 'sha-remote-latest',
          content: encodeUtf8ToBase64(JSON.stringify(remoteMonth)),
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const newSha = await pushFileWithMergeRetry<MonthDataFile>({
      config,
      filePath: 'data/2026-12.json',
      commitMessage: 'Sync data/2026-12.json',
      getLocal: () => localMonth,
      applyMerged: async (merged) => {
        localMonth = merged;
      },
      merge: mergeMonthData,
      getSha: () => sha,
      setSha: async (nextSha) => {
        sha = nextSha;
      },
      fetchFn: mockFetch,
    });

    expect(putCount).toBe(2);
    expect(newSha).toBe('sha-new-2');
    expect(sha).toBe('sha-new-2');
    expect(localMonth.calorieEntries).toHaveLength(2);
  });

  it('flushes queued profile and month changes and removes them from queue on success', async () => {
    const config = {
      owner: 'me',
      repo: 'data',
      token: 'pat_token',
      branch: 'main',
    };

    const profile: UserProfile = {
      heightCm: 175,
      age: 30,
      sex: 'male',
      activityLevel: 'light',
      startingWeightKg: 84,
      currentWeightKg: 84,
      goalWeightKg: 75,
      weeklyLossKg: 0.75,
      stepGoal: 10000,
      updatedAt: '2026-12-27T10:00:00Z',
    };
    const monthData: MonthDataFile = {
      schemaVersion: 1,
      month: '2026-12',
      updatedAt: '2026-12-27T10:00:00Z',
      calorieEntries: [],
      weightEntries: [],
      stepEntries: [],
    };
    let queue: PendingSyncItem[] = [
      { id: 'profile', kind: 'profile', queuedAt: '2026-12-27T10:00:00Z' },
      {
        id: 'month:2026-12',
        kind: 'month',
        month: '2026-12',
        queuedAt: '2026-12-27T10:01:00Z',
      },
    ];
    const shas: Record<string, string> = {};

    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'GET') {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify({ content: { sha: 'sha-created' } }),
        { status: 201 },
      );
    }) as unknown as typeof fetch;

    const result = await flushSyncQueue(
      config,
      {
        getProfile: () => profile,
        setProfile: async () => {},
        getMonth: (m) => (m === '2026-12' ? monthData : undefined),
        setMonth: async () => {},
        getSha: (path) => shas[path],
        setSha: async (path, nextSha) => {
          shas[path] = nextSha;
        },
        getQueue: () => queue,
        removeFromQueue: async (id) => {
          queue = queue.filter((q) => q.id !== id);
        },
        setLastSyncedAt: async () => {},
      },
      mockFetch,
    );

    expect(result.syncedCount).toBe(2);
    expect(queue).toHaveLength(0);
    expect(shas['profile.json']).toBe('sha-created');
    expect(shas['data/2026-12.json']).toBe('sha-created');
  });
});

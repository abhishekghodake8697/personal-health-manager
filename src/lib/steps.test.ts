import { describe, expect, it } from 'vitest';
import type { AggregatedSample, HealthSample } from '@capgo/capacitor-health';
import {
  mapAggregatedSamplesToDailySteps,
  mergeSyncedStepsWithExisting,
  sumTodaySamplesWithoutDoubleCount,
} from '@/lib/steps';
import { StepEntry } from '@/types/tracker';

describe('Health Connect steps mapping & manual fallback preservation', () => {
  it('maps daily aggregated Health Connect buckets to local YYYY-MM-DD keys', () => {
    const dec26Start = new Date(2026, 11, 26, 0, 0, 0, 0).toISOString();
    const dec26End = new Date(2026, 11, 27, 0, 0, 0, 0).toISOString();
    const dec27Start = new Date(2026, 11, 27, 0, 0, 0, 0).toISOString();
    const dec27End = new Date(2026, 11, 27, 15, 30, 0, 0).toISOString();

    const samples: AggregatedSample[] = [
      {
        startDate: dec26Start,
        endDate: dec26End,
        value: 8420,
        values: { sum: 8420 },
        unit: 'count',
      },
      {
        startDate: dec27Start,
        endDate: dec27End,
        value: 6420.4,
        values: { sum: 6420.4 },
        unit: 'count',
      },
    ];

    expect(mapAggregatedSamplesToDailySteps(samples)).toEqual([
      { date: '2026-12-26', steps: 8420 },
      { date: '2026-12-27', steps: 6420 },
    ]);
  });

  it('does not overwrite manual fallback entries when Health Connect returns 0 steps', () => {
    const manual: StepEntry = {
      id: 'steps:2026-12-27',
      date: '2026-12-27',
      steps: 5500,
      source: 'manual',
      updatedAt: '2026-12-27T14:00:00.000Z',
    };

    expect(
      mergeSyncedStepsWithExisting(
        manual,
        { date: '2026-12-27', steps: 0 },
        '2026-12-27T15:00:00.000Z',
      ),
    ).toBeNull();

    const updated = mergeSyncedStepsWithExisting(
      manual,
      { date: '2026-12-27', steps: 6420 },
      '2026-12-27T15:00:00.000Z',
    );
    expect(updated?.steps).toBe(6420);
    expect(updated?.source).toBe('health_connect');
  });

  it('sums raw step samples per source without double-counting multiple sources', () => {
    const samples: HealthSample[] = [
      {
        dataType: 'steps',
        value: 3000,
        unit: 'count',
        startDate: '2026-12-27T08:00:00Z',
        endDate: '2026-12-27T09:00:00Z',
        sourceId: 'com.google.android.apps.fitness',
      },
      {
        dataType: 'steps',
        value: 3420,
        unit: 'count',
        startDate: '2026-12-27T09:00:00Z',
        endDate: '2026-12-27T12:00:00Z',
        sourceId: 'com.google.android.apps.fitness',
      },
      {
        dataType: 'steps',
        value: 5200,
        unit: 'count',
        startDate: '2026-12-27T08:00:00Z',
        endDate: '2026-12-27T12:00:00Z',
        sourceId: 'com.sec.android.app.shealth',
      },
    ];

    expect(sumTodaySamplesWithoutDoubleCount(samples)).toBe(6420);
  });
});

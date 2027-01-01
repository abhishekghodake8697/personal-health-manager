import { describe, expect, it } from 'vitest';
import { Weekday } from '@capacitor/local-notifications';
import {
  buildSundayScheduleSchema,
  buildWeeklyNotificationContent,
  WEEKLY_NOTIFICATION_ID,
} from '@/lib/notifications';
import { WeeklyOverviewSummary } from '@/types/tracker';

describe('Sunday weekly overview notifications', () => {
  it('builds summary notification content from weekly metrics', () => {
    const overview: WeeklyOverviewSummary = {
      mode: 'calendar_week',
      startDate: '2026-12-28',
      endDate: '2027-01-03',
      rangeLabel: 'Dec 28 – Jan 3',
      startWeightKg: 84.5,
      latestWeightKg: 83.8,
      weightChangeKg: -0.7,
      trendWeightKg: 84.1,
      weighInsCount: 4,
      distanceToGoalKg: 8.8,
      projectedGoalDate: 'Mar 24, 2027',
      estimatedWeeksToGoal: 12,
      maintenanceKcal: 2600,
      averageIntakeKcal: 1750,
      averageDeficitKcal: 850,
      totalDeficitKcal: 5100,
      weeklyTargetDeficitKcal: 5775,
      estimatedFatChangeKg: -0.66,
      calorieLoggedDaysCount: 6,
      totalSteps: 64200,
      averageSteps: 9171,
      stepGoal: 10000,
      stepLoggedDaysCount: 7,
      daysStepGoalMet: 3,
      days10kMet: 3,
      elapsedDaysCount: 7,
      atGoalWeight: false,
      days: [],
    };

    const content = buildWeeklyNotificationContent(overview);
    expect(content.title).toBe('Weekly Progress Overview');
    expect(content.body).toContain('Deficit: 5,100 kcal');
    expect(content.body).toContain('Avg steps: 9,171');
    expect(content.body).toContain('Weight: -0.7 kg');
  });

  it('schedules recurring notification on Sunday (Weekday.Sunday = 1) with deep-link extra', () => {
    const schema = buildSundayScheduleSchema({
      enabled: true,
      hour: 20,
      minute: 30,
    });

    expect(schema.id).toBe(WEEKLY_NOTIFICATION_ID);
    expect(schema.schedule.on.weekday).toBe(Weekday.Sunday);
    expect(schema.schedule.on.hour).toBe(20);
    expect(schema.schedule.on.minute).toBe(30);
    expect(schema.isExactNotification).toBe(false);
    expect(schema.extra.screen).toBe('weekly');
  });
});

import { describe, expect, it } from 'vitest';
import {
  calculateAdaptiveMaintenance,
  calculateBmr,
  calculateDailyTarget,
  calculateInitialMaintenance,
  calculateProgressSummary,
  calculateRequiredDailyDeficit,
  calculateStepsHistorySummary,
  calculateTodaySummary,
  calculateTrendWeightForDate,
  calculateWeeklyDeficitSummary,
  calculateWeeklyOverviewSummary,
  getActiveWeightsByDate,
} from '@/lib/calculations';
import { addDays } from '@/lib/date';
import { CalorieEntry, StepEntry, UserProfile, WeightEntry } from '@/types/tracker';

const baseProfile: UserProfile = {
  heightCm: 175,
  age: 30,
  sex: 'male',
  activityLevel: 'light',
  startingWeightKg: 86.0,
  currentWeightKg: 84.0,
  goalWeightKg: 75.0,
  weeklyLossKg: 0.75,
  stepGoal: 10000,
  updatedAt: '2026-12-01T08:00:00.000Z',
};

function makeWeightEntry(date: string, weightKg: number, deleted = false): WeightEntry {
  return {
    id: `weight:${date}`,
    date,
    weightKg,
    updatedAt: `${date}T08:00:00.000Z`,
    ...(deleted ? { deletedAt: `${date}T09:00:00.000Z` } : {}),
  };
}

function makeCalorieEntry(
  id: string,
  date: string,
  calories: number,
  deleted = false,
): CalorieEntry {
  return {
    id,
    date,
    foodName: 'Meal',
    calories,
    createdAt: `${date}T12:00:00.000Z`,
    updatedAt: `${date}T12:00:00.000Z`,
    ...(deleted ? { deletedAt: `${date}T13:00:00.000Z` } : {}),
  };
}

function makeStepEntry(date: string, steps: number): StepEntry {
  return {
    id: `steps:${date}`,
    date,
    steps,
    source: 'health_connect',
    updatedAt: `${date}T20:00:00.000Z`,
  };
}

describe('BMR & initial maintenance', () => {
  it('computes Mifflin-St Jeor BMR for males and females', () => {
    // Male: 10*84 + 6.25*175 - 5*30 + 5 = 840 + 1093.75 - 150 + 5 = 1788.75
    expect(
      calculateBmr({ weightKg: 84, heightCm: 175, age: 30, sex: 'male' }),
    ).toBeCloseTo(1788.75, 2);

    // Female: 10*65 + 6.25*165 - 5*28 - 161 = 650 + 1031.25 - 140 - 161 = 1380.25
    expect(
      calculateBmr({ weightKg: 65, heightCm: 165, age: 28, sex: 'female' }),
    ).toBeCloseTo(1380.25, 2);
  });

  it('multiplies BMR by activity factor for initial maintenance', () => {
    expect(calculateInitialMaintenance(baseProfile)).toBe(Math.round(1788.75 * 1.375));
    expect(
      calculateInitialMaintenance({
        ...baseProfile,
        activityLevel: 'moderate',
      }),
    ).toBe(Math.round(1788.75 * 1.55));
  });
});

describe('Trend weight (7-day moving average)', () => {
  it('averages daily weights across the trailing 7-day window and skips deleted or missing days', () => {
    const weights: WeightEntry[] = [
      makeWeightEntry('2026-12-01', 85.0),
      makeWeightEntry('2026-12-02', 84.8),
      makeWeightEntry('2026-12-03', 84.6),
      // 2026-12-04 missing
      makeWeightEntry('2026-12-05', 84.4),
      makeWeightEntry('2026-12-06', 84.2),
      makeWeightEntry('2026-12-07', 84.0),
      // deleted entry should be ignored
      makeWeightEntry('2026-12-04', 99.0, true),
    ];

    const map = getActiveWeightsByDate(weights);
    const trend = calculateTrendWeightForDate(map, '2026-12-07');
    const expected = (85.0 + 84.8 + 84.6 + 84.4 + 84.2 + 84.0) / 6;

    expect(trend.sampleCount).toBe(6);
    expect(trend.rawWeightKg).toBe(84.0);
    expect(trend.trendWeightKg).toBeCloseTo(expected, 3);
  });

  it('returns null when no weights exist in the 7-day window', () => {
    const map = getActiveWeightsByDate([makeWeightEntry('2026-11-01', 86.0)]);
    const trend = calculateTrendWeightForDate(map, '2026-12-07');
    expect(trend.trendWeightKg).toBeNull();
    expect(trend.sampleCount).toBe(0);
  });
});

describe('Adaptive maintenance (14-28 day window)', () => {
  it('uses initial maintenance before 14 days of data exist', () => {
    const weights: WeightEntry[] = [];
    const calories: CalorieEntry[] = [];
    for (let i = 0; i < 10; i += 1) {
      const date = addDays('2026-12-01', i);
      weights.push(makeWeightEntry(date, 84.0));
      calories.push(makeCalorieEntry(`c-${i}`, date, 1900));
    }

    const res = calculateAdaptiveMaintenance({
      profile: baseProfile,
      weightEntries: weights,
      calorieEntries: calories,
      endDate: '2026-12-10',
    });

    expect(res.source).toBe('initial');
    expect(res.maintenanceKcal).toBe(calculateInitialMaintenance(baseProfile));
  });

  it('computes adaptive maintenance accurately over 28 days and excludes unlogged days', () => {
    // True TDEE = 2600 kcal, user eats 1900 kcal/day on logged days (700 kcal/day deficit).
    // Daily fat/weight loss = 700 / 7700 = 0.090909... kg/day.
    // Build 35 days (so day 7 and day 35 both have full 7-day trailing averages 28 days apart).
    const weights: WeightEntry[] = [];
    const calories: CalorieEntry[] = [];
    const start = '2026-11-01';
    const dailyLoss = 700 / 7700;

    for (let i = 0; i < 35; i += 1) {
      const date = addDays(start, i);
      weights.push(makeWeightEntry(date, 86.0 - i * dailyLoss));
      // Leave 3 unlogged days inside the 28-day window; they must be excluded from intake average!
      if (i !== 12 && i !== 19 && i !== 25) {
        calories.push(makeCalorieEntry(`cal-${i}`, date, 1900));
      }
    }

    const endDate = addDays(start, 34); // 2026-12-05
    const res = calculateAdaptiveMaintenance({
      profile: baseProfile,
      weightEntries: weights,
      calorieEntries: calories,
      endDate,
    });

    expect(res.source).toBe('adaptive');
    expect(res.dataTooSparse).toBe(false);
    expect(res.averageIntakeKcal).toBe(1900);
    // 1900 - (-2.5454 * 7700 / 28) = 1900 + 700 = 2600
    expect(res.maintenanceKcal).toBeCloseTo(2600, -1);
  });

  it('keeps the previous maintenance estimate when data is too sparse', () => {
    // Span > 14 days, but only 3 weight logs and 4 calorie logs -> too sparse!
    const weights: WeightEntry[] = [
      makeWeightEntry('2026-12-01', 85.0),
      makeWeightEntry('2026-12-10', 84.5),
      makeWeightEntry('2026-12-20', 84.0),
    ];
    const calories: CalorieEntry[] = [
      makeCalorieEntry('c1', '2026-12-01', 1800),
      makeCalorieEntry('c2', '2026-12-05', 1850),
      makeCalorieEntry('c3', '2026-12-12', 1900),
      makeCalorieEntry('c4', '2026-12-20', 1750),
    ];

    const res = calculateAdaptiveMaintenance({
      profile: {
        ...baseProfile,
        lastEstimatedMaintenanceKcal: 2540,
      },
      weightEntries: weights,
      calorieEntries: calories,
      endDate: '2026-12-20',
    });

    expect(res.dataTooSparse).toBe(true);
    expect(res.source).toBe('previous_estimate');
    expect(res.maintenanceKcal).toBe(2540);
  });
});

describe('Required deficit, safety floor, 1% warning, and goal-weight switch', () => {
  it('computes required daily deficit as weekly loss * 7700 / 7', () => {
    expect(calculateRequiredDailyDeficit(0.75)).toBe(825);
    expect(calculateRequiredDailyDeficit(0.5)).toBe(550);
    expect(calculateRequiredDailyDeficit(1.0)).toBe(1100);
  });

  it('clamps target to 1500 kcal (male) and 1200 kcal (female) and reports achievable rate', () => {
    // Male with 2100 maintenance wanting 1.0 kg/week (1100 deficit -> 1000 raw target -> clamped to 1500)
    const maleTarget = calculateDailyTarget({
      maintenanceKcal: 2100,
      sex: 'male',
      currentWeightKg: 75,
      goalWeightKg: 70,
      weeklyLossKg: 1.0,
    });
    expect(maleTarget.targetKcal).toBe(1500);
    expect(maleTarget.isFloorClamped).toBe(true);
    expect(maleTarget.effectiveDeficitKcal).toBe(600);
    expect(maleTarget.achievableWeeklyLossKg).toBeCloseTo((600 * 7) / 7700, 2);

    // Female with 1800 maintenance wanting 0.75 kg/week (825 deficit -> 975 raw target -> clamped to 1200)
    const femaleTarget = calculateDailyTarget({
      maintenanceKcal: 1800,
      sex: 'female',
      currentWeightKg: 60,
      goalWeightKg: 55,
      weeklyLossKg: 0.75,
    });
    expect(femaleTarget.targetKcal).toBe(1200);
    expect(femaleTarget.isFloorClamped).toBe(true);
    expect(femaleTarget.effectiveDeficitKcal).toBe(600);
    expect(femaleTarget.achievableWeeklyLossKg).toBeCloseTo(0.55, 2);
  });

  it('warns when weekly loss rate exceeds 1% of body weight per week', () => {
    // At 84.0 kg, 1% limit is 0.84 kg/week
    const safeRate = calculateDailyTarget({
      maintenanceKcal: 2600,
      sex: 'male',
      currentWeightKg: 84,
      goalWeightKg: 75,
      weeklyLossKg: 0.75,
    });
    expect(safeRate.exceedsOnePercentPerWeek).toBe(false);
    expect(safeRate.onePercentLimitKg).toBe(0.84);

    const fastRate = calculateDailyTarget({
      maintenanceKcal: 2800,
      sex: 'male',
      currentWeightKg: 84,
      goalWeightKg: 75,
      weeklyLossKg: 1.0,
    });
    expect(fastRate.exceedsOnePercentPerWeek).toBe(true);
  });

  it('switches target to maintenance at goal weight', () => {
    const atGoal = calculateDailyTarget({
      maintenanceKcal: 2450,
      sex: 'male',
      currentWeightKg: 75.0,
      trendWeightKg: 74.9,
      goalWeightKg: 75.0,
      weeklyLossKg: 0.75,
    });
    expect(atGoal.atGoalWeight).toBe(true);
    expect(atGoal.requiredDeficitKcal).toBe(0);
    expect(atGoal.targetKcal).toBe(2450);
    expect(atGoal.exceedsOnePercentPerWeek).toBe(false);
  });
});

describe('Today & Progress summaries (and no double-counted step calories)', () => {
  it('computes Today summary and never adds step calories onto target/maintenance', () => {
    const todayDate = '2026-12-27';
    const calories = [
      makeCalorieEntry('e1', todayDate, 720),
      makeCalorieEntry('e2', todayDate, 520),
    ];
    const weights = [makeWeightEntry(todayDate, 84.0)];

    const lowSteps = calculateTodaySummary({
      profile: baseProfile,
      calorieEntries: calories,
      weightEntries: weights,
      stepEntries: [makeStepEntry(todayDate, 1500)],
      todayDate,
    });

    const highSteps = calculateTodaySummary({
      profile: baseProfile,
      calorieEntries: calories,
      weightEntries: weights,
      stepEntries: [makeStepEntry(todayDate, 18000)],
      todayDate,
    });

    expect(lowSteps.maintenanceKcal).toBe(highSteps.maintenanceKcal);
    expect(lowSteps.targetKcal).toBe(highSteps.targetKcal);
    expect(highSteps.eatenKcal).toBe(1240);
    expect(highSteps.caloriesLeftKcal).toBe(highSteps.targetKcal - 1240);
    expect(highSteps.actualDeficitKcal).toBe(highSteps.maintenanceKcal - 1240);
    expect(highSteps.isActualDeficitProvisional).toBe(true);
    expect(highSteps.stepsToday).toBe(18000);
  });

  it('computes Progress summary with distance to goal, projected date, and averages', () => {
    const todayDate = '2026-12-27';
    const weights: WeightEntry[] = [];
    const calories: CalorieEntry[] = [];
    const steps: StepEntry[] = [];

    for (let i = 14; i >= 0; i -= 1) {
      const date = addDays(todayDate, -i);
      weights.push(makeWeightEntry(date, 84.0 + i * 0.05));
      if (i > 0) {
        calories.push(makeCalorieEntry(`c-${i}`, date, 1790));
      }
      steps.push(makeStepEntry(date, 6420));
    }

    const progress = calculateProgressSummary({
      profile: baseProfile,
      calorieEntries: calories,
      weightEntries: weights,
      stepEntries: steps,
      todayDate,
    });

    expect(progress.averageIntakeKcal).toBe(1790);
    expect(progress.averageSteps).toBe(6420);
    expect(progress.distanceToGoalKg).toBeGreaterThan(8.5);
    expect(progress.estimatedWeeksToGoal).toBeGreaterThan(0);
    expect(progress.projectedGoalDate).not.toBeNull();
    expect(progress.series.length).toBe(28);
  });
});

describe('Weekly & daily deficit breakdown', () => {
  it('computes day-wise deficits, total weekly deficit, and weekly goal pace target', () => {
    const todayDate = '2026-12-29'; // Tuesday
    // Maintenance for baseProfile: Math.round(1788.75 * 1.375) = 2460
    const calories: CalorieEntry[] = [
      makeCalorieEntry('d1', '2026-12-24', 1660), // +800
      makeCalorieEntry('d2', '2026-12-25', 1860), // +600
      // 2026-12-26 unlogged (excluded from total)
      makeCalorieEntry('d3', '2026-12-27', 2660), // -200 surplus
      makeCalorieEntry('d4', '2026-12-28', 1635), // +825
      makeCalorieEntry('d5', '2026-12-29', 1460), // +1000 provisional today
    ];

    const summary = calculateWeeklyDeficitSummary({
      profile: baseProfile,
      calorieEntries: calories,
      weightEntries: [makeWeightEntry(todayDate, 84.0)],
      todayDate,
      mode: 'rolling7',
    });

    expect(summary.days).toHaveLength(7);
    expect(summary.loggedDaysCount).toBe(5);
    expect(summary.weeklyGoalPaceDeficitKcal).toBe(5775); // 0.75 * 7700
    expect(summary.totalDeficitKcal).toBe(800 + 600 - 200 + 825 + 1000);
    expect(summary.days.find((d) => d.date === '2026-12-26')?.deficitKcal).toBeNull();
    expect(summary.days.find((d) => d.date === '2026-12-29')?.isProvisional).toBe(true);
  });

  it('supports Mon-Sun calendar week mode with future days marked upcoming', () => {
    const todayDate = '2026-12-29'; // Tuesday
    const calories: CalorieEntry[] = [
      makeCalorieEntry('m1', '2026-12-28', 1635),
      makeCalorieEntry('t1', '2026-12-29', 1635),
    ];

    const cal = calculateWeeklyDeficitSummary({
      profile: baseProfile,
      calorieEntries: calories,
      weightEntries: [makeWeightEntry(todayDate, 84.0)],
      todayDate,
      mode: 'calendar_week',
    });

    expect(cal.startDate).toBe('2026-12-28');
    expect(cal.endDate).toBe('2027-01-03');
    expect(cal.elapsedDaysCount).toBe(2);
    expect(cal.expectedDeficitThroughTodayKcal).toBe(2 * 825);
    expect(cal.weeklyGoalPaceDeficitKcal).toBe(5775);
    expect(cal.days[6].isFuture).toBe(true);
    expect(cal.days[6].deficitKcal).toBeNull();
  });
});

describe('Past daily steps & weekly average', () => {
  it('computes daily step history across year boundary and weekly average across active days', () => {
    const todayDate = '2027-01-01';
    const steps: StepEntry[] = [
      makeStepEntry('2026-12-26', 8000),
      makeStepEntry('2026-12-28', 10500),
      makeStepEntry('2026-12-29', 12000),
      makeStepEntry('2026-12-30', 7500),
      makeStepEntry('2027-01-01', 10000),
    ];

    const res = calculateStepsHistorySummary({
      stepGoal: 10000,
      stepEntries: steps,
      todayDate,
      mode: 'rolling7',
    });

    expect(res.startDate).toBe('2026-12-26');
    expect(res.endDate).toBe('2027-01-01');
    expect(res.loggedDaysCount).toBe(5);
    expect(res.totalWeeklySteps).toBe(48000);
    expect(res.weeklyAverageSteps).toBe(9600);
    expect(res.days10kMetCount).toBe(3);
    expect(res.days.find((d) => d.date === '2026-12-29')?.milestone10kMet).toBe(true);
    expect(res.days.find((d) => d.date === '2026-12-31')?.steps).toBe(0);
  });

  it('supports Mon-Sun calendar week mode and browsing previous weeks', () => {
    const todayDate = '2027-01-01'; // Friday
    const steps: StepEntry[] = [
      makeStepEntry('2026-12-24', 11200), // previous week Thu
      makeStepEntry('2026-12-28', 9000), // current Mon
      makeStepEntry('2027-01-01', 10200), // current Fri
    ];

    const currentWeek = calculateStepsHistorySummary({
      stepGoal: 10000,
      stepEntries: steps,
      todayDate,
      mode: 'calendar_week',
      weekOffset: 0,
    });
    expect(currentWeek.startDate).toBe('2026-12-28');
    expect(currentWeek.endDate).toBe('2027-01-03');
    expect(currentWeek.elapsedDaysCount).toBe(5);
    expect(currentWeek.weeklyAverageSteps).toBe(9600);
    expect(currentWeek.days[6].isFuture).toBe(true);

    const prevWeek = calculateStepsHistorySummary({
      stepGoal: 10000,
      stepEntries: steps,
      todayDate,
      mode: 'calendar_week',
      weekOffset: -1,
    });
    expect(prevWeek.startDate).toBe('2026-12-21');
    expect(prevWeek.endDate).toBe('2026-12-27');
    expect(prevWeek.weeklyAverageSteps).toBe(11200);
    expect(prevWeek.days10kMetCount).toBe(1);
  });
});

describe('Weekly overview summary', () => {
  it('combines weight change, calorie deficit, and step stats for a calendar week', () => {
    const todayDate = '2027-01-03'; // Sunday
    const weights: WeightEntry[] = [
      makeWeightEntry('2026-12-28', 84.5),
      makeWeightEntry('2026-12-31', 84.1),
      makeWeightEntry('2027-01-03', 83.8),
    ];
    const calories: CalorieEntry[] = [
      makeCalorieEntry('c1', '2026-12-28', 1660),
      makeCalorieEntry('c2', '2026-12-29', 1660),
      makeCalorieEntry('c3', '2027-01-01', 1860),
      makeCalorieEntry('c4', '2027-01-03', 1660),
    ];
    const steps: StepEntry[] = [
      makeStepEntry('2026-12-28', 10200),
      makeStepEntry('2026-12-30', 8400),
      makeStepEntry('2027-01-03', 11400),
    ];

    const overview = calculateWeeklyOverviewSummary({
      profile: baseProfile,
      calorieEntries: calories,
      weightEntries: weights,
      stepEntries: steps,
      todayDate,
      mode: 'calendar_week',
    });

    expect(overview.startDate).toBe('2026-12-28');
    expect(overview.endDate).toBe('2027-01-03');
    expect(overview.startWeightKg).toBe(84.5);
    expect(overview.latestWeightKg).toBe(83.8);
    expect(overview.weightChangeKg).toBe(-0.7);
    expect(overview.weighInsCount).toBe(3);
    expect(overview.calorieLoggedDaysCount).toBe(4);
    expect(overview.totalSteps).toBe(30000);
    expect(overview.averageSteps).toBe(10000);
    expect(overview.days10kMet).toBe(2);
    expect(overview.days).toHaveLength(7);
  });
});

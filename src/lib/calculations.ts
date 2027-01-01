import {
  ActivityLevel,
  AdaptiveMaintenanceResult,
  CalorieEntry,
  DailyDeficitDay,
  DailyStepHistoryDay,
  DailyTargetResult,
  DeficitWeekMode,
  ProgressSummary,
  Sex,
  StepEntry,
  StepSource,
  StepsHistorySummary,
  TodaySummary,
  TrendPoint,
  UserProfile,
  WeightEntry,
  WeeklyDeficitSummary,
  WeeklyOverviewDay,
  WeeklyOverviewSummary,
} from '@/types/tracker';
import {
  addDays,
  diffDays,
  formatDisplayDate,
  formatShortDate,
  getDateRange,
  parseDateKey,
} from '@/lib/date';

export const KCAL_PER_KG = 7700;

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Sedentary',
  light: 'Light',
  moderate: 'Moderate',
  active: 'Active',
  very_active: 'Very active',
};

export const SAFETY_FLOORS: Record<Sex, number> = {
  male: 1500,
  female: 1200,
};

export const MIN_ADAPTIVE_SPAN_DAYS = 14;
export const MAX_ADAPTIVE_WINDOW_DAYS = 28;
export const MIN_ADAPTIVE_LOGGED_INTAKE_DAYS = 10;
export const MIN_ADAPTIVE_WEIGHT_DAYS = 4;

/**
 * Calculates Mifflin-St Jeor Basal Metabolic Rate (BMR) in kcal/day.
 */
export function calculateBmr(params: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
}): number {
  const { weightKg, heightCm, age, sex } = params;
  const sexOffset = sex === 'male' ? 5 : -161;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset;
}

/**
 * Initial maintenance estimate before sufficient adaptive data exists.
 */
export function calculateInitialMaintenance(profile: {
  currentWeightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  activityLevel: ActivityLevel;
}): number {
  const bmr = calculateBmr({
    weightKg: profile.currentWeightKg,
    heightCm: profile.heightCm,
    age: profile.age,
    sex: profile.sex,
  });
  const factor = ACTIVITY_FACTORS[profile.activityLevel];
  return Math.round(bmr * factor);
}

/**
 * Builds a map of active (non-deleted) daily weights by date (YYYY-MM-DD).
 */
export function getActiveWeightsByDate(
  weightEntries: WeightEntry[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of weightEntries) {
    if (!entry.deletedAt && Number.isFinite(entry.weightKg) && entry.weightKg > 0) {
      map.set(entry.date, entry.weightKg);
    }
  }
  return map;
}

/**
 * Builds a map of daily calorie totals by date (YYYY-MM-DD), excluding deleted entries.
 * Only dates with >= 1 active entry (and positive intake) are included.
 */
export function getActiveDailyIntakeByDate(
  calorieEntries: CalorieEntry[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of calorieEntries) {
    if (entry.deletedAt) continue;
    if (!Number.isFinite(entry.calories) || entry.calories < 0) continue;
    map.set(entry.date, (map.get(entry.date) ?? 0) + entry.calories);
  }
  return map;
}

/**
 * Builds a map of active daily step counts by date (YYYY-MM-DD).
 */
export function getActiveStepsByDate(stepEntries: StepEntry[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of stepEntries) {
    if (!entry.deletedAt && Number.isFinite(entry.steps) && entry.steps >= 0) {
      map.set(entry.date, Math.round(entry.steps));
    }
  }
  return map;
}

/**
 * Calculates the 7-day moving average weight ending on `targetDate` (inclusive).
 * Also returns the mean calendar date (`midpointDate`) of the contributing samples
 * so adaptive maintenance avoids trailing-average lag bias on shorter windows.
 */
export function calculateTrendWeightForDate(
  weightsByDate: Map<string, number>,
  targetDate: string,
): TrendPoint {
  const windowStart = addDays(targetDate, -6);
  const dates = getDateRange(windowStart, targetDate);

  let sum = 0;
  let offsetSum = 0;
  let count = 0;

  for (let i = 0; i < dates.length; i += 1) {
    const w = weightsByDate.get(dates[i]);
    if (w !== undefined) {
      sum += w;
      offsetSum += i;
      count += 1;
    }
  }

  const rawWeightKg = weightsByDate.get(targetDate) ?? null;

  if (count === 0) {
    return {
      date: targetDate,
      rawWeightKg,
      trendWeightKg: null,
      midpointDate: null,
      sampleCount: 0,
    };
  }

  const meanOffset = Math.round(offsetSum / count);
  return {
    date: targetDate,
    rawWeightKg,
    trendWeightKg: Number((sum / count).toFixed(3)),
    midpointDate: addDays(windowStart, meanOffset),
    sampleCount: count,
  };
}

/**
 * Calculates adaptive maintenance over the last 14–28 completed days ending on `endDate`.
 * Formula: average intake - (trend weight change in kg * 7700 / days).
 * - Excludes unlogged days from the intake average.
 * - Falls back to `previousEstimateKcal` (if available) when data after 14 days is too sparse.
 * - Falls back to initial Mifflin-St Jeor maintenance before 14 days of data exist.
 */
export function calculateAdaptiveMaintenance(params: {
  profile: Pick<
    UserProfile,
    | 'currentWeightKg'
    | 'heightCm'
    | 'age'
    | 'sex'
    | 'activityLevel'
    | 'lastEstimatedMaintenanceKcal'
  >;
  weightEntries: WeightEntry[];
  calorieEntries: CalorieEntry[];
  endDate: string; // Typically yesterday (last completed day)
}): AdaptiveMaintenanceResult {
  const { profile, weightEntries, calorieEntries, endDate } = params;
  const initialMaintenance = calculateInitialMaintenance(profile);
  const previousEstimate = profile.lastEstimatedMaintenanceKcal;

  const weightsByDate = getActiveWeightsByDate(weightEntries);
  const intakeByDate = getActiveDailyIntakeByDate(calorieEntries);

  const allLoggedDates = [
    ...weightsByDate.keys(),
    ...intakeByDate.keys(),
  ]
    .filter((d) => d <= endDate)
    .sort();

  if (allLoggedDates.length === 0) {
    return {
      maintenanceKcal: initialMaintenance,
      source: 'initial',
      windowDays: 0,
      loggedIntakeDays: 0,
      weightSamplesInWindow: 0,
      averageIntakeKcal: null,
      trendWeightChangeKg: null,
      dataTooSparse: false,
    };
  }

  const firstLoggedDate = allLoggedDates[0];
  const totalSpanDays = diffDays(firstLoggedDate, endDate) + 1;

  if (totalSpanDays < MIN_ADAPTIVE_SPAN_DAYS) {
    return {
      maintenanceKcal: initialMaintenance,
      source: 'initial',
      windowDays: totalSpanDays,
      loggedIntakeDays: 0,
      weightSamplesInWindow: 0,
      averageIntakeKcal: null,
      trendWeightChangeKg: null,
      dataTooSparse: false,
    };
  }

  // Determine lookback start (14-28 days ending on endDate)
  const earliestPossibleStart = addDays(endDate, -(MAX_ADAPTIVE_WINDOW_DAYS - 1));
  const lookbackStart =
    firstLoggedDate > earliestPossibleStart ? firstLoggedDate : earliestPossibleStart;

  const windowDates = getDateRange(lookbackStart, endDate);
  const windowDays = windowDates.length;

  // Pick start/end anchor dates that have weight data near the window edges
  const windowWeightDates = windowDates.filter((d) => weightsByDate.has(d));
  const loggedIntakeEntriesInWindow = windowDates
    .map((d) => ({ date: d, intake: intakeByDate.get(d) }))
    .filter(
      (item): item is { date: string; intake: number } =>
        item.intake !== undefined && item.intake > 0,
    );

  // Need enough logged days and weight samples so water fluctuations don't corrupt TDEE
  const requiredIntakeDays = Math.min(
    MIN_ADAPTIVE_LOGGED_INTAKE_DAYS,
    Math.ceil(windowDays * 0.6),
  );
  const hasEnoughIntake =
    loggedIntakeEntriesInWindow.length >= Math.max(7, requiredIntakeDays);
  const hasEnoughWeights = windowWeightDates.length >= MIN_ADAPTIVE_WEIGHT_DAYS;

  if (!hasEnoughIntake || !hasEnoughWeights) {
    if (previousEstimate !== undefined && Number.isFinite(previousEstimate)) {
      return {
        maintenanceKcal: Math.round(previousEstimate),
        source: 'previous_estimate',
        windowDays,
        loggedIntakeDays: loggedIntakeEntriesInWindow.length,
        weightSamplesInWindow: windowWeightDates.length,
        averageIntakeKcal: null,
        trendWeightChangeKg: null,
        dataTooSparse: true,
      };
    }

    return {
      maintenanceKcal: initialMaintenance,
      source: 'initial',
      windowDays,
      loggedIntakeDays: loggedIntakeEntriesInWindow.length,
      weightSamplesInWindow: windowWeightDates.length,
      averageIntakeKcal: null,
      trendWeightChangeKg: null,
      dataTooSparse: true,
    };
  }

  // If history extends at least 7 days before lookbackStart, anchor start at lookbackStart - 1
  // so both startTrend and endTrend represent full 7-day windows separated by `windowDays` (up to 28).
  const candidateStartAnchor =
    firstLoggedDate <= addDays(lookbackStart, -1)
      ? addDays(lookbackStart, -1)
      : windowWeightDates[0];
  const candidateEndAnchor = endDate;

  const startTrend = calculateTrendWeightForDate(weightsByDate, candidateStartAnchor);
  const endTrend = calculateTrendWeightForDate(weightsByDate, candidateEndAnchor);

  if (
    startTrend.trendWeightKg === null ||
    endTrend.trendWeightKg === null ||
    startTrend.midpointDate === null ||
    endTrend.midpointDate === null
  ) {
    return {
      maintenanceKcal:
        previousEstimate !== undefined ? Math.round(previousEstimate) : initialMaintenance,
      source: previousEstimate !== undefined ? 'previous_estimate' : 'initial',
      windowDays,
      loggedIntakeDays: loggedIntakeEntriesInWindow.length,
      weightSamplesInWindow: windowWeightDates.length,
      averageIntakeKcal: null,
      trendWeightChangeKg: null,
      dataTooSparse: true,
    };
  }

  const effectiveDays = diffDays(startTrend.midpointDate, endTrend.midpointDate);

  // Require at least 7 days between trend midpoints so short noise doesn't explode 7700/days
  if (effectiveDays < 7) {
    return {
      maintenanceKcal:
        previousEstimate !== undefined ? Math.round(previousEstimate) : initialMaintenance,
      source: previousEstimate !== undefined ? 'previous_estimate' : 'initial',
      windowDays,
      loggedIntakeDays: loggedIntakeEntriesInWindow.length,
      weightSamplesInWindow: windowWeightDates.length,
      averageIntakeKcal: null,
      trendWeightChangeKg: null,
      dataTooSparse: true,
    };
  }

  // Average intake over logged days in the window (excluding unlogged days)
  const intakeSum = loggedIntakeEntriesInWindow.reduce(
    (sum, item) => sum + item.intake,
    0,
  );
  const averageIntakeKcal = intakeSum / loggedIntakeEntriesInWindow.length;

  const trendWeightChangeKg = endTrend.trendWeightKg - startTrend.trendWeightKg;
  const adaptiveRaw =
    averageIntakeKcal - (trendWeightChangeKg * KCAL_PER_KG) / effectiveDays;

  // Guard against corrupted or impossible values (e.g., typo 50000 kcal)
  if (!Number.isFinite(adaptiveRaw) || adaptiveRaw < 800 || adaptiveRaw > 7000) {
    return {
      maintenanceKcal:
        previousEstimate !== undefined ? Math.round(previousEstimate) : initialMaintenance,
      source: previousEstimate !== undefined ? 'previous_estimate' : 'initial',
      windowDays,
      loggedIntakeDays: loggedIntakeEntriesInWindow.length,
      weightSamplesInWindow: windowWeightDates.length,
      averageIntakeKcal: Math.round(averageIntakeKcal),
      trendWeightChangeKg: Number(trendWeightChangeKg.toFixed(2)),
      dataTooSparse: true,
    };
  }

  return {
    maintenanceKcal: Math.round(adaptiveRaw),
    source: 'adaptive',
    windowDays: effectiveDays,
    loggedIntakeDays: loggedIntakeEntriesInWindow.length,
    weightSamplesInWindow: windowWeightDates.length,
    averageIntakeKcal: Math.round(averageIntakeKcal),
    trendWeightChangeKg: Number(trendWeightChangeKg.toFixed(2)),
    dataTooSparse: false,
  };
}

/**
 * Required daily deficit in kcal for a given weekly loss rate (kg/week).
 */
export function calculateRequiredDailyDeficit(weeklyLossKg: number): number {
  if (!Number.isFinite(weeklyLossKg) || weeklyLossKg <= 0) return 0;
  return Math.round((weeklyLossKg * KCAL_PER_KG) / 7);
}

/**
 * Computes today's calorie target, safety floor clamping, achievable loss rate,
 * 1% weekly rate warning, and goal-weight maintenance switch.
 */
export function calculateDailyTarget(params: {
  maintenanceKcal: number;
  maintenanceSource?: AdaptiveMaintenanceResult['source'];
  sex: Sex;
  currentWeightKg: number;
  trendWeightKg?: number | null;
  goalWeightKg: number;
  weeklyLossKg: number;
}): DailyTargetResult {
  const {
    maintenanceKcal,
    maintenanceSource = 'initial',
    sex,
    currentWeightKg,
    trendWeightKg,
    goalWeightKg,
    weeklyLossKg,
  } = params;

  const safetyFloorKcal = SAFETY_FLOORS[sex];
  const referenceWeight =
    trendWeightKg !== null && trendWeightKg !== undefined
      ? trendWeightKg
      : currentWeightKg;

  const atGoalWeight = referenceWeight <= goalWeightKg;
  const onePercentLimitKg = Number((0.01 * currentWeightKg).toFixed(2));
  const exceedsOnePercentPerWeek =
    !atGoalWeight && weeklyLossKg > onePercentLimitKg + 1e-6;

  if (atGoalWeight) {
    const targetKcal = Math.max(safetyFloorKcal, Math.round(maintenanceKcal));
    return {
      maintenanceKcal: Math.round(maintenanceKcal),
      maintenanceSource,
      requiredDeficitKcal: 0,
      effectiveDeficitKcal: 0,
      targetKcal,
      safetyFloorKcal,
      isFloorClamped: targetKcal > Math.round(maintenanceKcal),
      achievableWeeklyLossKg: 0,
      exceedsOnePercentPerWeek: false,
      onePercentLimitKg,
      atGoalWeight: true,
    };
  }

  const requiredDeficitKcal = calculateRequiredDailyDeficit(weeklyLossKg);
  const unclampedTarget = Math.round(maintenanceKcal) - requiredDeficitKcal;
  const isFloorClamped = unclampedTarget < safetyFloorKcal;
  const targetKcal = isFloorClamped ? safetyFloorKcal : unclampedTarget;
  const effectiveDeficitKcal = Math.max(0, Math.round(maintenanceKcal) - targetKcal);
  const achievableWeeklyLossKg = Number(
    ((effectiveDeficitKcal * 7) / KCAL_PER_KG).toFixed(2),
  );

  return {
    maintenanceKcal: Math.round(maintenanceKcal),
    maintenanceSource,
    requiredDeficitKcal,
    effectiveDeficitKcal,
    targetKcal,
    safetyFloorKcal,
    isFloorClamped,
    achievableWeeklyLossKg,
    exceedsOnePercentPerWeek,
    onePercentLimitKg,
    atGoalWeight: false,
  };
}

/**
 * Resolves the latest logged weight on or before `asOfDate`, falling back to profile weight.
 */
export function getLatestWeightOnOrBefore(
  weightsByDate: Map<string, number>,
  asOfDate: string,
  fallbackWeightKg: number,
): number {
  const sortedDates = [...weightsByDate.keys()]
    .filter((d) => d <= asOfDate)
    .sort();
  if (sortedDates.length === 0) return fallbackWeightKg;
  return weightsByDate.get(sortedDates[sortedDates.length - 1]) ?? fallbackWeightKg;
}

/**
 * Resolves the latest available 7-day trend weight on or before `asOfDate`.
 */
export function getLatestTrendWeightOnOrBefore(
  weightsByDate: Map<string, number>,
  asOfDate: string,
): TrendPoint | null {
  const exact = calculateTrendWeightForDate(weightsByDate, asOfDate);
  if (exact.trendWeightKg !== null) return exact;

  const sortedDates = [...weightsByDate.keys()]
    .filter((d) => d <= asOfDate)
    .sort();
  if (sortedDates.length === 0) return null;
  const latestLogged = sortedDates[sortedDates.length - 1];
  return calculateTrendWeightForDate(weightsByDate, latestLogged);
}

/**
 * Computes full summary for the Today screen.
 * Does NOT add step calories to target/maintenance (adaptive maintenance already reflects activity).
 */
export function calculateTodaySummary(params: {
  profile: UserProfile;
  calorieEntries: CalorieEntry[];
  weightEntries: WeightEntry[];
  stepEntries: StepEntry[];
  todayDate: string;
}): TodaySummary {
  const { profile, calorieEntries, weightEntries, stepEntries, todayDate } = params;
  const weightsByDate = getActiveWeightsByDate(weightEntries);
  const intakeByDate = getActiveDailyIntakeByDate(calorieEntries);
  const stepsByDate = getActiveStepsByDate(stepEntries);

  const yesterdayDate = addDays(todayDate, -1);
  const latestWeightKg = getLatestWeightOnOrBefore(
    weightsByDate,
    todayDate,
    profile.currentWeightKg,
  );
  const latestTrend = getLatestTrendWeightOnOrBefore(weightsByDate, todayDate);

  const adaptive = calculateAdaptiveMaintenance({
    profile: {
      ...profile,
      currentWeightKg: latestWeightKg,
    },
    weightEntries,
    calorieEntries,
    endDate: yesterdayDate,
  });

  const target = calculateDailyTarget({
    maintenanceKcal: adaptive.maintenanceKcal,
    maintenanceSource: adaptive.source,
    sex: profile.sex,
    currentWeightKg: latestWeightKg,
    trendWeightKg: latestTrend?.trendWeightKg ?? null,
    goalWeightKg: profile.goalWeightKg,
    weeklyLossKg: profile.weeklyLossKg,
  });

  const eatenKcal = Math.round(intakeByDate.get(todayDate) ?? 0);
  const caloriesLeftKcal = target.targetKcal - eatenKcal;
  const actualDeficitKcal = target.maintenanceKcal - eatenKcal;
  const stepsToday = stepsByDate.get(todayDate) ?? 0;

  return {
    date: todayDate,
    eatenKcal,
    caloriesLeftKcal,
    targetKcal: target.targetKcal,
    maintenanceKcal: target.maintenanceKcal,
    maintenanceSource: target.maintenanceSource,
    requiredDeficitKcal: target.requiredDeficitKcal,
    effectiveDeficitKcal: target.effectiveDeficitKcal,
    actualDeficitKcal,
    isActualDeficitProvisional: true,
    currentWeightKg: latestWeightKg,
    trendWeightKg: latestTrend?.trendWeightKg ?? null,
    stepsToday,
    stepGoal: profile.stepGoal,
    isFloorClamped: target.isFloorClamped,
    achievableWeeklyLossKg: target.achievableWeeklyLossKg,
    exceedsOnePercentPerWeek: target.exceedsOnePercentPerWeek,
    onePercentLimitKg: target.onePercentLimitKg,
    atGoalWeight: target.atGoalWeight,
  };
}

/**
 * Computes Progress screen metrics, 7-day trend series, averages, steps, distance, and projected goal date.
 */
export function calculateProgressSummary(params: {
  profile: UserProfile;
  calorieEntries: CalorieEntry[];
  weightEntries: WeightEntry[];
  stepEntries: StepEntry[];
  todayDate: string;
  chartDays?: number;
}): ProgressSummary {
  const {
    profile,
    calorieEntries,
    weightEntries,
    stepEntries,
    todayDate,
    chartDays = 28,
  } = params;

  const weightsByDate = getActiveWeightsByDate(weightEntries);
  const intakeByDate = getActiveDailyIntakeByDate(calorieEntries);
  const stepsByDate = getActiveStepsByDate(stepEntries);

  const yesterdayDate = addDays(todayDate, -1);
  const latestWeightKg = getLatestWeightOnOrBefore(
    weightsByDate,
    todayDate,
    profile.currentWeightKg,
  );
  const latestTrend = getLatestTrendWeightOnOrBefore(weightsByDate, todayDate);

  const adaptive = calculateAdaptiveMaintenance({
    profile: {
      ...profile,
      currentWeightKg: latestWeightKg,
    },
    weightEntries,
    calorieEntries,
    endDate: yesterdayDate,
  });

  const target = calculateDailyTarget({
    maintenanceKcal: adaptive.maintenanceKcal,
    maintenanceSource: adaptive.source,
    sex: profile.sex,
    currentWeightKg: latestWeightKg,
    trendWeightKg: latestTrend?.trendWeightKg ?? null,
    goalWeightKg: profile.goalWeightKg,
    weeklyLossKg: profile.weeklyLossKg,
  });

  // Build chart series covering up to `chartDays` days ending on `todayDate`
  const chartStart = addDays(todayDate, -(chartDays - 1));
  const seriesDates = getDateRange(chartStart, todayDate);
  const series = seriesDates.map((date) => {
    const trendPoint = calculateTrendWeightForDate(weightsByDate, date);
    const intake = intakeByDate.get(date);
    const steps = stepsByDate.get(date);
    return {
      date,
      label: formatShortDate(date),
      rawWeightKg: trendPoint.rawWeightKg,
      trendWeightKg:
        trendPoint.trendWeightKg !== null
          ? Number(trendPoint.trendWeightKg.toFixed(1))
          : null,
      intakeKcal: intake !== undefined && intake > 0 ? Math.round(intake) : null,
      steps: steps !== undefined ? steps : null,
    };
  });

  // Weekly trend change: compare latest trend weight with 7 days before it
  const weekAgoTrend = calculateTrendWeightForDate(
    weightsByDate,
    addDays(todayDate, -7),
  );
  const weeklyTrendChangeKg =
    latestTrend?.trendWeightKg !== null &&
    latestTrend?.trendWeightKg !== undefined &&
    weekAgoTrend.trendWeightKg !== null
      ? Number((latestTrend.trendWeightKg - weekAgoTrend.trendWeightKg).toFixed(1))
      : null;

  // Average intake and average deficit over completed logged days in the last 28 days,
  // falling back to today's intake if only today has been logged so far.
  const statsStart = addDays(yesterdayDate, -27);
  const statsDates = getDateRange(statsStart, yesterdayDate);
  const completedIntakes = statsDates
    .map((d) => intakeByDate.get(d))
    .filter((v): v is number => v !== undefined && v > 0);
  const todayIntake = intakeByDate.get(todayDate);
  const loggedIntakes =
    completedIntakes.length > 0
      ? completedIntakes
      : todayIntake !== undefined && todayIntake > 0
        ? [todayIntake]
        : [];

  const averageIntakeKcal =
    loggedIntakes.length > 0
      ? Math.round(loggedIntakes.reduce((a, b) => a + b, 0) / loggedIntakes.length)
      : null;

  const averageDeficitKcal =
    averageIntakeKcal !== null
      ? Math.round(adaptive.maintenanceKcal - averageIntakeKcal)
      : null;

  // Average steps over last 7 days (including today if > 0, or completed days with steps > 0)
  const stepWindowDates = getDateRange(addDays(todayDate, -6), todayDate);
  const loggedSteps = stepWindowDates
    .map((d) => stepsByDate.get(d))
    .filter((v): v is number => v !== undefined && v > 0);
  const averageSteps =
    loggedSteps.length > 0
      ? Math.round(loggedSteps.reduce((a, b) => a + b, 0) / loggedSteps.length)
      : null;

  const referenceWeight = latestTrend?.trendWeightKg ?? latestWeightKg;
  const distanceToGoalKg = Number(
    Math.max(0, referenceWeight - profile.goalWeightKg).toFixed(1),
  );

  const totalDistanceFromStart = Math.max(
    0,
    profile.startingWeightKg - profile.goalWeightKg,
  );
  const goalProgressFraction =
    totalDistanceFromStart > 0
      ? Math.min(
          1,
          Math.max(
            0,
            (profile.startingWeightKg - referenceWeight) / totalDistanceFromStart,
          ),
        )
      : distanceToGoalKg === 0
        ? 1
        : 0;

  const effectiveWeeklyLossKg = target.atGoalWeight
    ? 0
    : target.achievableWeeklyLossKg;

  let estimatedWeeksToGoal: number | null = null;
  let projectedGoalDate: string | null = null;

  if (distanceToGoalKg === 0) {
    estimatedWeeksToGoal = 0;
    projectedGoalDate = formatDisplayDate(todayDate);
  } else if (effectiveWeeklyLossKg > 0) {
    estimatedWeeksToGoal = Math.max(
      1,
      Math.round(distanceToGoalKg / effectiveWeeklyLossKg),
    );
    const daysToGoal = Math.ceil((distanceToGoalKg / effectiveWeeklyLossKg) * 7);
    projectedGoalDate = formatDisplayDate(addDays(todayDate, daysToGoal));
  }

  return {
    latestTrendWeightKg:
      latestTrend?.trendWeightKg !== null && latestTrend?.trendWeightKg !== undefined
        ? Number(latestTrend.trendWeightKg.toFixed(1))
        : null,
    latestWeightKg: Number(latestWeightKg.toFixed(1)),
    weeklyTrendChangeKg,
    averageIntakeKcal,
    averageDeficitKcal,
    averageSteps,
    stepsToday: stepsByDate.get(todayDate) ?? 0,
    stepGoal: profile.stepGoal,
    loggedDaysCount: loggedIntakes.length,
    distanceToGoalKg,
    goalProgressFraction,
    estimatedWeeksToGoal,
    projectedGoalDate,
    effectiveWeeklyLossKg,
    series,
  };
}

/**
 * Computes day-wise calorie deficits for a 7-day window alongside total weekly deficit
 * and expected weekly deficit based on the user's goal weight loss pace.
 */
export function calculateWeeklyDeficitSummary(params: {
  profile: UserProfile;
  calorieEntries: CalorieEntry[];
  weightEntries: WeightEntry[];
  todayDate: string;
  mode?: DeficitWeekMode;
  weekOffset?: number;
}): WeeklyDeficitSummary {
  const {
    profile,
    calorieEntries,
    weightEntries,
    todayDate,
    mode = 'rolling7',
    weekOffset = 0,
  } = params;

  const weightsByDate = getActiveWeightsByDate(weightEntries);
  const intakeByDate = getActiveDailyIntakeByDate(calorieEntries);

  const yesterdayDate = addDays(todayDate, -1);
  const latestWeightKg = getLatestWeightOnOrBefore(
    weightsByDate,
    todayDate,
    profile.currentWeightKg,
  );
  const latestTrend = getLatestTrendWeightOnOrBefore(weightsByDate, todayDate);

  const adaptive = calculateAdaptiveMaintenance({
    profile: {
      ...profile,
      currentWeightKg: latestWeightKg,
    },
    weightEntries,
    calorieEntries,
    endDate: yesterdayDate,
  });

  const target = calculateDailyTarget({
    maintenanceKcal: adaptive.maintenanceKcal,
    maintenanceSource: adaptive.source,
    sex: profile.sex,
    currentWeightKg: latestWeightKg,
    trendWeightKg: latestTrend?.trendWeightKg ?? null,
    goalWeightKg: profile.goalWeightKg,
    weeklyLossKg: profile.weeklyLossKg,
  });

  let startDate: string;
  let endDate: string;

  if (mode === 'calendar_week') {
    const todayObj = parseDateKey(todayDate);
    const dayOfWeek = todayObj.getDay(); // 0=Sun..6=Sat
    const mondayShift = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const currentMonday = addDays(todayDate, mondayShift);
    startDate = addDays(currentMonday, weekOffset * 7);
    endDate = addDays(startDate, 6);
  } else {
    endDate = addDays(todayDate, weekOffset * 7);
    startDate = addDays(endDate, -6);
  }

  const dates = getDateRange(startDate, endDate);
  const dailyGoalPaceDeficitKcal = target.atGoalWeight
    ? 0
    : target.requiredDeficitKcal;
  const dailyEffectiveDeficitKcal = target.atGoalWeight
    ? 0
    : target.effectiveDeficitKcal;
  const weeklyGoalPaceDeficitKcal = target.atGoalWeight
    ? 0
    : Math.round(Math.max(0, profile.weeklyLossKg) * KCAL_PER_KG);
  const weeklyEffectiveDeficitKcal = dailyEffectiveDeficitKcal * 7;

  let totalDeficitKcal = 0;
  let loggedDaysCount = 0;
  let elapsedDaysCount = 0;

  const days: DailyDeficitDay[] = dates.map((date) => {
    const parsed = parseDateKey(date);
    const shortDay = parsed.toLocaleDateString('en-US', { weekday: 'short' });
    const label = `${shortDay}, ${formatShortDate(date)}`;
    const isToday = date === todayDate;
    const isFuture = date > todayDate;

    if (!isFuture) {
      elapsedDaysCount += 1;
    }

    const rawIntake = intakeByDate.get(date);
    if (isFuture || rawIntake === undefined) {
      return {
        date,
        label,
        shortDay,
        eatenKcal: null,
        maintenanceKcal: target.maintenanceKcal,
        targetDeficitKcal: dailyEffectiveDeficitKcal,
        deficitKcal: null,
        varianceKcal: null,
        isToday,
        isFuture,
        isProvisional: isToday,
      };
    }

    const eatenKcal = Math.round(rawIntake);
    const deficitKcal = target.maintenanceKcal - eatenKcal;
    const varianceKcal = deficitKcal - dailyEffectiveDeficitKcal;
    totalDeficitKcal += deficitKcal;
    loggedDaysCount += 1;

    return {
      date,
      label,
      shortDay,
      eatenKcal,
      maintenanceKcal: target.maintenanceKcal,
      targetDeficitKcal: dailyEffectiveDeficitKcal,
      deficitKcal,
      varianceKcal,
      isToday,
      isFuture: false,
      isProvisional: isToday,
    };
  });

  const expectedDeficitThroughTodayKcal =
    elapsedDaysCount === 7
      ? weeklyEffectiveDeficitKcal
      : elapsedDaysCount * dailyEffectiveDeficitKcal;

  return {
    mode,
    startDate,
    endDate,
    rangeLabel: `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`,
    maintenanceKcal: target.maintenanceKcal,
    dailyGoalPaceDeficitKcal,
    dailyEffectiveDeficitKcal,
    weeklyGoalPaceDeficitKcal,
    weeklyEffectiveDeficitKcal,
    totalDeficitKcal,
    expectedDeficitThroughTodayKcal,
    loggedDaysCount,
    elapsedDaysCount,
    isFloorClamped: target.isFloorClamped,
    atGoalWeight: target.atGoalWeight,
    days,
  };
}

/**
 * Computes day-wise step counts and weekly average steps for a 7-day window.
 */
export function calculateStepsHistorySummary(params: {
  stepGoal: number;
  stepEntries: StepEntry[];
  todayDate: string;
  mode?: DeficitWeekMode;
  weekOffset?: number;
}): StepsHistorySummary {
  const {
    stepGoal,
    stepEntries,
    todayDate,
    mode = 'rolling7',
    weekOffset = 0,
  } = params;

  const entriesByDate = new Map<string, { steps: number; source: StepSource }>();
  for (const entry of stepEntries) {
    if (!entry.deletedAt && Number.isFinite(entry.steps) && entry.steps >= 0) {
      entriesByDate.set(entry.date, {
        steps: Math.round(entry.steps),
        source: entry.source,
      });
    }
  }

  let startDate: string;
  let endDate: string;

  if (mode === 'calendar_week') {
    const todayObj = parseDateKey(todayDate);
    const dayOfWeek = todayObj.getDay();
    const mondayShift = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const currentMonday = addDays(todayDate, mondayShift);
    startDate = addDays(currentMonday, weekOffset * 7);
    endDate = addDays(startDate, 6);
  } else {
    endDate = addDays(todayDate, weekOffset * 7);
    startDate = addDays(endDate, -6);
  }

  const dates = getDateRange(startDate, endDate);
  let totalWeeklySteps = 0;
  let loggedDaysCount = 0;
  let elapsedDaysCount = 0;
  let daysGoalMetCount = 0;
  let days10kMetCount = 0;

  const days: DailyStepHistoryDay[] = dates.map((date) => {
    const parsed = parseDateKey(date);
    const shortDay = parsed.toLocaleDateString('en-US', { weekday: 'short' });
    const label = `${shortDay}, ${formatShortDate(date)}`;
    const isToday = date === todayDate;
    const isFuture = date > todayDate;

    if (!isFuture) {
      elapsedDaysCount += 1;
    }

    const record = !isFuture ? entriesByDate.get(date) : undefined;
    const steps = record?.steps ?? 0;
    const source = record?.source ?? null;

    if (!isFuture && record && steps > 0) {
      totalWeeklySteps += steps;
      loggedDaysCount += 1;
    }

    const goalMet = !isFuture && stepGoal > 0 && steps >= stepGoal;
    const milestone10kMet = !isFuture && steps >= 10000;
    if (goalMet) daysGoalMetCount += 1;
    if (milestone10kMet) days10kMetCount += 1;

    return {
      date,
      label,
      shortDay,
      steps,
      source,
      goalMet,
      milestone10kMet,
      isToday,
      isFuture,
    };
  });

  const weeklyAverageSteps =
    loggedDaysCount > 0 ? Math.round(totalWeeklySteps / loggedDaysCount) : 0;

  return {
    mode,
    startDate,
    endDate,
    rangeLabel: `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`,
    stepGoal,
    weeklyAverageSteps,
    totalWeeklySteps,
    loggedDaysCount,
    elapsedDaysCount,
    daysGoalMetCount,
    days10kMetCount,
    days,
  };
}

/**
 * Computes a complete weekly overview combining weight, calories/deficit, and steps
 * for the Weekly Overview screen and Sunday notification summary.
 */
export function calculateWeeklyOverviewSummary(params: {
  profile: UserProfile;
  calorieEntries: CalorieEntry[];
  weightEntries: WeightEntry[];
  stepEntries: StepEntry[];
  todayDate: string;
  mode?: DeficitWeekMode;
  weekOffset?: number;
}): WeeklyOverviewSummary {
  const {
    profile,
    calorieEntries,
    weightEntries,
    stepEntries,
    todayDate,
    mode = 'calendar_week',
    weekOffset = 0,
  } = params;

  const deficitSummary = calculateWeeklyDeficitSummary({
    profile,
    calorieEntries,
    weightEntries,
    todayDate,
    mode,
    weekOffset,
  });

  const stepsSummary = calculateStepsHistorySummary({
    stepGoal: profile.stepGoal,
    stepEntries,
    todayDate,
    mode,
    weekOffset,
  });

  const weightsByDate = getActiveWeightsByDate(weightEntries);
  const progress = calculateProgressSummary({
    profile,
    calorieEntries,
    weightEntries,
    stepEntries,
    todayDate,
  });

  const days: WeeklyOverviewDay[] = deficitSummary.days.map((d, idx) => {
    const s = stepsSummary.days[idx];
    const weightKg = !d.isFuture ? (weightsByDate.get(d.date) ?? null) : null;
    return {
      date: d.date,
      label: d.label,
      shortDay: d.shortDay,
      weightKg,
      eatenKcal: d.eatenKcal,
      deficitKcal: d.deficitKcal,
      steps: s?.steps ?? 0,
      milestone10kMet: s?.milestone10kMet ?? false,
      isToday: d.isToday,
      isFuture: d.isFuture,
    };
  });

  const loggedWeightsInWeek = days
    .map((d) => d.weightKg)
    .filter((w): w is number => w !== null);
  const startWeightKg =
    loggedWeightsInWeek.length > 0 ? loggedWeightsInWeek[0] : null;
  const latestWeightInWeek =
    loggedWeightsInWeek.length > 0
      ? loggedWeightsInWeek[loggedWeightsInWeek.length - 1]
      : null;

  const weightChangeKg =
    startWeightKg !== null &&
    latestWeightInWeek !== null &&
    loggedWeightsInWeek.length >= 2
      ? Number((latestWeightInWeek - startWeightKg).toFixed(1))
      : null;

  const loggedIntakes = days
    .map((d) => d.eatenKcal)
    .filter((c): c is number => c !== null && c > 0);
  const averageIntakeKcal =
    loggedIntakes.length > 0
      ? Math.round(
          loggedIntakes.reduce((sum, val) => sum + val, 0) /
            loggedIntakes.length,
        )
      : null;

  const averageDeficitKcal =
    deficitSummary.loggedDaysCount > 0
      ? Math.round(
          deficitSummary.totalDeficitKcal / deficitSummary.loggedDaysCount,
        )
      : null;

  return {
    mode,
    startDate: deficitSummary.startDate,
    endDate: deficitSummary.endDate,
    rangeLabel: deficitSummary.rangeLabel,
    startWeightKg,
    latestWeightKg: latestWeightInWeek ?? progress.latestWeightKg,
    weightChangeKg,
    trendWeightKg: progress.latestTrendWeightKg,
    weighInsCount: loggedWeightsInWeek.length,
    distanceToGoalKg: progress.distanceToGoalKg,
    projectedGoalDate: progress.projectedGoalDate,
    estimatedWeeksToGoal: progress.estimatedWeeksToGoal,
    maintenanceKcal: deficitSummary.maintenanceKcal,
    averageIntakeKcal,
    averageDeficitKcal,
    totalDeficitKcal: deficitSummary.totalDeficitKcal,
    weeklyTargetDeficitKcal: deficitSummary.weeklyEffectiveDeficitKcal,
    estimatedFatChangeKg: Number(
      (-deficitSummary.totalDeficitKcal / KCAL_PER_KG).toFixed(2),
    ),
    calorieLoggedDaysCount: deficitSummary.loggedDaysCount,
    totalSteps: stepsSummary.totalWeeklySteps,
    averageSteps: stepsSummary.weeklyAverageSteps,
    stepGoal: profile.stepGoal,
    stepLoggedDaysCount: stepsSummary.loggedDaysCount,
    daysStepGoalMet: stepsSummary.daysGoalMetCount,
    days10kMet: stepsSummary.days10kMetCount,
    elapsedDaysCount: deficitSummary.elapsedDaysCount,
    atGoalWeight: deficitSummary.atGoalWeight,
    days,
  };
}

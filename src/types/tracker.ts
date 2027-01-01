export type Sex = 'male' | 'female';

export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

export type TabId =
  | 'today'
  | 'log'
  | 'deficit'
  | 'steps'
  | 'progress'
  | 'weekly'
  | 'goal';

export interface UserProfile {
  heightCm: number;
  age: number;
  sex: Sex;
  activityLevel: ActivityLevel;
  startingWeightKg: number;
  currentWeightKg: number;
  goalWeightKg: number;
  weeklyLossKg: number;
  stepGoal: number;
  lastEstimatedMaintenanceKcal?: number;
  updatedAt: string;
}

export interface CalorieEntry {
  id: string;
  date: string; // YYYY-MM-DD (local date)
  foodName?: string;
  calories: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WeightEntry {
  id: string; // `weight:${date}`
  date: string; // YYYY-MM-DD (local date)
  weightKg: number;
  updatedAt: string;
  deletedAt?: string;
}

export type StepSource = 'health_connect' | 'manual';

export interface StepEntry {
  id: string; // `steps:${date}`
  date: string; // YYYY-MM-DD (local date)
  steps: number;
  source: StepSource;
  updatedAt: string;
  deletedAt?: string;
}

export interface MonthDataFile {
  schemaVersion: 1;
  month: string; // YYYY-MM
  updatedAt: string;
  calorieEntries: CalorieEntry[];
  weightEntries: WeightEntry[];
  stepEntries: StepEntry[];
}

export interface PendingSyncItem {
  id: string;
  kind: 'profile' | 'month';
  month?: string;
  queuedAt: string;
}

export type SyncState =
  | 'unconfigured'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline_queued'
  | 'error';

export interface SyncStatus {
  state: SyncState;
  pendingCount: number;
  lastSyncedAt?: string;
  errorMessage?: string;
}

export interface TrendPoint {
  date: string;
  rawWeightKg: number | null;
  trendWeightKg: number | null;
  midpointDate: string | null;
  sampleCount: number;
}

export interface AdaptiveMaintenanceResult {
  maintenanceKcal: number;
  source: 'initial' | 'adaptive' | 'previous_estimate';
  windowDays: number;
  loggedIntakeDays: number;
  weightSamplesInWindow: number;
  averageIntakeKcal: number | null;
  trendWeightChangeKg: number | null;
  dataTooSparse: boolean;
}

export interface DailyTargetResult {
  maintenanceKcal: number;
  maintenanceSource: AdaptiveMaintenanceResult['source'];
  requiredDeficitKcal: number;
  effectiveDeficitKcal: number;
  targetKcal: number;
  safetyFloorKcal: number;
  isFloorClamped: boolean;
  achievableWeeklyLossKg: number;
  exceedsOnePercentPerWeek: boolean;
  onePercentLimitKg: number;
  atGoalWeight: boolean;
}

export interface TodaySummary {
  date: string;
  eatenKcal: number;
  caloriesLeftKcal: number;
  targetKcal: number;
  maintenanceKcal: number;
  maintenanceSource: AdaptiveMaintenanceResult['source'];
  requiredDeficitKcal: number;
  effectiveDeficitKcal: number;
  actualDeficitKcal: number;
  isActualDeficitProvisional: boolean;
  currentWeightKg: number;
  trendWeightKg: number | null;
  stepsToday: number;
  stepGoal: number;
  isFloorClamped: boolean;
  achievableWeeklyLossKg: number;
  exceedsOnePercentPerWeek: boolean;
  onePercentLimitKg: number;
  atGoalWeight: boolean;
}

export interface ProgressSummary {
  latestTrendWeightKg: number | null;
  latestWeightKg: number | null;
  weeklyTrendChangeKg: number | null;
  averageIntakeKcal: number | null;
  averageDeficitKcal: number | null;
  averageSteps: number | null;
  stepsToday: number;
  stepGoal: number;
  loggedDaysCount: number;
  distanceToGoalKg: number;
  goalProgressFraction: number;
  estimatedWeeksToGoal: number | null;
  projectedGoalDate: string | null;
  effectiveWeeklyLossKg: number;
  series: Array<{
    date: string;
    label: string;
    rawWeightKg: number | null;
    trendWeightKg: number | null;
    intakeKcal: number | null;
    steps: number | null;
  }>;
}

export type DeficitWeekMode = 'rolling7' | 'calendar_week';

export interface DailyDeficitDay {
  date: string;
  label: string;
  shortDay: string;
  eatenKcal: number | null;
  maintenanceKcal: number;
  targetDeficitKcal: number;
  deficitKcal: number | null;
  varianceKcal: number | null;
  isToday: boolean;
  isFuture: boolean;
  isProvisional: boolean;
}

export interface WeeklyDeficitSummary {
  mode: DeficitWeekMode;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  maintenanceKcal: number;
  dailyGoalPaceDeficitKcal: number;
  dailyEffectiveDeficitKcal: number;
  weeklyGoalPaceDeficitKcal: number;
  weeklyEffectiveDeficitKcal: number;
  totalDeficitKcal: number;
  expectedDeficitThroughTodayKcal: number;
  loggedDaysCount: number;
  elapsedDaysCount: number;
  isFloorClamped: boolean;
  atGoalWeight: boolean;
  days: DailyDeficitDay[];
}

export interface DailyStepHistoryDay {
  date: string;
  label: string;
  shortDay: string;
  steps: number;
  source: StepSource | null;
  goalMet: boolean;
  milestone10kMet: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface StepsHistorySummary {
  mode: DeficitWeekMode;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  stepGoal: number;
  weeklyAverageSteps: number;
  totalWeeklySteps: number;
  loggedDaysCount: number;
  elapsedDaysCount: number;
  daysGoalMetCount: number;
  days10kMetCount: number;
  days: DailyStepHistoryDay[];
}

export interface WeeklyNotificationSettings {
  enabled: boolean;
  hour: number;
  minute: number;
}

export interface WeeklyOverviewDay {
  date: string;
  label: string;
  shortDay: string;
  weightKg: number | null;
  eatenKcal: number | null;
  deficitKcal: number | null;
  steps: number;
  milestone10kMet: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface WeeklyOverviewSummary {
  mode: DeficitWeekMode;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  startWeightKg: number | null;
  latestWeightKg: number | null;
  weightChangeKg: number | null;
  trendWeightKg: number | null;
  weighInsCount: number;
  distanceToGoalKg: number;
  projectedGoalDate: string | null;
  estimatedWeeksToGoal: number | null;
  maintenanceKcal: number;
  averageIntakeKcal: number | null;
  averageDeficitKcal: number | null;
  totalDeficitKcal: number;
  weeklyTargetDeficitKcal: number;
  estimatedFatChangeKg: number;
  calorieLoggedDaysCount: number;
  totalSteps: number;
  averageSteps: number;
  stepGoal: number;
  stepLoggedDaysCount: number;
  daysStepGoalMet: number;
  days10kMet: number;
  elapsedDaysCount: number;
  atGoalWeight: boolean;
  days: WeeklyOverviewDay[];
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarRange, ChevronRight } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { ProgressSummary } from '@/types/tracker';
import { GlassThemeDefinition, getGlassTheme, DEFAULT_GLASS_THEME } from '@/lib/themes';

interface ProgressScreenProps {
  summary: ProgressSummary;
  goalWeightKg: number;
  theme?: GlassThemeDefinition;
  onOpenWeeklyOverview?: () => void;
}

export function ProgressScreen({
  summary,
  goalWeightKg,
  theme = getGlassTheme(DEFAULT_GLASS_THEME),
  onOpenWeeklyOverview,
}: ProgressScreenProps) {
  const [chartMounted, setChartMounted] = useState(false);
  const [showAllWeights, setShowAllWeights] = useState(false);

  useEffect(() => {
    setChartMounted(true);
  }, []);

  const loggedPoints = useMemo(
    () =>
      summary.series.filter(
        (p): p is typeof p & { rawWeightKg: number } => p.rawWeightKg !== null,
      ),
    [summary.series],
  );

  const displayWeight =
    summary.latestWeightKg ?? summary.latestTrendWeightKg ?? goalWeightKg;

  const weightValues = loggedPoints.map((p) => p.rawWeightKg);

  const minWeight =
    weightValues.length > 0
      ? Math.floor((Math.min(...weightValues) - 0.6) * 2) / 2
      : 60;
  const maxWeight =
    weightValues.length > 0
      ? Math.ceil((Math.max(...weightValues) + 0.6) * 2) / 2
      : 90;

  let weeklyChangeText = 'Log daily weights to track changes';
  const latestLogged = loggedPoints[loggedPoints.length - 1];
  const weekBackTargetIndex =
    summary.series.length >= 8 ? summary.series.length - 8 : 0;
  const weekBackCutoffDate = summary.series[weekBackTargetIndex]?.date;
  const baselineLogged =
    weekBackCutoffDate !== undefined
      ? loggedPoints.find((p) => p.date >= weekBackCutoffDate)
      : undefined;

  const computedChange =
    latestLogged && baselineLogged && latestLogged.date !== baselineLogged.date
      ? Number(
          (latestLogged.rawWeightKg - baselineLogged.rawWeightKg).toFixed(1),
        )
      : summary.weeklyTrendChangeKg;

  if (computedChange !== null) {
    if (computedChange < 0) {
      weeklyChangeText = `Down ${Math.abs(computedChange).toFixed(1)} kg this week`;
    } else if (computedChange > 0) {
      weeklyChangeText = `Up ${computedChange.toFixed(1)} kg this week`;
    } else {
      weeklyChangeText = 'Steady this week';
    }
  }

  const recentLogged = [...loggedPoints].reverse();
  const visibleLogged = showAllWeights ? recentLogged : recentLogged.slice(0, 6);

  const stepsDisplay = summary.averageSteps ?? summary.stepsToday;
  const stepsRatio =
    summary.stepGoal > 0 ? stepsDisplay / summary.stepGoal : 0;

  return (
    <div className="space-y-2.5">
      {onOpenWeeklyOverview && (
        <button
          type="button"
          onClick={onOpenWeeklyOverview}
          aria-label="Open Sunday weekly overview"
          className="glass-card backdrop-blur-2xl flex w-full items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.09]"
        >
          <div className="flex items-center gap-2.5">
            <span
              style={{
                backgroundColor: theme.accentGlow,
                borderColor: theme.accentLight,
                color: theme.accentLight,
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
            >
              <CalendarRange className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-white">
                Weekly overview
              </p>
              <p className="text-[11px] text-white/55">
                Sunday recap · weight, deficit &amp; steps
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-white/50" />
        </button>
      )}
      <GlassCard delay={0}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-white/65">Weight trend</p>
          {summary.latestTrendWeightKg !== null && (
            <span className="text-[11px] text-white/50 tabular-nums">
              7d avg {summary.latestTrendWeightKg.toFixed(1)} kg
            </span>
          )}
        </div>
        <div className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.03em] text-white">
          <AnimatedNumber value={displayWeight} decimals={1} suffix=" kg" />
        </div>
        <p className="mt-0.5 text-[13px] text-white/65">{weeklyChangeText}</p>

        <div className="mt-3 h-[140px] w-full">
          {chartMounted && weightValues.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={summary.series}
                margin={{ top: 8, right: 6, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="trendArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={theme.chartFill} stopOpacity={0.38} />
                    <stop offset="100%" stopColor={theme.chartFill} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  stroke="rgba(255,255,255,0.35)"
                  tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={28}
                />
                <YAxis
                  domain={[minWeight, maxWeight]}
                  stroke="rgba(255,255,255,0.35)"
                  tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(14, 18, 30, 0.96)',
                    border: `1px solid ${theme.cardBorder}`,
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#ffffff',
                    boxShadow: '0 10px 26px rgba(0, 0, 0, 0.5)',
                  }}
                  labelStyle={{ color: theme.accentLight, fontWeight: 600 }}
                  itemStyle={{ color: '#ffffff', fontWeight: 500 }}
                  formatter={(value) => [`${value} kg`, 'Logged weight']}
                />
                <Area
                  type="monotone"
                  dataKey="rawWeightKg"
                  stroke={theme.chartStroke}
                  strokeWidth={2.5}
                  fill="url(#trendArea)"
                  dot={{
                    r: 3,
                    fill: theme.accentLight,
                    stroke: theme.accentPrimary,
                    strokeWidth: 1.5,
                  }}
                  activeDot={{
                    r: 4.5,
                    fill: theme.accentSoft,
                    stroke: theme.accentPrimary,
                  }}
                  connectNulls
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-[12px] border border-white/[0.06] bg-black/20 text-[12px] text-white/45">
              Log weight entries to plot each day&apos;s weight
            </div>
          )}
        </div>

        {recentLogged.length > 0 && (
          <div className="mt-3 border-t border-white/[0.08] pt-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-medium text-white/55">
                Daily logged weights
              </span>
              {recentLogged.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllWeights((v) => !v)}
                  style={{ color: 'var(--accent-light)' }}
                  className="text-[11px] font-medium hover:underline"
                >
                  {showAllWeights ? 'Show fewer' : `View all (${recentLogged.length})`}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visibleLogged.map((pt) => (
                <div
                  key={pt.date}
                  className="flex items-center justify-between rounded-[9px] border border-white/[0.06] bg-black/20 px-2.5 py-1.5 text-[11px] tabular-nums"
                >
                  <span className="text-white/60">{pt.label}</span>
                  <span className="font-semibold text-white">
                    {pt.rawWeightKg.toFixed(1)} kg
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </GlassCard>

      <div className="grid grid-cols-2 gap-2.5">
        <GlassCard delay={0.05}>
          <p className="text-[13px] font-medium text-white/65">
            Average intake
          </p>
          <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.03em] text-white">
            {summary.averageIntakeKcal !== null ? (
              <AnimatedNumber value={summary.averageIntakeKcal} />
            ) : (
              <span className="text-white/40">—</span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-white/50">
            {summary.loggedDaysCount > 0
              ? `Across ${summary.loggedDaysCount} logged days`
              : 'No completed days yet'}
          </p>
        </GlassCard>

        <GlassCard delay={0.08}>
          <p className="text-[13px] font-medium text-white/65">
            Average deficit
          </p>
          <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.03em] text-white">
            {summary.averageDeficitKcal !== null ? (
              <AnimatedNumber value={summary.averageDeficitKcal} />
            ) : (
              <span className="text-white/40">—</span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-white/50">kcal / day</p>
        </GlassCard>
      </div>

      <GlassCard delay={0.11}>
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-white/65">
            Steps (7-day average)
          </p>
          <span className="text-[11px] text-white/50 tabular-nums">
            Goal {summary.stepGoal.toLocaleString('en-US')}
          </span>
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <div className="text-[24px] font-bold leading-none tracking-[-0.03em] text-white">
            <AnimatedNumber value={stepsDisplay} />
          </div>
          <span className="text-[12px] text-white/55 tabular-nums">
            Today: {summary.stepsToday.toLocaleString('en-US')}
          </span>
        </div>
        <ProgressBar
          progress={stepsRatio}
          className="mt-2.5"
          ariaLabel="7-day average step progress"
        />
      </GlassCard>

      <GlassCard delay={0.14}>
        <p className="text-[13px] font-medium text-white/65">
          Goal {goalWeightKg.toFixed(1)} kg
        </p>
        <div className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.03em] text-white">
          {summary.distanceToGoalKg === 0 ? (
            'Goal reached'
          ) : (
            <AnimatedNumber
              value={summary.distanceToGoalKg}
              decimals={1}
              suffix=" kg to go"
            />
          )}
        </div>
        <p className="mt-0.5 text-[12px] text-white/65">
          {summary.distanceToGoalKg === 0
            ? 'Target switched to maintenance'
            : summary.estimatedWeeksToGoal !== null && summary.projectedGoalDate
              ? `About ${summary.estimatedWeeksToGoal} weeks at ${summary.effectiveWeeklyLossKg} kg/week · Projected ${summary.projectedGoalDate}`
              : 'Increase deficit or verify goal rate to project date'}
        </p>
        <ProgressBar
          progress={summary.goalProgressFraction}
          className="mt-3"
          ariaLabel="Goal weight progress"
        />
      </GlassCard>
    </div>
  );
}

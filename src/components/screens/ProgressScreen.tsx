'use client';

import { useEffect, useState } from 'react';
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GlassCard } from '@/components/ui/GlassCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { ProgressSummary } from '@/types/tracker';

interface ProgressScreenProps {
  summary: ProgressSummary;
  goalWeightKg: number;
}

export function ProgressScreen({
  summary,
  goalWeightKg,
}: ProgressScreenProps) {
  const [chartMounted, setChartMounted] = useState(false);

  useEffect(() => {
    setChartMounted(true);
  }, []);

  const displayWeight =
    summary.latestTrendWeightKg ?? summary.latestWeightKg ?? goalWeightKg;

  const weightValues = summary.series
    .flatMap((p) => [p.rawWeightKg, p.trendWeightKg])
    .filter((v): v is number => v !== null);

  const minWeight =
    weightValues.length > 0 ? Math.floor((Math.min(...weightValues) - 0.6) * 2) / 2 : 60;
  const maxWeight =
    weightValues.length > 0 ? Math.ceil((Math.max(...weightValues) + 0.6) * 2) / 2 : 90;

  let weeklyChangeText = 'Log daily weights to build your 7-day trend';
  if (summary.weeklyTrendChangeKg !== null) {
    if (summary.weeklyTrendChangeKg < 0) {
      weeklyChangeText = `Down ${Math.abs(summary.weeklyTrendChangeKg).toFixed(1)} kg this week`;
    } else if (summary.weeklyTrendChangeKg > 0) {
      weeklyChangeText = `Up ${summary.weeklyTrendChangeKg.toFixed(1)} kg this week`;
    } else {
      weeklyChangeText = 'Steady this week';
    }
  }

  const stepsDisplay = summary.averageSteps ?? summary.stepsToday;
  const stepsRatio =
    summary.stepGoal > 0 ? stepsDisplay / summary.stepGoal : 0;

  return (
    <div className="space-y-2.5">
      <GlassCard delay={0}>
        <p className="text-[13px] font-medium text-white/65">Weight trend</p>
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
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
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
                    backgroundColor: 'rgba(10, 15, 28, 0.94)',
                    border: '1px solid rgba(191,219,254,0.16)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                  labelStyle={{ color: '#60a5fa', fontWeight: 600 }}
                  formatter={(value, name) => {
                    const label =
                      name === 'trendWeightKg' ? '7-day avg' : 'Daily';
                    return [`${value} kg`, label];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="trendWeightKg"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  fill="url(#trendArea)"
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="rawWeightKg"
                  stroke="transparent"
                  dot={{
                    r: 2,
                    fill: 'rgba(255,255,255,0.45)',
                    strokeWidth: 0,
                  }}
                  activeDot={{ r: 3.5, fill: '#60a5fa' }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-[12px] border border-white/[0.06] bg-black/20 text-[12px] text-white/45">
              Log weight entries to plot your 7-day trend
            </div>
          )}
        </div>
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

'use client';

import { AlertTriangle, Check, CheckCircle2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { TodaySummary } from '@/types/tracker';

interface TodayScreenProps {
  summary: TodaySummary;
  weeklyLossKg: number;
}

export function TodayScreen({ summary, weeklyLossKg }: TodayScreenProps) {
  const calorieRatio =
    summary.targetKcal > 0 ? summary.eatenKcal / summary.targetKcal : 0;
  const stepsRatio =
    summary.stepGoal > 0 ? summary.stepsToday / summary.stepGoal : 0;
  const overTarget = summary.caloriesLeftKcal < 0;

  const maintenanceCaption =
    summary.maintenanceSource === 'adaptive'
      ? 'Adaptive (14–28d)'
      : summary.maintenanceSource === 'previous_estimate'
        ? 'Previous estimate'
        : 'Mifflin-St Jeor';

  return (
    <div className="space-y-2.5">
      <GlassCard delay={0}>
        <p className="text-[13px] font-medium text-white/65">
          Calories left today
        </p>
        <div className="mt-1 text-[32px] font-bold leading-tight tracking-[-0.03em] text-white">
          <AnimatedNumber value={summary.caloriesLeftKcal} suffix=" kcal" />
        </div>
        <p className="mt-1 text-[13px] text-white/65 tabular-nums">
          {summary.eatenKcal.toLocaleString('en-US')} eaten of{' '}
          {summary.targetKcal.toLocaleString('en-US')} target
          {overTarget && (
            <span className="ml-2 text-rose-400">
              ({Math.abs(summary.caloriesLeftKcal).toLocaleString('en-US')} over)
            </span>
          )}
        </p>
        <ProgressBar
          progress={calorieRatio}
          overLimit={overTarget}
          className="mt-3"
          ariaLabel="Daily calorie target progress"
        />
      </GlassCard>

      <div className="grid grid-cols-2 gap-2.5">
        <GlassCard delay={0.04} className="flex flex-col justify-between">
          <div>
            <p className="text-[13px] font-medium text-white/65">Maintenance</p>
            <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.03em] text-white">
              <AnimatedNumber value={summary.maintenanceKcal} />
            </div>
          </div>
          <p className="mt-2.5 text-[11px] text-white/50">{maintenanceCaption}</p>
        </GlassCard>

        <GlassCard delay={0.07} className="flex flex-col justify-between">
          <div>
            <p className="text-[13px] font-medium text-white/65">
              Required deficit
            </p>
            <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.03em] text-white">
              <AnimatedNumber value={summary.effectiveDeficitKcal} />
            </div>
          </div>
          {summary.atGoalWeight ? (
            <p
              style={{ color: 'var(--accent-light)' }}
              className="mt-2.5 text-[11px]"
            >
              At goal · maintenance
            </p>
          ) : summary.isFloorClamped ? (
            <p className="mt-2.5 text-[11px] text-amber-300">
              Floor cap · {summary.achievableWeeklyLossKg} kg/wk
            </p>
          ) : (
            <p className="mt-2.5 text-[12px] text-white/55 tabular-nums">
              for {weeklyLossKg} kg/week
            </p>
          )}
        </GlassCard>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <GlassCard delay={0.1} className="flex flex-col justify-between">
          <div>
            <p className="text-[13px] font-medium text-white/65">Weight</p>
            <div className="mt-1.5 text-[25px] font-bold leading-none tracking-[-0.03em] text-white">
              <AnimatedNumber
                value={summary.currentWeightKg}
                decimals={1}
                suffix=" kg"
              />
            </div>
          </div>
          <p className="mt-2.5 text-[11px] text-white/50 tabular-nums">
            {summary.trendWeightKg !== null
              ? `7d avg ${summary.trendWeightKg.toFixed(1)} kg`
              : 'Latest weight'}
          </p>
        </GlassCard>

        <GlassCard delay={0.13}>
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-[13px] font-medium text-white/65">Steps</p>
            {summary.stepsToday >= 10000 && (
              <span
                aria-label="10,000 steps milestone completed"
                title="10,000 steps milestone achieved"
                className="inline-flex items-center gap-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
              >
                <Check className="h-2.5 w-2.5 stroke-[3]" />
                10k
              </span>
            )}
          </div>
          <div className="mt-1.5 text-[25px] font-bold leading-none tracking-[-0.03em] text-white">
            <AnimatedNumber value={summary.stepsToday} />
          </div>
          <p className="mt-1.5 text-[12px] text-white/55 tabular-nums">
            of {summary.stepGoal.toLocaleString('en-US')}
          </p>
          <ProgressBar
            progress={stepsRatio}
            className="mt-2.5"
            ariaLabel="Daily step goal progress"
          />
        </GlassCard>
      </div>

      <GlassCard delay={0.16}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-white/65">
            Deficit so far today
          </p>
          <span
            style={{ color: 'var(--accent-light)' }}
            className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium"
          >
            Provisional
          </span>
        </div>
        <div className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.03em] text-white">
          <AnimatedNumber value={summary.actualDeficitKcal} suffix=" kcal" />
        </div>
        <p className="mt-0.5 text-[12px] text-white/55">
          Day not finished yet · updates as you log meals
        </p>
      </GlassCard>

      {(summary.exceedsOnePercentPerWeek ||
        summary.isFloorClamped ||
        summary.atGoalWeight) && (
        <GlassCard delay={0.19} className="!py-3">
          <div
            style={{ color: 'var(--accent-soft)' }}
            className="flex items-start gap-2 text-[12px]"
          >
            {summary.atGoalWeight ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div className="space-y-1">
              {summary.atGoalWeight && (
                <p>
                  You are at your goal weight. Today&apos;s target is set to
                  maintenance.
                </p>
              )}
              {summary.isFloorClamped && (
                <p>
                  Target floored for safety; achievable rate is{' '}
                  {summary.achievableWeeklyLossKg} kg/week.
                </p>
              )}
              {summary.exceedsOnePercentPerWeek && (
                <p>
                  Selected rate ({weeklyLossKg} kg/wk) exceeds 1% of body weight
                  per week ({summary.onePercentLimitKg} kg/wk).
                </p>
              )}
            </div>
          </div>
        </GlassCard>
      )}
    </div>
  );
}

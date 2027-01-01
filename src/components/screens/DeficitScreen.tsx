'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { DeficitWeekMode, WeeklyDeficitSummary } from '@/types/tracker';

interface DeficitScreenProps {
  summary: WeeklyDeficitSummary;
  weeklyLossKg: number;
  mode: DeficitWeekMode;
  weekOffset: number;
  onChangeMode: (mode: DeficitWeekMode) => void;
  onChangeWeekOffset: (offset: number) => void;
}

export function DeficitScreen({
  summary,
  weeklyLossKg,
  mode,
  weekOffset,
  onChangeMode,
  onChangeWeekOffset,
}: DeficitScreenProps) {
  const prefersReducedMotion = useReducedMotion();

  const targetWeekly = summary.weeklyEffectiveDeficitKcal;
  const progressRatio =
    targetWeekly > 0 ? summary.totalDeficitKcal / targetWeekly : 0;
  const deltaVsTarget = summary.totalDeficitKcal - targetWeekly;
  const deltaThroughToday =
    summary.totalDeficitKcal - summary.expectedDeficitThroughTodayKcal;

  // Show most recent first in Last 7 days, chronological Mon-Sun in Calendar week
  const orderedDays =
    mode === 'rolling7' ? [...summary.days].reverse() : summary.days;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-0.5">
          {(
            [
              { id: 'rolling7', label: 'Last 7d' },
              { id: 'calendar_week', label: 'Mon–Sun' },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeMode(item.id);
                  onChangeWeekOffset(0);
                }}
                style={
                  active
                    ? { backgroundColor: 'var(--accent-primary)' }
                    : undefined
                }
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-1.5 py-0.5">
          <button
            type="button"
            onClick={() => onChangeWeekOffset(weekOffset - 1)}
            aria-label="Previous week"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[92px] text-center text-[11px] font-medium text-white tabular-nums">
            {summary.rangeLabel}
          </span>
          <button
            type="button"
            onClick={() => onChangeWeekOffset(weekOffset + 1)}
            disabled={weekOffset >= 0}
            aria-label="Next week"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <GlassCard delay={0}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-white/65">
            Weekly total deficit
          </p>
          <span className="text-[11px] text-white/50 tabular-nums">
            {summary.loggedDaysCount}/{summary.elapsedDaysCount} days logged
          </span>
        </div>

        <div className="mt-1 text-[32px] font-bold leading-tight tracking-[-0.03em] text-white">
          <AnimatedNumber value={summary.totalDeficitKcal} suffix=" kcal" />
        </div>

        {summary.atGoalWeight ? (
          <p
            style={{ color: 'var(--accent-light)' }}
            className="mt-1 text-[12px]"
          >
            At goal weight · target is maintenance (0 kcal/week)
          </p>
        ) : (
          <>
            <p className="mt-1 text-[12px] text-white/65 tabular-nums">
              Should be{' '}
              <strong className="text-white">
                {targetWeekly.toLocaleString('en-US')} kcal
              </strong>{' '}
              for{' '}
              {summary.isFloorClamped
                ? `${((targetWeekly / 7700)).toFixed(2)} kg/wk (floor-capped)`
                : `${weeklyLossKg} kg/week`}
            </p>

            {mode === 'calendar_week' &&
              weekOffset === 0 &&
              summary.elapsedDaysCount < 7 && (
                <p
                  style={{ color: 'var(--accent-light)' }}
                  className="mt-0.5 text-[11px] tabular-nums"
                >
                  Pace through today ({summary.elapsedDaysCount}d):{' '}
                  {summary.expectedDeficitThroughTodayKcal.toLocaleString(
                    'en-US',
                  )}{' '}
                  kcal (
                  {deltaThroughToday >= 0
                    ? `+${deltaThroughToday.toLocaleString('en-US')} ahead`
                    : `${Math.abs(deltaThroughToday).toLocaleString('en-US')} behind`}
                  )
                </p>
              )}

            <ProgressBar
              progress={progressRatio}
              overLimit={summary.totalDeficitKcal < 0}
              className="mt-3"
              ariaLabel="Weekly deficit pace progress"
            />

            <p className="mt-2 text-[11px] text-white/55 tabular-nums">
              {deltaVsTarget >= 0
                ? `${deltaVsTarget.toLocaleString('en-US')} kcal ahead of weekly goal`
                : `${Math.abs(deltaVsTarget).toLocaleString('en-US')} kcal remaining to hit weekly pace`}
            </p>
          </>
        )}
      </GlassCard>

      <div className="grid grid-cols-2 gap-2.5">
        <GlassCard delay={0.04}>
          <p className="text-[12px] font-medium text-white/65">
            Goal pace / week
          </p>
          <div className="mt-1 text-[22px] font-bold leading-none tracking-[-0.03em] text-white">
            <AnimatedNumber value={summary.weeklyGoalPaceDeficitKcal} suffix=" kcal" />
          </div>
          <p className="mt-2 text-[11px] text-white/50 tabular-nums">
            {summary.dailyGoalPaceDeficitKcal.toLocaleString('en-US')} kcal / day
          </p>
        </GlassCard>

        <GlassCard delay={0.07}>
          <p className="text-[12px] font-medium text-white/65">
            Est. fat loss pace
          </p>
          <div className="mt-1 text-[22px] font-bold leading-none tracking-[-0.03em] text-white">
            <AnimatedNumber
              value={summary.totalDeficitKcal / 7700}
              decimals={2}
              suffix=" kg"
            />
          </div>
          <p className="mt-2 text-[11px] text-white/50 tabular-nums">
            Based on 7,700 kcal/kg
          </p>
        </GlassCard>
      </div>

      <GlassCard delay={0.1}>
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-white/65">
            Day-wise deficit
          </p>
          <span className="text-[11px] text-white/50 tabular-nums">
            Target {summary.dailyEffectiveDeficitKcal.toLocaleString('en-US')}/d
          </span>
        </div>

        <ul className="mt-2.5 space-y-2">
          {orderedDays.map((day, idx) => {
            const barRatio =
              day.deficitKcal !== null && day.targetDeficitKcal > 0
                ? Math.max(0, day.deficitKcal) / day.targetDeficitKcal
                : 0;
            const isSurplus = day.deficitKcal !== null && day.deficitKcal < 0;

            return (
              <motion.li
                key={day.date}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.22,
                        delay: Math.min(idx * 0.03, 0.2),
                        ease: [0.22, 1, 0.36, 1],
                      }
                }
                className="rounded-[12px] border border-white/[0.08] bg-black/25 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-medium text-white">
                        {day.label}
                      </span>
                      {day.isToday && (
                        <span
                          style={{ color: 'var(--accent-light)' }}
                          className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-medium"
                        >
                          Provisional
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/50 tabular-nums">
                      {day.isFuture
                        ? 'Upcoming day'
                        : day.eatenKcal === null
                          ? 'No calories logged'
                          : `${day.eatenKcal.toLocaleString('en-US')} eaten · ${day.maintenanceKcal.toLocaleString('en-US')} maint`}
                    </p>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    {day.deficitKcal === null ? (
                      <span className="text-[13px] font-medium text-white/35">
                        —
                      </span>
                    ) : (
                      <>
                        <p
                          className={`text-[14px] font-semibold ${
                            isSurplus ? 'text-rose-400' : 'text-white'
                          }`}
                        >
                          {day.deficitKcal > 0 ? '+' : ''}
                          {day.deficitKcal.toLocaleString('en-US')} kcal
                        </p>
                        {day.varianceKcal !== null && day.targetDeficitKcal > 0 && (
                          <p
                            style={
                              day.varianceKcal >= 0
                                ? { color: 'var(--accent-light)' }
                                : undefined
                            }
                            className={`text-[10px] ${
                              day.varianceKcal >= 0
                                ? ''
                                : 'text-amber-300'
                            }`}
                          >
                            {day.varianceKcal >= 0
                              ? `+${day.varianceKcal} vs pace`
                              : `${day.varianceKcal} vs pace`}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {day.deficitKcal !== null && day.targetDeficitKcal > 0 && (
                  <ProgressBar
                    progress={barRatio}
                    overLimit={isSurplus}
                    className="mt-2 !h-[5px]"
                    ariaLabel={`Deficit progress for ${day.label}`}
                  />
                )}
              </motion.li>
            );
          })}
        </ul>
      </GlassCard>
    </div>
  );
}

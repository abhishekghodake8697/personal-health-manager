'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GlassCard } from '@/components/ui/GlassCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { DeficitWeekMode, StepsHistorySummary } from '@/types/tracker';
import { GlassThemeDefinition, getGlassTheme, DEFAULT_GLASS_THEME } from '@/lib/themes';

interface StepsScreenProps {
  summary: StepsHistorySummary;
  mode: DeficitWeekMode;
  weekOffset: number;
  isSyncingSteps: boolean;
  theme?: GlassThemeDefinition;
  onChangeMode: (mode: DeficitWeekMode) => void;
  onChangeWeekOffset: (offset: number) => void;
  onSyncSteps: () => Promise<void>;
}

export function StepsScreen({
  summary,
  mode,
  weekOffset,
  isSyncingSteps,
  theme = getGlassTheme(DEFAULT_GLASS_THEME),
  onChangeMode,
  onChangeWeekOffset,
  onSyncSteps,
}: StepsScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const [chartMounted, setChartMounted] = useState(false);

  useEffect(() => {
    setChartMounted(true);
  }, []);

  const averageRatio =
    summary.stepGoal > 0 ? summary.weeklyAverageSteps / summary.stepGoal : 0;

  const orderedDays =
    mode === 'rolling7' ? [...summary.days].reverse() : summary.days;

  const chartData = summary.days.map((day) => ({
    name: day.shortDay,
    label: day.label,
    steps: day.steps,
    milestone10kMet: day.milestone10kMet,
    isFuture: day.isFuture,
  }));

  const maxChartSteps = Math.max(
    summary.stepGoal,
    ...summary.days.map((d) => d.steps),
    1000,
  );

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
            aria-label="Previous week steps"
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
            aria-label="Next week steps"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <GlassCard delay={0}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-[13px] font-medium text-white/65">
                Weekly average steps
              </p>
              {summary.weeklyAverageSteps >= 10000 && (
                <span
                  aria-label="10,000 average steps milestone"
                  className="inline-flex items-center gap-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                >
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                  10k avg
                </span>
              )}
            </div>
            <div className="mt-1 text-[32px] font-bold leading-tight tracking-[-0.03em] text-white">
              <AnimatedNumber value={summary.weeklyAverageSteps} />
            </div>
            <p className="mt-0.5 text-[12px] text-white/60 tabular-nums">
              Goal {summary.stepGoal.toLocaleString('en-US')}/day ·{' '}
              {summary.loggedDaysCount}/{summary.elapsedDaysCount} days tracked
            </p>
          </div>

          <button
            type="button"
            onClick={() => void onSyncSteps()}
            disabled={isSyncingSteps}
            aria-label="Sync Health Connect steps"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.05] text-white/75 hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncingSteps ? 'animate-spin' : ''}`}
            />
          </button>
        </div>

        <ProgressBar
          progress={averageRatio}
          className="mt-3"
          ariaLabel="Weekly average steps progress"
        />

        <div className="mt-3 h-[115px] w-full">
          {chartMounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
              >
                <XAxis
                  dataKey="name"
                  stroke="rgba(255,255,255,0.35)"
                  tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, Math.ceil(maxChartSteps * 1.1)]}
                  stroke="rgba(255,255,255,0.35)"
                  tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                  }
                />
                <ReferenceLine
                  y={summary.stepGoal}
                  stroke={theme.accentLight}
                  strokeOpacity={0.45}
                  strokeDasharray="3 3"
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.08)' }}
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
                  labelFormatter={(_label, payload) => {
                    const row = payload?.[0]?.payload as
                      | { label?: string }
                      | undefined;
                    return row?.label ?? String(_label);
                  }}
                  formatter={(value) => [
                    `${Number(value).toLocaleString('en-US')} steps`,
                    'Steps',
                  ]}
                />
                <Bar
                  dataKey="steps"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={
                        entry.isFuture
                          ? 'rgba(255,255,255,0.08)'
                          : entry.milestone10kMet
                            ? '#34d399'
                            : entry.steps > 0
                              ? theme.chartFill
                              : 'rgba(255,255,255,0.12)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full rounded-[10px] bg-black/20" />
          )}
        </div>
      </GlassCard>

      <div className="grid grid-cols-2 gap-2.5">
        <GlassCard delay={0.04}>
          <p className="text-[12px] font-medium text-white/65">Weekly total</p>
          <div className="mt-1 text-[22px] font-bold leading-none tracking-[-0.03em] text-white">
            <AnimatedNumber value={summary.totalWeeklySteps} />
          </div>
          <p className="mt-2 text-[11px] text-white/50 tabular-nums">
            Across {summary.loggedDaysCount} active days
          </p>
        </GlassCard>

        <GlassCard delay={0.07}>
          <p className="text-[12px] font-medium text-white/65">
            10k milestones
          </p>
          <div className="mt-1 text-[22px] font-bold leading-none tracking-[-0.03em] text-white">
            <AnimatedNumber value={summary.days10kMetCount} suffix=" days" />
          </div>
          <p className="mt-2 text-[11px] text-white/50 tabular-nums">
            {summary.daysGoalMetCount} of {summary.elapsedDaysCount} hit{' '}
            {summary.stepGoal.toLocaleString('en-US')}
          </p>
        </GlassCard>
      </div>

      <GlassCard delay={0.1}>
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-white/65">
            Daily steps log
          </p>
          <span className="text-[11px] text-white/50 tabular-nums">
            Goal {summary.stepGoal.toLocaleString('en-US')}
          </span>
        </div>

        <ul className="mt-2.5 space-y-2">
          {orderedDays.map((day, idx) => {
            const barRatio =
              summary.stepGoal > 0 ? day.steps / summary.stepGoal : 0;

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
                          Today
                        </span>
                      )}
                      {day.milestone10kMet && (
                        <span
                          aria-label={`10,000 steps milestone completed on ${day.label}`}
                          className="inline-flex items-center gap-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                        >
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                          10k
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/50">
                      {day.isFuture
                        ? 'Upcoming day'
                        : day.source === 'health_connect'
                          ? 'Health Connect'
                          : day.source === 'manual'
                            ? 'Manual entry'
                            : 'No steps recorded'}
                    </p>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    {day.isFuture ? (
                      <span className="text-[13px] font-medium text-white/35">
                        —
                      </span>
                    ) : (
                      <p className="text-[14px] font-semibold text-white">
                        {day.steps.toLocaleString('en-US')}
                      </p>
                    )}
                  </div>
                </div>

                {!day.isFuture && (
                  <ProgressBar
                    progress={barRatio}
                    className="mt-2 !h-[5px]"
                    ariaLabel={`Step progress for ${day.label}`}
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

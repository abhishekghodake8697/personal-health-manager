'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Flame,
  Scale,
  Send,
} from 'lucide-react';
import {
  ActionButton,
  GlassCard,
} from '@/components/ui/GlassCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { NotificationPermissionState } from '@/lib/notifications';
import {
  DeficitWeekMode,
  WeeklyNotificationSettings,
  WeeklyOverviewSummary,
} from '@/types/tracker';

interface WeeklyOverviewScreenProps {
  summary: WeeklyOverviewSummary;
  weeklyLossKg: number;
  mode: DeficitWeekMode;
  weekOffset: number;
  onChangeMode: (mode: DeficitWeekMode) => void;
  onChangeWeekOffset: (offset: number) => void;
  notificationSettings: WeeklyNotificationSettings;
  notificationPermission: NotificationPermissionState;
  onUpdateNotificationSettings: (
    next: WeeklyNotificationSettings,
  ) => Promise<void> | void;
  onRequestNotificationPermission: () =>
    | Promise<NotificationPermissionState | void>
    | void;
  onSendTestNotification: () =>
    | Promise<{
        sent: boolean;
        permission: NotificationPermissionState;
      } | void>
    | void;
}

function formatTimeInputValue(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function WeeklyOverviewScreen({
  summary,
  weeklyLossKg,
  mode,
  weekOffset,
  onChangeMode,
  onChangeWeekOffset,
  notificationSettings,
  notificationPermission,
  onUpdateNotificationSettings,
  onRequestNotificationPermission,
  onSendTestNotification,
}: WeeklyOverviewScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);

  const orderedDays =
    mode === 'rolling7' ? [...summary.days].reverse() : summary.days;

  const targetWeekly = summary.weeklyTargetDeficitKcal;
  const deficitRatio =
    targetWeekly > 0 ? summary.totalDeficitKcal / targetWeekly : 0;
  const deltaVsTarget = summary.totalDeficitKcal - targetWeekly;

  const weightChangeLabel =
    summary.weightChangeKg !== null
      ? `${summary.weightChangeKg > 0 ? '+' : ''}${summary.weightChangeKg.toFixed(1)} kg`
      : summary.weighInsCount === 1
        ? '1 weigh-in'
        : 'No weigh-ins';

  const weightDeltaTone =
    summary.weightChangeKg === null
      ? 'text-white/55'
      : summary.weightChangeKg <= 0
        ? 'text-emerald-300'
        : 'text-rose-300';

  const fatChangePrefix = summary.estimatedFatChangeKg > 0 ? '+' : '';
  const timeValue = formatTimeInputValue(
    notificationSettings.hour,
    notificationSettings.minute,
  );

  async function handleToggleNotifications() {
    setTestFeedback(null);
    const nextEnabled = !notificationSettings.enabled;
    await onUpdateNotificationSettings({
      ...notificationSettings,
      enabled: nextEnabled,
    });
  }

  async function handleTimeChange(rawTime: string) {
    const match = /^(\d{2}):(\d{2})$/.exec(rawTime);
    if (!match) return;
    const hour = Math.max(0, Math.min(23, Number(match[1])));
    const minute = Math.max(0, Math.min(59, Number(match[2])));
    setTestFeedback(null);
    await onUpdateNotificationSettings({
      ...notificationSettings,
      hour,
      minute,
    });
  }

  async function handleTestNotification() {
    setIsSendingTest(true);
    setTestFeedback(null);
    try {
      const result = await onSendTestNotification();
      if (!result) {
        setTestFeedback('Test notification requested.');
      } else if (result.sent) {
        setTestFeedback(
          'Test Sunday notification arriving in 2 seconds — tap it to open Weekly Overview.',
        );
      } else if (result.permission === 'unsupported') {
        setTestFeedback(
          'Previewing in browser: Sunday notifications trigger natively in the Android APK.',
        );
      } else {
        setTestFeedback(
          'Notification permission is blocked on Android. Allow notifications in app settings.',
        );
      }
    } finally {
      setIsSendingTest(false);
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-0.5">
          {(
            [
              { id: 'calendar_week', label: 'Mon–Sun' },
              { id: 'rolling7', label: 'Last 7d' },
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
                  active ? 'text-white' : 'text-white/65 hover:text-white'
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
            aria-label="Previous overview week"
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
            aria-label="Next overview week"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Hero snapshot */}
      <GlassCard delay={0}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[13px] font-medium text-white/70">
              Weekly progress summary
            </p>
            <p className="text-[11px] text-white/45 tabular-nums">
              {summary.calorieLoggedDaysCount} of {summary.elapsedDaysCount} cal days ·{' '}
              {summary.weighInsCount} weigh-in
              {summary.weighInsCount === 1 ? '' : 's'}
            </p>
          </div>
          <span
            style={{ color: 'var(--accent-light)' }}
            className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold"
          >
            Sunday recap
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-[12px] border border-white/[0.08] bg-black/25 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-white/55">
              <Scale className="h-3 w-3" />
              <span>Weight</span>
            </div>
            <p className="mt-1 text-[17px] font-bold leading-tight text-white tabular-nums">
              {summary.latestWeightKg !== null
                ? `${summary.latestWeightKg.toFixed(1)} kg`
                : '—'}
            </p>
            <p className={`mt-1 text-[11px] font-medium tabular-nums ${weightDeltaTone}`}>
              {weightChangeLabel}
            </p>
          </div>

          <div className="rounded-[12px] border border-white/[0.08] bg-black/25 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-white/55">
              <Flame className="h-3 w-3" />
              <span>Deficit</span>
            </div>
            <div className="mt-1 text-[17px] font-bold leading-tight text-white tabular-nums">
              {summary.totalDeficitKcal > 0 ? '+' : ''}
              <AnimatedNumber value={summary.totalDeficitKcal} />
            </div>
            <p className="mt-1 text-[11px] text-white/55 tabular-nums">
              {summary.atGoalWeight
                ? 'Maint mode'
                : `${deltaVsTarget >= 0 ? '+' : ''}${deltaVsTarget.toLocaleString('en-US')} kcal`}
            </p>
          </div>

          <div className="rounded-[12px] border border-white/[0.08] bg-black/25 p-2.5">
            <div className="flex items-center gap-1 text-[11px] text-white/55">
              <Footprints className="h-3 w-3" />
              <span>Avg steps</span>
            </div>
            <div className="mt-1 text-[17px] font-bold leading-tight text-white tabular-nums">
              <AnimatedNumber value={summary.averageSteps} />
            </div>
            <p className="mt-1 text-[11px] text-emerald-300 tabular-nums">
              {summary.days10kMet}d 10k+
            </p>
          </div>
        </div>
      </GlassCard>

      {/* Deficit & energy balance */}
      <GlassCard delay={0.04}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-white/70">
            Calorie &amp; deficit pace
          </p>
          <span className="text-[11px] text-white/55 tabular-nums">
            Goal {targetWeekly.toLocaleString('en-US')} kcal ({weeklyLossKg} kg/wk)
          </span>
        </div>

        <ProgressBar
          progress={deficitRatio}
          overLimit={summary.totalDeficitKcal < 0}
          className="mt-2.5"
          ariaLabel="Weekly calorie deficit progress"
        />

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-[10px] border border-white/[0.06] bg-black/20 px-2 py-2">
            <p className="text-[10px] text-white/50">Avg intake</p>
            <p className="mt-0.5 text-[13px] font-semibold text-white tabular-nums">
              {summary.averageIntakeKcal !== null
                ? `${summary.averageIntakeKcal.toLocaleString('en-US')}`
                : '—'}
            </p>
          </div>
          <div className="rounded-[10px] border border-white/[0.06] bg-black/20 px-2 py-2">
            <p className="text-[10px] text-white/50">Avg deficit</p>
            <p className="mt-0.5 text-[13px] font-semibold text-white tabular-nums">
              {summary.averageDeficitKcal !== null
                ? `${summary.averageDeficitKcal > 0 ? '+' : ''}${summary.averageDeficitKcal.toLocaleString('en-US')}`
                : '—'}
            </p>
          </div>
          <div className="rounded-[10px] border border-white/[0.06] bg-black/20 px-2 py-2">
            <p className="text-[10px] text-white/50">Est. fat</p>
            <p
              className={`mt-0.5 text-[13px] font-semibold tabular-nums ${
                summary.estimatedFatChangeKg <= 0
                  ? 'text-emerald-300'
                  : 'text-rose-300'
              }`}
            >
              {fatChangePrefix}
              {summary.estimatedFatChangeKg.toFixed(2)} kg
            </p>
          </div>
        </div>
      </GlassCard>

      {/* Weight & Steps overview */}
      <div className="grid grid-cols-2 gap-2.5">
        <GlassCard delay={0.07}>
          <p className="text-[12px] font-medium text-white/65">
            Goal trajectory
          </p>
          <p className="mt-1 text-[18px] font-bold leading-tight text-white tabular-nums">
            {summary.atGoalWeight
              ? 'At goal'
              : `${summary.distanceToGoalKg.toFixed(1)} kg left`}
          </p>
          <p className="mt-1.5 text-[11px] text-white/55 tabular-nums">
            7d trend:{' '}
            {summary.trendWeightKg !== null
              ? `${summary.trendWeightKg.toFixed(1)} kg`
              : 'Need 3+ weights'}
          </p>
          <p className="mt-0.5 text-[11px] text-white/50 tabular-nums">
            {summary.projectedGoalDate
              ? `Est. ${summary.projectedGoalDate} (${summary.estimatedWeeksToGoal}w)`
              : summary.startWeightKg !== null && summary.latestWeightKg !== null
                ? `Week: ${summary.startWeightKg.toFixed(1)} → ${summary.latestWeightKg.toFixed(1)} kg`
                : 'Keep logging weight'}
          </p>
        </GlassCard>

        <GlassCard delay={0.1}>
          <p className="text-[12px] font-medium text-white/65">
            Steps consistency
          </p>
          <div className="mt-1 flex items-baseline gap-1 text-[18px] font-bold leading-tight text-white tabular-nums">
            <AnimatedNumber value={summary.daysStepGoalMet} />
            <span className="text-[12px] font-medium text-white/55">
              / {summary.elapsedDaysCount} goal days
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-white/55 tabular-nums">
            Total: {summary.totalSteps.toLocaleString('en-US')} steps
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-300 tabular-nums">
            10k milestone hit {summary.days10kMet} day
            {summary.days10kMet === 1 ? '' : 's'}
          </p>
        </GlassCard>
      </div>

      {/* Combined day-by-day log */}
      <GlassCard delay={0.13}>
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-white/70">
            Day-by-day recap
          </p>
          <span className="text-[11px] text-white/45 tabular-nums">
            Maint {summary.maintenanceKcal.toLocaleString('en-US')} kcal
          </span>
        </div>

        <ul className="mt-2.5 space-y-2">
          {orderedDays.map((day, idx) => (
            <motion.li
              key={day.date}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.22,
                      delay: Math.min(idx * 0.025, 0.18),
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
                        aria-label={`10,000 steps milestone on ${day.label}`}
                        className="inline-flex items-center gap-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                        10k
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-white/50 tabular-nums">
                    {day.isFuture
                      ? 'Upcoming day'
                      : [
                          day.weightKg !== null
                            ? `${day.weightKg.toFixed(1)} kg`
                            : 'No weight',
                          day.eatenKcal !== null
                            ? `${day.eatenKcal.toLocaleString('en-US')} kcal`
                            : 'No food',
                        ].join(' · ')}
                  </p>
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  {day.isFuture ? (
                    <span className="text-[12px] text-white/35">—</span>
                  ) : (
                    <>
                      <p
                        className={`text-[13px] font-semibold ${
                          day.deficitKcal === null
                            ? 'text-white/40'
                            : day.deficitKcal < 0
                              ? 'text-rose-400'
                              : 'text-white'
                        }`}
                      >
                        {day.deficitKcal === null
                          ? '—'
                          : `${day.deficitKcal > 0 ? '+' : ''}${day.deficitKcal.toLocaleString('en-US')} kcal`}
                      </p>
                      <p className="text-[11px] text-white/55">
                        {day.steps.toLocaleString('en-US')} steps
                      </p>
                    </>
                  )}
                </div>
              </div>
            </motion.li>
          ))}
        </ul>
      </GlassCard>

      {/* Sunday Notification Schedule */}
      <GlassCard delay={0.16}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {notificationSettings.enabled ? (
                <Bell
                  className="h-4 w-4 shrink-0"
                  style={{ color: 'var(--accent-light)' }}
                />
              ) : (
                <BellOff className="h-4 w-4 shrink-0 text-white/45" />
              )}
              <p className="text-[13px] font-semibold text-white">
                Sunday weekly notification
              </p>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-white/55">
              {notificationSettings.enabled
                ? `Scheduled every Sunday at ${timeValue}. Tap the notification to open this overview.`
                : 'Sunday weekly reminder is turned off.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={notificationSettings.enabled}
            aria-label="Enable Sunday weekly overview notification"
            onClick={() => void handleToggleNotifications()}
            style={
              notificationSettings.enabled
                ? { backgroundColor: 'var(--accent-primary)' }
                : undefined
            }
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-white/15 p-0.5 transition-colors ${
              notificationSettings.enabled ? '' : 'bg-white/10'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                notificationSettings.enabled
                  ? 'translate-x-5'
                  : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3 rounded-[12px] border border-white/[0.08] bg-black/25 px-3 py-2">
          <label
            htmlFor="sunday-reminder-time"
            className="text-[12px] font-medium text-white/75"
          >
            Sunday reminder time
          </label>
          <input
            id="sunday-reminder-time"
            aria-label="Sunday reminder time"
            type="time"
            value={timeValue}
            disabled={!notificationSettings.enabled}
            onChange={(e) => void handleTimeChange(e.target.value)}
            className="rounded-[8px] border border-white/15 bg-black/40 px-2.5 py-1 text-[12px] font-medium text-white tabular-nums disabled:opacity-45"
          />
        </div>

        {notificationSettings.enabled &&
          (notificationPermission === 'prompt' ||
            notificationPermission === 'denied') && (
            <div className="mt-2.5 rounded-[12px] border border-amber-400/25 bg-amber-500/10 p-2.5">
              <p className="text-[11px] text-amber-200">
                {notificationPermission === 'denied'
                  ? 'Notification permission is denied. Enable notifications in Android Settings so Sunday recaps appear.'
                  : 'Allow notification access so your Sunday weekly overview appears automatically.'}
              </p>
              {notificationPermission === 'prompt' && (
                <ActionButton
                  variant="ghost"
                  onClick={() => void onRequestNotificationPermission()}
                  className="mt-2 !min-h-[36px] !py-1.5 !text-[12px]"
                >
                  Allow Sunday notifications
                </ActionButton>
              )}
            </div>
          )}

        <div className="mt-3">
          <ActionButton
            variant="ghost"
            disabled={isSendingTest}
            onClick={() => void handleTestNotification()}
            className="flex items-center justify-center gap-1.5 !min-h-[38px] !py-2 !text-[12px]"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {isSendingTest
                ? 'Scheduling test...'
                : 'Send test weekly notification'}
            </span>
          </ActionButton>
        </div>

        {testFeedback && (
          <p className="mt-2 text-[11px] text-white/70">{testFeedback}</p>
        )}
      </GlassCard>
    </div>
  );
}

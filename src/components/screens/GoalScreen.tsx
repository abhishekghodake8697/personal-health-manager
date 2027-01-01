'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ActionButton, GlassCard } from '@/components/ui/GlassCard';
import {
  ACTIVITY_LABELS,
  calculateAdaptiveMaintenance,
  calculateDailyTarget,
} from '@/lib/calculations';
import {
  ActivityLevel,
  CalorieEntry,
  Sex,
  UserProfile,
  WeightEntry,
} from '@/types/tracker';
import { addDays } from '@/lib/date';

interface GoalScreenProps {
  profile: UserProfile;
  weightEntries: WeightEntry[];
  calorieEntries: CalorieEntry[];
  todayDate: string;
  onSaveProfile: (next: UserProfile) => void;
}

const RATE_PRESETS = [0.25, 0.5, 0.75, 1.0];
const ACTIVITY_OPTIONS: ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

export function GoalScreen({
  profile,
  weightEntries,
  calorieEntries,
  todayDate,
  onSaveProfile,
}: GoalScreenProps) {
  const [currentWeight, setCurrentWeight] = useState(
    profile.currentWeightKg.toFixed(1),
  );
  const [goalWeight, setGoalWeight] = useState(profile.goalWeightKg.toFixed(1));
  const [weeklyLoss, setWeeklyLoss] = useState(String(profile.weeklyLossKg));
  const [stepGoal, setStepGoal] = useState(String(profile.stepGoal));
  const [heightCm, setHeightCm] = useState(String(profile.heightCm));
  const [age, setAge] = useState(String(profile.age));
  const [sex, setSex] = useState<Sex>(profile.sex);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    profile.activityLevel,
  );
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setCurrentWeight(profile.currentWeightKg.toFixed(1));
    setGoalWeight(profile.goalWeightKg.toFixed(1));
    setWeeklyLoss(String(profile.weeklyLossKg));
    setStepGoal(String(profile.stepGoal));
    setHeightCm(String(profile.heightCm));
    setAge(String(profile.age));
    setSex(profile.sex);
    setActivityLevel(profile.activityLevel);
  }, [profile]);

  const draftProfile = useMemo<UserProfile>(() => {
    const cw = Number.parseFloat(currentWeight);
    const gw = Number.parseFloat(goalWeight);
    const wl = Number.parseFloat(weeklyLoss);
    const sg = Number.parseInt(stepGoal, 10);
    const ht = Number.parseFloat(heightCm);
    const ag = Number.parseInt(age, 10);

    return {
      ...profile,
      currentWeightKg: Number.isFinite(cw) && cw > 25 ? cw : profile.currentWeightKg,
      goalWeightKg: Number.isFinite(gw) && gw > 25 ? gw : profile.goalWeightKg,
      weeklyLossKg: Number.isFinite(wl) && wl >= 0 ? wl : profile.weeklyLossKg,
      stepGoal: Number.isFinite(sg) && sg >= 500 ? sg : profile.stepGoal,
      heightCm: Number.isFinite(ht) && ht >= 100 ? ht : profile.heightCm,
      age: Number.isFinite(ag) && ag >= 13 ? ag : profile.age,
      sex,
      activityLevel,
    };
  }, [
    currentWeight,
    goalWeight,
    weeklyLoss,
    stepGoal,
    heightCm,
    age,
    sex,
    activityLevel,
    profile,
  ]);

  const preview = useMemo(() => {
    const adaptive = calculateAdaptiveMaintenance({
      profile: draftProfile,
      weightEntries,
      calorieEntries,
      endDate: addDays(todayDate, -1),
    });
    return calculateDailyTarget({
      maintenanceKcal: adaptive.maintenanceKcal,
      maintenanceSource: adaptive.source,
      sex: draftProfile.sex,
      currentWeightKg: draftProfile.currentWeightKg,
      goalWeightKg: draftProfile.goalWeightKg,
      weeklyLossKg: draftProfile.weeklyLossKg,
    });
  }, [draftProfile, weightEntries, calorieEntries, todayDate]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextStarting =
      draftProfile.currentWeightKg !== profile.currentWeightKg &&
      profile.startingWeightKg === profile.currentWeightKg
        ? draftProfile.currentWeightKg
        : profile.startingWeightKg;

    onSaveProfile({
      ...draftProfile,
      startingWeightKg: nextStarting,
      updatedAt: new Date().toISOString(),
    });
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1600);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      <GlassCard delay={0} className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="goal-current-weight"
              className="mb-1 block text-[12px] font-medium text-white/65"
            >
              Current weight (kg)
            </label>
            <input
              id="goal-current-weight"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="25"
              max="350"
              value={currentWeight}
              onChange={(e) => setCurrentWeight(e.target.value)}
              className="glass-input h-[40px] w-full rounded-[11px] px-3 text-[15px] font-medium tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="goal-target-weight"
              className="mb-1 block text-[12px] font-medium text-white/65"
            >
              Goal weight (kg)
            </label>
            <input
              id="goal-target-weight"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="25"
              max="350"
              value={goalWeight}
              onChange={(e) => setGoalWeight(e.target.value)}
              className="glass-input h-[40px] w-full rounded-[11px] px-3 text-[15px] font-medium tabular-nums"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="goal-weekly-loss"
            className="mb-1 block text-[12px] font-medium text-white/65"
          >
            Weekly loss rate (kg/week)
          </label>
          <div className="mb-1.5 grid grid-cols-4 gap-1.5">
            {RATE_PRESETS.map((rate) => {
              const active = Number.parseFloat(weeklyLoss) === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setWeeklyLoss(String(rate))}
                  style={
                    active
                      ? { backgroundColor: 'var(--accent-primary)' }
                      : undefined
                  }
                  className={`h-8 rounded-[9px] text-[12px] font-medium transition-colors tabular-nums ${
                    active
                      ? 'text-white'
                      : 'border border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/[0.09]'
                  }`}
                >
                  {rate} kg
                </button>
              );
            })}
          </div>
          <input
            id="goal-weekly-loss"
            type="number"
            inputMode="decimal"
            step="0.05"
            min="0"
            max="2.5"
            value={weeklyLoss}
            onChange={(e) => setWeeklyLoss(e.target.value)}
            className="glass-input h-[40px] w-full rounded-[11px] px-3 text-[15px] font-medium tabular-nums"
          />
        </div>

        <div>
          <label
            htmlFor="goal-step-goal"
            className="mb-1 block text-[12px] font-medium text-white/65"
          >
            Daily step goal
          </label>
          <input
            id="goal-step-goal"
            type="number"
            inputMode="numeric"
            min="500"
            max="100000"
            step="500"
            value={stepGoal}
            onChange={(e) => setStepGoal(e.target.value)}
            className="glass-input h-[40px] w-full rounded-[11px] px-3 text-[15px] font-medium tabular-nums"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="goal-height"
              className="mb-1 block text-[12px] font-medium text-white/65"
            >
              Height (cm)
            </label>
            <input
              id="goal-height"
              type="number"
              inputMode="numeric"
              min="100"
              max="250"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="glass-input h-[40px] w-full rounded-[11px] px-3 text-[15px] font-medium tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="goal-age"
              className="mb-1 block text-[12px] font-medium text-white/65"
            >
              Age
            </label>
            <input
              id="goal-age"
              type="number"
              inputMode="numeric"
              min="13"
              max="110"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="glass-input h-[40px] w-full rounded-[11px] px-3 text-[15px] font-medium tabular-nums"
            />
          </div>
        </div>

        <div>
          <span className="mb-1 block text-[12px] font-medium text-white/65">
            Sex
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(['male', 'female'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSex(option)}
                style={
                  sex === option
                    ? { backgroundColor: 'var(--accent-primary)' }
                    : undefined
                }
                className={`h-9 rounded-[10px] text-[13px] font-medium capitalize transition-colors ${
                  sex === option
                    ? 'text-white'
                    : 'border border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/[0.09]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1 block text-[12px] font-medium text-white/65">
            Activity level
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {ACTIVITY_OPTIONS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setActivityLevel(level)}
                style={
                  activityLevel === level
                    ? { backgroundColor: 'var(--accent-primary)' }
                    : undefined
                }
                className={`h-8 rounded-[9px] px-2 text-[11px] font-medium transition-colors ${
                  activityLevel === level
                    ? 'text-white'
                    : 'border border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/[0.09]'
                }`}
              >
                {ACTIVITY_LABELS[level]}
              </button>
            ))}
          </div>
        </div>
      </GlassCard>

      <GlassCard delay={0.05} className="space-y-2 !py-3">
        <div className="flex items-center justify-between text-[12px] text-white/70 tabular-nums">
          <span>
            Maintenance: <strong className="text-white">{preview.maintenanceKcal.toLocaleString('en-US')}</strong> kcal
          </span>
          <span>
            Daily target: <strong className="text-white">{preview.targetKcal.toLocaleString('en-US')}</strong> kcal
          </span>
        </div>

        {preview.atGoalWeight && (
          <div
            style={{ color: 'var(--accent-light)' }}
            className="flex items-start gap-2 text-[12px]"
          >
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              At or below goal weight — daily target automatically switches to
              maintenance.
            </span>
          </div>
        )}

        {preview.isFloorClamped && (
          <div className="flex items-start gap-2 text-[12px] text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Target floored at {preview.safetyFloorKcal} kcal ({sex} safety
              floor). Achievable rate: {preview.achievableWeeklyLossKg} kg/week.
            </span>
          </div>
        )}

        {preview.exceedsOnePercentPerWeek && (
          <div className="flex items-start gap-2 text-[12px] text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Warning: {draftProfile.weeklyLossKg} kg/week exceeds 1% of body
              weight per week ({preview.onePercentLimitKg} kg/week).
            </span>
          </div>
        )}
      </GlassCard>

      <ActionButton type="submit">
        {savedFlash ? 'Goal saved ✓' : 'Save goal'}
      </ActionButton>
    </form>
  );
}

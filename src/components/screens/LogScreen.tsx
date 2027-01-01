'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ActionButton, GlassCard } from '@/components/ui/GlassCard';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { addDays, formatShortDate } from '@/lib/date';
import { CalorieEntry, StepEntry, StepSource } from '@/types/tracker';
import { StepsAvailabilityState } from '@/lib/steps';

interface LogScreenProps {
  selectedDate: string;
  todayDate: string;
  onSelectDate: (date: string) => void;
  currentWeightValue: number | null;
  fallbackWeight: number;
  calorieEntries: CalorieEntry[];
  stepEntry: StepEntry | null;
  healthStatus: StepsAvailabilityState;
  isSyncingSteps: boolean;
  onSaveWeight: (date: string, weightKg: number) => void;
  onAddCalories: (date: string, calories: number, foodName?: string) => void;
  onUpdateCalories: (id: string, calories: number, foodName?: string) => void;
  onDeleteCalories: (id: string) => void;
  onRequestStepsPermission: () => Promise<void>;
  onSyncSteps: () => Promise<void>;
  onSaveManualSteps: (date: string, steps: number) => void;
}

export function LogScreen({
  selectedDate,
  todayDate,
  onSelectDate,
  currentWeightValue,
  fallbackWeight,
  calorieEntries,
  stepEntry,
  healthStatus,
  isSyncingSteps,
  onSaveWeight,
  onAddCalories,
  onUpdateCalories,
  onDeleteCalories,
  onRequestStepsPermission,
  onSyncSteps,
  onSaveManualSteps,
}: LogScreenProps) {
  const prefersReducedMotion = useReducedMotion();

  const [weightInput, setWeightInput] = useState<string>(
    (currentWeightValue ?? fallbackWeight).toFixed(1),
  );
  const [weightSavedFlash, setWeightSavedFlash] = useState(false);

  const [foodInput, setFoodInput] = useState('');
  const [caloriesInput, setCaloriesInput] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFood, setEditFood] = useState('');
  const [editCalories, setEditCalories] = useState('');

  const [showManualSteps, setShowManualSteps] = useState(false);
  const [manualStepsInput, setManualStepsInput] = useState('');

  useEffect(() => {
    const val = currentWeightValue ?? fallbackWeight;
    setWeightInput(val.toFixed(1));
  }, [selectedDate, currentWeightValue, fallbackWeight]);

  useEffect(() => {
    if (stepEntry) {
      setManualStepsInput(String(stepEntry.steps));
    } else {
      setManualStepsInput('');
    }
  }, [selectedDate, stepEntry]);

  const activeEntries = calorieEntries
    .filter((e) => !e.deletedAt && e.date === selectedDate)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const dayTotalKcal = activeEntries.reduce((sum, e) => sum + e.calories, 0);

  function handleWeightSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number.parseFloat(weightInput);
    if (!Number.isFinite(parsed) || parsed < 25 || parsed > 350) return;
    onSaveWeight(selectedDate, Number(parsed.toFixed(1)));
    setWeightSavedFlash(true);
    setTimeout(() => setWeightSavedFlash(false), 1600);
  }

  function handleCaloriesSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number.parseInt(caloriesInput, 10);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 15000) return;
    const trimmedFood = foodInput.trim();
    onAddCalories(selectedDate, parsed, trimmedFood || undefined);
    setFoodInput('');
    setCaloriesInput('');
  }

  function startEditing(entry: CalorieEntry) {
    setEditingId(entry.id);
    setEditFood(entry.foodName ?? '');
    setEditCalories(String(entry.calories));
  }

  function handleSaveEdit(id: string) {
    const parsed = Number.parseInt(editCalories, 10);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 15000) return;
    onUpdateCalories(id, parsed, editFood.trim() || undefined);
    setEditingId(null);
  }

  function handleManualStepsSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number.parseInt(manualStepsInput, 10);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 200000) return;
    onSaveManualSteps(selectedDate, parsed);
    setShowManualSteps(false);
  }

  const isToday = selectedDate === todayDate;
  const isYesterday = selectedDate === addDays(todayDate, -1);
  const dateLabel = isToday
    ? 'Today'
    : isYesterday
      ? 'Yesterday'
      : formatShortDate(selectedDate);

  const stepSourceLabel = getStepSourceLabel(stepEntry?.source, healthStatus);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[12px] font-medium text-white/55">
          Logging date
        </span>
        <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-1.5 py-0.5">
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, -1))}
            aria-label="Previous day"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[76px] text-center text-[12px] font-medium text-white">
            {dateLabel}
          </span>
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, 1))}
            disabled={isToday}
            aria-label="Next day"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <GlassCard delay={0}>
        <form onSubmit={handleWeightSubmit} className="space-y-2.5">
          <label
            htmlFor="log-weight-input"
            className="block text-[13px] font-medium text-white/65"
          >
            Weight (kg)
          </label>
          <input
            id="log-weight-input"
            type="number"
            inputMode="decimal"
            step="0.1"
            min="25"
            max="350"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            className="glass-input h-[42px] w-full rounded-[12px] px-3.5 text-[16px] font-medium tabular-nums"
            placeholder="84.0"
          />
          <ActionButton type="submit">
            {weightSavedFlash ? 'Saved weight ✓' : 'Save weight'}
          </ActionButton>
        </form>
      </GlassCard>

      <GlassCard delay={0.05}>
        <form onSubmit={handleCaloriesSubmit} className="space-y-2.5">
          <div>
            <label
              htmlFor="log-food-input"
              className="mb-1.5 block text-[13px] font-medium text-white/65"
            >
              Food (optional name)
            </label>
            <input
              id="log-food-input"
              type="text"
              value={foodInput}
              onChange={(e) => setFoodInput(e.target.value)}
              className="glass-input h-[42px] w-full rounded-[12px] px-3.5 text-[15px]"
              placeholder="Lunch"
              maxLength={80}
            />
          </div>

          <div>
            <label
              htmlFor="log-calories-input"
              className="mb-1.5 block text-[13px] font-medium text-white/65"
            >
              Calories (kcal)
            </label>
            <input
              id="log-calories-input"
              type="number"
              inputMode="numeric"
              min="1"
              max="15000"
              required
              value={caloriesInput}
              onChange={(e) => setCaloriesInput(e.target.value)}
              className="glass-input h-[42px] w-full rounded-[12px] px-3.5 text-[16px] font-medium tabular-nums"
              placeholder="520"
            />
          </div>

          <ActionButton type="submit">Add calories</ActionButton>
        </form>
      </GlassCard>

      <GlassCard delay={0.09}>
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-white/65">
            {isToday ? "Today's calorie log" : `Calorie log (${dateLabel})`}
          </p>
          <span className="text-[13px] font-semibold text-white tabular-nums">
            {dayTotalKcal.toLocaleString('en-US')} kcal
          </span>
        </div>

        {activeEntries.length === 0 ? (
          <p className="mt-2.5 text-[12px] text-white/45">
            No calorie entries logged for {dateLabel.toLowerCase()} yet.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            <AnimatePresence initial={false}>
              {activeEntries.map((entry) => {
                const isEditing = editingId === entry.id;
                return (
                  <motion.li
                    key={entry.id}
                    layout={!prefersReducedMotion}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: -6 }
                    }
                    transition={{ duration: 0.18 }}
                    className="rounded-[12px] border border-white/[0.08] bg-black/25 p-2.5"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-5 gap-2">
                          <input
                            type="text"
                            aria-label="Edit food name"
                            value={editFood}
                            onChange={(e) => setEditFood(e.target.value)}
                            placeholder="Food name"
                            className="glass-input col-span-3 h-9 rounded-[10px] px-2.5 text-[13px]"
                          />
                          <input
                            type="number"
                            inputMode="numeric"
                            aria-label="Edit calories"
                            value={editCalories}
                            onChange={(e) => setEditCalories(e.target.value)}
                            className="glass-input col-span-2 h-9 rounded-[10px] px-2.5 text-[13px] tabular-nums"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex h-8 items-center gap-1 rounded-[9px] border border-white/10 px-2.5 text-[12px] text-white/75 hover:bg-white/10"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(entry.id)}
                            className="theme-btn-primary inline-flex h-8 items-center gap-1 rounded-[9px] px-2.5 text-[12px] font-semibold"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-medium text-white">
                            {entry.foodName || 'Calories'}
                          </p>
                          <p
                            style={{ color: 'var(--accent-light)' }}
                            className="text-[12px] tabular-nums"
                          >
                            {entry.calories.toLocaleString('en-US')} kcal
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditing(entry)}
                            aria-label={`Edit ${entry.foodName || 'entry'}`}
                            className="flex h-8 w-8 items-center justify-center rounded-[9px] text-white/60 hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCalories(entry.id)}
                            aria-label={`Delete ${entry.foodName || 'entry'}`}
                            className="flex h-8 w-8 items-center justify-center rounded-[9px] text-white/60 hover:bg-rose-500/20 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </GlassCard>

      <GlassCard delay={0.13}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-[13px] font-medium text-white/65">
                Steps from this phone
              </p>
              {(stepEntry?.steps ?? 0) >= 10000 && (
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
            <div className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.03em] text-white">
              <AnimatedNumber value={stepEntry?.steps ?? 0} />
            </div>
            <p className="mt-0.5 text-[12px] text-white/55">{stepSourceLabel}</p>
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

        <div className="mt-3 flex flex-wrap gap-2">
          {healthStatus === 'permission_required' && (
            <button
              type="button"
              onClick={() => void onRequestStepsPermission()}
              className="theme-btn-primary min-h-[38px] flex-1 rounded-[10px] px-3 text-[12px] font-semibold"
            >
              Allow Health Connect
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowManualSteps((v) => !v)}
            className="min-h-[38px] rounded-[10px] border border-white/10 bg-white/[0.05] px-3 text-[12px] font-medium text-white/80 hover:bg-white/[0.09]"
          >
            {showManualSteps ? 'Hide manual entry' : 'Manual fallback'}
          </button>
        </div>

        {showManualSteps && (
          <form onSubmit={handleManualStepsSubmit} className="mt-2.5 flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="200000"
              aria-label="Manual steps count"
              value={manualStepsInput}
              onChange={(e) => setManualStepsInput(e.target.value)}
              placeholder="6420"
              className="glass-input h-9 flex-1 rounded-[10px] px-3 text-[14px] tabular-nums"
            />
            <button
              type="submit"
              className="theme-btn-primary h-9 rounded-[10px] px-3.5 text-[13px] font-semibold"
            >
              Save
            </button>
          </form>
        )}
      </GlassCard>
    </div>
  );
}

function getStepSourceLabel(
  source: StepSource | undefined,
  healthStatus: StepsAvailabilityState,
): string {
  if (source === 'health_connect') {
    return 'Synced with Health Connect & live sensor';
  }
  if (source === 'manual') return 'Manual entry';
  if (healthStatus === 'permission_required') {
    return 'Health Connect permission required';
  }
  if (healthStatus === 'unavailable') {
    return 'Health Connect unavailable — use manual fallback';
  }
  if (healthStatus === 'granted') return 'Live sync active (Health Connect)';
  return 'Syncing on open and resume';
}

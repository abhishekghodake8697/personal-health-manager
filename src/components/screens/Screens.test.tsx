// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TodayScreen } from '@/components/screens/TodayScreen';
import { LogScreen } from '@/components/screens/LogScreen';
import { GoalScreen } from '@/components/screens/GoalScreen';
import { ProgressScreen } from '@/components/screens/ProgressScreen';
import {
  CalorieEntry,
  ProgressSummary,
  TodaySummary,
  UserProfile,
} from '@/types/tracker';

afterEach(() => {
  cleanup();
});

const sampleProfile: UserProfile = {
  heightCm: 175,
  age: 30,
  sex: 'male',
  activityLevel: 'light',
  startingWeightKg: 86.0,
  currentWeightKg: 84.0,
  goalWeightKg: 75.0,
  weeklyLossKg: 0.75,
  stepGoal: 10000,
  updatedAt: '2026-12-27T08:00:00.000Z',
};

describe('Screens behavior & requirements', () => {
  it('renders Today screen with provisional deficit marker and key metrics', () => {
    const summary: TodaySummary = {
      date: '2026-12-27',
      eatenKcal: 1240,
      caloriesLeftKcal: 535,
      targetKcal: 1775,
      maintenanceKcal: 2600,
      maintenanceSource: 'adaptive',
      requiredDeficitKcal: 825,
      effectiveDeficitKcal: 825,
      actualDeficitKcal: 1360,
      isActualDeficitProvisional: true,
      currentWeightKg: 84.0,
      trendWeightKg: 84.2,
      stepsToday: 6420,
      stepGoal: 10000,
      isFloorClamped: false,
      achievableWeeklyLossKg: 0.75,
      exceedsOnePercentPerWeek: false,
      onePercentLimitKg: 0.84,
      atGoalWeight: false,
    };

    render(<TodayScreen summary={summary} weeklyLossKg={0.75} />);
    expect(screen.getByText('Calories left today')).toBeInTheDocument();
    expect(screen.getByText(/1,240 eaten of 1,775 target/)).toBeInTheDocument();
    expect(screen.getByText('Provisional')).toBeInTheDocument();
    expect(screen.getByText(/Day not finished yet/)).toBeInTheDocument();
  });

  it('supports adding, editing, deleting calories and manual step fallback on Log screen', () => {
    const onSaveWeight = vi.fn();
    const onAddCalories = vi.fn();
    const onUpdateCalories = vi.fn();
    const onDeleteCalories = vi.fn();
    const onSaveManualSteps = vi.fn();

    const entries: CalorieEntry[] = [
      {
        id: 'c1',
        date: '2026-12-27',
        foodName: 'Lunch',
        calories: 520,
        createdAt: '2026-12-27T12:00:00.000Z',
        updatedAt: '2026-12-27T12:00:00.000Z',
      },
    ];

    render(
      <LogScreen
        selectedDate="2026-12-27"
        todayDate="2026-12-27"
        onSelectDate={vi.fn()}
        currentWeightValue={84.0}
        fallbackWeight={84.0}
        calorieEntries={entries}
        stepEntry={null}
        healthStatus="unavailable"
        isSyncingSteps={false}
        onSaveWeight={onSaveWeight}
        onAddCalories={onAddCalories}
        onUpdateCalories={onUpdateCalories}
        onDeleteCalories={onDeleteCalories}
        onRequestStepsPermission={vi.fn(async () => {})}
        onSyncSteps={vi.fn(async () => {})}
        onSaveManualSteps={onSaveManualSteps}
      />,
    );

    fireEvent.change(screen.getByLabelText('Food (optional name)'), {
      target: { value: 'Dinner' },
    });
    fireEvent.change(screen.getByLabelText('Calories (kcal)'), {
      target: { value: '680' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add calories' }));
    expect(onAddCalories).toHaveBeenCalledWith('2026-12-27', 680, 'Dinner');

    fireEvent.click(screen.getByRole('button', { name: 'Edit Lunch' }));
    fireEvent.change(screen.getByLabelText('Edit calories'), {
      target: { value: '550' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdateCalories).toHaveBeenCalledWith('c1', 550, 'Lunch');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Lunch' }));
    expect(onDeleteCalories).toHaveBeenCalledWith('c1');

    fireEvent.click(screen.getByRole('button', { name: 'Manual fallback' }));
    fireEvent.change(screen.getByLabelText('Manual steps count'), {
      target: { value: '7500' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSaveManualSteps).toHaveBeenCalledWith('2026-12-27', 7500);
  });

  it('shows >1% body weight warning and safety floor achievable rate on Goal screen without GitHub settings', () => {
    render(
      <GoalScreen
        profile={{
          ...sampleProfile,
          currentWeightKg: 70,
          goalWeightKg: 65,
          weeklyLossKg: 1.0,
        }}
        weightEntries={[]}
        calorieEntries={[]}
        todayDate="2026-12-27"
        onSaveProfile={vi.fn()}
      />,
    );

    expect(screen.getByText(/exceeds 1% of body weight/i)).toBeInTheDocument();
    expect(screen.getByText(/Achievable rate:/i)).toBeInTheDocument();
    expect(screen.queryByText(/GitHub/i)).not.toBeInTheDocument();
  });

  it('renders Progress screen metrics including steps, distance to goal, and projected date', () => {
    const progress: ProgressSummary = {
      latestTrendWeightKg: 84.0,
      latestWeightKg: 83.8,
      weeklyTrendChangeKg: -0.7,
      averageIntakeKcal: 1790,
      averageDeficitKcal: 810,
      averageSteps: 7200,
      stepsToday: 6420,
      stepGoal: 10000,
      loggedDaysCount: 18,
      distanceToGoalKg: 9.0,
      goalProgressFraction: 0.18,
      estimatedWeeksToGoal: 12,
      projectedGoalDate: 'Mar 21, 2027',
      effectiveWeeklyLossKg: 0.75,
      series: [],
    };

    render(<ProgressScreen summary={progress} goalWeightKg={75.0} />);
    expect(screen.getByText('Down 0.7 kg this week')).toBeInTheDocument();
    expect(screen.getByText('Steps (7-day average)')).toBeInTheDocument();
    expect(screen.getByText(/Projected Mar 21, 2027/)).toBeInTheDocument();
  });
});

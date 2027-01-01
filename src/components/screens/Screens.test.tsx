// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TodayScreen } from '@/components/screens/TodayScreen';
import { LogScreen } from '@/components/screens/LogScreen';
import { DeficitScreen } from '@/components/screens/DeficitScreen';
import { StepsScreen } from '@/components/screens/StepsScreen';
import { GoalScreen } from '@/components/screens/GoalScreen';
import { ProgressScreen } from '@/components/screens/ProgressScreen';
import { WeeklyOverviewScreen } from '@/components/screens/WeeklyOverviewScreen';
import { BottomNav } from '@/components/BottomNav';
import HomePage from '@/app/page';
import { calculateWeeklyOverviewSummary } from '@/lib/calculations';
import { DEFAULT_WEEKLY_NOTIFICATION_SETTINGS } from '@/lib/notifications';
import {
  CalorieEntry,
  ProgressSummary,
  StepsHistorySummary,
  TodaySummary,
  UserProfile,
  WeeklyDeficitSummary,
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
    expect(
      screen.queryByLabelText('10,000 steps milestone completed'),
    ).not.toBeInTheDocument();
  });

  it('shows 10k milestone tick when steps reach 10,000 and keeps counting extra steps', () => {
    const summary: TodaySummary = {
      date: '2026-12-29',
      eatenKcal: 1200,
      caloriesLeftKcal: 575,
      targetKcal: 1775,
      maintenanceKcal: 2600,
      maintenanceSource: 'initial',
      requiredDeficitKcal: 825,
      effectiveDeficitKcal: 825,
      actualDeficitKcal: 1400,
      isActualDeficitProvisional: true,
      currentWeightKg: 84.0,
      trendWeightKg: 84.0,
      stepsToday: 12450,
      stepGoal: 10000,
      isFloorClamped: false,
      achievableWeeklyLossKg: 0.75,
      exceedsOnePercentPerWeek: false,
      onePercentLimitKg: 0.84,
      atGoalWeight: false,
    };

    render(<TodayScreen summary={summary} weeklyLossKg={0.75} />);
    expect(
      screen.getByLabelText('10,000 steps milestone completed'),
    ).toBeInTheDocument();
    expect(screen.getByText('12,450')).toBeInTheDocument();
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

  it('renders Deficit screen with day-wise breakdown, weekly total, and goal pace target', () => {
    const summary: WeeklyDeficitSummary = {
      mode: 'rolling7',
      startDate: '2026-12-23',
      endDate: '2026-12-29',
      rangeLabel: 'Dec 23 – Dec 29',
      maintenanceKcal: 2600,
      dailyGoalPaceDeficitKcal: 825,
      dailyEffectiveDeficitKcal: 825,
      weeklyGoalPaceDeficitKcal: 5775,
      weeklyEffectiveDeficitKcal: 5775,
      totalDeficitKcal: 4200,
      expectedDeficitThroughTodayKcal: 5775,
      loggedDaysCount: 5,
      elapsedDaysCount: 7,
      isFloorClamped: false,
      atGoalWeight: false,
      days: [
        {
          date: '2026-12-28',
          label: 'Mon, Dec 28',
          shortDay: 'Mon',
          eatenKcal: 1700,
          maintenanceKcal: 2600,
          targetDeficitKcal: 825,
          deficitKcal: 900,
          varianceKcal: 75,
          isToday: false,
          isFuture: false,
          isProvisional: false,
        },
        {
          date: '2026-12-29',
          label: 'Tue, Dec 29',
          shortDay: 'Tue',
          eatenKcal: 1600,
          maintenanceKcal: 2600,
          targetDeficitKcal: 825,
          deficitKcal: 1000,
          varianceKcal: 175,
          isToday: true,
          isFuture: false,
          isProvisional: true,
        },
      ],
    };

    render(
      <DeficitScreen
        summary={summary}
        weeklyLossKg={0.75}
        mode="rolling7"
        weekOffset={0}
        onChangeMode={vi.fn()}
        onChangeWeekOffset={vi.fn()}
      />,
    );

    expect(screen.getByText('Weekly total deficit')).toBeInTheDocument();
    expect(screen.getAllByText(/5,775 kcal/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Tue, Dec 29')).toBeInTheDocument();
    expect(screen.getByText('+1,000 kcal')).toBeInTheDocument();
    expect(screen.getByText('Mon, Dec 28')).toBeInTheDocument();
    expect(screen.getByText('+900 kcal')).toBeInTheDocument();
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

  it('renders Progress screen with daily logged weights, steps, distance to goal, and projected date', () => {
    const progress: ProgressSummary = {
      latestTrendWeightKg: 84.3,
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
      series: [
        {
          date: '2026-12-28',
          label: 'Dec 28',
          rawWeightKg: 84.1,
          trendWeightKg: 84.4,
          intakeKcal: 1800,
          steps: 7000,
        },
        {
          date: '2026-12-29',
          label: 'Dec 29',
          rawWeightKg: 83.8,
          trendWeightKg: 84.3,
          intakeKcal: 1780,
          steps: 6420,
        },
      ],
    };

    render(<ProgressScreen summary={progress} goalWeightKg={75.0} />);
    expect(screen.getByText('Daily logged weights')).toBeInTheDocument();
    expect(screen.getByText('84.1 kg')).toBeInTheDocument();
    expect(screen.getByText('Steps (7-day average)')).toBeInTheDocument();
    expect(screen.getByText(/Projected Mar 21, 2027/)).toBeInTheDocument();
  });

  it('renders Steps screen with weekly average, past daily steps, and 10k milestone ticks', () => {
    const stepsSummary: StepsHistorySummary = {
      mode: 'rolling7',
      startDate: '2026-12-26',
      endDate: '2027-01-01',
      rangeLabel: 'Dec 26 – Jan 1',
      stepGoal: 10000,
      weeklyAverageSteps: 9825,
      totalWeeklySteps: 39300,
      loggedDaysCount: 4,
      elapsedDaysCount: 7,
      daysGoalMetCount: 2,
      days10kMetCount: 2,
      days: [
        {
          date: '2026-12-30',
          label: 'Wed, Dec 30',
          shortDay: 'Wed',
          steps: 7850,
          source: 'health_connect',
          goalMet: false,
          milestone10kMet: false,
          isToday: false,
          isFuture: false,
        },
        {
          date: '2026-12-31',
          label: 'Thu, Dec 31',
          shortDay: 'Thu',
          steps: 12450,
          source: 'health_connect',
          goalMet: true,
          milestone10kMet: true,
          isToday: false,
          isFuture: false,
        },
        {
          date: '2027-01-01',
          label: 'Fri, Jan 1',
          shortDay: 'Fri',
          steps: 10200,
          source: 'health_connect',
          goalMet: true,
          milestone10kMet: true,
          isToday: true,
          isFuture: false,
        },
      ],
    };

    render(
      <StepsScreen
        summary={stepsSummary}
        mode="rolling7"
        weekOffset={0}
        isSyncingSteps={false}
        onChangeMode={vi.fn()}
        onChangeWeekOffset={vi.fn()}
        onSyncSteps={vi.fn(async () => {})}
      />,
    );

    expect(screen.getByText('Weekly average steps')).toBeInTheDocument();
    expect(screen.getByText('9,825')).toBeInTheDocument();
    expect(screen.getByText('Thu, Dec 31')).toBeInTheDocument();
    expect(screen.getByText('12,450')).toBeInTheDocument();
    expect(
      screen.getByLabelText('10,000 steps milestone completed on Thu, Dec 31'),
    ).toBeInTheDocument();
  });

  it('keeps Goal out of BottomNav and opens Goal screen from the top-right profile button', () => {
    const { unmount } = render(
      <BottomNav activeTab="today" onChange={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Steps' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Goal' })).not.toBeInTheDocument();
    unmount();

    render(<HomePage />);
    const themeBtn = screen.getByRole('button', {
      name: 'Change glass UI theme',
    });
    fireEvent.click(themeBtn);
    expect(screen.getByText('Crimson Ember')).toBeInTheDocument();
    expect(screen.getByText('Emerald Mist')).toBeInTheDocument();
    expect(screen.getByText('Royal Violet')).toBeInTheDocument();
    expect(screen.getByText('Amber Gold')).toBeInTheDocument();
    expect(screen.getByText('Arctic Cyan')).toBeInTheDocument();
    expect(screen.getByText('Neutral Gray')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Neutral Gray' }));
    expect(
      document.documentElement.style.getPropertyValue('--accent-primary'),
    ).toBe('#52525b');

    const profileBtn = screen.getByRole('button', {
      name: 'Open goal and profile settings',
    });
    fireEvent.click(profileBtn);
    expect(screen.getByRole('heading', { name: 'Your goal' })).toBeInTheDocument();
  });

  it('renders WeeklyOverviewScreen with progress stats, Sunday reminder controls, and header access', () => {
    const overviewSummary = calculateWeeklyOverviewSummary({
      profile: {
        sex: 'male',
        age: 30,
        heightCm: 178,
        startingWeightKg: 84,
        currentWeightKg: 82,
        goalWeightKg: 75,
        weeklyLossKg: 0.5,
        activityLevel: 'moderate',
        stepGoal: 10000,
        updatedAt: '2026-12-30T10:00:00.000Z',
      },
      weightEntries: [
        {
          id: 'w-mon',
          date: '2026-12-28',
          weightKg: 82.4,
          updatedAt: '2026-12-28T08:00:00.000Z',
        },
        {
          id: 'w-sun',
          date: '2027-01-03',
          weightKg: 81.8,
          updatedAt: '2027-01-03T08:00:00.000Z',
        },
      ],
      calorieEntries: [
        {
          id: 'c-mon',
          date: '2026-12-28',
          calories: 2000,
          createdAt: '2026-12-28T12:00:00.000Z',
          updatedAt: '2026-12-28T12:00:00.000Z',
        },
        {
          id: 'c-tue',
          date: '2026-12-29',
          calories: 2100,
          createdAt: '2026-12-29T12:00:00.000Z',
          updatedAt: '2026-12-29T12:00:00.000Z',
        },
      ],
      stepEntries: [
        {
          id: 's-mon',
          date: '2026-12-28',
          steps: 10450,
          source: 'health_connect',
          updatedAt: '2026-12-28T20:00:00.000Z',
        },
        {
          id: 's-tue',
          date: '2026-12-29',
          steps: 8550,
          source: 'health_connect',
          updatedAt: '2026-12-29T20:00:00.000Z',
        },
      ],
      todayDate: '2027-01-03',
      mode: 'calendar_week',
      weekOffset: 0,
    });

    const onUpdateSettings = vi.fn();
    const onSendTest = vi.fn(async () => ({
      sent: false,
      permission: 'unsupported' as const,
    }));

    const { unmount } = render(
      <WeeklyOverviewScreen
        summary={overviewSummary}
        weeklyLossKg={0.5}
        mode="calendar_week"
        weekOffset={0}
        onChangeMode={vi.fn()}
        onChangeWeekOffset={vi.fn()}
        notificationSettings={DEFAULT_WEEKLY_NOTIFICATION_SETTINGS}
        notificationPermission="prompt"
        onUpdateNotificationSettings={onUpdateSettings}
        onRequestNotificationPermission={vi.fn()}
        onSendTestNotification={onSendTest}
      />,
    );

    expect(screen.getByText('Sunday recap')).toBeInTheDocument();
    expect(screen.getByText('81.8 kg')).toBeInTheDocument();
    expect(screen.getByText('-0.6 kg')).toBeInTheDocument();
    expect(screen.getByText('10,450 steps')).toBeInTheDocument();
    expect(
      screen.getByLabelText('10,000 steps milestone on Mon, Dec 28'),
    ).toBeInTheDocument();

    const reminderSwitch = screen.getByRole('switch', {
      name: 'Enable Sunday weekly overview notification',
    });
    expect(reminderSwitch).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(reminderSwitch);
    expect(onUpdateSettings).toHaveBeenCalledWith({
      enabled: false,
      hour: 20,
      minute: 0,
    });

    fireEvent.change(screen.getByLabelText('Sunday reminder time'), {
      target: { value: '19:30' },
    });
    expect(onUpdateSettings).toHaveBeenCalledWith({
      enabled: true,
      hour: 19,
      minute: 30,
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Send test weekly notification' }),
    );
    expect(onSendTest).toHaveBeenCalledTimes(1);
    unmount();

    render(<HomePage />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Open weekly overview' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Weekly overview' }),
    ).toBeInTheDocument();
  });
});

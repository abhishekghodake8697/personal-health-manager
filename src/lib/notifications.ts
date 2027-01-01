import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications, Weekday } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import {
  WeeklyNotificationSettings,
  WeeklyOverviewSummary,
} from '@/types/tracker';

const NOTIFICATION_SETTINGS_KEY = 'pht:weekly_notification:v1';
export const WEEKLY_NOTIFICATION_ID = 7001;
export const WEEKLY_TEST_NOTIFICATION_ID = 7002;
export const WEEKLY_CHANNEL_ID = 'weekly-overview';

export type NotificationPermissionState =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported';

export const DEFAULT_WEEKLY_NOTIFICATION_SETTINGS: WeeklyNotificationSettings = {
  enabled: true,
  hour: 20,
  minute: 0,
};

export function isNotificationSupported(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function buildWeeklyNotificationContent(
  overview?: WeeklyOverviewSummary,
): { title: string; body: string } {
  const title = 'Weekly Progress Overview';
  if (!overview) {
    return {
      title,
      body: 'Your Sunday recap is ready. Tap to review weekly calories, deficit, weight, and steps.',
    };
  }

  const parts: string[] = [];
  if (overview.calorieLoggedDaysCount > 0) {
    parts.push(
      `Deficit: ${overview.totalDeficitKcal.toLocaleString('en-US')} kcal`,
    );
  }
  if (overview.stepLoggedDaysCount > 0) {
    parts.push(`Avg steps: ${overview.averageSteps.toLocaleString('en-US')}`);
  }
  if (overview.weightChangeKg !== null) {
    const sign = overview.weightChangeKg > 0 ? '+' : '';
    parts.push(`Weight: ${sign}${overview.weightChangeKg.toFixed(1)} kg`);
  } else if (overview.latestWeightKg !== null) {
    parts.push(`Weight: ${overview.latestWeightKg.toFixed(1)} kg`);
  }

  const body =
    parts.length > 0
      ? `${parts.join(' · ')}. Tap for your full weekly overview.`
      : 'Your Sunday recap is ready. Tap to view your weekly progress.';

  return { title, body };
}

export function buildSundayScheduleSchema(
  settings: WeeklyNotificationSettings,
  overview?: WeeklyOverviewSummary,
) {
  const { title, body } = buildWeeklyNotificationContent(overview);
  return {
    id: WEEKLY_NOTIFICATION_ID,
    title,
    body,
    channelId: WEEKLY_CHANNEL_ID,
    schedule: {
      on: {
        weekday: Weekday.Sunday,
        hour: settings.hour,
        minute: settings.minute,
      },
      allowWhileIdle: true,
    },
    isExactNotification: false,
    extra: {
      screen: 'weekly',
    },
  };
}

export async function loadWeeklyNotificationSettings(): Promise<WeeklyNotificationSettings> {
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(NOTIFICATION_SETTINGS_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<WeeklyNotificationSettings>;
        return {
          enabled:
            typeof parsed.enabled === 'boolean'
              ? parsed.enabled
              : DEFAULT_WEEKLY_NOTIFICATION_SETTINGS.enabled,
          hour:
            typeof parsed.hour === 'number' &&
            parsed.hour >= 0 &&
            parsed.hour <= 23
              ? parsed.hour
              : DEFAULT_WEEKLY_NOTIFICATION_SETTINGS.hour,
          minute:
            typeof parsed.minute === 'number' &&
            parsed.minute >= 0 &&
            parsed.minute <= 59
              ? parsed.minute
              : DEFAULT_WEEKLY_NOTIFICATION_SETTINGS.minute,
        };
      } catch {
        // Fallback to Preferences
      }
    }
  }

  if (isNotificationSupported()) {
    try {
      const { value } = await Preferences.get({
        key: NOTIFICATION_SETTINGS_KEY,
      });
      if (value) {
        const parsed = JSON.parse(value) as Partial<WeeklyNotificationSettings>;
        return {
          enabled:
            typeof parsed.enabled === 'boolean'
              ? parsed.enabled
              : DEFAULT_WEEKLY_NOTIFICATION_SETTINGS.enabled,
          hour:
            typeof parsed.hour === 'number' &&
            parsed.hour >= 0 &&
            parsed.hour <= 23
              ? parsed.hour
              : DEFAULT_WEEKLY_NOTIFICATION_SETTINGS.hour,
          minute:
            typeof parsed.minute === 'number' &&
            parsed.minute >= 0 &&
            parsed.minute <= 59
              ? parsed.minute
              : DEFAULT_WEEKLY_NOTIFICATION_SETTINGS.minute,
        };
      }
    } catch {
      // Ignore
    }
  }

  return DEFAULT_WEEKLY_NOTIFICATION_SETTINGS;
}

export async function saveWeeklyNotificationSettings(
  settings: WeeklyNotificationSettings,
): Promise<void> {
  const serialized = JSON.stringify(settings);
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(NOTIFICATION_SETTINGS_KEY, serialized);
  }
  if (isNotificationSupported()) {
    try {
      await Preferences.set({
        key: NOTIFICATION_SETTINGS_KEY,
        value: serialized,
      });
    } catch {
      // Ignore
    }
  }
}

export async function checkWeeklyNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return 'granted';
    if (status.display === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function requestWeeklyNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const status = await LocalNotifications.requestPermissions();
    if (status.display === 'granted') return 'granted';
    if (status.display === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'denied';
  }
}

async function ensureWeeklyChannel(): Promise<void> {
  if (!isNotificationSupported()) return;
  try {
    await LocalNotifications.createChannel({
      id: WEEKLY_CHANNEL_ID,
      name: 'Weekly Overview',
      description: 'Sunday evening recap of weekly weight, calorie deficit, and steps',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // Channel may already exist or platform doesn't require it
  }
}

export async function syncSundayWeeklyNotification(
  settings: WeeklyNotificationSettings,
  overview?: WeeklyOverviewSummary,
  options?: { requestIfPrompt?: boolean },
): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';

  try {
    await LocalNotifications.cancel({
      notifications: [{ id: WEEKLY_NOTIFICATION_ID }],
    });
  } catch {
    // Ignore cancel errors if none pending
  }

  if (!settings.enabled) {
    return await checkWeeklyNotificationPermission();
  }

  let perm = await checkWeeklyNotificationPermission();
  if (perm === 'prompt' && options?.requestIfPrompt) {
    perm = await requestWeeklyNotificationPermission();
  }
  if (perm !== 'granted') {
    return perm;
  }

  await ensureWeeklyChannel();

  try {
    await LocalNotifications.schedule({
      notifications: [buildSundayScheduleSchema(settings, overview)],
    });
  } catch {
    // Ignore scheduling failures gracefully
  }

  return perm;
}

export async function triggerTestWeeklyNotification(
  overview?: WeeklyOverviewSummary,
): Promise<{ sent: boolean; permission: NotificationPermissionState }> {
  if (!isNotificationSupported()) {
    return { sent: false, permission: 'unsupported' };
  }

  let perm = await checkWeeklyNotificationPermission();
  if (perm !== 'granted') {
    perm = await requestWeeklyNotificationPermission();
  }
  if (perm !== 'granted') {
    return { sent: false, permission: perm };
  }

  await ensureWeeklyChannel();
  const { title, body } = buildWeeklyNotificationContent(overview);

  await LocalNotifications.schedule({
    notifications: [
      {
        id: WEEKLY_TEST_NOTIFICATION_ID,
        title,
        body,
        channelId: WEEKLY_CHANNEL_ID,
        schedule: {
          at: new Date(Date.now() + 2000),
          allowWhileIdle: true,
        },
        isExactNotification: false,
        extra: {
          screen: 'weekly',
        },
      },
    ],
  });

  return { sent: true, permission: perm };
}

export async function addWeeklyNotificationTapListener(
  onOpenWeeklyOverview: () => void,
): Promise<PluginListenerHandle | null> {
  if (!isNotificationSupported()) return null;
  try {
    return await LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (action) => {
        const extra = action.notification?.extra as
          | { screen?: string }
          | undefined;
        if (
          extra?.screen === 'weekly' ||
          action.notification?.id === WEEKLY_NOTIFICATION_ID ||
          action.notification?.id === WEEKLY_TEST_NOTIFICATION_ID
        ) {
          onOpenWeeklyOverview();
        }
      },
    );
  } catch {
    return null;
  }
}

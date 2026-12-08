import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { PlanSubscription } from '@fizzix/shared';

/**
 * ST-46 · a reminder 3 days before Google Play renews Premium, scheduled on the phone
 * (local notification: no push server, nothing leaves the phone). One reminder at a time:
 * every sync replaces it, so a cancelled plan or a new renewal date never leaves a stale one.
 */
export const RENEWAL_REMINDER_ID = 'premium-renewal-reminder';
export const REMINDER_DAYS_BEFORE = 3;
const CHANNEL = 'subscription';

export type ReminderResult = 'scheduled' | 'none' | 'not_allowed';

/** When the reminder should fire, or null when there is nothing to remind about. */
export function reminderTime(sub: PlanSubscription | null, now: Date = new Date()): Date | null {
  if (!sub || !sub.renews || sub.source !== 'play') return null;
  const end = Date.parse(sub.period_end);
  if (!Number.isFinite(end)) return null;
  const at = new Date(end - REMINDER_DAYS_BEFORE * 24 * 60 * 60 * 1000);
  return at.getTime() > now.getTime() ? at : null;
}

export async function syncRenewalReminder(
  sub: PlanSubscription | null,
  text: { title: string; body: string },
  opts: { askPermission?: boolean; now?: Date } = {},
): Promise<ReminderResult> {
  try {
    await Notifications.cancelScheduledNotificationAsync(RENEWAL_REMINDER_ID);
  } catch {
    // Nothing scheduled.
  }
  const at = reminderTime(sub, opts.now);
  if (!at) return 'none';
  try {
    let { granted } = await Notifications.getPermissionsAsync();
    if (!granted && opts.askPermission) {
      ({ granted } = await Notifications.requestPermissionsAsync());
    }
    if (!granted) return 'not_allowed';
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Subscription',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    await Notifications.scheduleNotificationAsync({
      identifier: RENEWAL_REMINDER_ID,
      content: { title: text.title, body: text.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: CHANNEL,
      },
    });
    return 'scheduled';
  } catch {
    return 'not_allowed';
  }
}

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { PlanSubscription } from '@fizzix/shared';

/**
 * ST-46 / ST-52 · reminders 3 days and 1 day before Google Play renews Premium, scheduled on
 * the phone (local notifications: no push server, nothing leaves the phone), so a student
 * paying from mobile balance can reload in time. Every sync replaces them, so a cancelled
 * plan or a new renewal date never leaves a stale one.
 */
export const RENEWAL_REMINDERS = [
  { id: 'premium-renewal-reminder', days: 3 },
  { id: 'premium-renewal-reminder-1d', days: 1 },
] as const;
export type ReminderDays = (typeof RENEWAL_REMINDERS)[number]['days'];
/** ST-46's 3-day reminder (kept for its tests). */
export const RENEWAL_REMINDER_ID = RENEWAL_REMINDERS[0].id;
const CHANNEL = 'subscription';

export type ReminderResult = 'scheduled' | 'none' | 'not_allowed';

/** When a reminder should fire, or null when there is nothing to remind about. */
export function reminderTime(
  sub: PlanSubscription | null,
  now: Date = new Date(),
  daysBefore: number = 3,
): Date | null {
  if (!sub || !sub.renews || sub.source !== 'play' || sub.status !== 'active') return null;
  const end = Date.parse(sub.period_end);
  if (!Number.isFinite(end)) return null;
  const at = new Date(end - daysBefore * 24 * 60 * 60 * 1000);
  return at.getTime() > now.getTime() ? at : null;
}

export async function syncRenewalReminder(
  sub: PlanSubscription | null,
  text: (days: ReminderDays) => { title: string; body: string },
  opts: { askPermission?: boolean; now?: Date } = {},
): Promise<ReminderResult> {
  for (const r of RENEWAL_REMINDERS) {
    try {
      await Notifications.cancelScheduledNotificationAsync(r.id);
    } catch {
      // Nothing scheduled.
    }
  }
  const due = RENEWAL_REMINDERS.map((r) => ({
    ...r,
    at: reminderTime(sub, opts.now, r.days),
  })).filter((r): r is (typeof RENEWAL_REMINDERS)[number] & { at: Date } => r.at !== null);
  if (due.length === 0) return 'none';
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
    for (const r of due) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: text(r.days),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: r.at,
          channelId: CHANNEL,
        },
      });
    }
    return 'scheduled';
  } catch {
    return 'not_allowed';
  }
}

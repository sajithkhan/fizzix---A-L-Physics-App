/**
 * ST-46 · Cancel any time.
 * AC1 Settings shows my plan and renewal date. Cancel opens Google Play's subscriptions page.
 * AC2 After cancelling, Premium stays active until the paid period ends.
 * AC3 A reminder is sent 3 days before each renewal.
 *
 * The server keeps the dates (supabase/tests/107_plan_subscription.test.sql); cancelling
 * happens in Google Play, and coming back re-checks the purchase with Google.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState, Linking } from 'react-native';
import * as Iap from 'expo-iap';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { RENEWAL_REMINDER_ID, reminderTime } from '@/features/premium/reminder';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';
import { iap, purchase, resetIap } from '../test-utils/iap-mock';
import { notifications, resetNotifications } from '../test-utils/notifications-mock';

// 8 Jan 2027, 15:30 Sri Lanka time.
const RENEWS = '2027-01-08T10:00:00+00:00';
const CANCELLED = { status: 'cancelled', source: 'play', period_end: RENEWS, renews: false };

async function openSettings(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: '/settings' });
  await screen.findByTestId('plan-card');
  return { router, ...backend };
}

/** AppState listeners still registered (removed ones no longer hear changes). */
const live = new Set<(s: string) => void>();

/** Fires the AppState listeners, as when the student switches apps. */
function appState(next: 'active' | 'background') {
  [...live].forEach((fn) => fn(next));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  resetIap();
  resetNotifications();
  jest.clearAllMocks();
  live.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    type: string,
    fn: (s: string) => void,
  ) => {
    if (type === 'change') live.add(fn);
    return { remove: () => live.delete(fn) };
  }) as unknown as typeof AppState.addEventListener);
});

afterEach(() => jest.restoreAllMocks());

describe('ST-46 AC1: Settings shows my plan and renewal date', () => {
  it('free student: "Free plan", what it gives, and Get Premium', async () => {
    const { router } = await openSettings();
    expect(screen.getByTestId('plan-name')).toHaveTextContent(en.plan.free);
    expect(screen.getByTestId('plan-detail')).toHaveTextContent(
      '5 questions a month in each unit, 1 model paper (view only) and 1 photo question a month.',
    );
    await fireEvent.press(screen.getByTestId('settings-premium'));
    await waitFor(() => expect(router.getPathname()).toBe('/premium'));
  });

  it('Premium: the renewal date and price', async () => {
    await openSettings({ premium: true });
    expect(screen.getByTestId('plan-name')).toHaveTextContent(en.plan.premium);
    expect(screen.getByTestId('plan-detail')).toHaveTextContent(
      'Renews on 8 Jan for LKR 1,999. Cancel any time in Google Play.',
    );
    expect(screen.getByTestId('plan-manage')).toHaveTextContent(en.plan.manage);
  });

  it('"Manage or cancel" opens Google Play\'s page for this subscription', async () => {
    await openSettings({ premium: true });
    await fireEvent.press(screen.getByTestId('plan-manage'));
    await waitFor(() =>
      expect(Iap.deepLinkToSubscriptions).toHaveBeenCalledWith(
        expect.objectContaining({ skuAndroid: 'premium' }),
      ),
    );
    expect(analytics.events()).toContainEqual({ name: 'subscription_manage_opened', props: {} });
  });

  it('if Play cannot open its page, the web page opens instead', async () => {
    (Iap.deepLinkToSubscriptions as jest.Mock).mockRejectedValueOnce(new Error('no play'));
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openSettings({ premium: true });
    await fireEvent.press(screen.getByTestId('plan-manage'));
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        expect.stringMatching(/^https:\/\/play\.google\.com\/store\/account\/subscriptions/),
      ),
    );
  });

  it('Premium given by the team (not Play): the end date, no Google Play button', async () => {
    await openSettings({
      premium: true,
      subscription: { status: 'active', source: 'manual', period_end: RENEWS, renews: false },
    });
    expect(screen.getByTestId('plan-detail')).toHaveTextContent('Premium until 8 Jan.');
    expect(screen.queryByTestId('plan-manage')).toBeNull();
  });

  it('a failed payment says so, with a way to fix it in Google Play', async () => {
    await openSettings({
      premium: true,
      subscription: { status: 'grace', source: 'play', period_end: RENEWS, renews: true },
    });
    expect(screen.getByTestId('plan-detail')).toHaveTextContent(
      "Your renewal payment didn't go through. Reload or fix payment in Google Play by 8 Jan to keep Premium.",
    );
    expect(screen.getByTestId('plan-manage')).toHaveTextContent(en.plan.fixPayment);
  });

  it('plan not loading: a plain message and Try again', async () => {
    fakeBackend({ completed: true, planError: { message: 'boom', code: 'XX000' } });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/settings' });
    expect(await screen.findByTestId('plan-error')).toHaveTextContent(en.plan.error, {
      exact: false,
    });
    fakeBackend({ completed: true });
    await fireEvent.press(screen.getByTestId('plan-retry'));
    expect(await screen.findByTestId('plan-card')).toBeOnTheScreen();
  });
});

describe('ST-46 AC2: after cancelling, Premium stays until the paid period ends', () => {
  it('cancel in Google Play, come back: checked with Google, "Premium until 8 Jan"', async () => {
    iap.held = [purchase('purchased')];
    const { calls } = await openSettings({ premium: true, verifiedSubscription: CANCELLED });
    await fireEvent.press(screen.getByTestId('plan-manage'));
    await waitFor(() => expect(Iap.deepLinkToSubscriptions).toHaveBeenCalled());
    await act(async () => {
      appState('background');
      appState('active');
    });
    await waitFor(() =>
      expect(screen.getByTestId('plan-detail')).toHaveTextContent(
        "Cancelled. You keep Premium until 8 Jan and won't be charged again.",
      ),
    );
    expect(screen.getByTestId('plan-name')).toHaveTextContent(en.plan.premium);
    expect(screen.getByTestId('plan-manage')).toHaveTextContent(en.plan.resubscribe);
    expect(calls.functions.filter(([n]) => n === 'verify-purchase')).toHaveLength(1);
  });

  it('coming back to the app without going to Google Play checks nothing', async () => {
    const { calls } = await openSettings({ premium: true });
    await act(async () => {
      appState('background');
      appState('active');
    });
    expect(calls.functions.filter(([n]) => n === 'verify-purchase')).toHaveLength(0);
  });
});

describe('ST-46 AC3: a reminder 3 days before each renewal', () => {
  it('renewing Premium: a reminder 3 days before, with the price and date', async () => {
    await openSettings({ premium: true });
    await waitFor(() => expect(notifications.scheduled.has(RENEWAL_REMINDER_ID)).toBe(true));
    const reminder = notifications.scheduled.get(RENEWAL_REMINDER_ID)!;
    expect(reminder.content).toEqual({
      title: en.plan.reminder.title,
      body: 'LKR 1,999 will be charged on 8 Jan. Keep enough mobile balance, or cancel any time in Google Play.',
    });
    expect(reminder.trigger.date.toISOString()).toBe('2027-01-05T10:00:00.000Z');
  });

  it('cancelled: the reminder is removed (no renewal, no reminder)', async () => {
    notifications.scheduled.set(RENEWAL_REMINDER_ID, {
      content: { title: 'old', body: 'old' },
      trigger: { date: new Date() },
    });
    await openSettings({ premium: true, subscription: CANCELLED });
    await waitFor(() => expect(notifications.scheduled.has(RENEWAL_REMINDER_ID)).toBe(false));
  });

  it('free student: no reminder', async () => {
    await openSettings();
    await waitFor(() => expect(notifications.scheduled.size).toBe(0));
  });

  it('notifications not allowed: Settings never asks; nothing scheduled', async () => {
    notifications.granted = false;
    await openSettings({ premium: true });
    await waitFor(() => expect(Iap.initConnection).not.toHaveBeenCalled());
    expect(notifications.requests).toBe(0);
    expect(notifications.scheduled.size).toBe(0);
  });

  it('right after buying, the app asks once and schedules the reminder', async () => {
    notifications.granted = false;
    fakeBackend({ completed: true });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/premium' });
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    await screen.findByTestId('premium-active');
    await waitFor(() => expect(notifications.scheduled.has(RENEWAL_REMINDER_ID)).toBe(true));
    expect(notifications.requests).toBe(1);
  });

  it('no reminder when the renewal is less than 3 days away', () => {
    const sub = {
      status: 'active' as const,
      source: 'play' as const,
      period_end: RENEWS,
      renews: true,
    };
    expect(reminderTime(sub, new Date('2027-01-06T00:00:00Z'))).toBeNull();
    expect(reminderTime(sub, new Date('2027-01-01T00:00:00Z'))?.toISOString()).toBe(
      '2027-01-05T10:00:00.000Z',
    );
  });
});

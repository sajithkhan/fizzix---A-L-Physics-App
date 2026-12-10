/**
 * ST-52 · Renew without losing Premium (a student paying from mobile balance).
 * AC1 3 days and 1 day before renewal, a notification shows the renewal date and amount.
 * AC2 If renewal fails because the balance is low, Google retries during a grace period and
 *     Premium stays on. The app shows "Reload to keep Premium".
 * AC3 If it still fails, I drop to the free plan. My progress, streak and history are kept.
 *
 * The server learns all this from Google Play notifications (play-notifications, ADR-0032;
 * supabase/tests/109_play_notifications, 110_plan_on_hold); the app shows what my_plan says.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState } from 'react-native';
import * as Iap from 'expo-iap';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { RENEWAL_REMINDERS } from '@/features/premium/reminder';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';
import { iap, purchase, resetIap } from '../test-utils/iap-mock';
import { notifications, resetNotifications } from '../test-utils/notifications-mock';

// Renews 8 Jan 2027, 15:30 Sri Lanka time.
const RENEWS = '2027-01-08T10:00:00+00:00';
const [THREE_DAYS, ONE_DAY] = RENEWAL_REMINDERS.map((r) => r.id) as [string, string];
const GRACE = { status: 'grace', source: 'play', period_end: RENEWS, renews: true };
const ON_HOLD = { status: 'on_hold', source: 'play', period_end: RENEWS, renews: false };

const live = new Set<(s: string) => void>();
function appState(next: 'active' | 'background') {
  [...live].forEach((fn) => fn(next));
}

async function render(url: string, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: url });
  return { router, ...backend };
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

describe('ST-52 AC1: reminders 3 days and 1 day before renewal', () => {
  it('both, with the renewal date and amount', async () => {
    await render('/settings', { premium: true });
    await screen.findByTestId('plan-card');
    await waitFor(() => expect(notifications.scheduled.size).toBe(2));
    const three = notifications.scheduled.get(THREE_DAYS)!;
    const one = notifications.scheduled.get(ONE_DAY)!;
    expect(three.content.title).toBe(en.plan.reminder.title);
    expect(one.content.title).toBe(en.plan.reminder.titleTomorrow);
    for (const r of [three, one]) {
      expect(r.content.body).toBe(
        'LKR 1,999 will be charged on 8 Jan. Keep enough mobile balance, or cancel any time in Google Play.',
      );
    }
    expect(three.trigger.date.toISOString()).toBe('2027-01-05T10:00:00.000Z');
    expect(one.trigger.date.toISOString()).toBe('2027-01-07T10:00:00.000Z');
  });

  it('cancelled or in a grace period: no renewal reminders', async () => {
    notifications.scheduled.set(ONE_DAY, {
      content: { title: 'old', body: 'old' },
      trigger: { date: new Date() },
    });
    await render('/settings', { premium: true, subscription: GRACE });
    await screen.findByTestId('plan-card');
    await waitFor(() => expect(notifications.scheduled.size).toBe(0));
  });
});

describe('ST-52 AC2: renewal failed, grace period: Premium stays on', () => {
  it('Home says "Reload to keep Premium" with the date; Premium is still on', async () => {
    await render('/home', { premium: true, subscription: GRACE });
    expect(await screen.findByTestId('renewal-banner-title')).toHaveTextContent(
      en.renewal.graceTitle,
    );
    expect(screen.getByTestId('renewal-banner-body')).toHaveTextContent(
      "Your renewal payment didn't go through. Reload your balance or fix payment in Google Play by 8 Jan.",
    );
  });

  it('Settings shows Premium with the same warning', async () => {
    await render('/settings', { premium: true, subscription: GRACE });
    expect(await screen.findByTestId('plan-name')).toHaveTextContent(en.plan.premium);
    expect(screen.getByTestId('plan-detail')).toHaveTextContent(
      "Your renewal payment didn't go through. Reload or fix payment in Google Play by 8 Jan to keep Premium.",
    );
  });

  it('"Fix payment in Google Play" opens Play; coming back re-checks and the banner goes', async () => {
    iap.held = [purchase('purchased')];
    await render('/home', {
      premium: true,
      subscription: GRACE,
      verifiedSubscription: {
        status: 'active',
        source: 'play',
        period_end: '2027-02-08T10:00:00+00:00',
        renews: true,
      },
    });
    await fireEvent.press(await screen.findByTestId('renewal-banner-fix'));
    await waitFor(() => expect(Iap.deepLinkToSubscriptions).toHaveBeenCalled());
    expect(analytics.events()).toContainEqual({
      name: 'renewal_fix_opened',
      props: { status: 'grace' },
    });
    await act(async () => {
      appState('background');
      appState('active');
    });
    await waitFor(() => expect(screen.queryByTestId('renewal-banner')).toBeNull());
  });

  it('no banner when renewal is fine', async () => {
    await render('/home', { premium: true });
    await screen.findByTestId('home-screen');
    await waitFor(() => expect(screen.queryByTestId('renewal-banner')).toBeNull());
  });
});

describe('ST-52 AC3: still failing: free plan, progress kept', () => {
  it('Home says Premium is paused and progress is kept', async () => {
    await render('/home', { subscription: ON_HOLD });
    expect(await screen.findByTestId('renewal-banner-title')).toHaveTextContent(
      en.renewal.holdTitle,
    );
    expect(screen.getByTestId('renewal-banner-body')).toHaveTextContent(en.renewal.holdBody);
  });

  it('Settings shows the free plan, why, and how to get Premium back', async () => {
    await render('/settings', { subscription: ON_HOLD });
    expect(await screen.findByTestId('plan-name')).toHaveTextContent(en.plan.free);
    expect(screen.getByTestId('plan-detail')).toHaveTextContent(en.plan.onHold);
    expect(screen.getByTestId('plan-manage')).toHaveTextContent(en.plan.fixPayment);
    // Fixing the existing subscription, not buying a second one.
    expect(screen.queryByTestId('settings-premium')).toBeNull();
  });

  it('a plain free student sees no renewal banner', async () => {
    await render('/home');
    await screen.findByTestId('home-screen');
    await waitFor(() => expect(screen.queryByTestId('renewal-banner')).toBeNull());
  });
});

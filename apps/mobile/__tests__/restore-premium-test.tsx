/**
 * ST-51 · Restore Premium on a new phone.
 * AC1 Every purchase is linked to my account ID, not to the phone.
 * AC2 After sign-in on a new phone, Premium is active within a few seconds.
 * AC3 "Restore purchase" on the Premium screen re-checks with Google if something looks wrong.
 *
 * Server side: verify-purchase binds a purchase to the account (obfuscated account id) and
 * answers purchase_other_account for another account's purchase
 * (supabase/functions/verify-purchase); Premium is read from the server (my_plan).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';
import { iap, purchase, PURCHASE_TOKEN, resetIap } from '../test-utils/iap-mock';

async function render(url: string, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: url });
  return { router, ...backend };
}

const verifyCalls = (calls: { functions: Array<[string, unknown]> }) =>
  calls.functions.filter(([n]) => n === 'verify-purchase');

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  resetIap();
});

describe('ST-51 AC1–AC2: Premium belongs to the account, not the phone', () => {
  it('signed in on a new phone: Premium shows from the server, without asking Google Play', async () => {
    await render('/settings', { premium: true });
    expect(await screen.findByTestId('plan-name')).toHaveTextContent(en.plan.premium);
    expect(iap.connections).toBe(0);
  });

  it('the Premium screen too: everything unlocked, no Restore needed', async () => {
    await render('/premium', { premium: true });
    expect(await screen.findByTestId('premium-active')).toBeOnTheScreen();
    expect(screen.queryByTestId('premium-restore')).toBeNull();
  });
});

describe('ST-51 AC3: Restore purchase re-checks with Google', () => {
  async function restore(url: string, testID: string, opts: FakeBackendOptions = {}) {
    // Nothing held at first, so the Premium screen does not confirm on its own.
    const held = iap.held;
    iap.held = [];
    const backend = await render(url, opts);
    await screen.findByTestId(testID);
    iap.held = held;
    await fireEvent.press(screen.getByTestId(testID));
    return backend;
  }

  it('a purchase Google holds for this account: Premium comes back', async () => {
    iap.held = [purchase('purchased')];
    const { calls } = await restore('/premium', 'premium-restore');
    expect(await screen.findByTestId('premium-active')).toBeOnTheScreen();
    expect(verifyCalls(calls)).toEqual([
      ['verify-purchase', { purchase_token: PURCHASE_TOKEN, product_id: 'premium' }],
    ]);
    expect(iap.requests).toEqual([]);
    expect(analytics.events()).toContainEqual({
      name: 'restore_finished',
      props: { result: 'restored' },
    });
  });

  it('from Settings too: the plan card turns Premium', async () => {
    iap.held = [purchase('purchased')];
    await restore('/settings', 'plan-restore');
    await waitFor(() => expect(screen.getByTestId('plan-name')).toHaveTextContent(en.plan.premium));
  });

  it('nothing bought on this Google account: says how to fix it', async () => {
    const { calls } = await restore('/premium', 'premium-restore');
    expect(await screen.findByTestId('premium-restore-result')).toHaveTextContent(
      en.restore.result.none,
    );
    expect(verifyCalls(calls)).toEqual([]);
    expect(screen.queryByTestId('premium-active')).toBeNull();
  });

  it('bought with another Fizzix account: says to log in with that account', async () => {
    iap.held = [purchase('purchased')];
    await restore('/premium', 'premium-restore', { verifyErrorCode: 'purchase_other_account' });
    expect(await screen.findByTestId('premium-restore-result')).toHaveTextContent(
      en.restore.result.other_account,
    );
    expect(screen.queryByTestId('premium-active')).toBeNull();
  });

  it('payment still pending: says so', async () => {
    iap.held = [purchase('pending')];
    await restore('/premium', 'premium-restore');
    expect(await screen.findByTestId('premium-restore-result')).toHaveTextContent(
      en.restore.result.pending,
    );
  });

  it('offline: says so; nothing changes', async () => {
    iap.held = [purchase('purchased')];
    await restore('/premium', 'premium-restore', { verifyErrorCode: 'network' });
    expect(await screen.findByTestId('premium-restore-result')).toHaveTextContent(
      en.restore.result.network,
    );
  });

  it('no Google Play on this phone: says so', async () => {
    iap.available = false;
    await render('/settings');
    await fireEvent.press(await screen.findByTestId('plan-restore'));
    expect(await screen.findByTestId('plan-restore-result')).toHaveTextContent(
      en.restore.result.unavailable,
    );
  });

  it('subscribing with a purchase from another account says so plainly', async () => {
    await render('/premium', { verifyErrorCode: 'purchase_other_account' });
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-buy-error')).toHaveTextContent(
      en.premium.buy.errors.purchase_other_account,
    );
  });
});

/**
 * ST-44 · Subscribe to Premium (Google Play), in the app.
 *
 * One plan: monthly LKR 1,999 through Google Play, paid by card or mobile billing.
 * AC Premium starts the moment payment succeeds, with no restart needed — after the server
 *    has confirmed the purchase with Google (verify-purchase, ADR-0029).
 *
 * The server side (Google check, account binding, token hash) is tested in
 * supabase/functions/verify-purchase and supabase/tests/106_play_subscriptions.test.sql.
 * Google Play Billing is the controllable mock in test-utils/iap-mock.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';
import { iap, purchase, PURCHASE_TOKEN, resetIap } from '../test-utils/iap-mock';

async function open(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: '/premium' });
  await screen.findByTestId('premium-compare');
  return { router, ...backend };
}

const verifyCalls = (calls: { functions: Array<[string, unknown]> }) =>
  calls.functions.filter(([n]) => n === 'verify-purchase');

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  resetIap();
});

describe('ST-44 subscribe: monthly plan through Google Play', () => {
  it('Subscribe opens Google Play for the monthly plan, tied to this account', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    expect(screen.getByTestId('premium-buy-note')).toHaveTextContent(en.premium.buy.note);
    iap.next = 'none';
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(iap.requests).toEqual([
      {
        type: 'subs',
        request: {
          google: {
            skus: ['premium'],
            subscriptionOffers: [{ sku: 'premium', offerToken: 'offer-token-monthly' }],
            obfuscatedAccountId: 'a'.repeat(64),
          },
        },
      },
    ]);
    expect(analytics.events()).toContainEqual({ name: 'subscribe_started', props: {} });
  });

  it('Premium starts once the server confirms the purchase, with no restart', async () => {
    const { calls } = await open();
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-active')).toHaveTextContent(en.premium.active, {
      exact: false,
    });
    expect(verifyCalls(calls)).toEqual([
      ['verify-purchase', { purchase_token: PURCHASE_TOKEN, product_id: 'premium' }],
    ]);
    expect(screen.queryByTestId('premium-subscribe')).toBeNull();
    expect(analytics.events()).toContainEqual({ name: 'premium_purchased', props: {} });
  });

  it('the purchase token never goes into analytics', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    await screen.findByTestId('premium-active');
    expect(JSON.stringify(analytics.events())).not.toContain(PURCHASE_TOKEN);
  });

  it('cancelling in Google Play changes nothing; Subscribe is there again', async () => {
    const { calls } = await open();
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    iap.next = 'cancelled';
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    expect(screen.queryByTestId('premium-buy-error')).toBeNull();
    expect(verifyCalls(calls)).toEqual([]);
  });

  it('mobile billing still pending: says so, no Premium yet', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    iap.next = 'pending';
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-buy-pending')).toHaveTextContent(
      en.premium.buy.pending,
    );
    expect(screen.queryByTestId('premium-active')).toBeNull();
  });

  it('the server says the payment is still pending: same message', async () => {
    await open({ verifyErrorCode: 'purchase_pending' });
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-buy-pending')).toBeOnTheScreen();
  });

  it('offline after paying: the purchase is safe; Try again confirms it', async () => {
    const backend = await open({ verifyErrorCode: 'network' });
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-buy-error')).toHaveTextContent(
      en.premium.buy.errors.network,
    );
    expect(screen.queryByTestId('premium-active')).toBeNull();
    // Back online: the same token is confirmed, without buying again.
    const online = fakeBackend({ completed: true });
    await fireEvent.press(screen.getByTestId('premium-buy-retry'));
    expect(await screen.findByTestId('premium-active')).toBeOnTheScreen();
    expect(iap.requests).toHaveLength(1);
    expect(verifyCalls(online.calls)).toEqual([
      ['verify-purchase', { purchase_token: PURCHASE_TOKEN, product_id: 'premium' }],
    ]);
    expect(verifyCalls(backend.calls)).toHaveLength(1);
  });

  it("another account's purchase: says so plainly, no Premium", async () => {
    await open({ verifyErrorCode: 'purchase_in_use' });
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    const error = await screen.findByTestId('premium-buy-error');
    expect(error).toHaveTextContent(en.premium.buy.errors.purchase_in_use);
    expect(error).not.toHaveTextContent(/409|purchase_in_use/);
    expect(analytics.events()).toContainEqual({
      name: 'purchase_failed',
      props: { code: 'purchase_in_use' },
    });
  });

  it('Google Play fails: a plain message and Try again', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    iap.next = 'error';
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-buy-error')).toHaveTextContent(
      en.premium.buy.errors.store,
    );
    await fireEvent.press(screen.getByTestId('premium-buy-retry'));
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
  });

  it('a purchase bought earlier but not confirmed is confirmed on opening', async () => {
    iap.held = [purchase('purchased')];
    const { calls } = await open();
    expect(await screen.findByTestId('premium-active')).toBeOnTheScreen();
    expect(iap.requests).toEqual([]);
    expect(verifyCalls(calls)).toHaveLength(1);
  });

  it('no Google Play billing on this phone: says so, Subscribe stays off', async () => {
    iap.available = false;
    await open();
    expect(await screen.findByTestId('premium-buy-unavailable')).toHaveTextContent(
      en.premium.buy.unavailable,
    );
    expect(screen.getByTestId('premium-subscribe')).toBeDisabled();
  });

  it('Play does not list the product yet: unavailable, not a crash', async () => {
    iap.products = [];
    await open();
    expect(await screen.findByTestId('premium-buy-unavailable')).toBeOnTheScreen();
  });

  it('subscriptions not configured on the server: says they are not open yet', async () => {
    await open({ verifyErrorCode: 'billing_not_configured' });
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-buy-error')).toHaveTextContent(
      en.premium.buy.errors.billing_not_configured,
    );
  });

  it('already Premium: Google Play is never opened', async () => {
    await open({ premium: true });
    expect(screen.getByTestId('premium-active')).toBeOnTheScreen();
    expect(iap.connections).toBe(0);
  });
});

/**
 * ST-45 · Pay the way I can (mobile balance or phone bill).
 * AC1 Subscribe opens Google Play's own payment sheet. The app has no payment form of its own.
 * AC2 Google shows the methods that work on that phone (card; mobile billing on Dialog, Airtel).
 * AC3 The first time, Google verifies the SIM in the phone by itself. I never type a number.
 * AC4 The Premium screen says mobile balance or bill can be used, with a 3-step reload help.
 * AC5 A failed payment shows a clear reason and keeps me on the free plan.
 *
 * Google Play Billing is the mock in test-utils/iap-mock.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';
import { iap, purchase, resetIap } from '../test-utils/iap-mock';

async function open(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: '/premium' });
  await screen.findByTestId('premium-compare');
  await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  resetIap();
});

describe('ST-45 AC1–AC3: Google Play takes the payment', () => {
  it("Subscribe opens Google Play's sheet; the app shows no payment form or number field", async () => {
    await open();
    iap.next = 'none';
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(iap.requests).toHaveLength(1);
    expect(screen.queryByPlaceholderText(/card|number|phone/i)).toBeNull();
    expect(screen.queryByLabelText(/card number|phone number/i)).toBeNull();
  });
});

describe('ST-45 AC4: mobile balance and the 3-step reload help', () => {
  it('says mobile balance or bill can be used, naming the networks from the server', async () => {
    await open();
    expect(await screen.findByTestId('pay-help-no-card')).toHaveTextContent(
      'No card? Pay with your mobile balance or phone bill (Dialog, Airtel).',
    );
  });

  it('"How do I pay with a reload?" opens 3 steps with the price, and closes again', async () => {
    await open();
    const toggle = await screen.findByTestId('pay-help-toggle');
    expect(toggle).toHaveTextContent(en.premium.pay.howTo, { exact: false });
    expect(screen.queryByTestId('pay-help-steps')).toBeNull();
    await fireEvent.press(toggle);
    expect(toggle).toBeExpanded();
    expect(screen.getByTestId('pay-help-step-1')).toHaveAccessibleName(
      'Step 1: Reload LKR 1,999 or more on the SIM in this phone, at any shop.',
    );
    expect(screen.getByTestId('pay-help-step-2')).toHaveAccessibleName(
      "Step 2: Tap Subscribe. In Google Play, choose your network's billing (e.g. “Dialog billing”). The first time, tap “Add payment method” to find it.",
    );
    expect(screen.getByTestId('pay-help-step-3')).toHaveAccessibleName(
      "Step 3: Google checks the SIM by itself the first time. You don't type a number.",
    );
    expect(analytics.events()).toContainEqual({ name: 'pay_help_opened', props: {} });
    await fireEvent.press(toggle);
    expect(screen.queryByTestId('pay-help-steps')).toBeNull();
  });

  it('notes: any SIM in this phone (not only the registered number), dual SIM, parent approval', async () => {
    await open();
    await fireEvent.press(await screen.findByTestId('pay-help-toggle'));
    expect(screen.getByTestId('pay-help-note-sim')).toHaveTextContent(en.premium.pay.notes.sim);
    expect(screen.getByTestId('pay-help-note-dualSim')).toHaveTextContent(
      en.premium.pay.notes.dualSim,
    );
    expect(screen.getByTestId('pay-help-note-parent')).toHaveTextContent(
      en.premium.pay.notes.parent,
    );
  });

  it('the amount follows the server price', async () => {
    await open({ priceLkr: 2499 });
    await fireEvent.press(await screen.findByTestId('pay-help-toggle'));
    expect(screen.getByTestId('pay-help-step-1')).toHaveAccessibleName(
      'Step 1: Reload LKR 2,499 or more on the SIM in this phone, at any shop.',
    );
  });

  it('no networks configured: the help still works, without names', async () => {
    await open({ carriers: null });
    expect(await screen.findByTestId('pay-help-no-card')).toHaveTextContent(
      en.premium.pay.noCardAny,
    );
    await fireEvent.press(screen.getByTestId('pay-help-toggle'));
    expect(screen.getByTestId('pay-help-step-2')).toHaveAccessibleName(
      `Step 2: ${en.premium.pay.steps['2Any']}`,
    );
  });

  it('Premium students do not see the payment help', async () => {
    fakeBackend({ completed: true, premium: true });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/premium' });
    await screen.findByTestId('premium-active');
    expect(screen.queryByTestId('pay-help')).toBeNull();
  });
});

describe('ST-45 AC5: a failed payment says why and keeps the free plan', () => {
  async function fail(next: typeof iap.next) {
    const backend = await open();
    iap.next = next;
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    return backend;
  }

  it('declined (e.g. not enough balance): check balance or card; still free', async () => {
    const { calls } = await fail('error');
    expect(await screen.findByTestId('premium-buy-error')).toHaveTextContent(
      en.premium.buy.errors.store,
    );
    expect(screen.queryByTestId('premium-active')).toBeNull();
    expect(screen.getByTestId('premium-price')).toBeOnTheScreen();
    expect(calls.functions.filter(([n]) => n === 'verify-purchase')).toEqual([]);
    expect(analytics.events()).toContainEqual({
      name: 'purchase_failed',
      props: { code: 'store' },
    });
  });

  it('no connection to Google Play: says so; still free', async () => {
    await fail('network');
    expect(await screen.findByTestId('premium-buy-error')).toHaveTextContent(
      en.premium.buy.errors.store_network,
    );
    expect(screen.queryByTestId('premium-active')).toBeNull();
  });

  it('a purchase already in progress: finish it in Google Play', async () => {
    await fail('busy');
    expect(await screen.findByTestId('premium-buy-error')).toHaveTextContent(
      en.premium.buy.errors.store_busy,
    );
  });

  it('already bought (e.g. a second tap): that purchase is confirmed, not bought again', async () => {
    iap.held = [purchase('purchased')];
    iap.next = 'already_owned';
    // The held purchase is confirmed on opening already; open with none held first.
    const held = iap.held;
    iap.held = [];
    const { calls } = await open();
    iap.held = held;
    await fireEvent.press(screen.getByTestId('premium-subscribe'));
    expect(await screen.findByTestId('premium-active')).toBeOnTheScreen();
    expect(calls.functions.filter(([n]) => n === 'verify-purchase')).toHaveLength(1);
  });

  it('after a failure, Try again offers Subscribe again', async () => {
    await fail('error');
    await fireEvent.press(await screen.findByTestId('premium-buy-retry'));
    await waitFor(() => expect(screen.getByTestId('premium-subscribe')).toBeEnabled());
    expect(screen.queryByTestId('premium-buy-error')).toBeNull();
  });
});

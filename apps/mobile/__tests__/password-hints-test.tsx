/**
 * Owner feedback on staging (2026-11-29), for every new-password field (ST-04 account,
 * ST-55 reset, ST-56 change):
 * - the rules show live under the password while typing, each ticked as it is met;
 * - "Passwords match" shows only when the password itself meets the rules;
 * - on the account form, pressing Create account with an error scrolls to the first error;
 * - a number that already has an account says so, with a way to log in.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { firstErrorField } from '@/hooks/use-scroll-to-field';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

async function openAccount(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend(opts);
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  const router = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('account-screen');
  return { router, ...backend };
}

const rule = (prefix: string, key: 'length' | 'letter' | 'digit') =>
  screen.getByTestId(`${prefix}-${key}`);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('account form: live password rules', () => {
  it('shows the hint while empty, then the rules as soon as typing starts', async () => {
    await openAccount();
    expect(screen.getByText(en.account.passwordHint)).toBeOnTheScreen();
    expect(screen.queryByTestId('account-password-rules')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('account-password'), 'abcd');
    expect(screen.getByTestId('account-password-rules')).toBeOnTheScreen();
    expect(screen.queryByText(en.account.passwordHint)).toBeNull();
    expect(rule('account-password-rules', 'length')).toHaveTextContent(
      `• ${en.password.rules.length}`,
    );
    expect(rule('account-password-rules', 'letter')).toHaveTextContent(
      `✓ ${en.password.rules.letter}`,
    );
    expect(rule('account-password-rules', 'digit')).toHaveTextContent(
      `• ${en.password.rules.digit}`,
    );
  });

  it('ticks every rule for a good password', async () => {
    await openAccount();
    await fireEvent.changeText(screen.getByTestId('account-password'), 'physics26');
    for (const key of ['length', 'letter', 'digit'] as const) {
      expect(rule('account-password-rules', key)).toHaveTextContent(/^✓/);
    }
  });

  it('does not say "Passwords match" for a password that breaks the rules', async () => {
    await openAccount();
    await fireEvent.changeText(screen.getByTestId('account-password'), 'abcd');
    await fireEvent.changeText(screen.getByTestId('account-confirm'), 'abcd');
    expect(screen.queryByText(en.account.match)).toBeNull();

    await fireEvent.changeText(screen.getByTestId('account-password'), 'physics26');
    await fireEvent.changeText(screen.getByTestId('account-confirm'), 'physics26');
    expect(screen.getByText(en.account.match)).toBeOnTheScreen();
  });

  it('after a failed submit, the rule still missing shows as an error', async () => {
    await openAccount();
    await fireEvent.changeText(screen.getByTestId('account-password'), 'abcdefgh');
    await fireEvent.press(screen.getByTestId('account-submit'));
    expect(screen.getByTestId('account-password-status')).toHaveTextContent(
      en.account.errors.needs_digit,
    );
  });
});

describe('scroll to the first error', () => {
  it('picks the first field in screen order that has an error', () => {
    const order = ['name', 'password', 'privacy'] as const;
    expect(firstErrorField(order, { privacy: 'x', password: 'y' })).toBe('password');
    expect(firstErrorField(order, {})).toBeNull();
  });
});

describe('a number that already has an account', () => {
  it('says so in plain words and offers to log in', async () => {
    const { router, calls } = await openAccount({
      saveError: { message: 'account_already_completed', code: 'P0001' },
    });
    await fireEvent.changeText(screen.getByTestId('account-name'), 'Arjun Kumar');
    await fireEvent.changeText(screen.getByTestId('account-username'), 'arjun_27');
    await fireEvent.changeText(screen.getByTestId('account-password'), 'physics26');
    await fireEvent.changeText(screen.getByTestId('account-confirm'), 'physics26');
    await fireEvent.press(screen.getByTestId('account-year-2027'));
    await fireEvent.press(screen.getByTestId('account-stream-bio'));
    await fireEvent.press(screen.getByTestId('account-age-16_plus'));
    await fireEvent.press(screen.getByTestId('account-privacy-accept'));
    await fireEvent.press(screen.getByTestId('account-submit'));

    expect(await screen.findByTestId('account-error')).toHaveTextContent(
      en.account.errors.account_already_completed,
    );
    await fireEvent.press(screen.getByTestId('account-error-action'));
    await waitFor(() => expect(router.getPathname()).toBe('/login'));
    expect(calls.signOut.length).toBe(1);
  });
});

describe('reset and change password use the same live rules', () => {
  it('reset: rules show while typing the new password', async () => {
    fakeBackend({ signedOut: true });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await renderRouter('src/app', { initialUrl: '/reset' });
    await fireEvent.changeText(await screen.findByTestId('reset-phone'), '077 111 1111');
    await fireEvent.press(screen.getByTestId('reset-send-otp'));
    await fireEvent.changeText(await screen.findByTestId('reset-otp'), '123456');
    await fireEvent.changeText(await screen.findByTestId('reset-password'), 'short1');
    expect(rule('reset-password-rules', 'length')).toHaveTextContent(
      `• ${en.password.rules.length}`,
    );
    expect(rule('reset-password-rules', 'digit')).toHaveTextContent(`✓ ${en.password.rules.digit}`);
  });

  it('change: rules show while typing the new password', async () => {
    fakeBackend({ completed: true });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/change-password' });
    await fireEvent.changeText(await screen.findByTestId('change-password'), 'newphys27');
    for (const key of ['length', 'letter', 'digit'] as const) {
      expect(rule('change-password-rules', key)).toHaveTextContent(/^✓/);
    }
  });
});

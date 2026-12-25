/**
 * ST-48 · Change exam medium later (Screen 9)
 *
 * As a student, I want to switch between Tamil and Sinhala in settings, so that I can fix a
 * wrong choice.
 * AC Settings › "Exam medium" opens the medium screen. My progress is kept.
 *
 * Plus: the profile (which the server uses to pick questions) changes before the screens do;
 * offline nothing changes and the student is told.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { analytics } from '@/lib/analytics';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

async function openSettings(opts: FakeBackendOptions = {}, medium: 'ta' | 'si' = 'ta') {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, medium);
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-screen');
  await fireEvent.press(screen.getByTestId('nav-settings'));
  await screen.findByTestId('settings-screen');
  // The start-up sync (PR #79) wrote the device's medium; only count this story's writes.
  backend.calls.updates.length = 0;
  return { router, ...backend };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-48: Settings › Exam medium', () => {
  it('shows the current medium and opens the medium screen', async () => {
    const { router } = await openSettings();
    expect(screen.getByTestId('settings-medium')).toHaveTextContent(
      new RegExp(`${en.settings.medium}.*${en.language.medium.ta}`),
    );
    await fireEvent.press(screen.getByTestId('settings-medium'));
    await screen.findByTestId('language-screen');
    expect(router.getPathname()).toBe('/language');
    expect(screen.getByText(en.language.changeTitle)).toBeOnTheScreen();
    expect(screen.getByTestId('language-continue')).toHaveTextContent(en.language.save);
    expect(screen.getByTestId('language-option-ta')).toBeSelected();
  });

  it('switching to Sinhala saves it on the profile and the phone, and goes back', async () => {
    const { router, calls } = await openSettings();
    await fireEvent.press(screen.getByTestId('settings-medium'));
    await fireEvent.press(await screen.findByTestId('language-option-si'));
    await fireEvent.press(screen.getByTestId('language-continue'));
    await waitFor(() => expect(router.getPathname()).toBe('/settings'));
    expect(calls.updates).toEqual([['profiles', { locale_code: 'si' }, 'u1']]);
    expect(await AsyncStorage.getItem(LOCALE_STORAGE_KEY)).toBe('si');
    expect(screen.getByTestId('settings-medium')).toHaveTextContent(
      new RegExp(en.language.medium.si),
    );
    expect(analytics.events()).toContainEqual({
      name: 'language_selected',
      props: { locale: 'si', first_launch: false },
    });
  });

  it('keeps progress: no sign-out and nothing deleted', async () => {
    const { calls } = await openSettings();
    await fireEvent.press(screen.getByTestId('settings-medium'));
    await fireEvent.press(await screen.findByTestId('language-option-si'));
    await fireEvent.press(screen.getByTestId('language-continue'));
    await screen.findByTestId('settings-screen');
    expect(calls.signOut).toEqual([]);
    expect(calls.functions).toEqual([]);
    expect(calls.rpc.map(([n]) => n)).not.toContain('remove_unit_target');
  });

  it('saving the same medium just goes back', async () => {
    const { calls } = await openSettings({}, 'si');
    await fireEvent.press(screen.getByTestId('settings-medium'));
    await fireEvent.press(await screen.findByTestId('language-continue'));
    await screen.findByTestId('settings-screen');
    expect(calls.updates).toEqual([]);
  });

  it('offline: says so, and the medium stays the same everywhere', async () => {
    const { router, calls } = await openSettings({
      updateError: { message: 'Failed to fetch', status: 0 },
    });
    await fireEvent.press(screen.getByTestId('settings-medium'));
    await fireEvent.press(await screen.findByTestId('language-option-si'));
    await fireEvent.press(screen.getByTestId('language-continue'));
    expect(await screen.findByTestId('language-error')).toHaveTextContent(en.language.changeFailed);
    expect(router.getPathname()).toBe('/language');
    expect(calls.updates).toEqual([]);
    expect(await AsyncStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ta');
  });

  it('Back leaves without changing anything', async () => {
    const { router, calls } = await openSettings();
    await fireEvent.press(screen.getByTestId('settings-medium'));
    await fireEvent.press(await screen.findByTestId('language-option-si'));
    await fireEvent.press(screen.getByTestId('language-back'));
    await waitFor(() => expect(router.getPathname()).toBe('/settings'));
    expect(calls.updates).toEqual([]);
    expect(await AsyncStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ta');
  });
});

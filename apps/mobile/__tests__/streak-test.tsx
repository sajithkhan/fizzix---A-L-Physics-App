/**
 * ST-12 · Daily streak (Screen 2, Home)
 *
 * AC1 A day counts when I answer at least 5 MCQs.
 * AC2 The streak chip on home shows the current count (for example "7-day streak").
 * AC3 Missing a day resets it to 0.
 * AC1 and AC3 are decided on the server (supabase/tests/93_daily_streak.test.sql); the app
 * shows what the server says and refreshes it whenever Home is shown again.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router as nav } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

async function openHome(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-screen');
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('ST-12 AC2: the streak chip', () => {
  it('shows the current count, e.g. "7-day streak"', async () => {
    await openHome({ streak: 7 });
    const chip = await screen.findByTestId('home-streak');
    expect(chip).toHaveTextContent('7-day streak');
    expect(chip).toHaveAccessibleName('Streak: 7 days in a row with 5 or more MCQs');
  });

  it('reads "1-day streak" for one day', async () => {
    await openHome({ streak: 1 });
    expect(await screen.findByTestId('home-streak')).toHaveTextContent('1-day streak');
  });

  it('a new student, or one who missed a day (0), sees "No streak yet"', async () => {
    await openHome({ streak: 0 });
    expect(await screen.findByTestId('home-streak')).toHaveTextContent(en.home.streak.none);
  });

  it('is hidden if it cannot be loaded, and never shows a code', async () => {
    await openHome({ streak: 4, streakError: { message: 'permission denied', code: '42501' } });
    await screen.findByTestId('home-empty');
    expect(screen.queryByTestId('home-streak')).toBeNull();
  });
});

describe("the streak follows today's answers", () => {
  it('coming back to Home shows the new count', async () => {
    const { setStreak } = await openHome({ streak: 2 });
    expect(await screen.findByTestId('home-streak')).toHaveTextContent('2-day streak');
    // Leave Home for a screen opened over it, then come back.
    await act(async () => nav.push('/units'));
    await screen.findByTestId('units-screen');
    setStreak(3); // today's 5th MCQ answered elsewhere (ST-15)
    await act(async () => nav.back());
    await waitFor(() =>
      expect(screen.getByTestId('home-streak')).toHaveTextContent('3-day streak'),
    );
  });
});

describe('ST-14: tapping the streak chip explains it', () => {
  it('opens a short explanation of how the streak works; OK closes it', async () => {
    await openHome({ streak: 0 });
    const chip = await screen.findByTestId('home-streak');
    expect(chip.props.accessibilityHint).toBe(en.home.streak.hint);
    await fireEvent.press(chip);
    const info = await screen.findByTestId('streak-info');
    expect(info).toHaveTextContent(en.home.streak.infoTitle, { exact: false });
    expect(info).toHaveTextContent(en.home.streak.infoBody, { exact: false });
    await fireEvent.press(screen.getByTestId('streak-info-ok'));
    await waitFor(() => expect(screen.queryByTestId('streak-info')).toBeNull());
  });

  it('with a streak, it also says the current count', async () => {
    await openHome({ streak: 4 });
    await fireEvent.press(await screen.findByTestId('home-streak'));
    expect(await screen.findByTestId('streak-info')).toHaveTextContent(
      "You're on a 4-day streak.",
      { exact: false },
    );
  });
});

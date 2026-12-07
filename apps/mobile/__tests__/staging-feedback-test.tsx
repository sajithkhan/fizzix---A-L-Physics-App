/**
 * Staging feedback, 2026-12-06 (found on the phone):
 * 1. Tapping the Home card should go straight to questions for the selected unit.
 * 2. The free limit counts answers (monthly per unit since ST-43, 2026-12-07). The server rule is in
 *    supabase/tests/104_free_limit_counts_answers.test.sql; here: an answer refused for the
 *    limit says so plainly and reveals nothing.
 * 3. Settings sits in the tab bar with Home and Units.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BackHandler } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const [U1, U2] = UNITS as [(typeof UNITS)[0], (typeof UNITS)[0]];

async function openHome(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    targets: [
      { unitId: U1.id, target: 15, done: 0 },
      { unitId: U2.id, target: 15, done: 0 },
    ],
    progress: { [U1.id]: { questions: 5, done: 0 }, [U2.id]: { questions: 5, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-today');
  return { ...backend, router: app };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('1. Tapping the Home card', () => {
  it('with a unit selected, starts a practice set from that unit', async () => {
    const { calls, router } = await openHome();
    await fireEvent.press(screen.getByTestId('chip-unit-2'));
    expect(screen.getByTestId('home-today-cta')).toHaveTextContent(en.home.today.practise);
    expect(screen.getByTestId('home-today-open').props.accessibilityHint).toBe(
      en.home.today.openUnitHint,
    );

    await fireEvent.press(screen.getByTestId('home-today-open'));
    expect(await screen.findByTestId('practice-question')).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/practice');
    expect(calls.rpc.find(([n]) => n === 'get_practice_set')?.[1]).toEqual({
      p_unit_id: U2.id,
      p_size: 10,
    });
    expect(screen.getByTestId('practice-tag-unit')).toHaveTextContent(U2.names.ta!);
    expect(analytics.events()).toContainEqual({
      name: 'home_today_opened',
      props: { scope: 'unit', unit_position: 2 },
    });
  });

  it('with All selected, opens Units to choose one', async () => {
    await openHome();
    expect(screen.getByTestId('home-today-cta')).toHaveTextContent(en.home.today.chooseUnit);
    await fireEvent.press(screen.getByTestId('home-today-open'));
    expect(await screen.findByTestId('units-screen')).toBeOnTheScreen();
  });

  it('the − / + / Remove buttons still do their own job', async () => {
    const { calls } = await openHome();
    await fireEvent.press(screen.getByTestId('chip-unit-1'));
    await fireEvent.press(screen.getByTestId('edit-inc'));
    await waitFor(() => expect(screen.getByTestId('edit-target')).toHaveTextContent('20'));
    expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
    expect(calls.rpc.some(([n]) => n === 'get_practice_set')).toBe(false);
  });
});

describe('2. The free limit counts answers', () => {
  it('an answer refused for the limit says so and shows no result', async () => {
    await openHome({ answerError: { message: 'free_limit_reached', code: 'P0402' } });
    await fireEvent.press(screen.getByTestId('chip-unit-1'));
    await fireEvent.press(screen.getByTestId('home-today-open'));
    await fireEvent.press(await screen.findByTestId('practice-option-1'));
    // ST-43: Premium opens over the question; closing it returns here.
    await fireEvent.press(await screen.findByTestId('premium-close'));
    expect(await screen.findByTestId('practice-answer-error')).toHaveTextContent(
      en.practice.answerErrors.free_limit_reached,
    );
    expect(screen.queryByTestId('practice-result')).toBeNull();
    expect(screen.queryByTestId('practice-explain')).toBeNull();
  });
});

describe('3. Settings in the tab bar', () => {
  it('Home, Units and Settings; Settings opens from the bar and is marked', async () => {
    const { router } = await openHome();
    expect(screen.getByTestId('nav-settings')).toHaveAccessibleName(en.nav.settings);
    expect(screen.queryByTestId('home-settings')).toBeNull();
    await fireEvent.press(screen.getByTestId('nav-settings'));
    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/settings');
    expect(screen.getByTestId('nav-settings')).toBeSelected();
    await fireEvent.press(screen.getByTestId('nav-units'));
    expect(await screen.findByTestId('units-screen')).toBeOnTheScreen();
  });

  it('Android Back on Settings goes to Home', async () => {
    const spy = jest.spyOn(BackHandler, 'addEventListener');
    await openHome();
    await fireEvent.press(screen.getByTestId('nav-settings'));
    await screen.findByTestId('settings-screen');
    const handler = spy.mock.calls.at(-1)?.[1] as () => boolean;
    let handled = false;
    await act(async () => {
      handled = handler();
    });
    expect(handled).toBe(true);
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    spy.mockRestore();
  });
});

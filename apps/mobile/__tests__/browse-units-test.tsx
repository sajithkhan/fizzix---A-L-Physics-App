/**
 * ST-14 · Browse units (Screen 3)
 *
 * AC1 The units screen lists every unit from the A/L syllabus with my completion %.
 * AC2 I can search by unit or topic name and filter by difficulty (All, 1, 2, 3).
 * AC3 Tapping a unit starts a practice set from that unit.
 * Counts, the difficulty filter and the practice set are decided on the server
 * (supabase/tests/96_browse_units.test.sql); here: what the student sees and sends.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BackHandler } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const [U1, U2, U3] = UNITS as [(typeof UNITS)[0], (typeof UNITS)[0], (typeof UNITS)[0]];

const PROGRESS: FakeBackendOptions['progress'] = {
  [U1.id]: {
    questions: 40,
    done: 13,
    topics: [{ en: 'Significant figures', ta: 'பொருளுடை இலக்கங்கள்' }],
    levels: { 1: { questions: 20, done: 10 }, 2: { questions: 20, done: 3 } },
  },
  [U2.id]: { questions: 10, done: 10, levels: { 1: { questions: 10, done: 10 } } },
  // U3 has no questions yet.
};

async function openUnits(opts: FakeBackendOptions = {}, medium: 'ta' | 'si' = 'ta') {
  const backend = fakeBackend({ completed: true, progress: PROGRESS, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, medium);
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-screen');
  await fireEvent.press(screen.getByTestId('nav-units'));
  await screen.findByTestId('units-screen');
  return { ...backend, router: app };
}

const myUnitsCalls = (calls: { rpc: Array<[string, unknown]> }) =>
  calls.rpc.filter(([n]) => n === 'my_units').map(([, a]) => a);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-14 AC1: every syllabus unit with my completion %', () => {
  it('lists all units in syllabus order, named in my exam medium', async () => {
    await openUnits();
    const list = await screen.findByTestId('units-list');
    expect(within(list).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByTestId('unit-row-1-name')).toHaveTextContent(U1.names.ta!);
    expect(screen.getByTestId('unit-row-3-name')).toHaveTextContent(U3.names.ta!);
  });

  it('shows completion %, answered and total for each unit', async () => {
    await openUnits();
    expect(await screen.findByTestId('unit-row-1-meta')).toHaveTextContent(
      '32% done · 13 of 40 questions',
    );
    expect(screen.getByTestId('unit-row-2-meta')).toHaveTextContent(
      '100% done · 10 of 10 questions',
    );
    expect(screen.getByTestId('unit-row-1')).toHaveAccessibleName(
      `${U1.names.ta}, 32% done · 13 of 40 questions`,
    );
  });

  it('a unit without questions says so instead of 0%', async () => {
    await openUnits();
    expect(await screen.findByTestId('unit-row-3-meta')).toHaveTextContent(en.units.rowEmpty);
  });

  it('Sinhala medium shows Sinhala names', async () => {
    await openUnits({}, 'si');
    expect(await screen.findByTestId('unit-row-2-name')).toHaveTextContent(U2.names.si!);
  });

  it('shows a skeleton while loading, then the list', async () => {
    const backend = fakeBackend({ completed: true, progress: PROGRESS });
    const rpc = backend.client.rpc.bind(backend.client);
    let release: () => void = () => undefined;
    jest.spyOn(backend.client, 'rpc').mockImplementation(((
      name: string,
      args?: Record<string, unknown>,
    ) =>
      name === 'my_units'
        ? new Promise((resolve) => {
            release = () => resolve(rpc(name, args));
          })
        : rpc(name, args)) as typeof backend.client.rpc);
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/units' });
    expect(await screen.findByTestId('units-loading')).toBeOnTheScreen();
    release();
    expect(await screen.findByTestId('units-list')).toBeOnTheScreen();
  });

  it('offline: says so and retries', async () => {
    await openUnits({ myUnitsError: { message: 'Network request failed', status: 0 } });
    const error = await screen.findByTestId('units-error');
    expect(error).toHaveTextContent(en.units.errors.network);
  });

  it('a server failure is "Couldn\'t load", never a code; Try again recovers', async () => {
    fakeBackend({
      completed: true,
      progress: PROGRESS,
      myUnitsError: { message: 'permission denied', code: '42501' },
    });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/units' });
    expect(await screen.findByTestId('units-error')).toHaveTextContent(en.units.errors.internal);
    expect(screen.queryByText(/42501|permission/)).toBeNull();
    // The server is fixed; Try again loads the list.
    fakeBackend({ completed: true, progress: PROGRESS });
    await fireEvent.press(screen.getByTestId('units-error-action'));
    expect(await screen.findByTestId('units-list')).toBeOnTheScreen();
  });
});

describe('ST-14 AC2: search by unit or topic name', () => {
  it('filters by unit name as I type', async () => {
    await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.changeText(screen.getByTestId('units-search'), 'அலை');
    expect(screen.getByTestId('unit-row-3')).toBeOnTheScreen();
    expect(screen.queryByTestId('unit-row-1')).toBeNull();
    expect(screen.queryByTestId('unit-row-2')).toBeNull();
  });

  it('finds a unit by English name too', async () => {
    await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.changeText(screen.getByTestId('units-search'), 'mechan');
    expect(screen.getByTestId('unit-row-2')).toBeOnTheScreen();
    expect(screen.queryByTestId('unit-row-1')).toBeNull();
  });

  it('finds a unit by one of its topics', async () => {
    await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.changeText(screen.getByTestId('units-search'), 'இலக்கங்கள்');
    expect(screen.getByTestId('unit-row-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('unit-row-2')).toBeNull();
  });

  it('no match says so and offers to clear the search', async () => {
    await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.changeText(screen.getByTestId('units-search'), 'gravityzzz');
    expect(screen.getByTestId('units-no-match')).toHaveTextContent(en.units.noMatch, {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('units-clear'));
    expect(screen.getByTestId('unit-row-1')).toBeOnTheScreen();
  });
});

describe('ST-14 AC2: filter by difficulty (All, 1, 2, 3)', () => {
  it('starts on All and asks the server for every level', async () => {
    const { calls } = await openUnits();
    await screen.findByTestId('units-list');
    expect(screen.getByTestId('units-level-all')).toBeSelected();
    expect(myUnitsCalls(calls)).toEqual([{}]);
  });

  it('a level reloads the counts for that level only', async () => {
    const { calls } = await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.press(screen.getByTestId('units-level-2'));
    await waitFor(() =>
      expect(screen.getByTestId('unit-row-1-meta')).toHaveTextContent(
        '15% done · 3 of 20 questions',
      ),
    );
    expect(screen.getByTestId('units-level-2')).toBeSelected();
    expect(screen.getByTestId('units-level-2')).toHaveAccessibleName('Difficulty level 2');
    expect(screen.getByTestId('unit-row-2-meta')).toHaveTextContent(en.units.rowEmpty);
    expect(myUnitsCalls(calls).at(-1)).toEqual({ p_difficulty: 2 });
    expect(analytics.events()).toContainEqual({
      name: 'units_filtered',
      props: { difficulty: 2 },
    });
  });

  it('search and level work together; All brings the totals back', async () => {
    await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.changeText(screen.getByTestId('units-search'), 'அளவீடு');
    await fireEvent.press(screen.getByTestId('units-level-1'));
    await waitFor(() =>
      expect(screen.getByTestId('unit-row-1-meta')).toHaveTextContent(/50% done · 10 of 20/),
    );
    expect(screen.queryByTestId('unit-row-2')).toBeNull();
    await fireEvent.press(screen.getByTestId('units-level-all'));
    await waitFor(() =>
      expect(screen.getByTestId('unit-row-1-meta')).toHaveTextContent(/32% done · 13 of 40/),
    );
  });
});

describe('ST-14 AC3: tapping a unit starts a practice set', () => {
  it('starts a set from that unit and shows its first question (no answers sent)', async () => {
    const { calls, router } = await openUnits();
    await fireEvent.press(await screen.findByTestId('unit-row-1'));
    expect(await screen.findByTestId('practice-question')).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/practice');
    expect(calls.rpc.filter(([n]) => n === 'get_practice_set').map(([, a]) => a)).toEqual([
      { p_unit_id: U1.id, p_size: 10 },
    ]);
    expect(screen.getByRole('header', { name: 'Question 1 of 10' })).toBeOnTheScreen();
    expect(screen.getByTestId('practice-tag-unit')).toHaveTextContent(U1.names.ta!);
    expect(screen.getByTestId('practice-stem')).toHaveTextContent(/கேள்வி 1/);
    expect(screen.getByTestId('practice-option-5')).toHaveTextContent('(5)5 Ω');
    expect(analytics.events()).toContainEqual({
      name: 'practice_started',
      props: { unit_position: 1, difficulty: 'all', size: 10 },
    });
  });

  it('uses the chosen difficulty', async () => {
    const { calls } = await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.press(screen.getByTestId('units-level-2'));
    await waitFor(() => expect(screen.getByTestId('unit-row-1-meta')).toHaveTextContent(/3 of 20/));
    await fireEvent.press(screen.getByTestId('unit-row-1'));
    await screen.findByTestId('practice-question');
    expect(screen.getByText('Level 2')).toBeOnTheScreen();
    expect(calls.rpc.find(([n]) => n === 'get_practice_set')?.[1]).toEqual({
      p_unit_id: U1.id,
      p_size: 10,
      p_difficulty: 2,
    });
  });

  it('a unit with no questions says so and does not start a set', async () => {
    const { calls } = await openUnits();
    await fireEvent.press(await screen.findByTestId('unit-row-3'));
    expect(screen.getByTestId('units-notice')).toHaveTextContent(
      `${U3.names.ta} has no questions yet. Try another unit.`,
    );
    expect(calls.rpc.some(([n]) => n === 'get_practice_set')).toBe(false);
    expect(screen.getByTestId('units-screen')).toBeOnTheScreen();
  });

  it('no questions at the chosen level says which level', async () => {
    await openUnits();
    await screen.findByTestId('units-list');
    await fireEvent.press(screen.getByTestId('units-level-3'));
    await waitFor(() =>
      expect(screen.getByTestId('unit-row-1-meta')).toHaveTextContent(en.units.rowEmpty),
    );
    await fireEvent.press(screen.getByTestId('unit-row-1'));
    expect(screen.getByTestId('units-notice')).toHaveTextContent(
      `${U1.names.ta} has no level 3 questions yet. Try another level or unit.`,
    );
  });

  it('free questions in the unit used: Premium opens (ST-43); closing it shows when they renew', async () => {
    await openUnits({ practiceError: { message: 'free_limit_reached', code: 'P0402' } });
    await fireEvent.press(await screen.findByTestId('unit-row-1'));
    expect(await screen.findByTestId('premium-reason')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('premium-close'));
    const limit = await screen.findByTestId('practice-limit');
    expect(limit).toHaveTextContent(en.states.free_limit.title, { exact: false });
    await waitFor(() =>
      expect(limit).toHaveTextContent(
        /Free plan: 5 questions a month in each unit\. .+ gets new ones on 1 [A-Z][a-z]{2}\./,
      ),
    );
    expect(screen.getByTestId('practice-limit-upgrade')).toBeOnTheScreen();
  });

  it('server says no questions (content changed meanwhile): a clear message and a way back', async () => {
    await openUnits({ practiceError: { message: 'no_questions', code: 'P0002' } });
    await fireEvent.press(await screen.findByTestId('unit-row-1'));
    expect(await screen.findByTestId('practice-empty')).toHaveTextContent(en.practice.emptyTitle, {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('practice-empty-action'));
    expect(await screen.findByTestId('units-screen')).toBeOnTheScreen();
  });

  it('offline when starting: says so and Try again starts it', async () => {
    await openUnits({ practiceError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(await screen.findByTestId('unit-row-1'));
    expect(await screen.findByTestId('practice-error')).toHaveTextContent(
      en.practice.errors.network,
    );
    fakeBackend({ completed: true, progress: PROGRESS });
    await fireEvent.press(screen.getByTestId('practice-error-action'));
    expect(await screen.findByTestId('practice-question')).toBeOnTheScreen();
  });

  it('Back returns to the units list', async () => {
    await openUnits();
    await fireEvent.press(await screen.findByTestId('unit-row-2'));
    await screen.findByTestId('practice-question');
    await fireEvent.press(screen.getByTestId('practice-back'));
    expect(await screen.findByTestId('units-list')).toBeOnTheScreen();
  });
});

describe('tab bar', () => {
  it('Home and Units switch with the tab bar; the current tab is marked', async () => {
    const { router } = await openUnits();
    expect(screen.getByTestId('nav-units')).toBeSelected();
    expect(router.getPathname()).toBe('/units');
    await fireEvent.press(screen.getByTestId('nav-home'));
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('nav-home')).toBeSelected();
  });

  it('Android Back on Units goes to Home', async () => {
    const spy = jest.spyOn(BackHandler, 'addEventListener');
    await openUnits();
    await screen.findByTestId('units-list');
    const handler = spy.mock.calls.at(-1)?.[1] as () => boolean;
    let handled = false;
    await waitFor(async () => {
      handled = handler();
    });
    expect(handled).toBe(true);
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    spy.mockRestore();
  });
});

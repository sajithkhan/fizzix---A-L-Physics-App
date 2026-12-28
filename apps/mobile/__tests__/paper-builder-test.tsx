/**
 * ST-29 · Build my model paper (Screen 8)
 *
 * AC Each unit has a tick box. A ticked unit shows a count stepper (steps of 5, minimum 5)
 *    and difficulty: 1, 2, 3 or mixed. Unticking a unit removes its questions from the total.
 * The count rules are unit-tested in packages/shared/test/paper.test.ts; here: what the
 * student sees and does. The 50-question limit (ST-30) and generating the paper (ST-31) are
 * their own stories.
 */
import * as ReactNative from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { palettes } from '@/theme/tokens';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const [U1, U2, U3] = UNITS as [(typeof UNITS)[0], (typeof UNITS)[0], (typeof UNITS)[0]];

const PROGRESS: FakeBackendOptions['progress'] = {
  [U1.id]: { questions: 40, done: 13 },
  [U2.id]: { questions: 10, done: 0 },
  // U3 has no questions yet.
};

async function openPaper(opts: FakeBackendOptions = {}, medium: 'ta' | 'si' = 'ta') {
  const backend = fakeBackend({ completed: true, progress: PROGRESS, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, medium);
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-screen');
  await fireEvent.press(screen.getByTestId('home-paper'));
  await screen.findByTestId('paper-screen');
  return { ...backend, router: app };
}

const total = () => screen.getByTestId('paper-total');

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-29: Home opens the paper builder', () => {
  it('"My model paper" on Home opens Screen 8 with every unit, nothing ticked', async () => {
    await openPaper();
    const list = await screen.findByTestId('paper-list');
    expect(within(list).getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByTestId('paper-unit-1')).not.toBeChecked();
    expect(screen.getByTestId('paper-unit-1')).toHaveTextContent(U1.names.ta!);
    expect(total()).toHaveTextContent('0 MCQs');
    expect(analytics.events()).toContainEqual({ name: 'paper_builder_opened', props: {} });
  });

  it('unit names are in my exam medium (Sinhala)', async () => {
    await openPaper({}, 'si');
    expect(await screen.findByTestId('paper-unit-2')).toHaveTextContent(U2.names.si!);
  });

  it('Back returns to Home', async () => {
    await openPaper();
    await fireEvent.press(screen.getByTestId('paper-back'));
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
  });
});

describe('ST-29 AC: tick a unit, then its count and difficulty', () => {
  it('ticking shows a stepper at 5 and difficulty 1, 2, 3, Mixed', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    expect(screen.queryByTestId('paper-unit-1-count')).toBeNull();
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    expect(screen.getByTestId('paper-unit-1')).toBeChecked();
    expect(screen.getByTestId('paper-unit-1-count')).toHaveTextContent('5');
    for (const level of ['1', '2', '3', 'mixed']) {
      expect(screen.getByTestId(`paper-unit-1-level-${level}`)).toBeOnTheScreen();
    }
    expect(screen.getByTestId('paper-unit-1-level-mixed')).toHaveTextContent(en.paper.mixed);
    expect(screen.getByTestId('paper-unit-1-level-1')).toBeSelected();
    expect(total()).toHaveTextContent('5 MCQs');
    expect(analytics.events()).toContainEqual({
      name: 'paper_unit_toggled',
      props: { unit_position: 1, ticked: true },
    });
  });

  it('+ and − step by 5; − is off at 5', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    expect(screen.getByTestId('paper-unit-1-dec')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('paper-unit-1-inc'));
    await fireEvent.press(screen.getByTestId('paper-unit-1-inc'));
    expect(screen.getByTestId('paper-unit-1-count')).toHaveTextContent('15');
    expect(screen.getByTestId('paper-unit-1-dec')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('paper-unit-1-dec'));
    expect(screen.getByTestId('paper-unit-1-count')).toHaveTextContent('10');
    expect(total()).toHaveTextContent('10 MCQs');
    expect(screen.getByTestId('paper-unit-1-count')).toHaveAccessibleName(
      `10 MCQs from ${U1.names.ta}`,
    );
  });

  it('each ticked unit keeps its own difficulty', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    await fireEvent.press(screen.getByTestId('paper-unit-2'));
    await fireEvent.press(screen.getByTestId('paper-unit-1-level-mixed'));
    await fireEvent.press(screen.getByTestId('paper-unit-2-level-3'));
    expect(screen.getByTestId('paper-unit-1-level-mixed')).toBeSelected();
    expect(screen.getByTestId('paper-unit-1-level-1')).not.toBeSelected();
    expect(screen.getByTestId('paper-unit-2-level-3')).toBeSelected();
    expect(analytics.events()).toContainEqual({
      name: 'paper_level_changed',
      props: { unit_position: 1, level: 'mixed' },
    });
  });

  it('unticking removes the unit and its questions from the total', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    await fireEvent.press(screen.getByTestId('paper-unit-1-inc'));
    await fireEvent.press(screen.getByTestId('paper-unit-2'));
    expect(total()).toHaveTextContent('15 MCQs');
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    expect(screen.getByTestId('paper-unit-1')).not.toBeChecked();
    expect(screen.queryByTestId('paper-unit-1-count')).toBeNull();
    expect(total()).toHaveTextContent('5 MCQs');
  });

  it('a unit with no questions yet cannot be ticked and says why', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    expect(screen.getByTestId('paper-unit-3')).toBeDisabled();
    expect(screen.getByTestId('paper-unit-3')).toHaveTextContent(en.paper.noQuestions, {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('paper-unit-3'));
    expect(total()).toHaveTextContent('0 MCQs');
  });
});

describe('ST-29: loading, offline and error states', () => {
  it('shows a skeleton while units load', async () => {
    const backend = fakeBackend({ completed: true, progress: PROGRESS });
    jest
      .spyOn(backend.client, 'rpc')
      .mockImplementation((() => new Promise(() => undefined)) as typeof backend.client.rpc);
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/paper' });
    expect(await screen.findByTestId('paper-loading')).toBeOnTheScreen();
  });

  it('offline: says so; Try again loads the units', async () => {
    await openPaper({ myUnitsError: { message: 'Network request failed', status: 0 } });
    expect(await screen.findByTestId('paper-error')).toHaveTextContent(en.paper.errors.network);
    fakeBackend({ completed: true, progress: PROGRESS });
    await fireEvent.press(screen.getByTestId('paper-error-action'));
    expect(await screen.findByTestId('paper-list')).toBeOnTheScreen();
  });

  it('a server failure is "Couldn\'t load", never a code', async () => {
    await openPaper({ myUnitsError: { message: 'permission denied', code: '42501' } });
    expect(await screen.findByTestId('paper-error')).toHaveTextContent(en.paper.errors.internal);
    expect(screen.queryByText(/42501|permission/)).toBeNull();
  });
});

describe('ST-29: both themes', () => {
  it('dark theme uses the dark palette', async () => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark');
    await openPaper();
    const style = ReactNative.StyleSheet.flatten(screen.getByTestId('paper-screen').props.style);
    expect(style.backgroundColor).toBe(palettes.dark.background);
  });
});

/**
 * ST-29 · Build my model paper (Screen 8)
 *
 * AC Each unit has a tick box. A ticked unit shows a count stepper (steps of 5, minimum 5)
 *    and difficulty: 1, 2, 3 or mixed. Unticking a unit removes its questions from the total.
 * The count rules are unit-tested in packages/shared/test/paper.test.ts; here: what the
 * student sees and does.
 *
 * ST-30 · Keep the paper at 50 MCQs or fewer
 * AC1 The header shows "X / 50 MCQ" and the estimated time (50 MCQs = 2 hours, scaled).
 * AC2 At 50, + and new ticks are blocked, with a hint to reduce another unit.
 * AC3 "Make the paper" is disabled at 0.
 *
 * ST-31 · Generate and preview the paper
 * AC1 Questions are picked on the server from the verified bank to match each unit's count
 *     and difficulty, with no repeats from my last 7 days where possible
 *     (supabase/tests/122_model_paper.test.sql); here: what the app sends.
 * AC2 The preview shows a paper header (number, time, total), a per-unit summary and the
 *     first question.
 * AC3 "Change choices" goes back to the builder with my choices kept.
 */
import * as ReactNative from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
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
    expect(total()).toHaveTextContent('0 / 50 MCQs');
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
    expect(total()).toHaveTextContent('5 / 50 MCQs');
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
    expect(total()).toHaveTextContent('10 / 50 MCQs');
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
    expect(total()).toHaveTextContent('15 / 50 MCQs');
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    expect(screen.getByTestId('paper-unit-1')).not.toBeChecked();
    expect(screen.queryByTestId('paper-unit-1-count')).toBeNull();
    expect(total()).toHaveTextContent('5 / 50 MCQs');
  });

  it('a unit with no questions yet cannot be ticked and says why', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    expect(screen.getByTestId('paper-unit-3')).toBeDisabled();
    expect(screen.getByTestId('paper-unit-3')).toHaveTextContent(en.paper.noQuestions, {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('paper-unit-3'));
    expect(total()).toHaveTextContent('0 / 50 MCQs');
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

/** Tick unit 1 and press + until the paper holds `count` questions (steps of 5). */
async function fillUnit1(count: number) {
  await fireEvent.press(screen.getByTestId('paper-unit-1'));
  for (let n = 5; n < count; n += 5) {
    await fireEvent.press(screen.getByTestId('paper-unit-1-inc'));
  }
}

const ALL_FILLED: FakeBackendOptions = {
  progress: { ...PROGRESS, [U3.id]: { questions: 5, done: 0 } },
};

describe('ST-30 AC1: "X / 50 MCQ" and the estimated time', () => {
  it('starts at 0 / 50 with no time', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    expect(total()).toHaveTextContent('0 / 50 MCQs');
    expect(screen.getByTestId('paper-time')).toHaveTextContent(en.paper.timeNone);
  });

  it('time is scaled from 50 MCQs = 2 hours', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    await fillUnit1(5);
    expect(screen.getByTestId('paper-time')).toHaveTextContent('About 12 min');
    await fireEvent.press(screen.getByTestId('paper-unit-1')); // untick
    await fillUnit1(25);
    expect(total()).toHaveTextContent('25 / 50 MCQs');
    expect(screen.getByTestId('paper-time')).toHaveTextContent('About 1 h');
    await fireEvent.press(screen.getByTestId('paper-unit-1-inc'));
    expect(screen.getByTestId('paper-time')).toHaveTextContent('About 1 h 12 min');
  });

  it('the header reads as one line for screen readers', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    await fillUnit1(15);
    expect(screen.getByTestId('paper-summary')).toHaveAccessibleName(
      'Questions on the paper: 15 of 50 MCQs, about 36 min',
    );
  });
});

describe('ST-30 AC2: at 50, + and new ticks are blocked, with a hint', () => {
  it('+ turns off at 50 and the hint shows', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    expect(screen.queryByTestId('paper-full')).toBeNull();
    await fillUnit1(50);
    expect(total()).toHaveTextContent('50 / 50 MCQs');
    expect(screen.getByTestId('paper-time')).toHaveTextContent('About 2 h');
    expect(screen.getByTestId('paper-unit-1-inc')).toBeDisabled();
    expect(screen.getByTestId('paper-full')).toHaveTextContent(
      en.paper.full.replace('{{max}}', '50'),
    );
    expect(analytics.events()).toContainEqual({ name: 'paper_limit_reached', props: {} });
  });

  it('a new tick is blocked at 50, and lowering another unit makes room', async () => {
    await openPaper(ALL_FILLED);
    await screen.findByTestId('paper-list');
    await fillUnit1(50);
    expect(screen.getByTestId('paper-unit-2')).toBeDisabled();
    expect(screen.getByTestId('paper-unit-2')).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('paper-unit-2'));
    expect(total()).toHaveTextContent('50 / 50 MCQs');
    // − still works at 50 and frees room for another unit.
    await fireEvent.press(screen.getByTestId('paper-unit-1-dec'));
    expect(screen.queryByTestId('paper-full')).toBeNull();
    expect(screen.getByTestId('paper-unit-2')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('paper-unit-2'));
    expect(screen.getByTestId('paper-unit-2')).toBeChecked();
    expect(total()).toHaveTextContent('50 / 50 MCQs');
  });

  it('at 50 a ticked unit can still be unticked', async () => {
    await openPaper(ALL_FILLED);
    await screen.findByTestId('paper-list');
    await fillUnit1(50);
    expect(screen.getByTestId('paper-unit-1')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    expect(total()).toHaveTextContent('0 / 50 MCQs');
  });
});

describe('ST-30 AC3: "Make the paper" is disabled at 0', () => {
  it('is off with nothing ticked and on once a unit is ticked', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    expect(screen.getByTestId('paper-generate')).toBeDisabled();
    expect(screen.getByTestId('paper-generate')).toHaveTextContent(en.paper.generate);
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    expect(screen.getByTestId('paper-generate')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    expect(screen.getByTestId('paper-generate')).toBeDisabled();
  });
});

async function makePaper() {
  await fireEvent.press(screen.getByTestId('paper-generate'));
  return screen.findByTestId('paper-preview');
}

describe('ST-31 AC1: "Make the paper" asks the server for my choices', () => {
  it('sends each ticked unit with its count and difficulty (mixed = null)', async () => {
    const { calls } = await openPaper();
    await screen.findByTestId('paper-list');
    await fillUnit1(10);
    await fireEvent.press(screen.getByTestId('paper-unit-1-level-2'));
    await fireEvent.press(screen.getByTestId('paper-unit-2'));
    await fireEvent.press(screen.getByTestId('paper-unit-2-level-mixed'));
    await makePaper();
    expect(calls.rpc.filter(([n]) => n === 'create_model_paper')).toEqual([
      [
        'create_model_paper',
        {
          p_units: [
            { unit_id: U1.id, count: 10, difficulty: 2 },
            { unit_id: U2.id, count: 5, difficulty: null },
          ],
        },
      ],
    ]);
    expect(analytics.events()).toContainEqual({
      name: 'paper_generated',
      props: { total: 15, units: 2, short: false },
    });
  });
});

describe('ST-31 AC2: the preview', () => {
  it('shows the paper number, time and total, each unit and the first question', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    await fillUnit1(10);
    await fireEvent.press(screen.getByTestId('paper-unit-1-level-2'));
    await fireEvent.press(screen.getByTestId('paper-unit-2'));
    await fireEvent.press(screen.getByTestId('paper-unit-2-level-mixed'));
    await makePaper();
    expect(screen.getByTestId('paper-ready')).toHaveTextContent('15 MCQs · About 36 min', {
      exact: false,
    });
    expect(screen.getByTestId('paper-number')).toHaveTextContent('Model paper #12');
    expect(screen.getByTestId('paper-header')).toHaveTextContent('Time: 36 min · Questions: 15', {
      exact: false,
    });
    expect(screen.getByTestId('paper-summary-1')).toHaveTextContent(U1.names.ta!, {
      exact: false,
    });
    expect(screen.getByTestId('paper-summary-1')).toHaveTextContent('10 MCQs · Level 2', {
      exact: false,
    });
    expect(screen.getByTestId('paper-summary-2')).toHaveTextContent('5 MCQs · Mixed', {
      exact: false,
    });
    expect(screen.getByTestId('paper-first-stem')).toHaveTextContent(/^1\. ஒரு பந்து/);
    expect(screen.getByTestId('paper-first-option-3')).toHaveTextContent('(3) 40 m');
    expect(screen.getByTestId('paper-more')).toHaveTextContent('… and 14 more questions');
    // The builder is hidden while the preview shows.
    expect(screen.queryByTestId('paper-list')).toBeNull();
  });

  it('says when the bank had fewer questions than asked', async () => {
    await openPaper({ paperBank: { [U1.id]: 7 } });
    await screen.findByTestId('paper-list');
    await fillUnit1(10);
    await makePaper();
    expect(screen.getByTestId('paper-summary-1')).toHaveTextContent(
      '7 of 10 MCQs · Level 1 (not enough questions yet)',
      { exact: false },
    );
    expect(screen.getByTestId('paper-number')).toBeOnTheScreen();
  });

  it('shows the button busy while the paper is made', async () => {
    const backend = fakeBackend({ completed: true, progress: PROGRESS });
    const rpc = backend.client.rpc.bind(backend.client);
    let release: () => void = () => undefined;
    jest.spyOn(backend.client, 'rpc').mockImplementation(((
      name: string,
      args?: Record<string, unknown>,
    ) =>
      name === 'create_model_paper'
        ? new Promise((resolve) => {
            release = () => resolve(rpc(name, args));
          })
        : rpc(name, args)) as typeof backend.client.rpc);
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/paper' });
    await screen.findByTestId('paper-list');
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    await fireEvent.press(screen.getByTestId('paper-generate'));
    expect(screen.getByTestId('paper-generate')).toBeDisabled();
    release();
    expect(await screen.findByTestId('paper-preview')).toBeOnTheScreen();
  });
});

describe('ST-31 AC3: "Change choices" goes back with my choices kept', () => {
  it('returns to the builder with the same units, counts and levels', async () => {
    await openPaper();
    await screen.findByTestId('paper-list');
    await fillUnit1(15);
    await fireEvent.press(screen.getByTestId('paper-unit-1-level-3'));
    await makePaper();
    await fireEvent.press(screen.getByTestId('paper-rebuild'));
    expect(await screen.findByTestId('paper-list')).toBeOnTheScreen();
    expect(screen.getByTestId('paper-unit-1')).toBeChecked();
    expect(screen.getByTestId('paper-unit-1-count')).toHaveTextContent('15');
    expect(screen.getByTestId('paper-unit-1-level-3')).toBeSelected();
    expect(total()).toHaveTextContent('15 / 50 MCQs');
    expect(analytics.events()).toContainEqual({ name: 'paper_rebuild', props: {} });
  });
});

describe('ST-31: when the paper cannot be made', () => {
  async function failWith(error: { message: string; code?: string; status?: number }) {
    await openPaper({ paperError: error });
    await screen.findByTestId('paper-list');
    await fireEvent.press(screen.getByTestId('paper-unit-1'));
    await fireEvent.press(screen.getByTestId('paper-generate'));
    return screen.findByTestId('paper-notice');
  }

  it('offline: says so and keeps my choices', async () => {
    const notice = await failWith({ message: 'Network request failed', status: 0 });
    expect(notice).toHaveTextContent(en.paper.generateErrors.network);
    expect(screen.getByTestId('paper-unit-1')).toBeChecked();
  });

  it('no questions: says so', async () => {
    const notice = await failWith({ message: 'no_questions', code: 'P0002' });
    expect(notice).toHaveTextContent(en.paper.generateErrors.no_questions);
  });

  it('free plan used: says so and offers Premium', async () => {
    const notice = await failWith({ message: 'free_limit_reached', code: 'P0402' });
    expect(notice).toHaveTextContent(en.premium.reason.model_paper, { exact: false });
    await fireEvent.press(screen.getByTestId('paper-premium'));
    expect(await screen.findByTestId('premium-screen')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'paper_generate_failed',
      props: { reason: 'free_limit_reached' },
    });
  });

  it('a server failure never shows a code', async () => {
    const notice = await failWith({ message: 'permission denied', code: '42501' });
    expect(notice).toHaveTextContent(en.paper.generateErrors.internal);
    expect(screen.queryByText(/42501|permission/)).toBeNull();
  });
});

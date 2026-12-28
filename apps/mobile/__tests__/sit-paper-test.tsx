/**
 * ST-32 · Attempt the paper with a timer (Screens 8 and 4)
 *
 * AC1 "Write now" starts a countdown for the estimated time.
 * AC2 Answers are shown only at the end, with score, time taken and per-unit breakdown.
 * AC3 Each question then links to its explanation.
 * The clock, saving and marking are on the server (supabase/tests/123_sit_model_paper.test.sql);
 * here: what the student sees and sends.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const [U1] = UNITS as [(typeof UNITS)[0]];
const ITEM = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Home › My model paper › tick unit 1 › Make the paper › Write now. */
async function sitPaper(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 40, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', { initialUrl: '/paper' });
  await screen.findByTestId('paper-list');
  await fireEvent.press(screen.getByTestId('paper-unit-1'));
  await fireEvent.press(screen.getByTestId('paper-generate'));
  await screen.findByTestId('paper-preview');
  await fireEvent.press(screen.getByTestId('paper-start'));
  await screen.findByTestId('sit-screen');
  return { ...backend, router: app };
}

const rpcCalls = (calls: { rpc: Array<[string, unknown]> }, name: string) =>
  calls.rpc.filter(([n]) => n === name).map(([, a]) => a);

async function finishNow() {
  await fireEvent.press(screen.getByTestId('sit-finish'));
  await fireEvent.press(await screen.findByTestId('sit-confirm-ok'));
  return screen.findByTestId('sit-result');
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-32 AC1: "Write now" starts the countdown', () => {
  it('the preview offers "Write now", which starts the paper on the server', async () => {
    const { calls } = await sitPaper();
    expect(rpcCalls(calls, 'start_model_paper')).toEqual([
      { p_set_id: '30000000-0000-4000-8000-000000000009' },
    ]);
    expect(await screen.findByTestId('sit-timer')).toHaveTextContent('24:00');
    expect(screen.getByTestId('sit-timer')).toHaveAccessibleName('24 min left');
    expect(screen.getByTestId('sit-count')).toHaveTextContent('1 / 3');
    expect(screen.getByTestId('sit-stem')).toHaveTextContent(/^வினா 1/);
    expect(analytics.events()).toContainEqual({
      name: 'paper_started',
      props: { total: 3, resumed: false },
    });
  });

  it('when the time runs out the paper ends by itself', async () => {
    await sitPaper({ paperSecondsLeft: 1 });
    expect(await screen.findByTestId('sit-result', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(screen.getByTestId('sit-time-up')).toHaveTextContent(en.sit.timeUp);
    expect(analytics.events()).toContainEqual({ name: 'paper_time_up', props: {} });
  });

  it('opening a paper again keeps my saved answers', async () => {
    await sitPaper({ paperAnswers: [{ item_id: ITEM(1), selected: 4 }] });
    expect(await screen.findByTestId('sit-option-4')).toBeSelected();
    expect(screen.getByTestId('sit-map-1')).toHaveAccessibleName('Question 1, answered');
  });
});

describe('ST-32 AC2: answers only at the end', () => {
  it('a choice is saved without saying if it is right, and can be changed', async () => {
    const { calls } = await sitPaper();
    await fireEvent.press(await screen.findByTestId('sit-option-3'));
    await waitFor(() => expect(screen.getByTestId('sit-option-3')).toBeSelected());
    await fireEvent.press(screen.getByTestId('sit-option-2'));
    await waitFor(() => expect(screen.getByTestId('sit-option-2')).toBeSelected());
    expect(screen.getByTestId('sit-option-3')).not.toBeSelected();
    expect(rpcCalls(calls, 'save_paper_answer')).toEqual([
      { p_item_id: ITEM(1), p_selected: 3 },
      { p_item_id: ITEM(1), p_selected: 2 },
    ]);
    expect(screen.queryByText(/Correct|Not quite|Wrong/)).toBeNull();
  });

  it('Next and Back move between questions; the map jumps to one', async () => {
    await sitPaper();
    await fireEvent.press(await screen.findByTestId('sit-next'));
    expect(screen.getByTestId('sit-count')).toHaveTextContent('2 / 3');
    await fireEvent.press(screen.getByTestId('sit-prev'));
    expect(screen.getByTestId('sit-count')).toHaveTextContent('1 / 3');
    expect(screen.getByTestId('sit-prev')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('sit-map-3'));
    expect(screen.getByTestId('sit-count')).toHaveTextContent('3 / 3');
    expect(screen.getByTestId('sit-next')).toBeDisabled();
  });

  it('Finish asks first and says how many are blank', async () => {
    await sitPaper();
    await fireEvent.press(await screen.findByTestId('sit-option-2'));
    await fireEvent.press(screen.getByTestId('sit-finish'));
    expect(await screen.findByTestId('sit-confirm')).toHaveTextContent('2 of 3 not answered', {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('sit-confirm-cancel'));
    expect(screen.queryByTestId('sit-result')).toBeNull();
  });

  it('the result shows the score, the time taken and each unit', async () => {
    const { calls } = await sitPaper();
    await fireEvent.press(await screen.findByTestId('sit-option-2'));
    await fireEvent.press(screen.getByTestId('sit-next'));
    await fireEvent.press(screen.getByTestId('sit-option-4'));
    await finishNow();
    expect(rpcCalls(calls, 'finish_model_paper')).toHaveLength(1);
    expect(screen.getByTestId('sit-score')).toHaveTextContent('1 / 3');
    expect(screen.getByTestId('sit-time')).toHaveTextContent('Time taken: 10 min of 24 min');
    expect(screen.getByTestId('sit-unit-1')).toHaveTextContent(U1.names.ta!, { exact: false });
    expect(screen.getByTestId('sit-unit-1')).toHaveTextContent('1 / 3', { exact: false });
    expect(screen.getByTestId('sit-q-1')).toHaveTextContent('Your answer (2) ✓', { exact: false });
    expect(screen.getByTestId('sit-q-2')).toHaveTextContent('Your answer (4) ✗ · Correct (2)', {
      exact: false,
    });
    expect(screen.getByTestId('sit-q-3')).toHaveTextContent('Not answered · Correct (2)', {
      exact: false,
    });
    expect(analytics.events()).toContainEqual({
      name: 'paper_finished',
      props: { total: 3, score: 1, answered: 2, time_up: false },
    });
  });
});

describe('ST-34 AC2: the answer key is only in the app, after the paper', () => {
  it('the result has the answer key', async () => {
    await sitPaper();
    expect(screen.queryByTestId('sit-key')).toBeNull();
    await finishNow();
    expect(screen.getByTestId('sit-key-1')).toHaveTextContent('1. (2)');
    expect(screen.getByTestId('sit-key-3')).toHaveTextContent('3. (2)');
  });
});

describe('ST-32 AC3: each question links to its explanation', () => {
  it('tapping a question opens its explanation', async () => {
    await sitPaper();
    await fireEvent.press(await screen.findByTestId('sit-option-4'));
    await finishNow();
    await fireEvent.press(screen.getByTestId('sit-q-1'));
    expect(await screen.findByTestId('explanation')).toBeOnTheScreen();
    expect(screen.getByTestId('explanation-answer')).toHaveTextContent('(2)', { exact: false });
    expect(screen.getByText('Why 1')).toBeOnTheScreen();
  });

  it('Done goes back to Home', async () => {
    await sitPaper();
    await finishNow();
    await fireEvent.press(screen.getByTestId('sit-done'));
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
  });
});

describe('ST-32: loading, offline and error states', () => {
  it('starting offline says so; Try again starts it', async () => {
    const backend = fakeBackend({
      completed: true,
      progress: { [U1.id]: { questions: 40, done: 0 } },
      paperStartError: { message: 'Network request failed', status: 0 },
    });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', {
      initialUrl: '/paper-sit?set=30000000-0000-4000-8000-000000000009',
    });
    expect(await screen.findByTestId('sit-error')).toHaveTextContent(en.sit.errors.network);
    void backend;
    fakeBackend({ completed: true, progress: { [U1.id]: { questions: 40, done: 0 } } });
    await fireEvent.press(screen.getByTestId('sit-error-action'));
    expect(await screen.findByTestId('sit-stem')).toBeOnTheScreen();
  });

  it('a paper already finished opens its result', async () => {
    fakeBackend({
      completed: true,
      paperStartError: { message: 'paper_finished', code: '22023' },
    });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', {
      initialUrl: '/paper-sit?set=30000000-0000-4000-8000-000000000009',
    });
    expect(await screen.findByTestId('sit-result')).toBeOnTheScreen();
  });

  it('a choice that could not be saved says so and is not kept', async () => {
    await sitPaper({ paperSaveError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(await screen.findByTestId('sit-option-3'));
    expect(await screen.findByTestId('sit-save-error')).toHaveTextContent(
      en.sit.saveErrors.network,
    );
    expect(screen.getByTestId('sit-option-3')).not.toBeSelected();
  });

  it('finishing offline says so and keeps the paper open', async () => {
    await sitPaper({ paperFinishError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(await screen.findByTestId('sit-finish'));
    await fireEvent.press(await screen.findByTestId('sit-confirm-ok'));
    expect(await screen.findByTestId('sit-save-error')).toHaveTextContent(
      en.sit.finishErrors.network,
    );
    expect(screen.getByTestId('sit-stem')).toBeOnTheScreen();
  });

  it('a server failure never shows a code', async () => {
    await sitPaper({ paperSaveError: { message: 'permission denied', code: '42501' } });
    await fireEvent.press(await screen.findByTestId('sit-option-3'));
    expect(await screen.findByTestId('sit-save-error')).toHaveTextContent(
      en.sit.saveErrors.internal,
    );
    expect(screen.queryByText(/42501|permission/)).toBeNull();
  });
});

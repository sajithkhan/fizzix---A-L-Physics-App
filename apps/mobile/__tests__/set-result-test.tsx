/**
 * ST-35 · See my set result as a game score (Screen 10)
 *
 * AC1 The result shows score (for example 8 / 10), time, 0 to 3 stars, XP earned and level
 *     progress. All of it comes from the server (finish_practice_set), never the phone.
 * AC2 XP: 10 per right answer plus a speed bonus of up to 20 XP (worked out by the server).
 * AC3 Stars: 3 for 9-10 right, 2 for 7-8, 1 for 5-6.
 * AC4 Wrong answers are listed with a link to their explanations.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;

async function openSet(questions: number, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', {
    initialUrl: `/practice?unit=${U1.id}&position=1&name=${encodeURIComponent(U1.names.ta!)}`,
  });
  await screen.findByTestId('practice-question');
  return backend;
}

/** Answers every question in turn (option 3 is right) and presses Finish. */
async function play(picks: number[]) {
  for (const pick of picks) {
    await fireEvent.press(screen.getByTestId(`practice-option-${pick}`));
    await screen.findByTestId('practice-result');
    await fireEvent.press(screen.getByTestId('practice-next'));
  }
}

/** 8 right, 2 wrong (questions 4 and 9). */
const EIGHT_OF_TEN = [3, 3, 3, 1, 3, 3, 3, 3, 5, 3];

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-35 AC1: score, time, stars, XP and level', () => {
  it('shows 8 / 10, the time, 2 stars, XP and level progress from the server', async () => {
    const { calls } = await openSet(10, {
      setResultSeconds: 134,
      setResultSpeedXp: 14,
      xpBefore: 120,
    });
    await play(EIGHT_OF_TEN);

    expect(await screen.findByTestId('set-result')).toBeOnTheScreen();
    expect(calls.rpc).toContainEqual([
      'finish_practice_set',
      { p_set_id: '30000000-0000-4000-8000-000000000001' },
    ]);
    expect(screen.getByRole('header', { name: `${U1.names.ta} · set finished` })).toBeOnTheScreen();
    expect(screen.getByTestId('set-score')).toHaveTextContent('8 / 10');
    expect(screen.getByLabelText('Score: 8 out of 10')).toBeOnTheScreen();
    expect(screen.getByTestId('set-time')).toHaveTextContent('Time: 2 min 14 s');
    expect(screen.getByLabelText('2 stars out of 3')).toBeOnTheScreen();
    expect(screen.getByTestId('set-xp')).toHaveTextContent('+94 XP');
    // 120 before + 94 = 214: level 2, 14 of 200.
    expect(screen.getByTestId('set-level')).toHaveTextContent('Level 2');
    expect(screen.getByTestId('set-level-next')).toHaveTextContent('186 XP to level 3');
    expect(screen.getByTestId('set-level-bar')).toHaveAccessibilityValue({
      min: 0,
      max: 200,
      now: 14,
    });
    expect(screen.queryByTestId('practice-topbar')).toBeNull();
    expect(analytics.events()).toContainEqual({
      name: 'set_result_shown',
      props: { unit_position: 1, size: 10, correct: 8, stars: 2, xp: 94, level: 2 },
    });
  });

  it('a short time shows seconds only', async () => {
    await openSet(1, { setResultSeconds: 45 });
    await play([3]);
    expect(await screen.findByTestId('set-time')).toHaveTextContent('Time: 45 s');
  });

  it('shows a loading state while the server works it out', async () => {
    await openSet(1, { setResultPending: true });
    await play([3]);
    expect(await screen.findByTestId('set-result-loading')).toBeOnTheScreen();
    expect(screen.getByLabelText(en.result.loading)).toBeOnTheScreen();
  });

  it('offline: says so and tries again', async () => {
    const backend = await openSet(1, {
      setResultError: { message: 'Network request failed', status: 0 },
    });
    await play([3]);
    const error = await screen.findByTestId('set-result-error');
    expect(error).toHaveTextContent(en.result.errors.network);
    expect(analytics.events()).toContainEqual({
      name: 'set_result_failed',
      props: { reason: 'network' },
    });
    await fireEvent.press(screen.getByTestId('set-result-error-action'));
    expect(backend.calls.rpc.filter(([n]) => n === 'finish_practice_set')).toHaveLength(2);
  });

  it('a server error shows a plain message, never details', async () => {
    await openSet(1, { setResultError: { message: 'boom', code: 'XX000' } });
    await play([3]);
    expect(await screen.findByTestId('set-result-error')).toHaveTextContent(
      en.result.errors.internal,
    );
  });

  it('a set the server sees as unfinished falls back to the plain score', async () => {
    await openSet(1, { setResultError: { message: 'set_not_finished', code: '22023' } });
    await play([3]);
    expect(await screen.findByTestId('practice-score')).toHaveTextContent('You got 1 of 1 right.');
  });
});

describe('ST-35 AC2: XP', () => {
  it('10 XP per right answer and the speed bonus, each shown', async () => {
    await openSet(10, { setResultSpeedXp: 20 });
    await play([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
    expect(await screen.findByTestId('set-xp-correct')).toHaveTextContent('+100 XP right answers');
    expect(screen.getByTestId('set-xp-speed')).toHaveTextContent('+20 XP speed bonus');
    expect(screen.getByTestId('set-xp')).toHaveTextContent('+120 XP');
  });
});

describe('ST-35 AC3: stars', () => {
  it.each([
    [10, 3],
    [9, 3],
    [8, 2],
    [7, 2],
    [6, 1],
    [5, 1],
    [4, 0],
  ])('%i right: %i stars', async (right, stars) => {
    await openSet(10);
    await play(Array.from({ length: 10 }, (_, i) => (i < right ? 3 : 1)));
    const box = await screen.findByTestId('set-stars');
    expect(within(box).queryAllByTestId('set-star-on')).toHaveLength(stars);
    expect(within(box).queryAllByTestId('set-star-off')).toHaveLength(3 - stars);
  });
});

describe('ST-35 AC4: wrong answers link to their explanations', () => {
  it('lists each wrong answer with my pick and the right answer', async () => {
    await openSet(10);
    await play(EIGHT_OF_TEN);
    expect(await screen.findByRole('header', { name: '2 wrong answers' })).toBeOnTheScreen();
    const q4 = screen.getByTestId('set-wrong-4');
    expect(q4).toHaveTextContent(/Q4/);
    expect(q4).toHaveTextContent(/கேள்வி 4/);
    expect(q4).toHaveTextContent(/You picked \(1\)\. Answer: \(3\) 3 Ω/);
    expect(screen.getByTestId('set-wrong-9')).toHaveTextContent(/You picked \(5\)/);
    expect(screen.queryByTestId('set-wrong-1')).toBeNull();
  });

  it('opens the explanation, with my answer marked, and closes back to the result', async () => {
    await openSet(10);
    await play(EIGHT_OF_TEN);
    await fireEvent.press(await screen.findByLabelText('Question 9: see explanation'));
    expect(await screen.findByText('காரணம் 9')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'result_explanation_opened',
      props: { unit_position: 1 },
    });
    await fireEvent.press(screen.getByTestId('explanation-back'));
    expect(screen.queryByText('காரணம் 9')).toBeNull();
    expect(screen.getByTestId('set-result')).toBeOnTheScreen();
  });

  it('all right: nothing to review', async () => {
    await openSet(2);
    await play([3, 3]);
    expect(await screen.findByTestId('set-all-right')).toHaveTextContent(en.result.allRight);
  });
});

describe('ST-35 a similar question keeps the short card', () => {
  it('no game score for a single similar question', async () => {
    const { calls } = await openSet(10);
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    await screen.findByTestId('practice-result');
    await fireEvent.press(await screen.findByTestId('practice-explain'));
    await fireEvent.press(await screen.findByTestId('explanation-similar'));
    await screen.findByTestId('practice-question');
    await fireEvent.press(screen.getByTestId('practice-option-3'));
    await screen.findByTestId('practice-result');
    await fireEvent.press(screen.getByTestId('practice-next'));
    expect(await screen.findByTestId('practice-score')).toHaveTextContent('You got 1 of 1 right.');
    expect(calls.rpc.filter(([n]) => n === 'finish_practice_set')).toHaveLength(0);
  });
});

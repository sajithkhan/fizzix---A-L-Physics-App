/**
 * ST-16 · See progress inside a set (Screen 4)
 *
 * AC1 The top bar shows question number / total (for example 7 / 10) and a progress bar.
 * AC2 "Next question" moves to the next question. After the last one, the result opens
 *     (a short "Set finished" card; the game-style result screen is ST-35).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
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

/** Answers the question on screen; option 3 is right in the fake backend. */
async function answer(option: number) {
  await fireEvent.press(screen.getByTestId(`practice-option-${option}`));
  await screen.findByTestId('practice-result');
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-16 AC1: number / total and a progress bar', () => {
  it('shows 1 / 10 and a bar at the first of ten', async () => {
    await openSet(10);
    expect(screen.getByTestId('practice-count')).toHaveTextContent('1 / 10');
    expect(screen.getByTestId('practice-bar')).toHaveAccessibilityValue({
      min: 0,
      max: 10,
      now: 1,
    });
    expect(screen.getByRole('header', { name: 'Question 1 of 10' })).toBeOnTheScreen();
  });

  it('a short set counts its own total', async () => {
    await openSet(3);
    expect(screen.getByTestId('practice-count')).toHaveTextContent('1 / 3');
  });
});

describe('ST-16 AC2: Next question', () => {
  it('appears once the question is answered, not before', async () => {
    await openSet(10);
    expect(screen.queryByTestId('practice-next')).toBeNull();
    await answer(1);
    expect(screen.getByTestId('practice-next')).toHaveTextContent(en.practice.next);
  });

  it('moves to the next question, fresh and open, and the bar moves on', async () => {
    await openSet(10);
    await answer(1);
    await fireEvent.press(screen.getByTestId('practice-next'));
    expect(screen.getByTestId('practice-count')).toHaveTextContent('2 / 10');
    expect(screen.getByTestId('practice-bar')).toHaveAccessibilityValue({
      min: 0,
      max: 10,
      now: 2,
    });
    expect(screen.getByTestId('practice-stem')).toHaveTextContent(/கேள்வி 2/);
    expect(screen.queryByTestId('practice-result')).toBeNull();
    expect(screen.getByTestId('practice-option-1')).toBeEnabled();
    expect(screen.queryByTestId('practice-next')).toBeNull();
  });

  it('does not appear while an answer could not be sent', async () => {
    await openSet(10, { answerError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    await screen.findByTestId('practice-answer-error');
    expect(screen.queryByTestId('practice-next')).toBeNull();
  });

  it('a question the server had already answered can be moved past', async () => {
    await openSet(2, { answerError: { message: 'already_answered', code: '23505' } });
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    await screen.findByTestId('practice-result');
    await fireEvent.press(screen.getByTestId('practice-next'));
    expect(screen.getByTestId('practice-count')).toHaveTextContent('2 / 2');
  });
});

describe('ST-16 AC2: after the last question, the result opens', () => {
  it('the last button says Finish and shows the score', async () => {
    await openSet(3);
    await answer(3);
    await fireEvent.press(screen.getByTestId('practice-next'));
    await answer(1);
    await fireEvent.press(screen.getByTestId('practice-next'));
    await answer(3);
    expect(screen.getByTestId('practice-next')).toHaveTextContent(en.practice.finish);
    await fireEvent.press(screen.getByTestId('practice-next'));

    expect(await screen.findByTestId('practice-done')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: en.practice.doneTitle })).toBeOnTheScreen();
    expect(screen.getByTestId('practice-score')).toHaveTextContent('You got 2 of 3 right.');
    expect(screen.queryByTestId('practice-topbar')).toBeNull();
    expect(analytics.events()).toContainEqual({
      name: 'practice_finished',
      props: { unit_position: 1, difficulty: 'all', size: 3, correct: 2 },
    });
  });

  it('"Practise again" starts a new set from the same unit', async () => {
    const { calls } = await openSet(1);
    await answer(3);
    await fireEvent.press(screen.getByTestId('practice-next'));
    await fireEvent.press(await screen.findByTestId('practice-again'));
    expect(await screen.findByTestId('practice-question')).toBeOnTheScreen();
    expect(screen.getByTestId('practice-count')).toHaveTextContent('1 / 1');
    expect(screen.queryByTestId('practice-result')).toBeNull();
    expect(calls.rpc.filter(([n]) => n === 'get_practice_set')).toHaveLength(2);
  });

  it('"Back to units" leaves the finished set', async () => {
    await openSet(1);
    await answer(3);
    await fireEvent.press(screen.getByTestId('practice-next'));
    await fireEvent.press(await screen.findByTestId('practice-done-back'));
    expect(await screen.findByTestId('units-screen')).toBeOnTheScreen();
  });
});

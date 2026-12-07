/**
 * ST-20 · Practise a similar question (Screen 5)
 *
 * AC1 "Try a similar question" opens a question from the same unit and topic, same or next
 *     difficulty, that I have not seen. The server picks it (supabase/tests/
 *     102_similar_question.test.sql); here: the button, the one-question set, and the way back.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;
const FIRST_ITEM = '20000000-0000-4000-8000-000000000001';

async function openExplanation(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 10, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', {
    initialUrl: `/practice?unit=${U1.id}&position=1&name=${encodeURIComponent(U1.names.ta!)}`,
  });
  await fireEvent.press(await screen.findByTestId('practice-option-1'));
  await fireEvent.press(await screen.findByTestId('practice-explain'));
  await screen.findByTestId('explanation');
  return { ...backend, router: app };
}

const similarCalls = (calls: { rpc: Array<[string, unknown]> }) =>
  calls.rpc.filter(([n]) => n === 'get_similar_question').map(([, a]) => a);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-20 AC1: "Try a similar question"', () => {
  it('asks the server for one like the answered question and opens it', async () => {
    const { calls } = await openExplanation();
    expect(screen.getByTestId('explanation-similar')).toHaveTextContent(en.explanation.similar);
    await fireEvent.press(screen.getByTestId('explanation-similar'));

    expect(await screen.findByTestId('practice-stem')).toHaveTextContent(/ஒத்த கேள்வி/);
    expect(similarCalls(calls)).toEqual([{ p_item_id: FIRST_ITEM }]);
    expect(screen.getByTestId('practice-count')).toHaveTextContent('1 / 1');
    expect(screen.getByTestId('practice-tag-level')).toHaveTextContent('Level 2');
    expect(screen.queryByTestId('explanation')).toBeNull();
    expect(analytics.events()).toContainEqual({
      name: 'similar_requested',
      props: { unit_position: 1 },
    });
  });

  it('it is answered like any question; Finish then leads back to my set', async () => {
    await openExplanation();
    await fireEvent.press(screen.getByTestId('explanation-similar'));
    await fireEvent.press(await screen.findByTestId('practice-option-3'));
    await screen.findByTestId('practice-result');
    await fireEvent.press(screen.getByTestId('practice-next'));
    expect(screen.getByTestId('practice-score')).toHaveTextContent('You got 1 of 1 right.');
    expect(screen.queryByTestId('practice-again')).toBeNull();

    await fireEvent.press(screen.getByTestId('practice-done-back'));
    // Back in the original set, still answered, ready for Next.
    expect(await screen.findByTestId('practice-count')).toHaveTextContent('1 / 10');
    expect(screen.getByTestId('practice-result')).toBeOnTheScreen();
    expect(screen.getByTestId('practice-next')).toBeOnTheScreen();
  });

  it('none left like it: says so, with a way back to the set', async () => {
    await openExplanation({ similarError: { message: 'no_similar', code: 'P0002' } });
    await fireEvent.press(screen.getByTestId('explanation-similar'));
    expect(await screen.findByTestId('practice-no-similar')).toHaveTextContent(
      en.practice.noSimilarTitle,
      { exact: false },
    );
    await fireEvent.press(screen.getByTestId('practice-no-similar-action'));
    expect(await screen.findByTestId('practice-count')).toHaveTextContent('1 / 10');
  });

  it('free questions in the unit used: Premium opens, then the limit message, not a question', async () => {
    await openExplanation({ similarError: { message: 'free_limit_reached', code: 'P0402' } });
    await fireEvent.press(screen.getByTestId('explanation-similar'));
    expect(await screen.findByTestId('premium-reason')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('premium-close'));
    expect(await screen.findByTestId('practice-limit')).toBeOnTheScreen();
    expect(screen.queryByTestId('practice-stem')).toBeNull();
  });

  it('offline: says so, and Try again asks again', async () => {
    await openExplanation({ similarError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(screen.getByTestId('explanation-similar'));
    expect(await screen.findByTestId('practice-error')).toHaveTextContent(
      en.practice.errors.network,
    );
    fakeBackend({ completed: true, progress: { [U1.id]: { questions: 10, done: 0 } } });
    await fireEvent.press(screen.getByTestId('practice-error-action'));
    expect(await screen.findByTestId('practice-stem')).toHaveTextContent(/ஒத்த கேள்வி/);
  });
});

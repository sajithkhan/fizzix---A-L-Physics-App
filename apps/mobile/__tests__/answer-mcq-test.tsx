/**
 * ST-15 · Answer an MCQ with instant feedback (Screen 4)
 *
 * AC1 Each question shows 5 options, like the A/L paper.
 * AC2 Tapping an option: the correct one turns green with ✓, a wrong pick red with ✗.
 *     Colour is never the only signal.
 * AC3 Once answered, the options lock and a short message shows the result.
 * AC4 Each question shows its tags: unit, difficulty and source.
 * The server records the attempt before it says what was right
 * (supabase/tests/100_answer_feedback.test.sql); here: what the student sees and sends.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;

async function openQuestion(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 10, done: 0 } },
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

const submits = (calls: { rpc: Array<[string, unknown]> }) =>
  calls.rpc.filter(([n]) => n === 'submit_answer').map(([, a]) => a);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-15 AC1: five options like the A/L paper', () => {
  it('shows options (1) to (5), each a choice read out with its number', async () => {
    await openQuestion();
    for (const n of [1, 2, 3, 4, 5]) {
      expect(screen.getByTestId(`practice-option-${n}`)).toHaveAccessibleName(
        `Option ${n}: ${n} Ω`,
      );
    }
    expect(screen.getByTestId('practice-option-2')).toHaveTextContent('(2)2 Ω');
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });

  it('nothing is marked and no answer is asked for before I tap', async () => {
    const { calls } = await openQuestion();
    expect(screen.queryByTestId('practice-result')).toBeNull();
    expect(screen.queryByText(/✓|✗/)).toBeNull();
    expect(submits(calls)).toEqual([]);
  });
});

describe('ST-15 AC4: tags (unit, difficulty, source)', () => {
  it('shows the unit, the level and that it is an AI variant', async () => {
    await openQuestion();
    expect(screen.getByTestId('practice-tag-unit')).toHaveTextContent(U1.names.ta!);
    expect(screen.getByTestId('practice-tag-level')).toHaveTextContent('Level 1');
    expect(screen.getByTestId('practice-tag-source')).toHaveTextContent('AI variant');
  });

  it('a past paper question says so', async () => {
    await openQuestion({ source: 'past_paper' });
    expect(screen.getByTestId('practice-tag-source')).toHaveTextContent('Past paper based');
  });
});

describe('ST-15 AC2: right or wrong at once, never by colour alone', () => {
  it('a right answer: ✓ Correct on it and "Correct! Well done."', async () => {
    const { calls } = await openQuestion();
    await fireEvent.press(screen.getByTestId('practice-option-3'));
    expect(await screen.findByTestId('practice-result')).toHaveTextContent(
      en.practice.resultCorrect,
    );
    expect(screen.getByTestId('practice-option-3-mark')).toHaveTextContent('✓ Correct');
    expect(screen.getByTestId('practice-option-3')).toHaveAccessibleName(
      'Option 3: 3 Ω, correct answer',
    );
    expect(submits(calls)).toEqual([
      { p_item_id: '20000000-0000-4000-8000-000000000001', p_selected: 3 },
    ]);
    expect(analytics.events()).toContainEqual({
      name: 'answer_submitted',
      props: { unit_position: 1, difficulty: 1, source: 'ai_variant', correct: true },
    });
  });

  it('a wrong answer: ✗ on my pick, ✓ on the right one, and the answer in words', async () => {
    await openQuestion();
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    expect(await screen.findByTestId('practice-result')).toHaveTextContent(
      'Not quite. The answer is (3) 3 Ω.',
    );
    expect(screen.getByTestId('practice-option-1-mark')).toHaveTextContent('✗ Your answer');
    expect(screen.getByTestId('practice-option-3-mark')).toHaveTextContent('✓ Correct');
    expect(screen.getByTestId('practice-option-1')).toHaveAccessibleName(
      'Option 1: 1 Ω, your answer, wrong',
    );
    expect(screen.queryByTestId('practice-option-2-mark')).toBeNull();
  });
});

describe('ST-15 AC3: once answered, the options lock', () => {
  it('every option is disabled and another tap sends nothing', async () => {
    const { calls } = await openQuestion();
    await fireEvent.press(screen.getByTestId('practice-option-2'));
    await screen.findByTestId('practice-result');
    for (const n of [1, 2, 3, 4, 5]) {
      expect(screen.getByTestId(`practice-option-${n}`)).toBeDisabled();
    }
    await fireEvent.press(screen.getByTestId('practice-option-3'));
    expect(submits(calls)).toHaveLength(1);
    expect(screen.getByTestId('practice-result')).toHaveTextContent(/Not quite/);
  });

  it('a second tap while the first answer is on its way sends nothing', async () => {
    const backend = await openQuestion();
    const rpc = backend.client.rpc.bind(backend.client);
    let release: () => void = () => undefined;
    jest.spyOn(backend.client, 'rpc').mockImplementation(((
      name: string,
      args?: Record<string, unknown>,
    ) =>
      name === 'submit_answer'
        ? new Promise((resolve) => {
            release = () => resolve(rpc(name, args));
          })
        : rpc(name, args)) as typeof backend.client.rpc);
    await fireEvent.press(screen.getByTestId('practice-option-4'));
    expect(screen.getByTestId('practice-option-4')).toBeBusy();
    await fireEvent.press(screen.getByTestId('practice-option-5'));
    release();
    await screen.findByTestId('practice-result');
    expect(submits(backend.calls)).toEqual([
      { p_item_id: '20000000-0000-4000-8000-000000000001', p_selected: 4 },
    ]);
  });

  it('if the server already has my answer, the question locks with a plain message', async () => {
    await openQuestion({ answerError: { message: 'already_answered', code: '23505' } });
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    expect(await screen.findByTestId('practice-result')).toHaveTextContent(
      en.practice.alreadyAnswered,
    );
    expect(screen.getByTestId('practice-option-2')).toBeDisabled();
  });
});

describe('ST-15 errors: an answer that does not reach the server', () => {
  it('offline: says so, nothing is marked, and tapping again sends it', async () => {
    const { calls } = await openQuestion({
      answerError: { message: 'Network request failed', status: 0 },
    });
    await fireEvent.press(screen.getByTestId('practice-option-3'));
    expect(await screen.findByTestId('practice-answer-error')).toHaveTextContent(
      en.practice.answerErrors.network,
    );
    expect(screen.queryByTestId('practice-result')).toBeNull();
    expect(screen.getByTestId('practice-option-3')).toBeEnabled();
    expect(analytics.events()).toContainEqual({
      name: 'answer_failed',
      props: { reason: 'network' },
    });

    fakeBackend({ completed: true, progress: { [U1.id]: { questions: 10, done: 0 } } });
    await fireEvent.press(screen.getByTestId('practice-option-3'));
    await waitFor(() =>
      expect(screen.getByTestId('practice-result')).toHaveTextContent(en.practice.resultCorrect),
    );
    expect(screen.queryByTestId('practice-answer-error')).toBeNull();
    expect(submits(calls).length).toBeGreaterThanOrEqual(1);
  });

  it('a server failure never shows a code', async () => {
    await openQuestion({ answerError: { message: 'answer_key_missing', code: 'P0001' } });
    await fireEvent.press(screen.getByTestId('practice-option-3'));
    expect(await screen.findByTestId('practice-answer-error')).toHaveTextContent(
      en.practice.answerErrors.internal,
    );
    expect(screen.queryByText(/P0001|answer_key_missing/)).toBeNull();
  });
});

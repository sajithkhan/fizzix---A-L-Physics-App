/**
 * ST-17 · Read a step-by-step explanation (Screen 5)
 *
 * AC1 "See explanation" opens the explanation for that question.
 * AC2 It shows the correct answer, the theory with the key formula, and numbered steps.
 * AC3 Explanations come from the database, already verified. No live AI call is made:
 *     the explanation arrives with the server's reply to the answer, after the attempt is
 *     recorded (supabase/tests/100_answer_feedback.test.sql), and opening it calls nothing.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;

async function answered(option: number, opts: FakeBackendOptions = {}) {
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
  expect(screen.queryByTestId('practice-explain')).toBeNull();
  await fireEvent.press(screen.getByTestId(`practice-option-${option}`));
  await screen.findByTestId('practice-result');
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-17 AC1: "See explanation" opens it', () => {
  it('appears once the question is answered and opens the explanation', async () => {
    await answered(3);
    expect(screen.getByTestId('practice-explain')).toHaveAccessibleName(en.practice.explain);
    await fireEvent.press(screen.getByTestId('practice-explain'));
    expect(await screen.findByTestId('explanation')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: en.explanation.title })).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'explanation_opened',
      props: { unit_position: 1, correct: true },
    });
  });

  it('"Back to question" closes it; the question stays answered and Next is there', async () => {
    await answered(1);
    await fireEvent.press(screen.getByTestId('practice-explain'));
    await fireEvent.press(await screen.findByTestId('explanation-back'));
    await waitFor(() => expect(screen.queryByTestId('explanation')).toBeNull());
    expect(screen.getByTestId('practice-result')).toHaveTextContent(/Not quite/);
    expect(screen.getByTestId('practice-next')).toBeOnTheScreen();
  });
});

describe('ST-17 AC2: correct answer, theory with key formula, numbered steps', () => {
  it('shows all three, in the exam medium', async () => {
    await answered(1);
    await fireEvent.press(screen.getByTestId('practice-explain'));
    await screen.findByTestId('explanation');
    expect(screen.getByTestId('explanation-answer')).toHaveTextContent('Correct answer: (3) 3 Ω');
    expect(screen.getByTestId('explanation-theory')).toHaveTextContent(/தடை = அழுத்த வித்தியாசம்/);
    expect(screen.getByTestId('explanation-formula')).toHaveTextContent('R = V / I');
    expect(screen.getByTestId('explanation-formula')).toHaveAccessibleName(
      'Key formula: R = V / I',
    );
    expect(screen.getByTestId('explanation-step-1')).toHaveAccessibleName(
      'Step 1: V = 6 V, I = 2 A',
    );
    expect(screen.getByTestId('explanation-step-2')).toHaveTextContent(/R = 6 \/ 2 = 3 Ω/);
    expect(screen.queryByTestId('explanation-step-3')).toBeNull();
  });

  it('a formula with steps and no theory text still shows the formula', async () => {
    await answered(3, { explanation: { formula: 'v = fλ', steps: ['v = 50 × 2 = 100 m s⁻¹'] } });
    await fireEvent.press(screen.getByTestId('practice-explain'));
    expect(await screen.findByTestId('explanation-formula')).toHaveTextContent('v = fλ');
    expect(screen.getByTestId('explanation-step-1')).toBeOnTheScreen();
  });

  it('with nothing stored yet it still gives the answer and says the rest is coming', async () => {
    await answered(3, { explanation: {} });
    await fireEvent.press(screen.getByTestId('practice-explain'));
    expect(await screen.findByTestId('explanation-answer')).toHaveTextContent(/\(3\) 3 Ω/);
    expect(screen.getByTestId('explanation-missing')).toHaveTextContent(en.explanation.missing);
    expect(screen.queryByTestId('explanation-theory')).toBeNull();
    expect(screen.queryByTestId('explanation-steps')).toBeNull();
  });
});

describe('ST-17 AC3: stored explanation, no live call', () => {
  it('opening the explanation sends nothing to the server', async () => {
    const { calls } = await answered(3);
    const before = calls.rpc.length + calls.functions.length;
    await fireEvent.press(screen.getByTestId('practice-explain'));
    await screen.findByTestId('explanation-steps');
    expect(calls.rpc.length + calls.functions.length).toBe(before);
  });

  it('there is no explanation until the answer is recorded', async () => {
    fakeBackend({
      completed: true,
      progress: { [U1.id]: { questions: 10, done: 0 } },
      answerError: { message: 'Network request failed', status: 0 },
    });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', {
      initialUrl: `/practice?unit=${U1.id}&position=1&name=${encodeURIComponent(U1.names.ta!)}`,
    });
    await fireEvent.press(await screen.findByTestId('practice-option-3'));
    await screen.findByTestId('practice-answer-error');
    expect(screen.queryByTestId('practice-explain')).toBeNull();
  });
});

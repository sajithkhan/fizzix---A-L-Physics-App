/**
 * AD-03 · Digitise and tag MCQs: pictures in questions
 *
 * AC2 Diagrams are cropped and stored as images. Here: the student sees them.
 *  - A question's diagram shows under its text.
 *  - An option can be a picture (a graph, a circuit). It is still tapped and marked like any
 *    option, and read out by its number.
 *  - Pictures are private: the app asks Storage for short-lived links (question-images
 *    bucket), which it signs only for questions served to this student
 *    (supabase/tests/114_past_questions.test.sql).
 *  - If the pictures cannot load, the question says so and offers to try again.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;
const Q = '20000000-0000-4000-8000-000000000001';
const DIAGRAM = `${Q}/diagram.png`;
const OPTION_2 = `${Q}/option-2.png`;

async function openQuestion(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 3, done: 0 } },
    firstItem: {
      diagram_path: DIAGRAM,
      options: ['1 Ω', { image: OPTION_2 }, '3 Ω', '4 Ω', '5 Ω'],
    },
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

const signed = (calls: { signedUrls: Array<[string, string[], number]> }) =>
  calls.signedUrls.filter(([bucket]) => bucket === 'question-images');

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('AD-03: the diagram', () => {
  it('shows the cropped diagram under the question, from a short-lived link', async () => {
    const { calls } = await openQuestion();
    const diagram = await screen.findByTestId('practice-diagram');
    expect(diagram.props.source).toEqual({
      uri: `https://storage.test/question-images/${DIAGRAM}?token=t`,
    });
    expect(diagram).toHaveAccessibleName('Diagram for the question');
    // Both pictures of the question are signed together, once.
    expect(signed(calls)).toEqual([['question-images', [DIAGRAM, OPTION_2], 3600]]);
  });

  it('a question without pictures asks for no links', async () => {
    const { calls } = await openQuestion({ firstItem: undefined });
    expect(screen.queryByTestId('practice-diagram')).toBeNull();
    expect(signed(calls)).toEqual([]);
  });
});

describe('AD-03: picture options', () => {
  it('shows the picture inside option (2), read out by its number', async () => {
    await openQuestion();
    const picture = await screen.findByTestId('practice-option-2-image');
    expect(picture.props.source).toEqual({
      uri: `https://storage.test/question-images/${OPTION_2}?token=t`,
    });
    expect(screen.getByTestId('practice-option-2')).toHaveAccessibleName('Option 2: picture');
    expect(screen.getByTestId('practice-option-1')).toHaveAccessibleName('Option 1: 1 Ω');
  });

  it('a picture option is chosen and marked like any other', async () => {
    const { calls } = await openQuestion({ correctOption: 2 });
    await screen.findByTestId('practice-option-2-image');
    await fireEvent.press(screen.getByTestId('practice-option-2'));
    expect(await screen.findByTestId('practice-option-2-mark')).toHaveTextContent('✓ Correct');
    expect(calls.rpc.filter(([n]) => n === 'submit_answer').map(([, a]) => a)).toEqual([
      { p_item_id: Q, p_selected: 2 },
    ]);
  });

  it('when the right answer is a picture, the message names its number', async () => {
    await openQuestion({ correctOption: 2 });
    await screen.findByTestId('practice-option-2-image');
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    expect(await screen.findByTestId('practice-result')).toHaveTextContent(
      'Not quite. The answer is (2) the picture.',
    );
  });
});

describe('AD-03: when pictures cannot load', () => {
  it('says so and loads them again on "Try again"', async () => {
    const backend = await openQuestion({ signError: { message: 'Failed to fetch' } });
    expect(await screen.findByTestId('practice-pictures-error')).toHaveTextContent(
      "Couldn't load the pictures. Check your internet.",
    );
    expect(screen.queryByTestId('practice-diagram')).toBeNull();
    // The options still work: the student can answer from the text ones.
    expect(screen.getByTestId('practice-option-1')).toBeEnabled();

    backend.setSignError(undefined);
    await fireEvent.press(screen.getByTestId('practice-pictures-retry'));
    expect(await screen.findByTestId('practice-diagram')).toBeTruthy();
    expect(screen.queryByTestId('practice-pictures-error')).toBeNull();
    expect(analytics.events().map((e) => e.name)).toContain('question_pictures_failed');
  });

  it('a picture that fails to draw shows a short note in its place', async () => {
    await openQuestion();
    const diagram = await screen.findByTestId('practice-diagram');
    await act(async () => {
      diagram.props.onError?.({ nativeEvent: { error: 'decode' } });
    });
    await waitFor(() =>
      expect(screen.getByTestId('practice-diagram-error')).toHaveTextContent(
        "Picture didn't load.",
      ),
    );
  });
});

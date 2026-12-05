/**
 * ST-19 · "What if" – change the question (Screen 5)
 *
 * AC1 The "What if…" card shows one wrong option and the change that would make it correct.
 * AC2 Buttons for the other options show their versions. All versions are pre-generated:
 *     they came with the explanation (after the answer was recorded), so switching makes no
 *     call.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { whatIfs } from '@/features/practice/what-if-card';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;

async function explain(option: number, opts: FakeBackendOptions = {}) {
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
  await fireEvent.press(await screen.findByTestId(`practice-option-${option}`));
  await fireEvent.press(await screen.findByTestId('practice-explain'));
  await screen.findByTestId('explanation');
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-19 AC1: one wrong option and the change that makes it right', () => {
  it('after a right answer it starts on the first wrong option', async () => {
    await explain(3);
    expect(screen.getByRole('header', { name: en.whatIf.title })).toBeOnTheScreen();
    expect(screen.getByTestId('what-if-question')).toHaveTextContent(
      'What would make (1) 1 Ω the right answer?',
    );
    expect(screen.getByTestId('what-if-change')).toHaveTextContent(
      'V = 2 V ஆக இருந்தால் (R = 2 / 2).',
    );
  });

  it('after a wrong answer it starts on my own pick', async () => {
    await explain(4);
    expect(screen.getByTestId('what-if-question')).toHaveTextContent(/\(4\) 4 Ω/);
    expect(screen.getByTestId('what-if-4')).toBeSelected();
  });
});

describe('ST-19 AC2: buttons switch between the pre-generated versions', () => {
  it('one button per wrong option, never the right one; tapping shows that version', async () => {
    const { calls } = await explain(3);
    const before = calls.rpc.length + calls.functions.length;
    for (const n of [1, 2, 4, 5]) {
      expect(screen.getByTestId(`what-if-${n}`)).toHaveTextContent(`If (${n}) were right?`);
    }
    expect(screen.queryByTestId('what-if-3')).toBeNull();

    await fireEvent.press(screen.getByTestId('what-if-5'));
    expect(screen.getByTestId('what-if-question')).toHaveTextContent(/\(5\) 5 Ω/);
    expect(screen.getByTestId('what-if-change')).toHaveTextContent(/V = 10 V/);
    expect(screen.getByTestId('what-if-5')).toBeSelected();
    expect(screen.getByTestId('what-if-1')).not.toBeSelected();
    expect(calls.rpc.length + calls.functions.length).toBe(before);
    expect(analytics.events()).toContainEqual({ name: 'what_if_switched', props: { option: 5 } });
  });

  it('a question with no what-if versions has no card', async () => {
    await explain(3, { explanation: { formula: 'R = V / I', steps: ['R = 3 Ω'] } });
    expect(screen.queryByTestId('what-if')).toBeNull();
  });

  it('a single version shows without switch buttons', async () => {
    await explain(3, { explanation: { what_if: { '2': 'V = 4 V ஆக இருந்தால்.' } } });
    expect(screen.getByTestId('what-if-question')).toHaveTextContent(/\(2\) 2 Ω/);
    expect(screen.queryByTestId('what-if-2')).toBeNull();
  });
});

describe('ST-19 versions are cleaned before showing', () => {
  it('never the right option, odd keys or empty text; in option order', () => {
    expect(
      whatIfs({
        is_correct: true,
        correct_option: 2,
        explanation: { what_if: { '4': 'd', '2': 'right', '0': 'x', '1': ' a ', '3': '' } },
      }),
    ).toEqual([
      { n: 1, change: 'a' },
      { n: 4, change: 'd' },
    ]);
  });
});

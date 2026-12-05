/**
 * ST-18 · See why each wrong option is wrong (Screen 5)
 *
 * AC1 Each of the 4 wrong options has a one-line reason (e.g. "forgot the 2 in the formula").
 * The reasons are stored with the explanation and arrive only after the answer is recorded
 * (ST-17). Here: they show on the explanation, in option order, my own pick marked.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import en from '@/i18n/en.json';
import { wrongReasons } from '@/features/practice/explanation-sheet';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;

async function explain(option: number, opts: FakeBackendOptions = {}) {
  fakeBackend({ completed: true, progress: { [U1.id]: { questions: 10, done: 0 } }, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', {
    initialUrl: `/practice?unit=${U1.id}&position=1&name=${encodeURIComponent(U1.names.ta!)}`,
  });
  await fireEvent.press(await screen.findByTestId(`practice-option-${option}`));
  await fireEvent.press(await screen.findByTestId('practice-explain'));
  await screen.findByTestId('explanation');
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('ST-18 AC1: a reason for each wrong option', () => {
  it('lists the 4 wrong options in order, each with its one-line reason', async () => {
    await explain(3);
    expect(screen.getByRole('header', { name: en.explanation.wrongTitle })).toBeOnTheScreen();
    for (const n of [1, 2, 4, 5]) {
      expect(screen.getByTestId(`explanation-wrong-${n}`)).toHaveTextContent(
        new RegExp(`^\\(${n}\\) ${n} Ω`),
      );
    }
    expect(screen.getByTestId('explanation-wrong-1')).toHaveAccessibleName(
      '(1) 1 Ω: V − I எனக் கழித்த பிழை.',
    );
    expect(screen.queryByTestId('explanation-wrong-3')).toBeNull();
  });

  it('marks my own wrong pick as "Your answer"', async () => {
    await explain(2);
    expect(screen.getByTestId('explanation-wrong-2')).toHaveAccessibleName(
      '(2) 2 Ω: I ஐயே தடையாக எடுத்த பிழை., Your answer',
    );
    expect(screen.getByTestId('explanation-wrong-4')).not.toHaveAccessibleName(/Your answer/);
  });

  it('no reasons stored: the section is left out', async () => {
    await explain(3, { explanation: { formula: 'R = V / I', steps: ['R = 3 Ω'] } });
    expect(screen.queryByTestId('explanation-wrong')).toBeNull();
    expect(screen.getByTestId('explanation-formula')).toBeOnTheScreen();
  });
});

describe('ST-18 reasons are cleaned before showing', () => {
  const base = { is_correct: false, correct_option: 3 as const, explanation: {} };
  it('never shows the right option, odd keys or empty reasons; sorts by option', () => {
    expect(
      wrongReasons({
        ...base,
        explanation: {
          wrong_options: { '5': ' e ', '3': 'right one', '1': 'a', '9': 'x', two: 'y', '2': ' ' },
        },
      }),
    ).toEqual([
      { n: 1, reason: 'a' },
      { n: 5, reason: 'e' },
    ]);
    expect(wrongReasons(base)).toEqual([]);
  });
});

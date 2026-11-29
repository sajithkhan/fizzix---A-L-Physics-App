/**
 * ST-10 · See one unit's target (Screen 2, Home)
 *
 * AC1 When I tap a unit chip, the dashboard shows that unit's done / target and
 *     "X MCQs left".
 * AC2 Tapping the same chip again, or "All", returns to the total.
 * AC3 Chips scroll sideways, so the screen does not grow however many units I add.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

async function openHome(opts: FakeBackendOptions = {}, medium: 'ta' | 'si' = 'ta') {
  fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, medium);
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-today');
}

const units = {
  targets: [
    { unitId: UNITS[0]!.id, target: 10, done: 6 },
    { unitId: UNITS[1]!.id, target: 40, done: 9 },
  ],
};

const card = () => ({
  label: screen.getByTestId('home-today-label'),
  done: screen.getByTestId('home-today-done'),
  total: screen.getByTestId('home-today-total'),
  sub: screen.getByTestId('home-today-sub'),
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("ST-10 AC1: one unit's target", () => {
  it('tapping a unit shows its done / target and how many are left', async () => {
    await openHome(units);
    await fireEvent.press(screen.getByTestId('chip-unit-2'));

    expect(screen.getByTestId('chip-unit-2')).toBeSelected();
    expect(card().label).toHaveTextContent(`${UNITS[1]!.names.ta!} · today's target`);
    expect(card().done).toHaveTextContent('9');
    expect(card().total).toHaveTextContent('/ 40 MCQs');
    expect(card().sub).toHaveTextContent('31 MCQs left');
  });

  it('says "1 MCQ left" for the last one, and "Done for today!" when finished', async () => {
    await openHome({ targets: [{ unitId: UNITS[0]!.id, target: 10, done: 9 }] });
    await fireEvent.press(screen.getByTestId('chip-unit-1'));
    expect(card().sub).toHaveTextContent('1 MCQ left');

    await openHome({ targets: [{ unitId: UNITS[0]!.id, target: 10, done: 12 }] });
    await fireEvent.press(screen.getByTestId('chip-unit-1'));
    expect(card().sub).toHaveTextContent(en.home.today.unitDone);
  });

  it('names the unit in the exam medium (Sinhala), the rest in English', async () => {
    await openHome(units, 'si');
    await fireEvent.press(screen.getByTestId('chip-unit-1'));
    expect(card().label).toHaveTextContent(`${UNITS[0]!.names.si!} · today's target`);
  });
});

describe('ST-10 AC2: back to the total', () => {
  it('tapping the same chip again shows the total', async () => {
    await openHome(units);
    await fireEvent.press(screen.getByTestId('chip-unit-2'));
    await fireEvent.press(screen.getByTestId('chip-unit-2'));
    expect(screen.getByTestId('chip-all')).toBeSelected();
    expect(card().label).toHaveTextContent(en.home.today.label);
    expect(card().total).toHaveTextContent('/ 50 MCQs');
  });

  it('tapping "All" shows the total', async () => {
    await openHome(units);
    await fireEvent.press(screen.getByTestId('chip-unit-1'));
    await fireEvent.press(screen.getByTestId('chip-all'));
    expect(card().label).toHaveTextContent(en.home.today.label);
    expect(card().done).toHaveTextContent('15');
  });
});

describe('ST-10 AC3: chips scroll sideways', () => {
  it('lays chips out in one horizontal row', async () => {
    await openHome(units);
    expect(screen.getByTestId('home-chips')).toHaveProp('horizontal', true);
  });
});

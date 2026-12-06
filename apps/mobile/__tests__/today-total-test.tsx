/**
 * ST-09 · See today's total target (Screen 2, Home)
 *
 * AC1 Given the "All" chip is selected, the dashboard shows done / total across all my units
 *     (for example 15 / 50) with a progress bar.
 * AC2 The count updates as soon as I answer a question in any unit.
 *     (Answering arrives with ST-15; Home reloads today's numbers whenever it is shown again.)
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router as nav } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

async function openHome(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-screen');
  return { router, ...backend };
}

const twoUnits = {
  targets: [
    { unitId: UNITS[0]!.id, target: 10, done: 6 },
    { unitId: UNITS[1]!.id, target: 40, done: 9 },
  ],
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("ST-09 AC1: today's total across all units", () => {
  it('shows done / total, e.g. 15 / 50, with "All" selected', async () => {
    await openHome(twoUnits);
    expect(await screen.findByTestId('home-today')).toHaveTextContent(
      new RegExp(en.home.today.label),
    );
    expect(screen.getByTestId('chip-all')).toBeSelected();
    expect(screen.getByTestId('home-today-done')).toHaveTextContent('15');
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('/ 50 MCQs');
    expect(screen.getByTestId('home-today-sub')).toHaveTextContent('2 units');
  });

  it('has a progress bar screen readers can read', async () => {
    await openHome(twoUnits);
    const bar = await screen.findByTestId('home-today-progress');
    expect(bar).toHaveAccessibleName('15 of 50 MCQs done today');
    expect(bar).toHaveAccessibilityValue({ min: 0, max: 100, now: 30 });
  });

  it('says "All done" once the total is reached', async () => {
    await openHome({ targets: [{ unitId: UNITS[0]!.id, target: 10, done: 12 }] });
    expect(await screen.findByTestId('home-today-sub')).toHaveTextContent(en.home.today.allDone);
    expect(screen.getByTestId('home-today-progress')).toHaveAccessibilityValue({ now: 100 });
  });

  it('one unit reads "1 unit"', async () => {
    await openHome({ targets: [{ unitId: UNITS[0]!.id, target: 10 }] });
    expect(await screen.findByTestId('home-today-sub')).toHaveTextContent('1 unit');
  });

  it('is not shown before any unit is added (the empty state says what to do)', async () => {
    await openHome();
    expect(await screen.findByTestId('home-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-today')).toBeNull();
  });

  it('includes a unit as soon as it is added', async () => {
    await openHome(twoUnits);
    await fireEvent.press(await screen.findByTestId('home-add'));
    await fireEvent.press(await screen.findByTestId('add-unit-3'));
    await fireEvent.press(screen.getByTestId('add-submit'));
    // The new unit is selected (ST-08); "All" shows the total again (ST-10).
    await fireEvent.press(await screen.findByTestId('chip-all'));
    await waitFor(() =>
      expect(screen.getByTestId('home-today-total')).toHaveTextContent('/ 60 MCQs'),
    );
  });
});

describe('ST-09 AC2: the count updates after answering', () => {
  it("coming back to Home reloads today's numbers", async () => {
    const { setDone } = await openHome(twoUnits);
    expect(await screen.findByTestId('home-today-done')).toHaveTextContent('15');

    // Answer elsewhere (ST-15 will be this), then return to Home.
    // Leave Home for a screen opened over it, then come back.
    await act(async () => nav.push('/units'));
    await screen.findByTestId('units-screen');
    setDone(UNITS[1]!.id, 19);
    await act(async () => nav.back());

    await waitFor(() => expect(screen.getByTestId('home-today-done')).toHaveTextContent('25'));
  });

  it('a failed reload keeps the last numbers instead of an error', async () => {
    const { client } = await openHome(twoUnits);
    await screen.findByTestId('home-today-done');
    // Leave Home for a screen opened over it, then come back.
    await act(async () => nav.push('/units'));
    await screen.findByTestId('units-screen');
    const rpc = jest.spyOn(client, 'rpc').mockResolvedValue({
      data: null,
      error: { message: 'TypeError: Network request failed' },
    } as never);
    await act(async () => nav.back());

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('my_targets'));
    expect(screen.getByTestId('home-today-done')).toHaveTextContent('15');
    expect(screen.queryByTestId('home-error')).toBeNull();
  });
});

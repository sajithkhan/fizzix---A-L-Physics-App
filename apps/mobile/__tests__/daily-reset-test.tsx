/**
 * ST-13 · Targets reset every day
 *
 * AC1 At 00:00 Sri Lanka time, every unit's done count goes back to 0 and the targets stay.
 * AC2 Yesterday's totals are saved to my history for streaks and reports.
 * The server owns both (supabase/tests/94_daily_reset.test.sql: counts are "since midnight",
 * and a nightly job saves the day). The app's part: if Home is open at midnight, or opened
 * again on a later day, it reloads so the student sees the fresh day.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

// 23:59:30 in Sri Lanka (18:29:30 UTC): thirty seconds before the day ends.
const BEFORE_MIDNIGHT = new Date('2026-11-30T18:29:30Z');

async function openHome(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    targets: [
      { unitId: UNITS[0]!.id, target: 10, done: 6 },
      { unitId: UNITS[1]!.id, target: 20, done: 8 },
    ],
    streak: 3,
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-today');
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('ST-13 AC1: counts start again at midnight, targets stay', () => {
  it('Home open at midnight reloads: done back to 0, targets unchanged', async () => {
    jest.useFakeTimers({ now: BEFORE_MIDNIGHT, doNotFake: ['nextTick', 'setImmediate'] });
    const { setDone } = await openHome();
    expect(screen.getByTestId('home-today-done')).toHaveTextContent('14');
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('/ 30 MCQs');

    // The server's count is "since 00:00"; after midnight it reads 0.
    setDone(UNITS[0]!.id, 0);
    setDone(UNITS[1]!.id, 0);
    await act(async () => {
      jest.advanceTimersByTime(32_000);
    });

    await waitFor(() => expect(screen.getByTestId('home-today-done')).toHaveTextContent('0'));
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('/ 30 MCQs');
    expect(screen.getByTestId('chip-unit-1')).toHaveTextContent(/0 \/ 10/);
  });

  it('nothing reloads before midnight', async () => {
    jest.useFakeTimers({ now: BEFORE_MIDNIGHT, doNotFake: ['nextTick', 'setImmediate'] });
    const { calls } = await openHome();
    const before = calls.rpc.filter(([n]) => n === 'my_targets').length;
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(calls.rpc.filter(([n]) => n === 'my_targets').length).toBe(before);
  });

  it('opening the app again on a later day reloads (timers do not run while asleep)', async () => {
    jest.useFakeTimers({ now: BEFORE_MIDNIGHT, doNotFake: ['nextTick', 'setImmediate'] });
    const { setDone } = await openHome();
    setDone(UNITS[0]!.id, 0);
    setDone(UNITS[1]!.id, 0);

    // The phone slept through midnight: the clock jumped, no timer fired.
    jest.setSystemTime(new Date('2026-12-01T03:00:00Z'));
    const listeners = (AppState.addEventListener as jest.Mock).mock.calls
      .filter(([event]) => event === 'change')
      .map(([, fn]) => fn as (s: string) => void);
    await act(async () => {
      listeners.forEach((fn) => fn('active'));
    });

    await waitFor(() => expect(screen.getByTestId('home-today-done')).toHaveTextContent('0'));
  });
});

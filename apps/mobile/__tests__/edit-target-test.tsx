/**
 * ST-11 · Edit or remove a unit target (Screen 2, Home)
 *
 * AC1 Given a unit is selected, − / + on the dashboard changes its daily target in steps of 5.
 * AC2 The delete icon removes the unit from my list after a confirm. My past progress in that
 *     unit is kept (server: supabase/tests/92_edit_daily_targets.test.sql).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { analytics } from '@/lib/analytics';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

async function openUnit(opts: FakeBackendOptions = {}, position = 2) {
  const backend = fakeBackend({
    completed: true,
    targets: [
      { unitId: UNITS[0]!.id, target: 10, done: 6 },
      { unitId: UNITS[1]!.id, target: 40, done: 9 },
    ],
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByTestId(`chip-unit-${position}`));
  return backend;
}

const rpcs = (calls: { rpc: Array<[string, unknown]> }, name: string) =>
  calls.rpc.filter(([n]) => n === name);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-11 AC1: − / + change the daily target in steps of 5', () => {
  it('the controls show only with a unit selected', async () => {
    await openUnit();
    expect(screen.getByTestId('edit-target')).toHaveTextContent('40');
    await fireEvent.press(screen.getByTestId('chip-all'));
    expect(screen.queryByTestId('edit-target')).toBeNull();
  });

  it('+ raises it by 5 and saves at once; the dashboard follows', async () => {
    const { calls } = await openUnit();
    await fireEvent.press(screen.getByTestId('edit-inc'));
    await waitFor(() => expect(screen.getByTestId('edit-target')).toHaveTextContent('45'));
    expect(rpcs(calls, 'set_daily_target')).toEqual([
      ['set_daily_target', { p_unit_id: UNITS[1]!.id, p_target: 45 }],
    ]);
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('/ 45 MCQs');
    expect(screen.getByTestId('chip-unit-2')).toHaveTextContent(/9 \/ 45/);
    expect(analytics.events()).toContainEqual({
      name: 'target_changed',
      props: { unit_position: 2, target: 45 },
    });
  });

  it('− lowers it by 5, and stops at 5', async () => {
    const { calls } = await openUnit({}, 1);
    await fireEvent.press(screen.getByTestId('edit-dec'));
    await waitFor(() => expect(screen.getByTestId('edit-target')).toHaveTextContent('5'));
    expect(screen.getByTestId('edit-dec')).toBeDisabled();
    expect(rpcs(calls, 'set_daily_target')).toHaveLength(1);
  });

  it('+ stops at 200', async () => {
    await openUnit({ targets: [{ unitId: UNITS[0]!.id, target: 200 }] }, 1);
    expect(screen.getByTestId('edit-inc')).toBeDisabled();
  });

  it('a failed save puts the old number back and says so in plain words', async () => {
    await openUnit({ setTargetError: { message: 'TypeError: Network request failed' } });
    await fireEvent.press(screen.getByTestId('edit-inc'));
    expect(await screen.findByTestId('edit-error')).toHaveTextContent(en.home.edit.errors.network);
    expect(screen.getByTestId('edit-target')).toHaveTextContent('40');
  });
});

describe('ST-11 AC2: remove a unit after a confirm', () => {
  it('asks first; Cancel keeps the unit', async () => {
    const { calls } = await openUnit();
    await fireEvent.press(screen.getByTestId('edit-remove'));
    expect(await screen.findByTestId('remove-confirm')).toHaveTextContent(
      new RegExp(`Remove ${UNITS[1]!.names.ta!}\\?`),
    );
    expect(screen.getByTestId('remove-confirm')).toHaveTextContent(/progress in this unit is kept/);
    await fireEvent.press(screen.getByTestId('remove-confirm-cancel'));
    expect(screen.getByTestId('chip-unit-2')).toBeOnTheScreen();
    expect(rpcs(calls, 'remove_daily_target')).toEqual([]);
  });

  it('Remove takes it off the list and shows the total again', async () => {
    const { calls } = await openUnit();
    await fireEvent.press(screen.getByTestId('edit-remove'));
    await fireEvent.press(await screen.findByTestId('remove-confirm-ok'));

    await waitFor(() => expect(screen.queryByTestId('chip-unit-2')).toBeNull());
    expect(rpcs(calls, 'remove_daily_target')).toEqual([
      ['remove_daily_target', { p_unit_id: UNITS[1]!.id }],
    ]);
    expect(screen.getByTestId('chip-all')).toBeSelected();
    expect(screen.getByTestId('home-today-total')).toHaveTextContent('/ 10 MCQs');
    expect(analytics.events()).toContainEqual({
      name: 'target_removed',
      props: { unit_position: 2 },
    });
  });

  it('the removed unit can be added again from the sheet', async () => {
    await openUnit();
    await fireEvent.press(screen.getByTestId('edit-remove'));
    await fireEvent.press(await screen.findByTestId('remove-confirm-ok'));
    await waitFor(() => expect(screen.queryByTestId('chip-unit-2')).toBeNull());
    await fireEvent.press(screen.getByTestId('home-add'));
    expect(await screen.findByTestId('add-unit-2')).toBeOnTheScreen();
  });

  it('removing the last unit shows the empty state', async () => {
    await openUnit({ targets: [{ unitId: UNITS[0]!.id, target: 10 }] }, 1);
    await fireEvent.press(screen.getByTestId('edit-remove'));
    await fireEvent.press(await screen.findByTestId('remove-confirm-ok'));
    expect(await screen.findByTestId('home-empty')).toBeOnTheScreen();
  });

  it('a failed remove keeps the unit and explains', async () => {
    await openUnit({ removeTargetError: { message: 'permission denied', code: '42501' } });
    await fireEvent.press(screen.getByTestId('edit-remove'));
    await fireEvent.press(await screen.findByTestId('remove-confirm-ok'));
    expect(await screen.findByTestId('edit-error')).toHaveTextContent(en.home.edit.errors.internal);
    expect(screen.getByTestId('chip-unit-2')).toBeOnTheScreen();
  });
});

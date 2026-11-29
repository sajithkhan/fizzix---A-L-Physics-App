/**
 * ST-08 · Add a unit with a daily target (Screen 2, Home)
 *
 * AC1 When I tap "Add", a bottom sheet lists the units I have not added yet.
 * AC2 I pick one unit and set a count with − / + in steps of 5 (min 5, max 200, default 10).
 * AC3 When I tap "Add target", the unit appears as a chip and is selected. The button stays
 *     disabled until a unit is picked.
 *
 * Also: unit names (learning content) show in the student's exam medium; loading, empty and
 * error states (ST-59); server errors never read as "No internet".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { analytics } from '@/lib/analytics';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

async function openHome(opts: FakeBackendOptions = {}, medium: 'ta' | 'si' = 'ta') {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, medium);
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-screen');
  return { router, ...backend };
}

async function openSheet() {
  await fireEvent.press(await screen.findByTestId('home-add'));
  return screen.findByTestId('add-sheet');
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-08 home with no units yet', () => {
  it('says what to do next, with a button that opens the sheet (ST-59 empty state)', async () => {
    await openHome();
    const empty = await screen.findByTestId('home-empty');
    expect(empty).toHaveTextContent(new RegExp(en.home.emptyTitle));
    await fireEvent.press(screen.getByTestId('home-empty-action'));
    expect(await screen.findByTestId('add-sheet')).toBeOnTheScreen();
  });

  it('greets the student by name, in English', async () => {
    await openHome();
    expect(await screen.findByText('Hi, Arjun Kumar')).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(en.home.myUnits))).toBeOnTheScreen();
  });
});

describe('ST-08 AC1: the sheet lists units not added yet', () => {
  it('shows every unit when none are added, named in the exam medium', async () => {
    await openHome();
    await openSheet();
    for (const unit of UNITS) {
      expect(screen.getByTestId(`add-unit-${unit.position}`)).toHaveTextContent(unit.names.ta!);
    }
  });

  it('leaves out units already added', async () => {
    await openHome({ targets: [{ unitId: UNITS[1]!.id, target: 10 }] });
    await openSheet();
    expect(screen.getByTestId('add-unit-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-unit-2')).toBeNull();
    expect(screen.getByTestId('add-unit-3')).toBeOnTheScreen();
  });

  it('says so when every unit is already added', async () => {
    await openHome({ targets: UNITS.map((u) => ({ unitId: u.id, target: 10 })) });
    await openSheet();
    expect(screen.getByTestId('add-all-added')).toHaveTextContent(en.home.sheet.allAdded);
  });

  it('a Sinhala-medium student sees Sinhala unit names in an English sheet', async () => {
    await openHome({}, 'si');
    const sheet = await openSheet();
    expect(screen.getByTestId('add-unit-1')).toHaveTextContent(UNITS[0]!.names.si!);
    expect(within(sheet).getByRole('header')).toHaveTextContent(en.home.sheet.title);
  });
});

describe('ST-08 AC2: − / + in steps of 5, 5 to 200, default 10', () => {
  it('starts at 10 and steps by 5', async () => {
    await openHome();
    await openSheet();
    expect(screen.getByTestId('add-count')).toHaveTextContent('10');
    await fireEvent.press(screen.getByTestId('add-inc'));
    expect(screen.getByTestId('add-count')).toHaveTextContent('15');
    await fireEvent.press(screen.getByTestId('add-dec'));
    await fireEvent.press(screen.getByTestId('add-dec'));
    expect(screen.getByTestId('add-count')).toHaveTextContent('5');
  });

  it('stops at 5 and at 200', async () => {
    await openHome();
    await openSheet();
    await fireEvent.press(screen.getByTestId('add-dec'));
    expect(screen.getByTestId('add-count')).toHaveTextContent('5');
    expect(screen.getByTestId('add-dec')).toBeDisabled();
    for (let i = 0; i < 40; i++) await fireEvent.press(screen.getByTestId('add-inc'));
    expect(screen.getByTestId('add-count')).toHaveTextContent('200');
    expect(screen.getByTestId('add-inc')).toBeDisabled();
  });
});

describe('ST-08 AC3: adding a target', () => {
  it('the button stays disabled until a unit is picked', async () => {
    const { calls } = await openHome();
    await openSheet();
    expect(screen.getByTestId('add-submit')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('add-submit'));
    expect(calls.rpc.filter(([n]) => n === 'add_daily_target')).toEqual([]);

    await fireEvent.press(screen.getByTestId('add-unit-2'));
    expect(screen.getByTestId('add-unit-2')).toBeSelected();
    expect(screen.getByTestId('add-submit')).toBeEnabled();
  });

  it('adds the unit with the chosen count; it shows as a selected chip', async () => {
    const { calls } = await openHome();
    await openSheet();
    await fireEvent.press(screen.getByTestId('add-unit-2'));
    await fireEvent.press(screen.getByTestId('add-inc'));
    await fireEvent.press(screen.getByTestId('add-submit'));

    await waitFor(() => expect(screen.queryByTestId('add-sheet')).toBeNull());
    expect(calls.rpc.filter(([n]) => n === 'add_daily_target')).toEqual([
      ['add_daily_target', { p_unit_id: UNITS[1]!.id, p_target: 15 }],
    ]);
    const chip = await screen.findByTestId('chip-unit-2');
    expect(chip).toBeSelected();
    expect(chip).toHaveTextContent(new RegExp(`${UNITS[1]!.names.ta!}.*0 / 15`));
    expect(screen.getByTestId('chip-all')).not.toBeSelected();
    expect(analytics.events()).toContainEqual({
      name: 'target_added',
      props: { unit_position: 2, target: 15 },
    });
  });

  it('a fresh sheet starts again with nothing picked and 10', async () => {
    await openHome();
    await openSheet();
    await fireEvent.press(screen.getByTestId('add-unit-1'));
    await fireEvent.press(screen.getByTestId('add-inc'));
    await fireEvent.press(screen.getByTestId('add-close'));
    await openSheet();
    expect(screen.getByTestId('add-count')).toHaveTextContent('10');
    expect(screen.getByTestId('add-unit-1')).not.toBeSelected();
  });

  it('shows plain words when the unit was already added elsewhere', async () => {
    await openHome({ addTargetError: { message: 'target_exists', code: '23505' } });
    await openSheet();
    await fireEvent.press(screen.getByTestId('add-unit-1'));
    await fireEvent.press(screen.getByTestId('add-submit'));
    expect(await screen.findByTestId('add-error')).toHaveTextContent(
      en.home.sheet.errors.target_exists,
    );
    expect(screen.getByTestId('add-sheet')).toBeOnTheScreen();
  });

  it('offline: says no internet and keeps the sheet open', async () => {
    await openHome({
      addTargetError: { message: 'TypeError: Network request failed' },
    });
    await openSheet();
    await fireEvent.press(screen.getByTestId('add-unit-1'));
    await fireEvent.press(screen.getByTestId('add-submit'));
    expect(await screen.findByTestId('add-error')).toHaveTextContent(en.home.sheet.errors.network);
  });

  it('a server error says "Something went wrong", never "No internet"', async () => {
    await openHome({
      addTargetError: { message: 'permission denied for table daily_targets', code: '42501' },
    });
    await openSheet();
    await fireEvent.press(screen.getByTestId('add-unit-1'));
    await fireEvent.press(screen.getByTestId('add-submit'));
    expect(await screen.findByTestId('add-error')).toHaveTextContent(en.home.sheet.errors.internal);
  });
});

describe('ST-08 chips', () => {
  it('lists my units after "All", with today\'s count; tapping one selects it', async () => {
    await openHome({
      targets: [
        { unitId: UNITS[0]!.id, target: 10, done: 6 },
        { unitId: UNITS[2]!.id, target: 20, done: 4 },
      ],
    });
    const chips = await screen.findByTestId('home-chips');
    expect(within(chips).getByTestId('chip-all')).toHaveTextContent(/10 \/ 30/);
    expect(screen.getByTestId('chip-all')).toBeSelected();
    expect(screen.getByTestId('chip-unit-1')).toHaveTextContent(/6 \/ 10/);

    await fireEvent.press(screen.getByTestId('chip-unit-3'));
    expect(screen.getByTestId('chip-unit-3')).toBeSelected();
    expect(screen.getByTestId('chip-all')).not.toBeSelected();
  });
});

describe('ST-08 load states (ST-59)', () => {
  it('a failed load offers a retry, in plain words', async () => {
    await openHome({ targetsError: { message: 'permission denied', code: '42501' } });
    expect(await screen.findByTestId('home-error')).toHaveTextContent(en.home.errors.internal);
    expect(screen.getByTestId('home-add')).toBeDisabled();
  });

  it('offline load says no internet', async () => {
    await openHome({ unitsError: { message: 'TypeError: Network request failed' } });
    expect(await screen.findByTestId('home-error')).toHaveTextContent(en.home.errors.network);
  });
});

/**
 * ST-66 · Squad vs squad battle (Screen 18)
 *
 * AC1 The captain enters the other squad's code and picks a unit.
 * AC2 Both squads get the same 10 questions, open for 24 hours.
 * AC3 Each member plays once; the play is sat like a model paper (server clock).
 * AC4 A squad's score is the average of its best 10 members.
 * AC5 When the battle closes, both squads see the result and can share the result card.
 * The question pick, the clock and the scores are on the server
 * (supabase/tests/143_squad_battles.test.sql); here: what the student sees and sends.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import {
  fakeBackend,
  UNITS,
  type FakeBackendOptions,
  type FakeError,
} from '../test-utils/fake-backend';

const [U1, U2] = UNITS as [(typeof UNITS)[0], (typeof UNITS)[0]];
const SET = '30000000-0000-4000-8000-000000000009';
const BATTLE_ID = '77777777-7777-4777-8777-777777777777';

const squad = (role: 'captain' | 'member') => ({
  id: '99999999-9999-4999-8999-999999999999',
  name: 'Physics Pandas',
  school: 'Jaffna Hindu',
  code: 'PNDA27',
  link: 'https://fizzix.example/s/PNDA27',
  created_at: '2027-01-01T10:00:00Z',
  my_role: role,
  member_count: 1,
  members: [
    {
      member_id: '11111111-1111-4111-8111-111111111111',
      username: 'arjun_27',
      role: 'captain',
      joined_at: '2027-01-01T10:00:00Z',
      is_me: role === 'captain',
    },
  ],
});

type Battle = Record<string, unknown>;
const battle = (over: Battle = {}, me: Battle = {}): Battle => ({
  id: BATTLE_ID,
  unit: U1.names,
  total: 10,
  challenged_by_us: true,
  created_at: '2027-01-01T10:00:00Z',
  closes_at: new Date(Date.now() + 6 * 3600_000 + 60_000).toISOString(),
  open: true,
  final: false,
  outcome: null,
  us: {
    squad_id: '99999999-9999-4999-8999-999999999999',
    name: 'Physics Pandas',
    members: 14,
    played: 9,
    score: 7.8,
  },
  them: {
    squad_id: '88888888-8888-4888-8888-888888888888',
    name: 'Quantum Kings',
    members: 12,
    played: 7,
    score: 7.3,
  },
  me: { set_id: null, started: false, finished: false, score: null, can_play: true, ...me },
  ...over,
});

type Handler = (name: string, args?: unknown) => { data: unknown; error: FakeError | null };
const backendFor = (role: 'captain' | 'member', battles: Battle[], extra?: Handler): Handler => {
  return (name, args) => {
    const other = extra?.(name, args);
    if (other) return other;
    if (name === 'get_my_squad')
      return { data: { squad: squad(role), can_create: false }, error: null };
    if (name === 'get_squad_battles') return { data: { battles }, error: null };
    return { data: null, error: { code: 'P0001', message: 'internal' } };
  };
};

async function open(opts: FakeBackendOptions = {}, path = '/battles') {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 40, done: 0 }, [U2.id]: { questions: 4, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', { initialUrl: path });
  if (path === '/battles')
    await screen.findByTestId('battles-screen').catch((e) => {
      console.log('DBG', app.getPathname(), JSON.stringify(screen.toJSON()).slice(0, 600));
      throw e;
    });
  return { ...backend, router: app };
}

const rpcCalls = (calls: { rpc: Array<[string, unknown]> }, name: string) =>
  calls.rpc.filter(([n]) => n === name).map(([, a]) => a);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-66 AC1: the captain sends a battle', () => {
  it('enters the code, picks a unit with enough questions, and sends it', async () => {
    let sent = false;
    const { calls } = await open({
      squad: backendFor('captain', [], (name) => {
        if (name === 'create_squad_battle') {
          sent = true;
          return { data: battle(), error: null };
        }
        if (name === 'get_squad_battles' && sent)
          return { data: { battles: [battle()] }, error: null };
        return undefined as never;
      }),
    });
    expect(await screen.findByTestId('battles-empty')).toBeOnTheScreen();
    await screen.findByTestId(`battle-unit-${U1.id}`);
    // Unit 2 has only 4 questions: it can't be picked for a 10-question battle.
    expect(screen.getByText(U1.names.ta!)).toBeOnTheScreen();
    expect(screen.queryByTestId(`battle-unit-${U2.id}`)).toBeNull();

    await fireEvent.changeText(screen.getByTestId('battle-code'), 'qtm-k23');
    await fireEvent.press(screen.getByText(U1.names.ta!));
    await fireEvent.press(screen.getByTestId('battle-send'));
    await waitFor(() =>
      expect(rpcCalls(calls, 'create_squad_battle')).toEqual([
        { p_code: 'QTMK23', p_unit_id: U1.id },
      ]),
    );
    expect(await screen.findByTestId('battle-0')).toBeOnTheScreen();
    expect(analytics.events().map((e) => e.name)).toContain('battle_created');
  });

  it('checks the code and the unit before sending', async () => {
    const { calls } = await open({ squad: backendFor('captain', []) });
    await screen.findByTestId(`battle-unit-${U1.id}`);
    await fireEvent.changeText(screen.getByTestId('battle-code'), 'abc');
    await fireEvent.press(screen.getByTestId('battle-send'));
    expect(
      await screen.findByText('A code has 6 letters and numbers, like PND-A27.'),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('battle-code'), 'QTM-K23');
    await fireEvent.press(screen.getByTestId('battle-send'));
    expect(await screen.findByTestId('battle-new-error')).toHaveTextContent('Pick a unit.');
    expect(rpcCalls(calls, 'create_squad_battle')).toEqual([]);
  });

  it.each([
    ['own_squad', "That is your own squad. Enter the other squad's code."],
    ['other_medium', 'That squad studies in another medium.'],
    ['battle_open', 'You already have an open battle with this squad.'],
    ['unknown_squad', 'No squad has this code.'],
  ])('explains a %s refusal', async (code, text) => {
    await open({
      squad: backendFor('captain', [], (name) =>
        name === 'create_squad_battle'
          ? { data: null, error: { code: 'P0001', message: code } }
          : (undefined as never),
      ),
    });
    await screen.findByTestId(`battle-unit-${U1.id}`);
    await fireEvent.changeText(screen.getByTestId('battle-code'), 'QTMK23');
    await fireEvent.press(screen.getByText(U1.names.ta!));
    await fireEvent.press(screen.getByTestId('battle-send'));
    // The error shows the message's opening sentence(s) in full.
    expect(await screen.findByTestId('battle-new-error')).toHaveTextContent(text, {
      exact: false,
    });
  });

  it('members see the battles but only the captain can start one', async () => {
    await open({ squad: backendFor('member', [battle()]) });
    expect(await screen.findByTestId('battles-captain-only')).toBeOnTheScreen();
    expect(screen.queryByTestId('battle-new')).toBeNull();
  });
});

describe('ST-66 AC2/AC4: the battle card', () => {
  it('shows the unit, the time left and both squads with the best-10 score', async () => {
    await open({ squad: backendFor('member', [battle()]) });
    expect(await screen.findByTestId('battle-0-status')).toHaveTextContent(/Closes in 06:0\d:\d\d/);
    expect(screen.getByText(`${U1.names.ta} · 10 questions`)).toBeOnTheScreen();
    expect(screen.getByTestId('battle-0-us-score')).toHaveTextContent('7.8');
    expect(screen.getByTestId('battle-0-them-score')).toHaveTextContent('7.3');
    expect(screen.getByText('9 / 14 played')).toBeOnTheScreen();
    expect(screen.getByText('7 / 12 played')).toBeOnTheScreen();
    expect(screen.getByTestId('battle-0-play')).toHaveTextContent('Play now (10 questions)');
  });

  it('a side with nobody finished shows a dash', async () => {
    await open({
      squad: backendFor('member', [
        battle({ them: { ...(battle().them as Battle), played: 0, score: null } }),
      ]),
    });
    expect(await screen.findByTestId('battle-0-them-score')).toHaveTextContent('–');
  });
});

describe('ST-66 AC3: each member plays once', () => {
  it('Play starts the play on the server and opens it as a squad battle', async () => {
    const { calls, router } = await open({
      squad: backendFor('member', [battle()], (name) =>
        name === 'play_squad_battle'
          ? { data: { set_id: SET }, error: null }
          : (undefined as never),
      ),
    });
    await fireEvent.press(await screen.findByTestId('battle-0-play'));
    await waitFor(() =>
      expect(rpcCalls(calls, 'play_squad_battle')).toEqual([{ p_battle_id: BATTLE_ID }]),
    );
    await screen.findByTestId('sit-screen');
    expect(router.getPathname()).toBe('/paper-sit');
    expect(router.getSearchParams()).toEqual({ set: SET, battle: '1' });
    expect(screen.getByText('Squad battle')).toBeOnTheScreen();
    expect(rpcCalls(calls, 'start_model_paper')).toEqual([{ p_set_id: SET }]);
  });

  it('a started play shows Continue', async () => {
    await open({ squad: backendFor('member', [battle({}, { started: true, set_id: SET })]) });
    expect(await screen.findByTestId('battle-0-play')).toHaveTextContent('Continue my play');
  });

  it('a finished play shows my score and no Play button', async () => {
    await open({
      squad: backendFor('member', [
        battle({}, { started: true, finished: true, score: 8, can_play: false, set_id: SET }),
      ]),
    });
    expect(await screen.findByTestId('battle-0-mine')).toHaveTextContent(
      'You played: 8 / 10. You helped your squad!',
    );
    expect(screen.queryByTestId('battle-0-play')).toBeNull();
  });

  it('explains when the battle closed meanwhile', async () => {
    await open({
      squad: backendFor('member', [battle()], (name) =>
        name === 'play_squad_battle'
          ? { data: null, error: { code: 'P0001', message: 'battle_closed' } }
          : (undefined as never),
      ),
    });
    await fireEvent.press(await screen.findByTestId('battle-0-play'));
    expect(await screen.findByTestId('battle-0-error')).toHaveTextContent(
      'This battle has closed.',
    );
  });
});

describe('ST-66 AC5: the result', () => {
  const won = battle({ open: false, final: true, outcome: 'won' }, { can_play: false });

  it('shows who won and shares the result card on WhatsApp', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open({ squad: backendFor('member', [won]) });
    expect(await screen.findByTestId('battle-0-status')).toHaveTextContent(/Your squad won!/);
    await fireEvent.press(screen.getByTestId('battle-0-share'));
    await waitFor(() => expect(openURL).toHaveBeenCalled());
    const url = decodeURIComponent(String(openURL.mock.calls[0]![0]));
    expect(url).toContain('We won the squad battle!');
    expect(url).toContain('Physics Pandas 7.8 vs 7.3 Quantum Kings');
    expect(analytics.events()).toContainEqual({
      name: 'battle_result_shared',
      props: { outcome: 'won', via: 'whatsapp' },
    });
    openURL.mockRestore();
  });

  it('closed but not yet counted: no outcome and no share', async () => {
    await open({
      squad: backendFor('member', [battle({ open: false }, { can_play: false })]),
    });
    expect(await screen.findByTestId('battle-0-status')).toHaveTextContent(
      'Closed. Counting the last plays.',
    );
    expect(screen.queryByTestId('battle-0-share')).toBeNull();
  });
});

describe('ST-66 states', () => {
  it('not in a squad: points to My squad', async () => {
    await open({
      squad: (name) =>
        name === 'get_my_squad'
          ? { data: { squad: null, can_create: true }, error: null }
          : { data: { battles: [] }, error: null },
    });
    expect(await screen.findByTestId('battles-no-squad')).toBeOnTheScreen();
  });

  it('offline: shows a retry', async () => {
    await open({
      squad: () => ({ data: null, error: { message: 'TypeError: Network request failed' } }),
    });
    expect(await screen.findByTestId('battles-error')).toBeOnTheScreen();
  });

  it('the squad screen links to the battles', async () => {
    const { router } = await open({ squad: backendFor('captain', []) }, '/squad');
    await fireEvent.press(await screen.findByTestId('squad-battles'));
    await screen.findByTestId('battles-screen');
    expect(router.getPathname()).toBe('/battles');
  });
});

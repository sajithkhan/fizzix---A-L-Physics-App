/**
 * ST-65 · Join a squad (Screen 17)
 *
 * AC1 The link or code shows the squad name, the captain's username and the member count,
 *     with a "Join" button.
 * AC2 If I am not Premium, the app explains that squads are a Premium feature and opens the
 *     Premium screen.
 * AC3 I can leave my squad at any time from the squad screen.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

const INVITE = {
  status: 'open',
  app_name: 'Fizzix',
  download_url: null,
  code: 'PNDA27',
  name: 'Physics Pandas',
  school: 'Jaffna Hindu',
  captain: 'arjun_27',
  member_count: 14,
  me: { in_this_squad: false, in_other_squad: false, can_join: true },
};
const me = (over: Record<string, boolean>) => ({ ...INVITE, me: { ...INVITE.me, ...over } });

const member = (n: string, username: string, role: string, isMe: boolean) => ({
  member_id: `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`,
  username,
  role,
  joined_at: '2027-01-01T10:00:00Z',
  is_me: isMe,
});
const SQUAD = {
  id: '99999999-9999-4999-8999-999999999999',
  name: 'Physics Pandas',
  school: 'Jaffna Hindu',
  code: 'PNDA27',
  link: 'https://fizzix.example/s/PNDA27',
  created_at: '2027-01-01T10:00:00Z',
  my_role: 'member',
  member_count: 2,
  members: [member('1', 'arjun_27', 'captain', false), member('2', 'kavi_s', 'member', true)],
};

async function open(path: string, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: path });
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-65 AC1: the invite and Join', () => {
  it('shows the squad, its captain and members, and joins', async () => {
    const { calls } = await open('/s/pnd-a27', {
      squad: (name) =>
        name === 'get_squad_invite'
          ? { data: INVITE, error: null }
          : name === 'join_squad'
            ? { data: { squad: SQUAD, can_create: true }, error: null }
            : { data: { squad: SQUAD, can_create: true }, error: null },
    });
    expect(await screen.findByTestId('squad-invite-name')).toHaveTextContent('Physics Pandas');
    expect(calls.rpc).toContainEqual(['get_squad_invite', { p_code: 'PNDA27' }]);
    expect(screen.getByTestId('squad-invite-meta')).toHaveTextContent(
      'Captain: arjun_27 · 14 members',
    );
    expect(screen.getByText('Code PND-A27')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('squad-invite-join'));
    await waitFor(() => expect(calls.rpc).toContainEqual(['join_squad', { p_code: 'PNDA27' }]));
    expect(await screen.findByTestId('squad-card')).toBeOnTheScreen();
    expect(screen.getByTestId('squad-member-1-name')).toHaveTextContent('kavi_s (you)');
    expect(analytics.events()).toContainEqual({ name: 'squad_joined', props: {} });
  });

  it('a wrong code says so', async () => {
    await open('/s/ZZZZZZ');
    expect(await screen.findByTestId('squad-invite-unknown')).toBeOnTheScreen();
  });

  it('a malformed code is never sent', async () => {
    const { calls } = await open('/s/not-a-code');
    expect(await screen.findByTestId('squad-invite-unknown')).toBeOnTheScreen();
    expect(calls.rpc.map(([n]) => n)).not.toContain('get_squad_invite');
  });

  it('already in this squad, or in another one', async () => {
    await open('/s/PNDA27', {
      squad: () => ({ data: me({ in_this_squad: true }), error: null }),
    });
    expect(await screen.findByTestId('squad-invite-already')).toBeOnTheScreen();
    expect(screen.queryByTestId('squad-invite-join')).toBeNull();
  });

  it('in another squad: told to leave it first', async () => {
    await open('/s/PNDA27', {
      squad: () => ({ data: me({ in_other_squad: true }), error: null }),
    });
    expect(await screen.findByTestId('squad-invite-other')).toHaveTextContent(
      'You are already in a squad. Leave it first from My squad, then open this link again.',
    );
  });

  it('a network error can be retried', async () => {
    let fail = true;
    await open('/s/PNDA27', {
      squad: () =>
        fail
          ? { data: null, error: { message: 'Failed to fetch' } }
          : { data: INVITE, error: null },
    });
    expect(await screen.findByTestId('squad-invite-error')).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByTestId('squad-invite-join')).toBeOnTheScreen();
  });
});

describe('ST-65 AC2: Premium only', () => {
  it('the free plan is told and sent to Premium, with no Join button', async () => {
    const { calls } = await open('/s/PNDA27', {
      squad: () => ({ data: me({ can_join: false }), error: null }),
    });
    expect(await screen.findByTestId('squad-invite-premium')).toBeOnTheScreen();
    expect(screen.getByText('Creating or joining a squad needs Premium.')).toBeOnTheScreen();
    expect(screen.queryByTestId('squad-invite-join')).toBeNull();
    await fireEvent.press(screen.getByTestId('squad-invite-premium-upgrade'));
    expect(await screen.findByTestId('premium-screen')).toBeOnTheScreen();
    expect(calls.rpc.map(([n]) => n)).not.toContain('join_squad');
  });

  it('if the server refuses on join, Premium is offered', async () => {
    await open('/s/PNDA27', {
      squad: (name) =>
        name === 'join_squad'
          ? { data: null, error: { message: 'premium_required' } }
          : { data: INVITE, error: null },
    });
    await fireEvent.press(await screen.findByTestId('squad-invite-join'));
    expect(await screen.findByTestId('squad-invite-premium')).toBeOnTheScreen();
  });
});

describe('ST-65: a typed code', () => {
  it('opens the invite from My squad', async () => {
    await open('/squad', {
      squad: (name) =>
        name === 'get_squad_invite'
          ? { data: INVITE, error: null }
          : { data: { squad: null, can_create: false }, error: null },
    });
    await fireEvent.changeText(await screen.findByTestId('squad-code-input'), 'xx');
    await fireEvent.press(screen.getByTestId('squad-code-open'));
    expect(
      await screen.findByText('A code has 6 letters and numbers, like PND-A27.'),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('squad-code-input'), 'pnd a27');
    await fireEvent.press(screen.getByTestId('squad-code-open'));
    expect(await screen.findByTestId('squad-invite-name')).toHaveTextContent('Physics Pandas');
  });
});

describe('ST-65 AC3: leave at any time', () => {
  it('a member leaves after confirming', async () => {
    const { calls } = await open('/squad', {
      squad: (name) =>
        name === 'leave_squad'
          ? { data: { squad: null, can_create: true }, error: null }
          : { data: { squad: SQUAD, can_create: true }, error: null },
    });
    await fireEvent.press(await screen.findByTestId('squad-leave'));
    const dialog = await screen.findByTestId('squad-confirm');
    expect(within(dialog).getByText('Leave Physics Pandas?')).toBeOnTheScreen();
    expect(within(dialog).getByText('You can join again later with the code.')).toBeOnTheScreen();
    await fireEvent.press(within(dialog).getByText('Leave'));
    await waitFor(() => expect(calls.rpc).toContainEqual(['leave_squad', undefined]));
    expect(await screen.findByTestId('squad-name')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'squad_left',
      props: { captain: false, members: 2 },
    });
  });

  it('the captain is told who takes over', async () => {
    await open('/squad', {
      squad: () => ({
        data: {
          squad: {
            ...SQUAD,
            my_role: 'captain',
            members: [
              member('1', 'arjun_27', 'captain', true),
              member('2', 'kavi_s', 'member', false),
            ],
          },
          can_create: true,
        },
        error: null,
      }),
    });
    await fireEvent.press(await screen.findByTestId('squad-leave'));
    expect(
      await screen.findByText(
        'The member who joined first becomes captain. You can join again later with the code.',
      ),
    ).toBeOnTheScreen();
  });
});

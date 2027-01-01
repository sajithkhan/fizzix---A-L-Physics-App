/**
 * ST-64 · Create a squad (Screen 17)
 *
 * AC1 "Create squad" asks for a squad name (checked for rude words) and an optional school tag.
 * AC2 I become the captain and get an invite link and code to share on WhatsApp.
 * AC3 The captain can remove members and hand the captain role to someone else.
 * AC4 A student belongs to one squad at a time. Squads have no size limit.
 * AC5 Creating a squad needs Premium.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Share } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

const member = (id: string, username: string, role: 'captain' | 'member', isMe: boolean) => ({
  member_id: `${id}${id}${id}${id}${id}${id}${id}${id}-${id}${id}${id}${id}-4${id}${id}${id}-8${id}${id}${id}-${id.repeat(12)}`,
  username,
  role,
  joined_at: '2027-01-01T10:00:00Z',
  is_me: isMe,
});
const ARJUN = member('1', 'arjun_27', 'captain', true);
const KAVI = member('2', 'kavi_s', 'member', false);
const NILA = member('3', 'nila_07', 'member', false);

const squad = (over: Record<string, unknown> = {}) => ({
  id: '99999999-9999-4999-8999-999999999999',
  name: 'Physics Pandas',
  school: 'Jaffna Hindu',
  code: 'PNDA27',
  link: 'https://fizzix.example/s/PNDA27',
  created_at: '2027-01-01T10:00:00Z',
  my_role: 'captain',
  member_count: 3,
  members: [ARJUN, KAVI, NILA],
  ...over,
});

async function open(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: '/squad' });
  return backend;
}

let openURL: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => openURL.mockRestore());

describe('ST-64 AC5: Premium only', () => {
  it('the free plan is pointed to Premium, with no form', async () => {
    await open({ premium: false });
    expect(await screen.findByTestId('squad-premium')).toBeOnTheScreen();
    expect(screen.getByText('Creating or joining a squad needs Premium.')).toBeOnTheScreen();
    expect(screen.queryByTestId('squad-name')).toBeNull();
    await fireEvent.press(screen.getByTestId('squad-premium-upgrade'));
    expect(await screen.findByTestId('premium-screen')).toBeOnTheScreen();
  });

  it('if the server still says Premium is needed, the form says so', async () => {
    await open({
      squad: (name) =>
        name === 'create_squad'
          ? { data: null, error: { message: 'premium_required' } }
          : { data: { squad: null, can_create: true }, error: null },
    });
    await fireEvent.changeText(await screen.findByTestId('squad-name'), 'Physics Pandas');
    await fireEvent.press(screen.getByTestId('squad-create'));
    expect(await screen.findByTestId('squad-premium')).toBeOnTheScreen();
  });
});

describe('ST-64 AC1/AC2: create and become captain', () => {
  it('sends the tidied name and school, then shows my squad with its code', async () => {
    const { calls } = await open({
      squad: (name) =>
        name === 'create_squad'
          ? {
              data: { squad: squad({ member_count: 1, members: [ARJUN] }), can_create: true },
              error: null,
            }
          : { data: { squad: null, can_create: true }, error: null },
    });
    await fireEvent.changeText(await screen.findByTestId('squad-name'), '  Physics   Pandas ');
    await fireEvent.changeText(screen.getByTestId('squad-school'), ' Jaffna Hindu ');
    await fireEvent.press(screen.getByTestId('squad-create'));

    expect(await screen.findByTestId('squad-card')).toBeOnTheScreen();
    expect(calls.rpc).toContainEqual([
      'create_squad',
      { p_name: 'Physics Pandas', p_school: 'Jaffna Hindu' },
    ]);
    expect(screen.getByTestId('squad-name-title')).toHaveTextContent('Physics Pandas');
    expect(screen.getByTestId('squad-meta')).toHaveTextContent(
      'Jaffna Hindu · 1 member · Captain: arjun_27',
    );
    expect(screen.getByTestId('squad-code')).toHaveTextContent('PND-A27');
    expect(screen.getByTestId('squad-member-0-name')).toHaveTextContent('arjun_27 (you) · Captain');
    expect(screen.getByTestId('squad-alone')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({ name: 'squad_created', props: { school: true } });
  });

  it('an empty school tag is sent as none', async () => {
    const { calls } = await open({ premium: true });
    await fireEvent.changeText(await screen.findByTestId('squad-name'), 'Newton Crew');
    await fireEvent.press(screen.getByTestId('squad-create'));
    await waitFor(() =>
      expect(calls.rpc).toContainEqual(['create_squad', { p_name: 'Newton Crew', p_school: null }]),
    );
  });

  it('a short name or a link is caught before sending', async () => {
    const { calls } = await open({ premium: true });
    await fireEvent.changeText(await screen.findByTestId('squad-name'), 'PP');
    await fireEvent.press(screen.getByTestId('squad-create'));
    expect(
      await screen.findByText('Use 3 to 30 letters, numbers or spaces. No links.'),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('squad-name'), 'Join www.spam.lk');
    await fireEvent.press(screen.getByTestId('squad-create'));
    expect(calls.rpc.map(([n]) => n)).not.toContain('create_squad');
  });

  it('a rude word is refused by the server and the student is told plainly', async () => {
    await open({
      squad: (name) =>
        name === 'create_squad'
          ? { data: null, error: { message: 'name_not_allowed' } }
          : { data: { squad: null, can_create: true }, error: null },
    });
    await fireEvent.changeText(await screen.findByTestId('squad-name'), 'Some Rude Name');
    await fireEvent.press(screen.getByTestId('squad-create'));
    expect(
      await screen.findByText('That name is not allowed. Choose a friendly name.'),
    ).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'squad_create_failed',
      props: { reason: 'name_not_allowed' },
    });
  });

  it('AC4: already in a squad', async () => {
    await open({
      squad: (name) =>
        name === 'create_squad'
          ? { data: null, error: { message: 'already_in_squad' } }
          : { data: { squad: null, can_create: true }, error: null },
    });
    await fireEvent.changeText(await screen.findByTestId('squad-name'), 'Physics Pandas');
    await fireEvent.press(screen.getByTestId('squad-create'));
    expect(await screen.findByTestId('squad-create-error')).toHaveTextContent(
      'You are already in a squad.',
    );
  });

  it('the invite goes to WhatsApp with the name, code and link', async () => {
    await open({ squad: () => ({ data: { squad: squad(), can_create: true }, error: null }) });
    await fireEvent.press(await screen.findByTestId('squad-invite'));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    const text = new URL(openURL.mock.calls[0][0] as string).searchParams.get('text');
    expect(text).toBe(
      'Join my squad "Physics Pandas" on Fizzix! Code: PND-A27\nhttps://fizzix.example/s/PNDA27',
    );
    expect(analytics.events()).toContainEqual({
      name: 'squad_invite_sent',
      props: { via: 'whatsapp' },
    });
  });

  it('no WhatsApp: the phone share menu opens instead', async () => {
    openURL.mockRejectedValue(new Error('no app'));
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await open({ squad: () => ({ data: { squad: squad(), can_create: true }, error: null }) });
    await fireEvent.press(await screen.findByTestId('squad-invite'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    share.mockRestore();
  });
});

describe('ST-64 AC3: the captain manages members', () => {
  it('removes a member after confirming', async () => {
    const { calls } = await open({
      squad: (name) =>
        name === 'remove_squad_member'
          ? {
              data: { squad: squad({ member_count: 2, members: [ARJUN, NILA] }), can_create: true },
              error: null,
            }
          : { data: { squad: squad(), can_create: true }, error: null },
    });
    await fireEvent.press(await screen.findByTestId('squad-member-1-remove'));
    const dialog = await screen.findByTestId('squad-confirm');
    expect(within(dialog).getByText('Remove kavi_s?')).toBeOnTheScreen();
    await fireEvent.press(within(dialog).getByText('Remove'));
    await waitFor(() =>
      expect(calls.rpc).toContainEqual(['remove_squad_member', { p_member_id: KAVI.member_id }]),
    );
    await waitFor(() =>
      expect(screen.getByTestId('squad-member-1-name')).toHaveTextContent('nila_07'),
    );
    expect(screen.getByTestId('squad-meta')).toHaveTextContent(/2 members/);
  });

  it('cancel changes nothing', async () => {
    const { calls } = await open({
      squad: () => ({ data: { squad: squad(), can_create: true }, error: null }),
    });
    await fireEvent.press(await screen.findByTestId('squad-member-2-remove'));
    await fireEvent.press(within(await screen.findByTestId('squad-confirm')).getByText('Cancel'));
    expect(calls.rpc.map(([n]) => n)).not.toContain('remove_squad_member');
  });

  it('hands the captain role on; then I can no longer manage', async () => {
    const { calls } = await open({
      squad: (name) =>
        name === 'transfer_squad_captain'
          ? {
              data: {
                squad: squad({
                  my_role: 'member',
                  members: [{ ...KAVI, role: 'captain' }, { ...ARJUN, role: 'member' }, NILA],
                }),
                can_create: true,
              },
              error: null,
            }
          : { data: { squad: squad(), can_create: true }, error: null },
    });
    await fireEvent.press(await screen.findByTestId('squad-member-1-captain'));
    const dialog = await screen.findByTestId('squad-confirm');
    expect(within(dialog).getByText('Make kavi_s captain?')).toBeOnTheScreen();
    await fireEvent.press(within(dialog).getByText('Make captain'));
    await waitFor(() =>
      expect(calls.rpc).toContainEqual(['transfer_squad_captain', { p_member_id: KAVI.member_id }]),
    );
    await waitFor(() =>
      expect(screen.getByTestId('squad-meta')).toHaveTextContent(/Captain: kavi_s/),
    );
    expect(screen.queryByTestId('squad-member-0-remove')).toBeNull();
    expect(screen.queryByTestId('squad-member-2-remove')).toBeNull();
    expect(analytics.events()).toContainEqual({ name: 'squad_captain_changed', props: {} });
  });

  it('a member sees the squad but no manage buttons', async () => {
    await open({
      squad: () => ({
        data: {
          squad: squad({
            my_role: 'member',
            members: [{ ...ARJUN, is_me: false }, { ...KAVI, is_me: true }, NILA],
          }),
          can_create: true,
        },
        error: null,
      }),
    });
    expect(await screen.findByTestId('squad-member-1-name')).toHaveTextContent('kavi_s (you)');
    expect(screen.queryByTestId('squad-member-0-remove')).toBeNull();
    expect(screen.queryByTestId('squad-member-2-captain')).toBeNull();
  });
});

describe('ST-64 states', () => {
  it('loading, then an error with retry', async () => {
    let fail = true;
    await open({
      squad: () =>
        fail
          ? { data: null, error: { message: 'Failed to fetch' } }
          : { data: { squad: null, can_create: true }, error: null },
    });
    expect(await screen.findByTestId('squad-error')).toHaveTextContent(
      'No internet connection. Check it and try again.',
    );
    fail = false;
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByTestId('squad-name')).toBeOnTheScreen();
  });

  it('Home opens my squad', async () => {
    const backend = fakeBackend({ completed: true });
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByTestId('home-squad'));
    expect(await screen.findByTestId('squad-screen')).toBeOnTheScreen();
    expect(backend.calls.rpc).toContainEqual(['get_my_squad', undefined]);
  });
});

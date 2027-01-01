/**
 * ST-67 · Weekly squad league (Screen 18)
 *
 * AC1 A weekly table ranks squads by their best-10 average across practice, Fizzle and
 *     battles, filtered by medium (Tamil, Sinhala).
 * AC2 The top 3 squads get a badge for that week.
 * AC3 Squads have no chat. Members can react with emoji only.
 * Scores and badges are counted on the server (supabase/tests/144_squad_league.test.sql);
 * here: what the student sees and sends.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { fakeBackend, type FakeBackendOptions, type FakeError } from '../test-utils/fake-backend';

type Json = Record<string, unknown>;
const row = (place: number, name: string, score: number, isMine = false) => ({
  place,
  name,
  score,
  is_mine: isMine,
});
const league = (over: Json = {}, squad: Json | null = {}): Json => ({
  locale: 'ta',
  week_start: '2026-12-28',
  ends_at: new Date(Date.now() + 2 * 86_400_000 + 3 * 3_600_000 + 60_000).toISOString(),
  best_of: 10,
  rows: [
    row(1, 'Batti Brainiacs', 8.4),
    row(2, 'Kandy Quarks', 8.1),
    row(3, 'Physics Pandas', 7.8, true),
  ],
  squad:
    squad === null
      ? null
      : {
          name: 'Physics Pandas',
          in_this_medium: true,
          place: 3,
          score: 7.8,
          badges: [],
          cheers: { counts: { fire: 2, clap: 0, trophy: 1 }, mine: [] },
          ...squad,
        },
  last_week: [],
  ...over,
});

type Handler = (name: string, args?: unknown) => { data: unknown; error: FakeError | null };

async function open(squad: Handler, opts: FakeBackendOptions = {}, path = '/league') {
  const backend = fakeBackend({ completed: true, squad, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const app = await renderRouter('src/app', { initialUrl: path });
  return { ...backend, router: app };
}

const rpcCalls = (calls: { rpc: Array<[string, unknown]> }, name: string) =>
  calls.rpc.filter(([n]) => n === name).map(([, a]) => a);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-67 AC1: the weekly table', () => {
  it('ranks squads by score, marks mine and shows the time left', async () => {
    const { calls } = await open(() => ({ data: league(), error: null }));
    expect(await screen.findByTestId('league-row-1')).toHaveTextContent(/Batti Brainiacs.*8\.4/);
    expect(screen.getByTestId('league-row-3')).toHaveTextContent(
      /Physics Pandas \(your squad\).*7\.8/,
    );
    expect(screen.getByTestId('league-left')).toHaveTextContent('Ends in 2d 3h');
    expect(rpcCalls(calls, 'get_squad_league')).toEqual([undefined]);
    expect(screen.queryByTestId('league-mine')).toBeNull();
    expect(analytics.events()).toContainEqual({
      name: 'squad_league_viewed',
      props: { locale: 'ta', in_squad: true, place: 3 },
    });
  });

  it('switches to the other medium', async () => {
    const { calls } = await open((name, args) =>
      (args as Json | undefined)?.p_locale === 'si'
        ? {
            data: league(
              { locale: 'si', rows: [row(1, 'Sinhala Stars', 4)] },
              { in_this_medium: false, place: null },
            ),
            error: null,
          }
        : { data: league(), error: null },
    );
    await screen.findByTestId('league-row-1');
    await fireEvent.press(screen.getByTestId('league-medium-si'));
    await waitFor(() =>
      expect(screen.getByTestId('league-row-1')).toHaveTextContent(/Sinhala Stars/),
    );
    expect(rpcCalls(calls, 'get_squad_league')).toContainEqual({ p_locale: 'si' });
    // My squad plays in Tamil: not listed under Sinhala.
    expect(screen.queryByTestId('league-mine')).toBeNull();
  });

  it('my squad below the table shows its own place', async () => {
    await open(() => ({
      data: league({ rows: [row(1, 'Batti Brainiacs', 8.4)] }, { place: 24, score: 1.2 }),
      error: null,
    }));
    expect(await screen.findByTestId('league-mine')).toHaveTextContent(
      'Physics Pandas: place 24, score 1.2',
    );
  });

  it('an empty week invites the first points', async () => {
    await open(() => ({ data: league({ rows: [] }, { place: null, score: 0 }), error: null }));
    expect(await screen.findByTestId('league-empty')).toBeOnTheScreen();
    expect(screen.getByTestId('league-mine')).toHaveTextContent(
      'Physics Pandas has no points yet this week.',
    );
  });

  it('offline: a retry', async () => {
    await open(() => ({ data: null, error: { message: 'TypeError: Network request failed' } }));
    expect(await screen.findByTestId('league-error')).toHaveTextContent(/No internet connection/);
  });
});

describe('ST-67 AC2: badges for the top 3', () => {
  it('shows last week’s top 3 and my squad’s badges', async () => {
    await open(() => ({
      data: league(
        {
          last_week: [
            row(1, 'Kandy Quarks', 9.1),
            row(2, 'Physics Pandas', 8.8, true),
            row(3, 'Galle Gluons', 8),
          ],
        },
        { badges: [{ week: '2026-12-21', place: 2, score: 8.8 }] },
      ),
      error: null,
    }));
    expect(await screen.findByTestId('league-last-1')).toHaveTextContent(/🥇.*Kandy Quarks.*9\.1/);
    expect(screen.getByTestId('league-badge-2026-12-21')).toHaveTextContent('🥈 Week of 21 Dec');
  });
});

describe('ST-67 AC3: cheers, no chat', () => {
  it('a member taps a cheer on and off', async () => {
    let on = false;
    const { calls } = await open((name) => {
      if (name === 'cheer_squad') {
        on = !on;
        return {
          data: { counts: { fire: on ? 3 : 2, clap: 0, trophy: 1 }, mine: on ? ['fire'] : [] },
          error: null,
        };
      }
      return { data: league(), error: null };
    });
    expect(await screen.findByTestId('league-cheer-fire-count')).toHaveTextContent('2');
    await fireEvent.press(screen.getByTestId('league-cheer-fire'));
    await waitFor(() =>
      expect(screen.getByTestId('league-cheer-fire-count')).toHaveTextContent('3'),
    );
    expect(rpcCalls(calls, 'cheer_squad')).toEqual([{ p_kind: 'fire' }]);
    expect(analytics.events()).toContainEqual({
      name: 'squad_cheered',
      props: { kind: 'fire', on: true },
    });
    await fireEvent.press(screen.getByTestId('league-cheer-fire'));
    await waitFor(() =>
      expect(screen.getByTestId('league-cheer-fire-count')).toHaveTextContent('2'),
    );
    expect(
      screen.getByText('Squads have no chat. Cheers only, to keep everyone safe.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('explains a cheer refused for too many taps', async () => {
    await open((name) =>
      name === 'cheer_squad'
        ? { data: null, error: { code: 'P0429', message: 'rate_limited' } }
        : { data: league(), error: null },
    );
    await fireEvent.press(await screen.findByTestId('league-cheer-clap'));
    expect(await screen.findByTestId('league-cheer-error')).toHaveTextContent(
      'Too many cheers in a short time. Try again later.',
    );
  });

  it('not in a squad: the table, no cheers', async () => {
    await open(() => ({ data: league({}, null), error: null }));
    expect(await screen.findByTestId('league-no-squad')).toBeOnTheScreen();
    expect(screen.queryByTestId('league-cheers')).toBeNull();
  });

  it('the squad screen links to the league', async () => {
    const { router } = await open(
      (name) =>
        name === 'get_my_squad'
          ? {
              data: {
                squad: {
                  id: '99999999-9999-4999-8999-999999999999',
                  name: 'Physics Pandas',
                  school: null,
                  code: 'PNDA27',
                  link: 'https://fizzix.example/s/PNDA27',
                  created_at: '2027-01-01T10:00:00Z',
                  my_role: 'captain',
                  member_count: 1,
                  members: [
                    {
                      member_id: '11111111-1111-4111-8111-111111111111',
                      username: 'arjun_27',
                      role: 'captain',
                      joined_at: '2027-01-01T10:00:00Z',
                      is_me: true,
                    },
                  ],
                },
                can_create: false,
              },
              error: null,
            }
          : { data: league(), error: null },
      {},
      '/squad',
    );
    await fireEvent.press(await screen.findByTestId('squad-league'));
    await screen.findByTestId('league-screen');
    expect(router.getPathname()).toBe('/league');
  });
});

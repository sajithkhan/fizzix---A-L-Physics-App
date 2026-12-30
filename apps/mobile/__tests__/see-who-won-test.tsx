/**
 * ST-38 · See who won (Screen 13, app)
 *
 * AC1 Higher score wins. If scores are equal, the faster time wins (the server decides).
 * AC2 The screen shows both scores and times side by side, the winner marked and the XP earned.
 * AC3 I am told when a friend finishes my challenge (Home notice until I look).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

const result = (
  nickname: string,
  score: number,
  seconds: number,
  outcome: string,
  isNew = true,
) => ({
  nickname,
  score,
  seconds,
  outcome,
  finished_at: `2026-12-30T1${score}:00:00+00:00`,
  new: isNew,
});

const MINE = {
  new_results: 2,
  challenges: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      created_at: '2026-12-30T08:00:00+00:00',
      expires_at: '2027-01-06T08:00:00+00:00',
      expired: false,
      unit: { en: 'Mechanics', ta: 'பொறிமுறை', si: 'යාන්ත්‍ර විද්‍යාව' },
      unit_id: '33333333-3333-4333-8333-333333333333',
      unit_position: 2,
      score: 7,
      total: 10,
      seconds: 200,
      xp: 78,
      results: [
        result('Kavi', 8, 300, 'lost'),
        result('Nila', 6, 100, 'won'),
        result('Sena', 7, 200, 'draw', false),
      ],
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      created_at: '2026-12-29T08:00:00+00:00',
      expires_at: '2027-01-05T08:00:00+00:00',
      expired: false,
      unit: null,
      unit_id: null,
      unit_position: null,
      score: 5,
      total: 10,
      seconds: 150,
      xp: 50,
      results: [],
    },
  ],
};

async function open(path: string, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: path });
  if (path === '/') await screen.findByTestId('home-screen');
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-38 AC1/AC2: both sides and the winner', () => {
  it('shows my score, time and XP, and each friend beside me with the winner marked', async () => {
    const { calls } = await open('/challenges', { myChallenges: MINE });
    const card = await screen.findByTestId('challenge-0');
    expect(calls.rpc).toContainEqual(['get_my_challenges', undefined]);
    // The unit is learning content, in my medium.
    expect(within(card).getByText('பொறிமுறை')).toBeOnTheScreen();
    expect(screen.getByTestId('challenge-0-mine')).toHaveTextContent(
      'You: 7 / 10 in 3:20 · +78 XP',
    );

    const kavi = screen.getByTestId('challenge-0-friend-0');
    expect(within(kavi).getByText('🏆 Kavi won')).toBeOnTheScreen();
    expect(within(kavi).getByText('8 / 10')).toBeOnTheScreen();
    expect(within(kavi).getByText('in 5:00')).toBeOnTheScreen();
    expect(within(kavi).getByText('🏆 Kavi')).toBeOnTheScreen();
    expect(kavi).toHaveProp(
      'accessibilityLabel',
      'Kavi won. You 7 out of 10 in 3:20. Kavi 8 out of 10 in 5:00.',
    );
    expect(screen.getByTestId('challenge-0-friend-0-new')).toHaveTextContent('New');

    const nila = screen.getByTestId('challenge-0-friend-1');
    expect(within(nila).getByText('🏆 You won')).toBeOnTheScreen();
    expect(within(nila).getByText('🏆 You')).toBeOnTheScreen();

    const sena = screen.getByTestId('challenge-0-friend-2');
    expect(within(sena).getByText("🤝 It's a draw")).toBeOnTheScreen();
    expect(screen.queryByTestId('challenge-0-friend-2-new')).toBeNull();

    // A challenge nobody has finished yet.
    expect(screen.getByTestId('challenge-1-waiting')).toHaveTextContent(
      'No friend has finished yet.',
    );
    expect(within(screen.getByTestId('challenge-1')).getByText('Mixed units')).toBeOnTheScreen();
  });

  it('looking clears the new results', async () => {
    const { calls } = await open('/challenges', { myChallenges: MINE });
    await screen.findByTestId('challenge-0');
    expect(calls.rpc).toContainEqual(['mark_challenge_results_seen', undefined]);
    expect(analytics.events()).toContainEqual({
      name: 'challenge_results_viewed',
      props: { challenges: 2, new_results: 2 },
    });
  });

  it('nothing new: nothing to mark', async () => {
    const { calls } = await open('/challenges', { myChallenges: { ...MINE, new_results: 0 } });
    await screen.findByTestId('challenge-0');
    expect(calls.rpc.map(([name]) => name)).not.toContain('mark_challenge_results_seen');
  });
});

describe('ST-38 states', () => {
  it('no challenges yet', async () => {
    await open('/challenges');
    expect(await screen.findByTestId('results-empty')).toBeOnTheScreen();
    expect(screen.getByText('No challenges yet')).toBeOnTheScreen();
  });

  it('offline, then retry', async () => {
    await open('/challenges', { myChallengesError: { message: 'Failed to fetch' } as never });
    expect(await screen.findByTestId('results-error')).toHaveTextContent(
      'No internet connection. Check it and try again.',
    );
  });
});

describe('ST-38 AC3: told when a friend finishes', () => {
  it('Home says who finished and opens the results', async () => {
    await open('/', {
      myChallenges: {
        new_results: 1,
        challenges: [{ ...MINE.challenges[0], results: [result('Kavi', 8, 300, 'lost')] }],
      },
    });
    const notice = await screen.findByTestId('home-challenge-new');
    expect(notice).toHaveTextContent('🏆 Kavi finished your challenge. See who won');
    await fireEvent.press(notice);
    expect(await screen.findByTestId('results-screen')).toBeOnTheScreen();
    expect(await screen.findByTestId('challenge-0')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'challenge_notice_opened',
      props: { count: 1 },
    });
  });

  it('several friends: a count', async () => {
    await open('/', { myChallenges: MINE });
    expect(await screen.findByTestId('home-challenge-new')).toHaveTextContent(
      '🏆 2 friends finished your challenges. See who won',
    );
  });

  it('nothing new: no notice, but the tile is there', async () => {
    await open('/');
    expect(await screen.findByTestId('home-challenges')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-challenge-new')).toBeNull();
  });
});

/**
 * ST-63 · Ranks and monthly seasons (Screen 16)
 *
 * AC1 Ranks are Bronze, Silver, Gold, Diamond and Newton. Points come from correct answers,
 *     harder questions, Fizzle and challenge wins, all counted on the server.
 * AC2 A season is one calendar month. When a new season starts, everyone drops one rank.
 * AC3 My rank badge shows on my profile and on challenge and share cards (the cards are the web
 *     pages: apps/web e2e).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { DEFAULT_RANK, fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

const GOLD = {
  ...DEFAULT_RANK,
  days_left: 4,
  points: 1240,
  tier: { slug: 'gold', name: 'Gold', colour: '#FBBF24', min_points: 800 },
  next: { slug: 'diamond', name: 'Diamond', colour: '#60A5FA', min_points: 1500 },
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

describe('ST-63 my rank screen', () => {
  it('shows the season, my rank, my points and how far to the next rank', async () => {
    await open('/rank', { rank: GOLD });
    expect(await screen.findByTestId('rank-name')).toHaveTextContent('Gold');
    expect(screen.getByTestId('rank-season')).toHaveTextContent('Jan season · 4 days left');
    expect(screen.getByTestId('rank-points')).toHaveTextContent('1,240 pts');
    expect(screen.getByTestId('rank-to-next')).toHaveTextContent('260 to Diamond');
    expect(analytics.events()).toContainEqual({ name: 'rank_viewed', props: { rank: 'gold' } });
  });

  it('lists the five ranks, marks mine, and says how points are earned', async () => {
    await open('/rank', { rank: GOLD });
    await screen.findByTestId('rank-tiers');
    for (const [slug, text] of [
      ['newton', 'Newton2,500+'],
      ['diamond', 'Diamond1,500+'],
      ['gold', 'Gold · you are here800+'],
      ['silver', 'Silver300+'],
      ['bronze', 'Bronze0+'],
    ]) {
      expect(screen.getByTestId(`rank-tier-${slug}`)).toHaveTextContent(text!);
    }
    expect(screen.getByTestId('rank-rules')).toHaveTextContent(
      "How to earn pointsRight answer+10Hard question (level 3), extra+5Today's Fizzle right+20Challenge win+30",
    );
    expect(screen.getByTestId('rank-drop-note')).toHaveTextContent(/everyone drops one rank/);
  });

  it('at the top rank there is no next rank', async () => {
    await open('/rank', {
      rank: {
        ...GOLD,
        points: 2600,
        tier: { slug: 'newton', name: 'Newton', colour: '#7C3AED', min_points: 2500 },
        next: null,
      },
    });
    expect(await screen.findByTestId('rank-to-next')).toHaveTextContent('Top rank');
  });

  it('offline: a message and Try again', async () => {
    await open('/rank', { rankError: { message: 'TypeError: Network request failed' } });
    expect(await screen.findByTestId('rank-error')).toHaveTextContent(
      'No internet connection. Check it and try again.',
    );
  });
});

describe('ST-63 my rank badge', () => {
  it('Home shows my rank and points, and opens my rank', async () => {
    await open('/home', { rank: GOLD });
    expect(await screen.findByTestId('home-rank-badge')).toHaveTextContent('Gold');
    expect(screen.getByTestId('home-rank-points')).toHaveTextContent('1,240 pts this season');
    await fireEvent.press(screen.getByTestId('home-rank'));
    expect(await screen.findByTestId('rank-screen')).toBeVisible();
  });

  it('my profile in Settings shows my rank badge', async () => {
    await open('/settings', { rank: GOLD });
    expect(await screen.findByTestId('settings-rank-badge')).toHaveTextContent('Gold');
    expect(screen.getByTestId('settings-rank')).toHaveProp(
      'accessibilityLabel',
      'My rank: Gold. Open my rank',
    );
  });
});

import { ChallengeInvite, FizzleSharePage, MyRank, rankProgress } from '../src/index.ts';

// ST-63 · ranks and monthly seasons.

const tiers = [
  { slug: 'newton', name: 'Newton', colour: '#7C3AED', min_points: 2500 },
  { slug: 'diamond', name: 'Diamond', colour: '#60A5FA', min_points: 1500 },
  { slug: 'gold', name: 'Gold', colour: '#FBBF24', min_points: 800 },
  { slug: 'silver', name: 'Silver', colour: '#94A3B8', min_points: 300 },
  { slug: 'bronze', name: 'Bronze', colour: '#C2410C', min_points: 0 },
];
const gold = tiers[2]!;
const rank = {
  season: '2027-01-01',
  season_ends_at: '2027-01-31T18:30:00+00:00',
  days_left: 31,
  points: 1240,
  tier: gold,
  next: tiers[1]!,
  tiers,
  rules: { correct: 10, hard: 5, fizzle: 20, challenge_win: 30 },
};

describe('ST-63 ranks', () => {
  it('reads my rank screen', () => {
    expect(MyRank.parse(rank).tier.name).toBe('Gold');
    expect(MyRank.safeParse({ ...rank, user_id: 'x' }).success).toBe(false);
  });

  it('shows how far I am towards the next rank', () => {
    expect(rankProgress(rank)).toBeCloseTo(440 / 700);
    expect(rankProgress({ ...rank, next: null })).toBe(1);
    expect(rankProgress({ ...rank, points: 800 })).toBe(0);
  });

  it('cards carry the sender rank, or none on older servers', () => {
    const badge = { slug: 'gold', name: 'Gold', colour: '#FBBF24' };
    const invite = {
      status: 'open',
      app_name: 'Fizzix',
      download_url: null,
      sender: 'Kavi',
      score: 8,
      total: 10,
      seconds: 100,
      unit: null,
      medium: 'ta',
      expires_at: '2027-01-08T10:00:00+00:00',
    };
    expect(ChallengeInvite.parse({ ...invite, sender_rank: badge })).toMatchObject({
      sender_rank: badge,
    });
    expect(ChallengeInvite.parse(invite)).toMatchObject({ sender_rank: null });
    const share = {
      status: 'open',
      app_name: 'Fizzix',
      download_url: null,
      sender: 'Kavi',
      day_number: 3,
      medium: 'ta',
      is_correct: true,
      timed_out: false,
      seconds: 12,
      top_percent: 8,
      today: true,
    };
    expect(FizzleSharePage.parse({ ...share, sender_rank: badge })).toMatchObject({
      sender_rank: badge,
    });
    expect(
      FizzleSharePage.safeParse({ ...share, sender_rank: { ...badge, points: 9 } }).success,
    ).toBe(false);
  });
});

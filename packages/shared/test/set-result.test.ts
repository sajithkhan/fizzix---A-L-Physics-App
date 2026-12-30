import { CreateChallengeResponse, SetResult, xpToNextLevel } from '../src/index.ts';

const result = {
  set_id: '11111111-1111-4111-8111-111111111111',
  correct: 8,
  total: 10,
  seconds: 134,
  stars: 2,
  xp: { correct: 80, speed: 14, total: 94 },
  level: { level: 1, level_xp: 94, total_xp: 94, xp_per_level: 200 },
  wrong: [
    {
      item_id: '22222222-2222-4222-8222-222222222222',
      position: 9,
      selected_option: 1,
      correct_option: 2,
      explanation: { theory: 'Because' },
    },
  ],
};

describe('ST-35 SetResult', () => {
  it('accepts the server result', () => {
    expect(SetResult.safeParse(result).success).toBe(true);
  });

  it('refuses unknown fields, more than 3 stars or a score above the total', () => {
    expect(SetResult.safeParse({ ...result, extra: 1 }).success).toBe(false);
    expect(SetResult.safeParse({ ...result, stars: 4 }).success).toBe(false);
    expect(SetResult.safeParse({ ...result, correct: 11 }).success).toBe(false);
  });

  it('XP to the next level', () => {
    expect(xpToNextLevel(result.level)).toBe(106);
    expect(xpToNextLevel({ ...result.level, level_xp: 0 })).toBe(200);
  });
});

describe('ST-36 CreateChallengeResponse', () => {
  const ok = {
    url: 'https://example.app/c/AbCdEfGhIjKlMnOpQr_-12',
    expires_at: '2027-01-06T09:24:00.123+00:00',
  };
  it('accepts a link with a challenge ID only', () => {
    expect(CreateChallengeResponse.safeParse(ok).success).toBe(true);
  });
  it('refuses anything else in the link or the response', () => {
    for (const url of [
      'http://example.app/c/AbCdEfGhIjKlMnOpQr_-12',
      'https://example.app/c/AbCdEfGhIjKlMnOpQr_-12?phone=0770000001',
      'https://example.app/p/AbCdEfGhIjKlMnOpQr_-12',
    ]) {
      expect(CreateChallengeResponse.safeParse({ ...ok, url }).success).toBe(false);
    }
    expect(CreateChallengeResponse.safeParse({ ...ok, score: 8 }).success).toBe(false);
  });
});

import { ChallengeInvite, challengeToken, clockTime } from '../src/index.ts';

const open = {
  status: 'open',
  app_name: 'Fizzix',
  download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  sender: 'Arjun',
  score: 8,
  total: 10,
  seconds: 134,
  unit: { en: 'Mechanics', ta: 'பொறிமுறை' },
  medium: 'ta',
  expires_at: '2027-01-06T09:24:00.123+00:00',
};

describe('GU-01 ChallengeInvite', () => {
  it('accepts an open challenge and a gone one', () => {
    expect(ChallengeInvite.safeParse(open).success).toBe(true);
    expect(
      ChallengeInvite.safeParse({ status: 'expired', app_name: 'Fizzix', download_url: null })
        .success,
    ).toBe(true);
  });

  it('refuses anything extra (ids, questions, answers) or a score above the total', () => {
    expect(ChallengeInvite.safeParse({ ...open, set_id: 'x' }).success).toBe(false);
    expect(ChallengeInvite.safeParse({ ...open, items: [] }).success).toBe(false);
    expect(ChallengeInvite.safeParse({ ...open, score: 11 }).success).toBe(false);
    expect(
      ChallengeInvite.safeParse({
        status: 'unknown',
        app_name: 'F',
        download_url: null,
        sender: 'A',
      }).success,
    ).toBe(false);
  });

  it('tokens and times', () => {
    expect(challengeToken.safeParse('AbCdEfGhIjKlMnOpQr_-12').success).toBe(true);
    expect(challengeToken.safeParse('short').success).toBe(false);
    expect(clockTime(134)).toBe('2:14');
    expect(clockTime(45)).toBe('0:45');
  });
});

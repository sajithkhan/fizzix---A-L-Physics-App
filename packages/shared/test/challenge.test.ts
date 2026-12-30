import {
  ChallengeInvite,
  ChallengePlay,
  ChallengePlayResult,
  GetMyChallengesResponse,
  MyChallenge,
  SaveChallengeAnswerResponse,
  challengeToken,
  clockTime,
  nickname,
} from '../src/index.ts';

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

describe('GU-02 play contracts', () => {
  const item = {
    position: 1,
    stem: 'வினா',
    options: ['1', '2', '3', '4', '5'],
    diagram_path: null,
  };
  const play = {
    play_token: 'a'.repeat(11) + 'B'.repeat(11),
    nickname: 'கவி',
    time_limit_seconds: 1200,
    seconds_left: 1199,
    finished: false,
    medium: 'ta',
    items: [item],
    answers: [{ position: 1, selected: 2 }],
  };

  it('a play: questions only', () => {
    expect(ChallengePlay.safeParse(play).success).toBe(true);
    expect(
      ChallengePlay.safeParse({ ...play, items: [{ ...item, correct_option: 2 }] }).success,
    ).toBe(false);
    expect(ChallengePlay.safeParse({ ...play, score: 1 }).success).toBe(false);
  });

  it('a saved answer never says whether it was right', () => {
    expect(SaveChallengeAnswerResponse.safeParse({ saved: true, seconds_left: 5 }).success).toBe(
      true,
    );
    expect(
      SaveChallengeAnswerResponse.safeParse({ saved: true, seconds_left: 5, is_correct: true })
        .success,
    ).toBe(false);
  });

  it('the result: both scores and who won, never the answers (GU-03)', () => {
    const result = {
      nickname: 'Kavi',
      score: 7,
      total: 10,
      seconds: 300,
      sender: 'Arjun',
      sender_score: 8,
      sender_seconds: 134,
      outcome: 'lost',
    };
    expect(ChallengePlayResult.safeParse(result).success).toBe(true);
    expect(ChallengePlayResult.safeParse({ ...result, outcome: 'maybe' }).success).toBe(false);
    expect(ChallengePlayResult.safeParse({ ...result, answers: [2, 1] }).success).toBe(false);
  });

  it('nicknames: trimmed, 1-20 characters, no links, not a phone number', () => {
    expect(nickname.parse('  கவி   நிலா ')).toBe('கவி நிலா');
    for (const bad of ['', '   ', 'x'.repeat(21), 'http://x.y', '<b>', '077 123 4567', 'a@b'])
      expect(nickname.safeParse(bad).success).toBe(false);
    expect(nickname.safeParse('Kavi 2').success).toBe(true);
  });
});

describe('ST-38 my challenges', () => {
  const challenge = {
    id: '11111111-1111-4111-8111-111111111111',
    created_at: '2026-12-30T10:00:00+00:00',
    expires_at: '2027-01-06T10:00:00+00:00',
    expired: false,
    unit: { en: 'Mechanics', ta: 'பொறிமுறை' },
    unit_id: '22222222-2222-4222-8222-222222222222',
    unit_position: 3,
    score: 7,
    total: 10,
    seconds: 200,
    xp: 78,
    results: [
      {
        nickname: 'Kavi',
        score: 8,
        seconds: 300,
        outcome: 'lost',
        finished_at: '2026-12-30T11:00:00+00:00',
        new: true,
      },
    ],
  };

  it('my challenges with each friend’s result', () => {
    expect(
      GetMyChallengesResponse.safeParse({ new_results: 1, challenges: [challenge] }).success,
    ).toBe(true);
  });

  it('no tokens or answers ride along', () => {
    expect(MyChallenge.safeParse({ ...challenge, token: 'x' }).success).toBe(false);
    expect(
      MyChallenge.safeParse({
        ...challenge,
        results: [{ ...challenge.results[0], play_token: 'y' }],
      }).success,
    ).toBe(false);
  });
});

import { z } from 'zod';
import { UnitNames } from './targets.ts';
import { LOCALES } from '../locale.ts';
import { SharedPaperItem, shareToken } from './paper.ts';
import { optionNumber } from './practice.ts';
import { RankBadge } from './rank.ts';

/** GU-01: a challenge link's token, the same shape as a paper share (22 base64url characters). */
export const challengeToken = shareToken;

const brand = {
  app_name: z.string().min(1),
  download_url: z.string().url().startsWith('https://').nullable(),
};

/**
 * GU-01 · get_challenge: what a friend sees before playing. The sender's first name only,
 * the score and time to beat, the unit and the medium. Strict, so an id, a question or an
 * answer arriving by mistake fails the page instead of showing.
 */
export const ChallengeInvite = z.union([
  z
    .object({
      status: z.literal('open'),
      ...brand,
      sender: z.string().min(1).max(60).nullable(),
      /** ST-63: the sender's rank this season. */
      sender_rank: RankBadge.nullable().default(null),
      score: z.number().int().min(0),
      total: z.number().int().min(1).max(50),
      seconds: z.number().int().min(0),
      unit: UnitNames.nullable(),
      medium: z.enum(LOCALES),
      expires_at: z.string().datetime({ offset: true }),
    })
    .strict()
    .refine((c) => c.score <= c.total, { message: 'score cannot exceed total' }),
  z.object({ status: z.enum(['expired', 'unknown']), ...brand }).strict(),
]);
export type ChallengeInvite = z.infer<typeof ChallengeInvite>;

/** "2:14" for a time to beat. */
export function clockTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(seconds % 60).padStart(2, '0')}`;
}

// GU-02 · play in the browser ------------------------------------------------------------------

/** GU-02: a friend's nickname: 1-20 characters, no links or markup, not a phone number. */
export const nickname = z
  .string()
  .transform((s) => s.replace(/\s+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(1)
      .max(20)
      .refine((s) => !/[<>/\\:@{}[\]]/.test(s), 'no links or markup')
      .refine((s) => !/^[0-9]{7,}$/.test(s.replace(/[^0-9]/g, '')), 'not a phone number'),
  );

/**
 * GU-02 · start_challenge_play: the questions (no answers), my saved choices and the server's
 * clock. Strict, so an answer arriving by mistake fails the page instead of showing.
 */
export const ChallengePlay = z
  .object({
    play_token: challengeToken,
    nickname: z.string().min(1).max(20),
    time_limit_seconds: z.number().int().min(1),
    seconds_left: z.number().int().min(0),
    finished: z.boolean(),
    medium: z.enum(LOCALES),
    items: z.array(SharedPaperItem).min(1).max(50),
    answers: z.array(
      z.object({ position: z.number().int().min(1), selected: optionNumber }).strict(),
    ),
  })
  .strict();
export type ChallengePlay = z.infer<typeof ChallengePlay>;

/** GU-02 · save_challenge_answer: saved, and the time left. Never whether it was right. */
export const SaveChallengeAnswerResponse = z
  .object({ saved: z.literal(true), seconds_left: z.number().int().min(0) })
  .strict();

/** GU-02 · finish_challenge_play: my score and time (who won is GU-03). */
export const ChallengePlayResult = z
  .object({
    nickname: z.string().min(1).max(20),
    score: z.number().int().min(0),
    total: z.number().int().min(1).max(50),
    seconds: z.number().int().min(0),
    /** GU-03 · the sender's first name, score and time, and who won (worked out by the server). */
    sender: z.string().min(1).nullable(),
    sender_score: z.number().int().min(0),
    sender_seconds: z.number().int().min(0),
    outcome: z.enum(['won', 'lost', 'draw']),
  })
  .strict();
export type ChallengePlayResult = z.infer<typeof ChallengePlayResult>;

/** ST-38 · who won, from the side of the student who sent the challenge. */
export const ChallengeOutcome = z.enum(['won', 'lost', 'draw']);
export type ChallengeOutcome = z.infer<typeof ChallengeOutcome>;

/** ST-38 · one friend's finished play of my challenge (nickname only, no tokens). */
export const ChallengeFriendResult = z
  .object({
    nickname: z.string().min(1).max(20),
    score: z.number().int().min(0),
    seconds: z.number().int().min(0),
    outcome: ChallengeOutcome,
    finished_at: z.string(),
    new: z.boolean(),
  })
  .strict();
export type ChallengeFriendResult = z.infer<typeof ChallengeFriendResult>;

/** ST-38 · get_my_challenges: my last challenges, each with the friends who finished it. */
export const MyChallenge = z
  .object({
    id: z.string().uuid(),
    created_at: z.string(),
    expires_at: z.string(),
    expired: z.boolean(),
    unit: UnitNames.nullable(),
    /** ST-39 · where a rematch starts (null when the unit was removed). */
    unit_id: z.string().uuid().nullable(),
    unit_position: z.number().int().min(1).nullable(),
    score: z.number().int().min(0),
    total: z.number().int().min(1).max(50),
    seconds: z.number().int().min(0),
    xp: z.number().int().min(0),
    results: z.array(ChallengeFriendResult).max(50),
  })
  .strict();
export type MyChallenge = z.infer<typeof MyChallenge>;

export const GetMyChallengesResponse = z
  .object({
    new_results: z.number().int().min(0),
    challenges: z.array(MyChallenge).max(20),
  })
  .strict();
export type GetMyChallengesResponse = z.infer<typeof GetMyChallengesResponse>;

import { z } from 'zod';
import { UnitNames } from './targets.ts';
import { LOCALES } from '../locale.ts';
import { shareToken } from './paper.ts';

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

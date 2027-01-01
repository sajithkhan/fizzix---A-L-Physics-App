import { z } from 'zod';

/**
 * ST-63 · ranks and monthly seasons (supabase/migrations/20270101000002_ranks.sql, ADR-0057).
 * Points are counted on the server only; the app and the web cards just show them.
 */
const colour = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

/** The rank on a card: name and colour only. */
export const RankBadge = z
  .object({ slug: z.string().min(1), name: z.string().min(1), colour })
  .strict();
export type RankBadge = z.infer<typeof RankBadge>;

export const RankTier = RankBadge.extend({ min_points: z.number().int().min(0) }).strict();
export type RankTier = z.infer<typeof RankTier>;

/** get_my_rank: my rank screen (Screen 16). */
export const MyRank = z
  .object({
    /** First day of the season's month (Asia/Colombo). */
    season: z.string().regex(/^\d{4}-\d{2}-01$/),
    season_ends_at: z.string(),
    days_left: z.number().int().min(0),
    points: z.number().int().min(0),
    tier: RankTier,
    next: RankTier.nullable(),
    /** Highest first. */
    tiers: z.array(RankTier).min(1),
    rules: z
      .object({
        correct: z.number().int().min(0),
        hard: z.number().int().min(0),
        fizzle: z.number().int().min(0),
        challenge_win: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type MyRank = z.infer<typeof MyRank>;

/** How far through my rank I am, 0 to 1 (1 at the top rank). */
export function rankProgress(rank: Pick<MyRank, 'points' | 'tier' | 'next'>): number {
  if (!rank.next) return 1;
  const span = rank.next.min_points - rank.tier.min_points;
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (rank.points - rank.tier.min_points) / span));
}

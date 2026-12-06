import { z } from 'zod';

/**
 * ST-43 · the student's plan, from `public.my_plan()`
 * (supabase/migrations/20261206000002_free_plan.sql). The server decides every limit; the app
 * only shows them. A limit of null means unlimited.
 */
const Limit = z.number().int().nonnegative().nullable();

export const MyPlan = z.object({
  premium: z.boolean(),
  mcq_limit: Limit,
  mcq_used: z.number().int().nonnegative(),
  model_paper_limit: Limit,
  /** Download and share model papers (Premium only). */
  model_paper_save: z.boolean(),
  photo_limit: Limit,
  free: z.object({
    mcq: z.number().int().nonnegative(),
    model_paper: z.number().int().nonnegative(),
    photo: z.number().int().nonnegative(),
  }),
  premium_photo: z.number().int().nonnegative(),
  price_monthly_lkr: z.number().int().positive(),
  resets_at: z.string(),
});
export type MyPlan = z.infer<typeof MyPlan>;

/** Why the Premium screen opened: which daily allowance ran out. */
export const PLAN_LIMITS = ['mcq', 'model_paper', 'photo'] as const;
export type PlanLimit = (typeof PLAN_LIMITS)[number];

export function toPlanLimit(value: unknown): PlanLimit | null {
  return PLAN_LIMITS.includes(value as PlanLimit) ? (value as PlanLimit) : null;
}

/** "1,999": grouped digits, no decimals (prices are whole rupees). */
export function formatRupees(amount: number): string {
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

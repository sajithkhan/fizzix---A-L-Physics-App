import { z } from 'zod';

/**
 * ST-43 · the student's plan, from `public.my_plan()`
 * (supabase/migrations/20261207000001_free_plan_monthly.sql). Free allowances are monthly
 * and renew on the 1st. The server decides every limit; the app only shows them. A limit of
 * null means unlimited.
 */
const Limit = z.number().int().nonnegative().nullable();
const Count = z.number().int().nonnegative();

/**
 * ST-46 · the subscription that gives Premium now (none for a free student). ST-52: or one on
 * hold (renewal still failing after the grace period: free plan until it is paid).
 */
export const PlanSubscription = z.object({
  status: z.enum(['active', 'grace', 'cancelled', 'on_hold']),
  source: z.enum(['play', 'payhere', 'agent', 'manual']),
  /** Paid until; Premium stays to this moment even after cancelling. */
  period_end: z.string(),
  /** Google Play renews it on period_end (false once cancelled, or not bought through Play). */
  renews: z.boolean(),
});
export type PlanSubscription = z.infer<typeof PlanSubscription>;

export const MyPlan = z.object({
  premium: z.boolean(),
  subscription: PlanSubscription.nullable().default(null),
  /** Free: MCQs a month in each unit. null = unlimited (Premium). */
  mcq_per_unit: Limit,
  /** Free: model papers a month. null = unlimited. */
  model_paper_limit: Limit,
  /** Download and share model papers (Premium only). */
  model_paper_save: z.boolean(),
  photo_limit: Limit,
  /** Free photos count per month; Premium per day. */
  photo_period: z.enum(['month', 'day']),
  free: z.object({ mcq_per_unit: Count, model_paper: Count, photo: Count }),
  premium_photo: Count,
  price_monthly_lkr: z.number().int().positive(),
  /** When free allowances renew: the 1st of next month, 00:00 Sri Lanka time. */
  resets_at: z.string(),
  /** Only when asked for one unit: questions used and left there this month. */
  unit: z.object({ unit_id: z.string().uuid(), mcq_used: Count, mcq_left: Limit }).nullable(),
});
export type MyPlan = z.infer<typeof MyPlan>;

/** Why the Premium screen opened: which free allowance ran out. */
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

/** ST-44 · what the app needs to start a purchase (public.play_purchase_context). */
export const PurchaseContext = z.object({
  product_id: z.string().min(1),
  base_plan_id: z.string().min(1),
  /** sha-256 of the student id; Google Play keeps it with the purchase (ADR-0029). */
  account_id: z.string().regex(/^[0-9a-f]{64}$/),
  premium: z.boolean(),
});
export type PurchaseContext = z.infer<typeof PurchaseContext>;

/** ST-44 · verify-purchase's answer, after the server has checked the purchase with Google. */
export const VerifyPurchaseResult = z.object({
  premium: z.boolean(),
  status: z.enum(['active', 'grace', 'on_hold', 'cancelled', 'expired']),
  period_end: z.string(),
});
export type VerifyPurchaseResult = z.infer<typeof VerifyPurchaseResult>;

import { z } from 'zod';

/**
 * AD-14 · the admin panel's view of students' subscriptions
 * (supabase/migrations/20261231000001_admin_subscriptions.sql, ADR-0051). Admins only, after
 * two-factor sign-in. Purchase references never leave the server; phone numbers show only
 * their last 3 digits.
 */
export const SUBSCRIPTION_SOURCES = ['play', 'payhere', 'agent', 'manual'] as const;
export const SUBSCRIPTION_STATUSES = [
  'active',
  'grace',
  'on_hold',
  'cancelled',
  'expired',
] as const;

/** Days an admin can grant at once (the server allows 1 to 366). */
export const GRANT_DAY_CHOICES = [7, 30, 90, 365] as const;
export const GRANT_DAYS_MAX = 366;
export const GRANT_REASON_MIN = 5;
export const GRANT_REASON_MAX = 200;

export const AdminStudentRow = z.object({
  id: z.string().uuid(),
  display_name: z.string().nullable(),
  username: z.string().nullable(),
  exam_year: z.number().int().nullable(),
  /** "+94 77 ••• •123", or null for an account without a phone. */
  phone: z.string().nullable(),
  premium: z.boolean(),
});
export type AdminStudentRow = z.infer<typeof AdminStudentRow>;
export const AdminFindStudentsResponse = z.array(AdminStudentRow);

export const AdminSubscription = z.object({
  id: z.string().uuid(),
  source: z.enum(SUBSCRIPTION_SOURCES),
  plan: z.enum(['monthly', 'yearly']),
  status: z.enum(SUBSCRIPTION_STATUSES),
  period_end: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  /** True only for an active grant made by an admin. Play, PayHere and agent records are read-only. */
  can_end: z.boolean(),
  /** The admin's reason, for a grant made by hand. */
  note: z.string().nullable(),
});
export type AdminSubscription = z.infer<typeof AdminSubscription>;

export const AdminStudentPayments = z.object({
  student: z.object({
    id: z.string().uuid(),
    display_name: z.string().nullable(),
    username: z.string().nullable(),
    exam_year: z.number().int().nullable(),
    phone: z.string().nullable(),
    joined_at: z.string(),
  }),
  premium: z.boolean(),
  subscriptions: z.array(AdminSubscription),
});
export type AdminStudentPayments = z.infer<typeof AdminStudentPayments>;

const Reason = z.string().trim().min(GRANT_REASON_MIN).max(GRANT_REASON_MAX);

export const AdminGrantPremiumRequest = z.object({
  p_user: z.string().uuid(),
  p_days: z.number().int().min(1).max(GRANT_DAYS_MAX),
  p_reason: Reason,
});
export type AdminGrantPremiumRequest = z.infer<typeof AdminGrantPremiumRequest>;
export const AdminGrantPremiumResponse = z.object({
  subscription_id: z.string().uuid(),
  period_end: z.string(),
});

export const AdminEndGrantRequest = z.object({
  p_subscription: z.string().uuid(),
  p_reason: Reason,
});
export type AdminEndGrantRequest = z.infer<typeof AdminEndGrantRequest>;

/** Search text: 3 to 40 characters (the start of a username, or a whole phone number). */
export const AdminStudentQuery = z.string().trim().min(3).max(40);

export const ADMIN_PAYMENT_ERROR_CODES = [
  'not_authenticated',
  'signed_in_elsewhere',
  'forbidden',
  'mfa_required',
  'rate_limited',
  'invalid_query',
  'unknown_student',
  'invalid_days',
  'invalid_reason',
  'not_a_grant',
  'grant_already_ended',
] as const;
export type AdminPaymentErrorCode = (typeof ADMIN_PAYMENT_ERROR_CODES)[number];

/** The code inside a database error message, or 'unknown'. */
export function adminPaymentErrorCode(
  message: string | null | undefined,
): AdminPaymentErrorCode | 'unknown' {
  const text = (message ?? '').trim();
  return (ADMIN_PAYMENT_ERROR_CODES as readonly string[]).includes(text)
    ? (text as AdminPaymentErrorCode)
    : 'unknown';
}

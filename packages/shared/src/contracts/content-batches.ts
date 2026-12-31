import { z } from 'zod';

/**
 * AD-15 · batches of content changes and rolling one back
 * (supabase/migrations/20261231000002_content_batches.sql, ADR-0052). Admins only, after
 * two-step sign-in.
 */
export const CONTENT_BATCH_PAGE_SIZE = 50;

export const ContentBatch = z.object({
  id: z.string().uuid(),
  /** review (staff action), explanations (release step), release, rollback, or a later kind. */
  kind: z.string(),
  /** The release run that made it, when a release step named it. */
  run: z.string().nullable(),
  /** The staff member's email, or null for the release. */
  by: z.string().nullable(),
  created_at: z.string(),
  changes: z.number().int().positive(),
  questions: z.number().int().nonnegative(),
  explanations: z.number().int().nonnegative(),
  years: z.array(z.number().int()),
  mediums: z.array(z.string()),
  rolled_back_at: z.string().nullable(),
  /** For a roll back: the batch it undid. */
  rollback_of: z.string().uuid().nullable(),
});
export type ContentBatch = z.infer<typeof ContentBatch>;
export const ContentBatchList = z.array(ContentBatch);

export const RollbackRequest = z.object({
  p_batch: z.string().uuid(),
  p_expected: z.number().int().positive(),
  p_reason: z.string().trim().min(5).max(200),
});
export type RollbackRequest = z.infer<typeof RollbackRequest>;

export const RollbackResult = z.object({
  restored: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
});
export type RollbackResult = z.infer<typeof RollbackResult>;

export const ROLLBACK_ERROR_CODES = [
  'not_authenticated',
  'signed_in_elsewhere',
  'forbidden',
  'mfa_required',
  'rate_limited',
  'invalid_page',
  'invalid_reason',
  'unknown_batch',
  'already_rolled_back',
  'batch_changed',
] as const;
export type RollbackErrorCode = (typeof ROLLBACK_ERROR_CODES)[number];

export function rollbackErrorCode(
  message: string | null | undefined,
): RollbackErrorCode | 'unknown' {
  const text = (message ?? '').trim();
  return (ROLLBACK_ERROR_CODES as readonly string[]).includes(text)
    ? (text as RollbackErrorCode)
    : 'unknown';
}

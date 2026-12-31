import {
  CONTENT_BATCH_PAGE_SIZE,
  ContentBatchList,
  RollbackRequest,
  RollbackResult,
  rollbackErrorCode,
  type ContentBatch,
  type RollbackErrorCode,
} from '@fizzix/shared';
import { en } from '@/i18n/en';
import { supabase } from './supabase';

/**
 * AD-15 · the admin panel's view of content changes, and rolling a batch back. The server
 * checks the admin role, two-step sign-in and the count again.
 */
export type ChangesError = RollbackErrorCode | 'unknown' | 'offline';
type Result<T> = { ok: true; data: T } | { ok: false; error: ChangesError };

function failed(error: { message?: string | null } | null | undefined): {
  ok: false;
  error: ChangesError;
} {
  const message = error?.message ?? '';
  if (/Failed to fetch|NetworkError|Load failed/i.test(message))
    return { ok: false, error: 'offline' };
  return { ok: false, error: rollbackErrorCode(message) };
}

export async function loadBatches(page: number): Promise<Result<ContentBatch[]>> {
  const { data, error } = await supabase().rpc('admin_content_batches', {
    p_limit: CONTENT_BATCH_PAGE_SIZE,
    p_offset: page * CONTENT_BATCH_PAGE_SIZE,
  });
  if (error) return failed(error);
  const parsed = ContentBatchList.safeParse(data);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'unknown' };
}

export async function rollBack(
  batch: ContentBatch,
  reason: string,
): Promise<Result<{ restored: number; skipped: number }>> {
  const request = RollbackRequest.safeParse({
    p_batch: batch.id,
    p_expected: batch.changes,
    p_reason: reason,
  });
  if (!request.success) return { ok: false, error: 'invalid_reason' };
  const { data, error } = await supabase().rpc('admin_rollback_batch', request.data);
  if (error) return failed(error);
  const parsed = RollbackResult.safeParse(data);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'unknown' };
}

/** "Hand-written explanations · release run 9001", "Review by a@b.c", … */
export function batchTitle(b: ContentBatch): string {
  const kinds = en.changes.kinds as Record<string, string>;
  const kind = kinds[b.kind] ?? b.kind;
  if (b.run) return `${kind} · ${en.changes.run(b.run)}`;
  return b.by ? `${kind} · ${b.by}` : kind;
}

/** "3 questions, 2 explanations · 2021 · Tamil, Sinhala" */
export function batchSummary(b: ContentBatch): string {
  const mediums = en.mediums as Record<string, string>;
  const parts = [en.changes.counts(b.questions, b.explanations)];
  if (b.years.length > 0) parts.push([...b.years].sort((x, y) => y - x).join(', '));
  if (b.mediums.length > 0) parts.push(b.mediums.map((m) => mediums[m] ?? m).join(', '));
  return parts.join(' · ');
}

/** Date and time in Sri Lanka, e.g. "31 Dec 2026, 12:30". */
export function colomboDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Colombo',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

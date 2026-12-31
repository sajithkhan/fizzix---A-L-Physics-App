import {
  AdminEndGrantRequest,
  AdminFindStudentsResponse,
  AdminGrantPremiumRequest,
  AdminGrantPremiumResponse,
  AdminStudentPayments,
  AdminStudentQuery,
  adminPaymentErrorCode,
  type AdminPaymentErrorCode,
  type AdminStudentRow,
} from '@fizzix/shared';
import { supabase } from './supabase';

/**
 * AD-14 · the admin panel's calls for students and payments. The server checks the admin role,
 * two-step sign-in and every value again; these checks only give instant feedback.
 */
export type PaymentError = AdminPaymentErrorCode | 'unknown' | 'offline';

type Result<T> = { ok: true; data: T } | { ok: false; error: PaymentError };

function failed(error: { message?: string | null } | null | undefined): {
  ok: false;
  error: PaymentError;
} {
  const message = error?.message ?? '';
  if (/Failed to fetch|NetworkError|Load failed/i.test(message))
    return { ok: false, error: 'offline' };
  return { ok: false, error: adminPaymentErrorCode(message) };
}

export async function findStudents(query: string): Promise<Result<AdminStudentRow[]>> {
  const q = AdminStudentQuery.safeParse(query);
  if (!q.success) return { ok: false, error: 'invalid_query' };
  try {
    const { data, error } = await supabase().rpc('admin_find_students', { p_query: q.data });
    if (error) return failed(error);
    const rows = AdminFindStudentsResponse.safeParse(data);
    return rows.success ? { ok: true, data: rows.data } : { ok: false, error: 'unknown' };
  } catch (e) {
    return failed(e as Error);
  }
}

export async function loadPayments(userId: string): Promise<Result<AdminStudentPayments>> {
  try {
    const { data, error } = await supabase().rpc('admin_student_payments', { p_user: userId });
    if (error) return failed(error);
    const parsed = AdminStudentPayments.safeParse(data);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'unknown' };
  } catch (e) {
    return failed(e as Error);
  }
}

export async function grantPremium(
  userId: string,
  days: number,
  reason: string,
): Promise<Result<{ period_end: string }>> {
  const request = AdminGrantPremiumRequest.safeParse({
    p_user: userId,
    p_days: days,
    p_reason: reason,
  });
  if (!request.success) {
    const field = String(request.error.issues[0]?.path[0] ?? '');
    return { ok: false, error: field === 'p_days' ? 'invalid_days' : 'invalid_reason' };
  }
  try {
    const { data, error } = await supabase().rpc('admin_grant_premium', request.data);
    if (error) return failed(error);
    const parsed = AdminGrantPremiumResponse.safeParse(data);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'unknown' };
  } catch (e) {
    return failed(e as Error);
  }
}

export async function endGrant(subscriptionId: string, reason: string): Promise<Result<null>> {
  const request = AdminEndGrantRequest.safeParse({
    p_subscription: subscriptionId,
    p_reason: reason,
  });
  if (!request.success) return { ok: false, error: 'invalid_reason' };
  try {
    const { error } = await supabase().rpc('admin_end_premium_grant', request.data);
    return error ? failed(error) : { ok: true, data: null };
  } catch (e) {
    return failed(e as Error);
  }
}

/** A date as Sri Lanka sees it, e.g. "30 Jan 2027". */
export function colomboDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Colombo',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** The name an admin recognises a student by. */
export function studentLabel(s: { display_name: string | null; username: string | null }): string {
  if (s.display_name && s.username) return `${s.display_name} (@${s.username})`;
  return s.display_name ?? (s.username ? `@${s.username}` : '—');
}

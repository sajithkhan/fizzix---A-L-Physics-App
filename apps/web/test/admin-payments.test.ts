import { beforeEach, describe, expect, it, vi } from 'vitest';

// AD-14 · the admin panel's student and payment calls: instant checks, error codes, dates.

const rpc = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: () => ({ rpc }) }));

const { colomboDate, endGrant, findStudents, grantPremium, loadPayments, studentLabel } =
  await import('@/lib/admin-payments');
const { en } = await import('@/i18n/en');

const STUDENT = '11111111-1111-4111-8111-111111111111';
const SUB = '22222222-2222-4222-8222-222222222222';

beforeEach(() => rpc.mockReset());

describe('AD-14 students and payments', () => {
  it('does not call the server for a search that is too short', async () => {
    expect(await findStudents(' ka ')).toEqual({ ok: false, error: 'invalid_query' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('searches with the trimmed text and reads the rows', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: STUDENT,
          display_name: 'Kavi',
          username: 'kavi_s',
          exam_year: 2027,
          phone: null,
          premium: true,
        },
      ],
      error: null,
    });
    const result = await findStudents('  kavi ');
    expect(rpc).toHaveBeenCalledWith('admin_find_students', { p_query: 'kavi' });
    expect(result.ok && result.data[0]?.premium).toBe(true);
  });

  it('turns a server refusal into a known error with English text', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'mfa_required' } });
    const result = await loadPayments(STUDENT);
    expect(result).toEqual({ ok: false, error: 'mfa_required' });
    expect(en.paymentErrors.mfa_required).toBe('Finish two-step sign-in first.');
  });

  it('reports no connection as offline', async () => {
    // supabase-js reports a failed request as an error result, not a throw.
    rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    expect(await loadPayments(STUDENT)).toEqual({ ok: false, error: 'offline' });
  });

  it('checks the days and reason of a grant before asking the server', async () => {
    expect(await grantPremium(STUDENT, 0, 'Paid by bank transfer')).toEqual({
      ok: false,
      error: 'invalid_days',
    });
    expect(await grantPremium(STUDENT, 30, 'ok')).toEqual({ ok: false, error: 'invalid_reason' });
    expect(await endGrant(SUB, '   ')).toEqual({ ok: false, error: 'invalid_reason' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('sends a valid grant and returns the new end date', async () => {
    rpc.mockResolvedValue({
      data: { subscription_id: SUB, period_end: '2027-01-30T05:00:00+00:00' },
      error: null,
    });
    const result = await grantPremium(STUDENT, 30, ' Paid by bank transfer ');
    expect(rpc).toHaveBeenCalledWith('admin_grant_premium', {
      p_user: STUDENT,
      p_days: 30,
      p_reason: 'Paid by bank transfer',
    });
    expect(result.ok && colomboDate(result.data.period_end)).toBe('30 Jan 2027');
  });

  it('shows dates in Sri Lanka time', () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in Colombo.
    expect(colomboDate('2026-12-31T20:00:00Z')).toBe('1 Jan 2027');
  });

  it('names a student by name and username', () => {
    expect(studentLabel({ display_name: 'Kavi', username: 'kavi_s' })).toBe('Kavi (@kavi_s)');
    expect(studentLabel({ display_name: null, username: null })).toBe('—');
  });
});

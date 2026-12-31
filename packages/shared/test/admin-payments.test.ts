import {
  AdminEndGrantRequest,
  AdminFindStudentsResponse,
  AdminGrantPremiumRequest,
  AdminStudentPayments,
  AdminStudentQuery,
  adminPaymentErrorCode,
} from '../src/index.ts';

const STUDENT = '11111111-1111-4111-8111-111111111111';
const SUB = '22222222-2222-4222-8222-222222222222';

describe('AD-14 admin payments contract', () => {
  it('reads search results with a masked phone', () => {
    const rows = AdminFindStudentsResponse.parse([
      {
        id: STUDENT,
        display_name: 'Kavi',
        username: 'kavi_s',
        exam_year: 2027,
        phone: '+94 77 ••• •567',
        premium: false,
      },
    ]);
    expect(rows[0]?.phone).toBe('+94 77 ••• •567');
  });

  it('reads a payment history with a Play record and a grant made by hand', () => {
    const base = {
      plan: 'monthly',
      period_end: '2027-01-30T05:00:00+00:00',
      created_at: '2026-12-31T05:00:00+00:00',
      updated_at: '2026-12-31T05:00:00+00:00',
    };
    const history = AdminStudentPayments.parse({
      student: {
        id: STUDENT,
        display_name: 'Kavi',
        username: 'kavi_s',
        exam_year: 2027,
        phone: null,
        joined_at: '2026-12-01T05:00:00+00:00',
      },
      premium: true,
      subscriptions: [
        {
          ...base,
          id: SUB,
          source: 'manual',
          status: 'active',
          can_end: true,
          note: 'Refund case',
        },
        { ...base, id: STUDENT, source: 'play', status: 'on_hold', can_end: false, note: null },
      ],
    });
    expect(history.subscriptions.map((s) => s.can_end)).toEqual([true, false]);
  });

  it('checks a grant the same way the server does', () => {
    const ok = { p_user: STUDENT, p_days: 30, p_reason: '  Paid by bank transfer ' };
    expect(AdminGrantPremiumRequest.parse(ok).p_reason).toBe('Paid by bank transfer');
    expect(AdminGrantPremiumRequest.safeParse({ ...ok, p_days: 0 }).success).toBe(false);
    expect(AdminGrantPremiumRequest.safeParse({ ...ok, p_days: 367 }).success).toBe(false);
    expect(AdminGrantPremiumRequest.safeParse({ ...ok, p_reason: ' ok ' }).success).toBe(false);
    expect(
      AdminEndGrantRequest.safeParse({ p_subscription: SUB, p_reason: 'x'.repeat(201) }).success,
    ).toBe(false);
  });

  it('needs 3 to 40 characters to search', () => {
    expect(AdminStudentQuery.safeParse('ka').success).toBe(false);
    expect(AdminStudentQuery.safeParse(' kav ').success).toBe(true);
  });

  it('turns server errors into known codes', () => {
    expect(adminPaymentErrorCode('not_a_grant')).toBe('not_a_grant');
    expect(adminPaymentErrorCode('duplicate key value')).toBe('unknown');
  });
});

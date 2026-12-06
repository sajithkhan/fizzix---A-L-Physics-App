import { MyPlan, formatRupees, toPlanLimit } from '../src/index.ts';

const free = {
  premium: false,
  mcq_limit: 10,
  mcq_used: 3,
  model_paper_limit: 1,
  model_paper_save: false,
  photo_limit: 1,
  free: { mcq: 10, model_paper: 1, photo: 1 },
  premium_photo: 5,
  price_monthly_lkr: 1999,
  resets_at: '2026-12-06T18:30:00+00:00',
};

describe('ST-43 plan contract', () => {
  it('reads a free plan', () => {
    expect(MyPlan.parse(free).mcq_limit).toBe(10);
  });

  it('reads Premium: null limits mean unlimited', () => {
    const premium = { ...free, premium: true, mcq_limit: null, model_paper_limit: null };
    expect(MyPlan.parse({ ...premium, model_paper_save: true, photo_limit: 5 }).mcq_limit).toBe(
      null,
    );
  });

  it('refuses a broken price', () => {
    expect(MyPlan.safeParse({ ...free, price_monthly_lkr: 0 }).success).toBe(false);
  });

  it('formats rupees with commas', () => {
    expect([999, 1999, 19990, 1250000].map(formatRupees)).toEqual([
      '999',
      '1,999',
      '19,990',
      '1,250,000',
    ]);
  });

  it('knows which allowance ran out, ignoring anything else', () => {
    expect(['mcq', 'model_paper', 'photo', 'voice', undefined].map(toPlanLimit)).toEqual([
      'mcq',
      'model_paper',
      'photo',
      null,
      null,
    ]);
  });
});

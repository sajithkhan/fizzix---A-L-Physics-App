import { MyPlan, formatRupees, toPlanLimit } from '../src/index.ts';

const free = {
  premium: false,
  mcq_per_unit: 5,
  model_paper_limit: 1,
  model_paper_save: false,
  photo_limit: 1,
  photo_period: 'month',
  free: { mcq_per_unit: 5, model_paper: 1, photo: 1 },
  premium_photo: 5,
  price_monthly_lkr: 1999,
  resets_at: '2026-12-31T18:30:00+00:00',
  unit: null,
};

describe('ST-43 plan contract (monthly free plan)', () => {
  it('reads a free plan', () => {
    const plan = MyPlan.parse(free);
    expect([plan.mcq_per_unit, plan.model_paper_limit, plan.photo_limit]).toEqual([5, 1, 1]);
  });

  it('reads one unit: used and left this month', () => {
    const unit = { unit_id: '5b0e6a32-6b64-4f43-8b6a-3c1a8d4a7e11', mcq_used: 5, mcq_left: 0 };
    expect(MyPlan.parse({ ...free, unit }).unit?.mcq_left).toBe(0);
  });

  it('reads Premium: null limits mean unlimited, photos per day', () => {
    const premium = MyPlan.parse({
      ...free,
      premium: true,
      mcq_per_unit: null,
      model_paper_limit: null,
      model_paper_save: true,
      photo_limit: 5,
      photo_period: 'day',
    });
    expect([premium.mcq_per_unit, premium.photo_period]).toEqual([null, 'day']);
  });

  it('ST-46: reads the subscription that gives Premium', () => {
    const subscription = {
      status: 'cancelled',
      source: 'play',
      period_end: '2027-01-08T10:00:00+00:00',
      renews: false,
    };
    expect(MyPlan.parse({ ...free, premium: true, subscription }).subscription).toEqual(
      subscription,
    );
    expect(MyPlan.parse(free).subscription).toBeNull();
    expect(
      MyPlan.safeParse({ ...free, subscription: { ...subscription, status: 'expired' } }).success,
    ).toBe(false);
  });

  it('refuses a broken price or period', () => {
    expect(MyPlan.safeParse({ ...free, price_monthly_lkr: 0 }).success).toBe(false);
    expect(MyPlan.safeParse({ ...free, photo_period: 'week' }).success).toBe(false);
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

-- ST-43 · Free plan: 10 MCQs answered, 1 model paper (view only), 1 Photo AI question a day.
-- Premium: unlimited MCQs and model papers (download and share), 5 photos, LKR 1,999 a month.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003');
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('33333333-3333-3333-3333-333333333333', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-3');

-- The plan's values live in app_config, public so the app can show them.
select is(
  (select jsonb_object_agg(key, value) from public.app_config
   where key in ('free_daily_mcq', 'free_daily_model_paper', 'free_daily_photo',
                 'premium_daily_photo', 'premium_monthly_lkr') and is_public),
  '{"free_daily_mcq": 10, "free_daily_model_paper": 1, "free_daily_photo": 1,
    "premium_daily_photo": 5, "premium_monthly_lkr": 1999}'::jsonb,
  'free 10 MCQs, 1 model paper, 1 photo; Premium 5 photos at LKR 1,999 – all public config'
);

-- private.plan_allowance: one place every feature asks. null = unlimited.
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'mcq'), 10, 'free: 10 MCQs');
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'model_paper'), 1, 'free: 1 model paper');
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'photo'), 1, 'free: 1 photo');
select is(private.plan_allowance('33333333-3333-3333-3333-333333333333', 'mcq'), null, 'Premium: unlimited MCQs');
select is(private.plan_allowance('33333333-3333-3333-3333-333333333333', 'model_paper'), null, 'Premium: unlimited model papers');
select is(private.plan_allowance('33333333-3333-3333-3333-333333333333', 'photo'), 5, 'Premium: 5 photos');
select throws_ok(
  $$ select private.plan_allowance('11111111-1111-1111-1111-111111111111', 'voice') $$,
  '22023', 'invalid_input', 'an unknown feature is refused, never treated as unlimited'
);

-- A changed value applies at once, without a release.
update public.app_config set value = '3' where key = 'free_daily_mcq';
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'mcq'), 3, 'config change applies at once');
update public.app_config set value = '10' where key = 'free_daily_mcq';

-- my_plan(): what the Premium screen shows.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  public.my_plan() - 'resets_at',
  '{"premium": false, "mcq_limit": 10, "mcq_used": 0, "model_paper_limit": 1,
    "model_paper_save": false, "photo_limit": 1,
    "free": {"mcq": 10, "model_paper": 1, "photo": 1},
    "premium_photo": 5, "price_monthly_lkr": 1999}'::jsonb,
  'free student: limits, nothing used, view-only model papers, price'
);
select is(
  (public.my_plan() ->> 'resets_at')::timestamptz,
  private.colombo_day_start() + interval '1 day',
  'resets at the next midnight, Sri Lanka time'
);
select ok(
  ((public.my_plan() ->> 'resets_at')::timestamptz at time zone 'Asia/Colombo')::time = '00:00',
  'reset time is 00:00 in Colombo'
);

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select is(
  public.my_plan() - 'resets_at' - 'free' - 'premium_photo' - 'price_monthly_lkr' - 'mcq_used',
  '{"premium": true, "mcq_limit": null, "model_paper_limit": null,
    "model_paper_save": true, "photo_limit": 5}'::jsonb,
  'Premium: unlimited MCQs and model papers, download and share, 5 photos'
);

-- No sign-in, no plan.
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.my_plan() $$, '28000', 'not_authenticated', 'needs a signed-in student');

reset role;
select ok(
  not has_function_privilege('anon', 'public.my_plan()', 'execute'),
  'anon cannot call my_plan'
);
select ok(
  has_function_privilege('authenticated', 'public.my_plan()', 'execute'),
  'students can call my_plan'
);
select ok(
  not has_function_privilege('authenticated', 'private.plan_allowance(uuid, text)', 'execute'),
  'students cannot call plan_allowance directly'
);
-- A student cannot change the plan (RLS: only admins manage app_config).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
update public.app_config set value = '1000' where key = 'free_daily_mcq';
reset role;
select is(private.config_int('free_daily_mcq', 0), 10, 'a student cannot raise their own limit');

select * from finish();
rollback;

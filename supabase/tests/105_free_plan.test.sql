-- ST-43 · Free plan (monthly since 2026-12-07, ADR-0028).
-- Free, per calendar month (resets on the 1st, 00:00 Sri Lanka time): 5 MCQs answered in
-- each unit, 1 model paper (view only), 1 Photo AI question. Premium: unlimited MCQs and
-- model papers (download and share), 5 photos a day, LKR 1,999 a month.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003');
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('33333333-3333-3333-3333-333333333333', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-3');

-- Two units, 8 live questions each.
insert into public.units (id, subject_id, position, names)
select ('a0000000-0000-0000-0000-00000000000' || u)::uuid, s.id, 90 + u, '{"en":"Test unit"}'
from public.subjects s, generate_series(1, 2) u where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, s.id,
       ('a0000000-0000-0000-0000-00000000000' || u)::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 2) u, generate_series(1, 8) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid,
       ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, 1, 'Question number ' || u || g,
       '["1","2","3","4","5"]'
from generate_series(1, 2) u, generate_series(1, 8) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid, 1, '{}'
from generate_series(1, 2) u, generate_series(1, 8) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v
where v.question_id = q.id and q.unit_id in ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002');

-- The plan's values live in app_config, public so the app can show them.
select is(
  (select jsonb_object_agg(key, value) from public.app_config
   where key in ('free_monthly_mcq_per_unit', 'free_monthly_model_paper', 'free_monthly_photo',
                 'premium_daily_photo', 'premium_monthly_lkr') and is_public),
  '{"free_monthly_mcq_per_unit": 5, "free_monthly_model_paper": 1, "free_monthly_photo": 1,
    "premium_daily_photo": 5, "premium_monthly_lkr": 1999}'::jsonb,
  'free: 5 MCQs per unit, 1 model paper, 1 photo a month; Premium 5 photos a day, LKR 1,999'
);
select is(
  (select count(*)::int from public.app_config where key like 'free_daily_%'),
  0, 'the old daily allowances are gone'
);

-- private.plan_allowance: one place every feature asks. null = unlimited.
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'mcq'), 5, 'free: 5 MCQs per unit');
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'model_paper'), 1, 'free: 1 model paper');
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'photo'), 1, 'free: 1 photo');
select is(private.plan_allowance('33333333-3333-3333-3333-333333333333', 'mcq'), null, 'Premium: unlimited MCQs');
select is(private.plan_allowance('33333333-3333-3333-3333-333333333333', 'model_paper'), null, 'Premium: unlimited model papers');
select is(private.plan_allowance('33333333-3333-3333-3333-333333333333', 'photo'), 5, 'Premium: 5 photos');
select throws_ok(
  $$ select private.plan_allowance('11111111-1111-1111-1111-111111111111', 'voice') $$,
  '22023', 'invalid_input', 'an unknown feature is refused, never treated as unlimited'
);

-- Periods: free counts from the 1st of the month; Premium photos from today.
select is(
  private.plan_period_start('11111111-1111-1111-1111-111111111111', 'model_paper'),
  private.colombo_month_start(), 'free periods start on the 1st'
);
select ok(
  (private.colombo_month_start() at time zone 'Asia/Colombo') =
    date_trunc('month', now() at time zone 'Asia/Colombo'),
  'the 1st is 00:00 Sri Lanka time'
);
select is(
  private.plan_period_start('33333333-3333-3333-3333-333333333333', 'photo'),
  private.colombo_day_start(), 'Premium photos count per day'
);
select is(
  private.plan_period_start('33333333-3333-3333-3333-333333333333', 'mcq'),
  null, 'Premium MCQs: nothing to count'
);

-- A changed value applies at once, without a release.
update public.app_config set value = '3' where key = 'free_monthly_mcq_per_unit';
select is(private.plan_allowance('11111111-1111-1111-1111-111111111111', 'mcq'), 3, 'config change applies at once');
update public.app_config set value = '5' where key = 'free_monthly_mcq_per_unit';

-- Last month's answers do not count this month.
insert into public.practice_sets (id, user_id, kind, unit_id)
values ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice',
        'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (id, set_id, position, question_id, version_id)
select ('e0000000-0000-0000-0000-00000000000' || g)::uuid, 'd0000000-0000-0000-0000-000000000001', g,
       ('b0000000-0000-0000-0000-00000000001' || g)::uuid, ('c0000000-0000-0000-0000-00000000001' || g)::uuid
from generate_series(1, 5) g;
insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms, answered_at)
select '11111111-1111-1111-1111-111111111111', ('e0000000-0000-0000-0000-00000000000' || g)::uuid,
       ('b0000000-0000-0000-0000-00000000001' || g)::uuid, ('c0000000-0000-0000-0000-00000000001' || g)::uuid,
       'a0000000-0000-0000-0000-000000000001', 1, true, 1000, private.colombo_month_start() - interval '1 minute'
from generate_series(1, 5) g;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

select is(
  jsonb_array_length(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items'),
  5, 'five answers last month: still 5 free this month (a set holds 5)'
);

-- Answer 5 in unit 1 this month: unit 1 is used up …
select public.submit_answer((i ->> 'item_id')::uuid, 2::smallint)
from jsonb_array_elements(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items') i;
select throws_ok(
  $$ select public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) $$,
  'P0402', 'free_limit_reached', 'after 5 answers in a unit, no more sets there this month'
);
select throws_ok(
  $$ select public.submit_answer((select i.id from public.practice_set_items i
       join public.practice_sets s on s.id = i.set_id
       where s.user_id = '11111111-1111-1111-1111-111111111111'
         and s.unit_id = 'a0000000-0000-0000-0000-000000000001'
         and not exists (select 1 from public.attempts a where a.set_item_id = i.id) limit 1), 1::smallint) $$,
  'P0402', 'free_limit_reached', 'a question served earlier in that unit cannot be answered'
);
select throws_ok(
  $$ select public.get_similar_question((select a.set_item_id from public.attempts a
       where a.user_id = '11111111-1111-1111-1111-111111111111'
         and a.set_item_id::text not like 'e0000000-%' limit 1)) $$,
  'P0402', 'free_limit_reached', 'nor a similar question in that unit'
);

-- … but every other unit has its own 5.
select is(
  jsonb_array_length(public.get_practice_set('a0000000-0000-0000-0000-000000000002', 10) -> 'items'),
  5, 'another unit still has its 5'
);

-- my_plan(): what the Premium screen shows.
select is(
  public.my_plan() - 'resets_at',
  '{"premium": false, "mcq_per_unit": 5, "model_paper_limit": 1, "model_paper_save": false,
    "photo_limit": 1, "photo_period": "month",
    "free": {"mcq_per_unit": 5, "model_paper": 1, "photo": 1},
    "premium_photo": 5, "price_monthly_lkr": 1999, "unit": null, "subscription": null}'::jsonb,
  'free student: limits, view-only model papers, price'
);
select is(
  public.my_plan('a0000000-0000-0000-0000-000000000001') -> 'unit',
  '{"unit_id": "a0000000-0000-0000-0000-000000000001", "mcq_used": 5, "mcq_left": 0}'::jsonb,
  'with a unit: 5 used this month, none left'
);
select is(
  public.my_plan('a0000000-0000-0000-0000-000000000002') -> 'unit' -> 'mcq_left',
  '5'::jsonb, 'the other unit: 5 left'
);
select is(
  (public.my_plan() ->> 'resets_at')::timestamptz,
  (date_trunc('month', now() at time zone 'Asia/Colombo') + interval '1 month') at time zone 'Asia/Colombo',
  'free allowances renew on the 1st of next month'
);
select is(
  to_char((public.my_plan() ->> 'resets_at')::timestamptz at time zone 'Asia/Colombo', 'DD HH24:MI'),
  '01 00:00', 'at 00:00 Sri Lanka time'
);
select throws_ok(
  $$ select public.my_plan(gen_random_uuid()) $$,
  '22023', 'unknown_unit', 'an unknown unit is refused'
);

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select is(
  public.my_plan() - 'resets_at' - 'free' - 'premium_photo' - 'price_monthly_lkr' - 'unit' - 'subscription',
  '{"premium": true, "mcq_per_unit": null, "model_paper_limit": null,
    "model_paper_save": true, "photo_limit": 5, "photo_period": "day"}'::jsonb,
  'Premium: unlimited MCQs and model papers, download and share, 5 photos a day'
);

-- No sign-in, no plan.
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.my_plan() $$, '28000', 'not_authenticated', 'needs a signed-in student');

-- A student cannot change the plan (RLS: only admins manage app_config).
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
update public.app_config set value = '1000' where key = 'free_monthly_mcq_per_unit';

reset role;
select is(private.config_int('free_monthly_mcq_per_unit', 0), 5, 'a student cannot raise their own limit');
select ok(
  not has_function_privilege('anon', 'public.my_plan(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.my_plan(uuid)', 'execute'),
  'students (not anon) can call my_plan'
);
select ok(
  not has_function_privilege('authenticated', 'private.plan_allowance(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.answered_this_month(uuid, uuid)', 'execute'),
  'the counters are internal'
);

select * from finish();
rollback;

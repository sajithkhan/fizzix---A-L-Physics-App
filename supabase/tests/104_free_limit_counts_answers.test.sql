-- Fix 2026-12-06 (staging feedback), monthly since 2026-12-07: the free limit counts questions
-- answered, not questions served. Opening a set and leaving it must not use it up.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003');
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('33333333-3333-3333-3333-333333333333', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-3');

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"en":"Test unit"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001', 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 12) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid,
       ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 1, 'Question number ' || g, '["1","2","3","4","5"]'
from generate_series(1, 12) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 1, '{}' from generate_series(1, 12) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id and q.unit_id = 'a0000000-0000-0000-0000-000000000001';
update public.app_config set value = '4' where key = 'free_monthly_mcq_per_unit';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- Open three sets and answer nothing: the day is not used up.
select public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10);
select public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10);
select is(
  jsonb_array_length(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items'),
  4, 'opening sets without answering costs nothing; a set holds what remains (4)'
);

-- Answer one: three remain, and the next set holds three.
select public.submit_answer((select i.id from public.practice_set_items i
  join public.practice_sets s on s.id = i.set_id
  where s.user_id = '11111111-1111-1111-1111-111111111111' order by i.served_at, i.position limit 1), 1::smallint);
select is(
  jsonb_array_length(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items'),
  3, 'after one answer, a set holds the three that remain'
);

-- Answer three more (any served items): the limit is reached.
select public.submit_answer(x.id, 2::smallint) from (
  select i.id from public.practice_set_items i join public.practice_sets s on s.id = i.set_id
  where s.user_id = '11111111-1111-1111-1111-111111111111'
    and not exists (select 1 from public.attempts a where a.set_item_id = i.id)
  order by i.served_at, i.position limit 3) x;
select is(
  (select count(*)::int from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'),
  4, 'four answered'
);
select throws_ok(
  $$ select public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) $$,
  'P0402', 'free_limit_reached', 'with the answers used, no new set this month'
);
select throws_ok(
  $$ select public.submit_answer((select i.id from public.practice_set_items i
       join public.practice_sets s on s.id = i.set_id
       where s.user_id = '11111111-1111-1111-1111-111111111111'
         and not exists (select 1 from public.attempts a where a.set_item_id = i.id) limit 1), 1::smallint) $$,
  'P0402', 'free_limit_reached', 'a question served earlier cannot be answered past the limit'
);
select is(
  (select count(*)::int from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'),
  4, 'and no attempt (or answer) is given out'
);
select throws_ok(
  $$ select public.get_similar_question((select a.set_item_id from public.attempts a
       where a.user_id = '11111111-1111-1111-1111-111111111111' limit 1)) $$,
  'P0402', 'free_limit_reached', 'similar questions follow the same rule'
);

-- Premium: no limit.
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select public.submit_answer((i ->> 'item_id')::uuid, 1::smallint)
from jsonb_array_elements(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items') i;
select is(
  (select count(*)::int from public.attempts where user_id = '33333333-3333-3333-3333-333333333333'),
  10, 'Premium answers past the free limit'
);
reset role;
select ok(
  not has_function_privilege('authenticated', 'private.answered_this_month(uuid, uuid)', 'execute'),
  'the counter is internal'
);

select * from finish();
rollback;

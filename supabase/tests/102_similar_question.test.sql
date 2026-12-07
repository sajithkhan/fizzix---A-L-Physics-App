-- ST-20 · Practise a similar question
-- AC1 "Try a similar question" opens a question from the same unit and topic, same or next
--     difficulty, that I have not seen.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
-- Student 1 is Premium (the free limit has its own test below).
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('11111111-1111-1111-1111-111111111111', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-1');

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"en":"Test unit","ta":"சோதனை"}'
from public.subjects s where s.slug = 'physics';
insert into public.topics (id, unit_id, position, names) values
  ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, '{"en":"Topic one"}'),
  ('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 2, '{"en":"Topic two"}');

-- A: the one answered (topic 1, level 1). B: same topic and level. C: same topic, next level.
-- D: same topic, two levels up. E: other topic. F: Sinhala.
insert into public.questions (id, subject_id, unit_id, topic_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || x.n)::uuid, s.id, 'a0000000-0000-0000-0000-000000000001',
       x.topic::uuid, x.loc, x.diff, 'ai_variant'
from public.subjects s, (values
  (1, 'd0000000-0000-0000-0000-000000000001', 'ta', 1),
  (2, 'd0000000-0000-0000-0000-000000000001', 'ta', 1),
  (3, 'd0000000-0000-0000-0000-000000000001', 'ta', 2),
  (4, 'd0000000-0000-0000-0000-000000000001', 'ta', 3),
  (5, 'd0000000-0000-0000-0000-000000000002', 'ta', 1),
  (6, 'd0000000-0000-0000-0000-000000000001', 'si', 1)
) as x(n, topic, loc, diff)
where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, ('b0000000-0000-0000-0000-00000000000' || g)::uuid,
       1, 'Question ' || chr(64 + g), '["1","2","3","4","5"]'
from generate_series(1, 6) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, 2, '{}' from generate_series(1, 6) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id and q.unit_id = 'a0000000-0000-0000-0000-000000000001';

-- Each student was served question A.
insert into public.practice_sets (id, user_id, kind, unit_id) values
  ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice', 'a0000000-0000-0000-0000-000000000001'),
  ('e0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'practice', 'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (id, set_id, position, question_id, version_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

select throws_ok(
  $$ select public.get_similar_question('f0000000-0000-0000-0000-000000000001') $$,
  '22023', 'not_answered', 'only after answering the question'
);
select public.submit_answer('f0000000-0000-0000-0000-000000000001', 1::smallint);

create temp table first_similar on commit drop as
select public.get_similar_question('f0000000-0000-0000-0000-000000000001') as r;

select is(
  (select r -> 'items' -> 0 ->> 'stem' from first_similar), 'Question B',
  'same unit, same topic, same level first'
);
select is(
  (select jsonb_array_length(r -> 'items') from first_similar), 1, 'one question'
);
select ok(
  (select not ((r -> 'items' -> 0) ?| array['correct_option', 'explanation', 'is_correct']) from first_similar),
  'no answer is sent with it'
);
select is(
  (select count(*)::int from public.practice_set_items i join public.practice_sets s on s.id = i.set_id
   where s.user_id = '11111111-1111-1111-1111-111111111111' and i.question_id = 'b0000000-0000-0000-0000-000000000002'),
  1, 'it is recorded as served, answerable once like any question'
);

select public.submit_answer(((select r -> 'items' -> 0 ->> 'item_id' from first_similar))::uuid, 2::smallint);
create temp table second_similar on commit drop as
select public.get_similar_question('f0000000-0000-0000-0000-000000000001') as r;
select is(
  (select r -> 'items' -> 0 ->> 'stem' from second_similar),
  'Question C', 'with none left at that level: the next level up'
);
select public.submit_answer(((select r -> 'items' -> 0 ->> 'item_id' from second_similar))::uuid, 2::smallint);
select throws_ok(
  $$ select public.get_similar_question('f0000000-0000-0000-0000-000000000001') $$,
  'P0002', 'no_similar',
  'never one I have answered, two levels up, another topic or another medium'
);

-- A question only served in a set I left (never answered) still counts as new (2026-12-06).
reset role;
insert into public.questions (id, subject_id, unit_id, topic_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000008', s.id, 'a0000000-0000-0000-0000-000000000001',
       'd0000000-0000-0000-0000-000000000001', 'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options) values
  ('c0000000-0000-0000-0000-000000000008', 'b0000000-0000-0000-0000-000000000008', 1, 'Question H', '["1","2","3","4","5"]');
insert into public.question_keys (version_id, correct_option, explanation)
values ('c0000000-0000-0000-0000-000000000008', 2, '{}');
update public.questions set status = 'live', live_version_id = 'c0000000-0000-0000-0000-000000000008'
where id = 'b0000000-0000-0000-0000-000000000008';
insert into public.practice_sets (id, user_id, kind, unit_id) values
  ('e0000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'practice', 'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (id, set_id, position, question_id, version_id) values
  ('f0000000-0000-0000-0000-000000000009', 'e0000000-0000-0000-0000-000000000009', 1, 'b0000000-0000-0000-0000-000000000008', 'c0000000-0000-0000-0000-000000000008');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  (public.get_similar_question('f0000000-0000-0000-0000-000000000001') -> 'items' -> 0 ->> 'stem'),
  'Question H', 'a question only served in a set I left, never answered, still counts as new'
);

select throws_ok(
  $$ select public.get_similar_question('f0000000-0000-0000-0000-000000000002') $$,
  '22023', 'unknown_item', 'only from my own questions'
);
select throws_ok(
  $$ select public.get_similar_question(gen_random_uuid()) $$,
  '22023', 'unknown_item', 'an unknown item is refused'
);

-- The free limit applies (decided here, not on the phone).
reset role;
update public.app_config set value = '1' where key = 'free_monthly_mcq_per_unit';
insert into public.app_config (key, value, is_public)
select 'free_monthly_mcq_per_unit', '1', true where not exists (select 1 from public.app_config where key = 'free_monthly_mcq_per_unit');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select public.submit_answer('f0000000-0000-0000-0000-000000000002', 2::smallint);
select throws_ok(
  $$ select public.get_similar_question('f0000000-0000-0000-0000-000000000002') $$,
  'P0402', 'free_limit_reached', 'free students stay inside the free limit'
);

reset role;
select ok(
  not has_function_privilege('anon', 'public.get_similar_question(uuid)', 'execute'),
  'signed-out callers cannot get questions'
);
select ok(
  has_function_privilege('authenticated', 'public.get_similar_question(uuid)', 'execute'),
  'students can ask for a similar question'
);
select is(
  (select prosecdef from pg_proc where oid = 'public.get_similar_question(uuid)'::regprocedure),
  true, 'runs as definer (students cannot read questions directly)'
);

select * from finish();
rollback;

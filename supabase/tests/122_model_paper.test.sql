-- ST-31 · Generate and preview the paper
-- AC1 On generate, questions are picked from the verified bank to match each unit's count and
--     difficulty, with no repeats from my last 7 days where possible.
-- AC2 The preview shows a paper header (number, time, total), a per-unit summary and the
--     first question.
-- AC3 "Reset" goes back to the builder with my choices kept (app only; see the component test).
-- Plus: limits checked again on the server (ST-29/ST-30), the free plan's papers a month
-- (ST-43), and no answer or explanation before an attempt.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
-- Student 1 is Premium (unlimited papers); student 2 is on the free plan.
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('11111111-1111-1111-1111-111111111111', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-1');

-- Unit A: 10 live Tamil questions (1-5 level 1, 6-8 level 2, 9-10 level 3), one Sinhala,
-- one Tamil draft. Unit B: 5 live Tamil level 1. Unit C: none. Unit D: not in the syllabus.
insert into public.units (id, subject_id, position, names, in_syllabus)
select ('a0000000-0000-0000-0000-00000000000' || u)::uuid, s.id, 90 + u, '{"en":"Test unit"}', u <> 4
from public.subjects s, generate_series(1, 4) u where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000001' || lpad(g::text, 2, '0'))::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001',
       case when g = 11 then 'si' else 'ta' end,
       case when g <= 5 or g >= 11 then 1 when g <= 8 then 2 else 3 end,
       'ai_variant'
from public.subjects s, generate_series(1, 12) g where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000002' || lpad(g::text, 2, '0'))::uuid, s.id,
       'a0000000-0000-0000-0000-000000000002', 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 5) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c' || substr(q.id::text, 2))::uuid, q.id, 1, 'Question ' || right(q.id::text, 3), '["1","2","3","4","5"]'
from public.questions q where q.unit_id in ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002');
insert into public.question_keys (version_id, correct_option, explanation)
select v.id, 3, '{"theory":"secret"}'::jsonb
from public.question_versions v join public.questions q on q.id = v.question_id
where q.unit_id in ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002');
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v
where v.question_id = q.id and q.id <> 'b0000000-0000-0000-0000-000000000112';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

create temp table paper as
select public.create_model_paper('[
  {"unit_id":"a0000000-0000-0000-0000-000000000001","count":5,"difficulty":1},
  {"unit_id":"a0000000-0000-0000-0000-000000000002","count":5,"difficulty":null}
]'::jsonb) as p;
create temp table mixed as
select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":10,"difficulty":null}]') as p;

-- AC1 (checked as the database owner: students cannot read questions directly) -----------
reset role;
select is(
  (select count(*)::int from public.practice_set_items i where i.set_id = (select (p ->> 'set_id')::uuid from paper)),
  10, 'the paper holds the counts asked for'
);
select is(
  (select count(*)::int from public.practice_set_items i
   join public.questions q on q.id = i.question_id
   where i.set_id = (select (p ->> 'set_id')::uuid from paper)
     and q.unit_id = 'a0000000-0000-0000-0000-000000000001' and q.difficulty = 1 and q.locale_code = 'ta'),
  5, 'unit A gives 5 level-1 questions in my medium'
);
select is(
  (select count(*)::int from public.practice_set_items i
   join public.questions q on q.id = i.question_id
   where i.set_id = (select (p ->> 'set_id')::uuid from paper) and q.status = 'live'
     and i.version_id = q.live_version_id),
  10, 'only verified (live) questions, at the version shown'
);
select is(
  (select array_agg(i.position order by i.position) from public.practice_set_items i
   where i.set_id = (select (p ->> 'set_id')::uuid from paper)),
  array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]::smallint[], 'positions run 1 to 10'
);
select is(
  (select kind::text from public.practice_sets where id = (select (p ->> 'set_id')::uuid from paper)),
  'model_paper', 'recorded as a model paper'
);

select is(
  (select count(distinct q.difficulty)::int from public.practice_set_items i
   join public.questions q on q.id = i.question_id
   where i.set_id = (select (p ->> 'set_id')::uuid from mixed)),
  3, 'mixed difficulty draws from every level'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- Unit A level 2 has only 3 questions.
select is(
  (public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":5,"difficulty":2}]') -> 'units' -> 0 ->> 'served')::int,
  3, 'a unit with too few questions gives what it has (served < requested)'
);
-- No repeats from the last 7 days where possible: all five unit-A level-1 questions were
-- served above (3 days ago, say). A new level-1 question has never been served.
reset role;
update public.practice_set_items i set served_at = now() - interval '3 days'
from public.questions q
where q.id = i.question_id and q.unit_id = 'a0000000-0000-0000-0000-000000000001' and q.difficulty = 1;
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000199', s.id, 'a0000000-0000-0000-0000-000000000001', 'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000199', 'b0000000-0000-0000-0000-000000000199', 1, 'Fresh one', '["1","2","3","4","5"]');
insert into public.question_keys (version_id, correct_option, explanation)
values ('c0000000-0000-0000-0000-000000000199', 2, '{}');
update public.questions set status = 'live', live_version_id = 'c0000000-0000-0000-0000-000000000199'
where id = 'b0000000-0000-0000-0000-000000000199';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table fresh as
select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":5,"difficulty":1}]') as p;
reset role;
select is(
  (select count(*)::int from public.practice_set_items i
   where i.set_id = (select (p ->> 'set_id')::uuid from fresh)
     and i.question_id = 'b0000000-0000-0000-0000-000000000199'),
  1, 'a question not served in the last 7 days is picked first'
);
select is(
  (select count(*)::int from public.practice_set_items i where i.set_id = (select (p ->> 'set_id')::uuid from fresh)),
  5, 'then recently served ones fill the rest (no repeats only where possible)'
);
-- Served more than 7 days ago counts as fresh again.
update public.practice_set_items set served_at = now() - interval '10 days'
where question_id in (select id from public.questions where unit_id = 'a0000000-0000-0000-0000-000000000002');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  (public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000002","count":5,"difficulty":1}]') -> 'units' -> 0 ->> 'served')::int,
  5, 'questions served over 7 days ago can come back'
);

-- AC2 ----------------------------------------------------------------------------------
select is((select (p ->> 'total')::int from paper), 10, 'header: total');
select is((select (p ->> 'minutes')::int from paper), 24, 'header: time is 50 MCQs = 120 minutes, scaled');
select is((select (p ->> 'number')::int from paper), 1, 'header: my first paper is number 1');
create temp table next_paper as
select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000002","count":5}]') as p;
select is((select (p ->> 'number')::int from next_paper), 6, 'each new paper gets the next number');
select is(
  (select p -> 'units' from paper),
  '[{"unit_id":"a0000000-0000-0000-0000-000000000001","requested":5,"served":5,"difficulty":1},
    {"unit_id":"a0000000-0000-0000-0000-000000000002","requested":5,"served":5,"difficulty":null}]'::jsonb,
  'per-unit summary, in the order picked'
);
reset role;
select is(
  (select p -> 'first' ->> 'stem' from paper),
  (select v.stem from public.practice_set_items i join public.question_versions v on v.id = i.version_id
   where i.set_id = (select (p ->> 'set_id')::uuid from paper) and i.position = 1),
  'the first question comes with the preview'
);
select is(
  (select array_agg(k order by k) from paper, jsonb_object_keys(p -> 'first') k),
  array['diagram_path', 'options', 'stem'], 'the first question has no answer or explanation'
);
select ok(
  (select p::text not like '%secret%' and not (p ? 'items') from paper),
  'nothing secret and no item ids in the response'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- Limits again on the server -------------------------------------------------------------
select throws_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":55}]') $$,
  '22023', 'invalid_input', 'more than 50 MCQs is refused'
);
select throws_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":7}]') $$,
  '22023', 'invalid_input', 'counts go in steps of 5'
);
select throws_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":5},
                                        {"unit_id":"a0000000-0000-0000-0000-000000000001","count":5}]') $$,
  '22023', 'invalid_input', 'a unit can be picked once'
);
select throws_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":5,"difficulty":4}]') $$,
  '22023', 'invalid_input', 'difficulty is 1, 2, 3 or mixed'
);
select throws_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000004","count":5}]') $$,
  '22023', 'unknown_unit', 'only syllabus units'
);
select throws_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000003","count":5}]') $$,
  'P0002', 'no_questions', 'a paper with nothing on it is a clear error'
);

-- Free plan: 1 paper a month --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select lives_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000002","count":5}]') $$,
  'a free student can make this month''s paper'
);
select throws_ok(
  $$ select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000002","count":5}]') $$,
  'P0402', 'free_limit_reached', 'a second paper in the month needs Premium'
);

-- Privacy ---------------------------------------------------------------------------------
reset role;
select ok(
  not has_function_privilege('anon', 'public.create_model_paper(jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.create_model_paper(jsonb)', 'execute'),
  'signed-out callers cannot make a paper'
);

select * from finish();
rollback;

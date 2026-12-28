-- ST-32 · Attempt the paper with a timer
-- AC1 "Write now" starts a countdown for the estimated time (server clock).
-- AC2 Answers are shown only at the end, with score, time taken and per-unit breakdown.
-- AC3 Each question then links to its explanation (sent with the result, after the attempt).
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
-- Student 1 is on the free plan (one paper a month); student 2 is Premium.
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('22222222-2222-2222-2222-222222222222', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-2');

-- Two units with 5 live Tamil questions each; the correct option is always 2.
insert into public.units (id, subject_id, position, names)
select ('a0000000-0000-0000-0000-00000000000' || u)::uuid, s.id, 90 + u, '{"en":"Test unit"}'
from public.subjects s, generate_series(1, 2) u where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, s.id,
       ('a0000000-0000-0000-0000-00000000000' || u)::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 2) u, generate_series(1, 5) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid,
       ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, 1, 'Question ' || u || g, '["1","2","3","4","5"]'
from generate_series(1, 2) u, generate_series(1, 5) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid, 2, jsonb_build_object('theory', 'Because ' || u || g)
from generate_series(1, 2) u, generate_series(1, 5) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table made as
select public.create_model_paper('[
  {"unit_id":"a0000000-0000-0000-0000-000000000001","count":5},
  {"unit_id":"a0000000-0000-0000-0000-000000000002","count":5}
]'::jsonb) as p;
create temp table ids as select (p ->> 'set_id')::uuid as set_id from made;

-- Before "Write now" ---------------------------------------------------------------------
select throws_ok(
  $$ select public.finish_model_paper((select set_id from ids)) $$,
  '22023', 'paper_not_started', 'a paper that was not started cannot be finished'
);

-- AC1 ------------------------------------------------------------------------------------
create temp table started as select public.start_model_paper((select set_id from ids)) as p;
select is((select (p ->> 'time_limit_seconds')::int from started), 1440,
          '10 MCQs: 24 minutes (50 MCQs = 2 hours, scaled)');
select ok((select (p ->> 'seconds_left')::int between 1435 and 1440 from started),
          'the countdown starts at the full time');
select is((select jsonb_array_length(p -> 'items') from started), 10, 'every question comes with it');
select is(
  (select array_agg(distinct k order by k) from started, jsonb_array_elements(p -> 'items') e, jsonb_object_keys(e) k),
  array['diagram_path', 'difficulty', 'item_id', 'options', 'position', 'source', 'stem', 'unit_id'],
  'questions carry no answer or explanation'
);
select ok((select p::text not like '%Because%' from started), 'no explanation text anywhere');
select is((select p -> 'answers' from started), '[]'::jsonb, 'nothing answered yet');

-- The clock is the server's: starting again resumes, it does not reset.
reset role;
update public.practice_sets set started_at = now() - interval '10 minutes'
where id = (select set_id from ids);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select ok(
  (select (public.start_model_paper((select set_id from ids)) ->> 'seconds_left')::int between 835 and 840),
  'opening it again resumes the same countdown (14 minutes left)'
);

-- Answers while the clock runs ------------------------------------------------------------
create temp table items as
select (e ->> 'item_id')::uuid as item_id, (e ->> 'position')::int as position, (e ->> 'unit_id')::uuid as unit_id
from started, jsonb_array_elements(p -> 'items') e;

select is(
  (select array_agg(k order by k) from jsonb_object_keys(
     public.save_paper_answer((select item_id from items where position = 1), 2::smallint)) k),
  array['saved', 'seconds_left'], 'a saved answer says nothing about being right'
);
select throws_ok(
  $$ select public.submit_answer((select item_id from items where position = 1), 2::smallint) $$,
  '22023', 'unknown_item', 'practice answers (with the key) are not available for a paper'
);
select lives_ok(
  $$ select public.save_paper_answer((select item_id from items where position = 2), 1::smallint) $$,
  'another answer'
);
select lives_ok(
  $$ select public.save_paper_answer((select item_id from items where position = 2), 2::smallint) $$,
  'an answer can be changed until the end'
);
-- Unit 1 (positions 1-5): 1 and 2 right, 3 wrong. Unit 2 (6-10): 6 right; the rest blank.
select public.save_paper_answer((select item_id from items where position = 3), 4::smallint);
select public.save_paper_answer((select item_id from items where position = 6), 2::smallint);
select is(
  (select jsonb_array_length(public.start_model_paper((select set_id from ids)) -> 'answers')),
  4, 'saved choices come back when the paper is opened again'
);
select throws_ok(
  $$ select public.save_paper_answer((select item_id from items where position = 1), 6::smallint) $$,
  '22023', 'invalid_option', 'options are 1 to 5'
);
select is(
  (select count(*)::int from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'),
  0, 'nothing is marked before the end'
);

-- Someone else's paper.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.save_paper_answer((select item_id from items where position = 4), 2::smallint) $$,
  '22023', 'unknown_item', 'another student cannot answer my paper'
);
select throws_ok(
  $$ select public.finish_model_paper((select set_id from ids)) $$,
  '22023', 'unknown_paper', 'or finish it'
);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- AC2 / AC3 ------------------------------------------------------------------------------
create temp table result as select public.finish_model_paper((select set_id from ids)) as p;
select is((select (p ->> 'score')::int from result), 3, 'score: right answers');
select is((select (p ->> 'answered')::int from result), 4, 'answered');
select is((select (p ->> 'total')::int from result), 10, 'total');
select ok((select (p ->> 'time_taken_seconds')::int between 600 and 605 from result),
          'time taken, by the server clock (10 minutes)');
select is(
  (select p -> 'units' from result),
  '[{"unit_id":"a0000000-0000-0000-0000-000000000001","total":5,"correct":2},
    {"unit_id":"a0000000-0000-0000-0000-000000000002","total":5,"correct":1}]'::jsonb,
  'per-unit breakdown, in paper order'
);
select is(
  (select e - 'item_id' - 'unit_id' - 'explanation' from result, jsonb_array_elements(p -> 'items') e
   where (e ->> 'position')::int = 3),
  '{"position":3,"selected":4,"is_correct":false,"correct_option":2}'::jsonb,
  'each question: my answer and the correct one'
);
select is(
  (select e -> 'selected' from result, jsonb_array_elements(p -> 'items') e where (e ->> 'position')::int = 10),
  'null'::jsonb, 'a blank question shows no answer of mine'
);
select ok(
  (select bool_and(e ? 'explanation' and e ? 'correct_option') from result, jsonb_array_elements(p -> 'items') e),
  'every question links to its explanation'
);
select is(
  (select count(*)::int from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'),
  4, 'an attempt is recorded for each answered question'
);
select is(
  (public.finish_model_paper((select set_id from ids)) ->> 'score')::int, 3,
  'finishing again shows the same result'
);
select is(
  (select count(*)::int from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'),
  4, 'and records nothing twice'
);
select throws_ok(
  $$ select public.save_paper_answer((select item_id from items where position = 5), 2::smallint) $$,
  '22023', 'paper_finished', 'no answers after the end'
);

-- Paper answers do not use up the free plan's practice questions.
reset role;
select is(
  private.answered_this_month('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001'),
  0, 'model paper answers do not count against free practice questions'
);

-- Time up: answers after the deadline (plus a short grace) are refused; time stops there.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
create temp table late as
select (public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":5}]') ->> 'set_id')::uuid as set_id;
create temp table late_items as
select (e ->> 'item_id')::uuid as item_id from jsonb_array_elements(public.start_model_paper((select set_id from late)) -> 'items') e;
reset role;
update public.practice_sets set started_at = now() - interval '13 minutes' where id = (select set_id from late);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.save_paper_answer((select item_id from late_items limit 1), 2::smallint) $$,
  '22023', 'time_up', 'after the time (12 minutes here) answers are refused'
);
select is(
  (public.finish_model_paper((select set_id from late)) ->> 'time_taken_seconds')::int, 720,
  'finishing late counts the paper''s full time, not more'
);

-- Privacy ---------------------------------------------------------------------------------
reset role;
select ok(
  not has_function_privilege('anon', 'public.start_model_paper(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.save_paper_answer(uuid, smallint)', 'execute')
  and not has_function_privilege('anon', 'public.finish_model_paper(uuid)', 'execute')
  and not has_table_privilege('authenticated', 'public.paper_answers', 'insert')
  and not has_table_privilege('authenticated', 'public.paper_answers', 'update'),
  'signed-out callers get nothing; students write answers only through save_paper_answer'
);

select * from finish();
rollback;

-- ST-15 · Answer an MCQ with instant feedback
-- AC1 Each question shows 5 options.
-- AC2/3 Tapping an option says right or wrong at once, then the question locks.
-- AC4 Each question shows its tags: unit, difficulty and source.
-- Security: the answer comes only from submit_answer, after the attempt is recorded.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"en":"Test unit","ta":"சோதனை"}'
from public.subjects s where s.slug = 'physics';

-- Question 1: past paper based (2019), level 2. Question 2: AI variant, level 2. Both: answer 3.
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source, past_paper_year)
select ('b0000000-0000-0000-0000-00000000000' || g)::uuid, s.id, 'a0000000-0000-0000-0000-000000000001',
       'ta', 2, case when g = 1 then 'past_paper' else 'ai_variant' end::public.question_source,
       case when g = 1 then 2019 end
from public.subjects s, generate_series(1, 2) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, ('b0000000-0000-0000-0000-00000000000' || g)::uuid,
       1, 'Question number ' || g, '["1 m","2 m","3 m","4 m","5 m"]'
from generate_series(1, 2) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, 3, '{"theory":"v = fλ","steps":["a","b"]}'
from generate_series(1, 2) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id and q.unit_id = 'a0000000-0000-0000-0000-000000000001';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table served on commit drop as
select i.value as item
from jsonb_array_elements(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items') i;

-- AC1, AC4 -------------------------------------------------------------------------
select ok(
  (select bool_and(jsonb_array_length(item -> 'options') = 5) from served),
  'every served question has 5 options'
);
select is(
  (select array_agg(item ->> 'source' order by item ->> 'source') from served),
  array['ai_variant', 'past_paper'],
  'each question says where it comes from (past paper based / AI variant)'
);
select ok(
  (select bool_and((item ->> 'difficulty')::int = 2) from served),
  'each question carries its difficulty'
);
select ok(
  (select bool_and(not (item ?| array['correct_option', 'explanation', 'is_correct'])) from served),
  'no answer or explanation is sent before an attempt'
);

-- AC2: right or wrong at once --------------------------------------------------------
select results_eq(
  $$ select r ->> 'is_correct', r ->> 'correct_option', r -> 'explanation' ->> 'theory'
     from (select public.submit_answer((item ->> 'item_id')::uuid, 3::smallint) r
           from served where item ->> 'source' = 'past_paper') x $$,
  $$ values ('true', '3', 'v = fλ') $$,
  'a right answer says so, with the correct option and the explanation'
);
select results_eq(
  $$ select r ->> 'is_correct', r ->> 'correct_option'
     from (select public.submit_answer((item ->> 'item_id')::uuid, 1::smallint) r
           from served where item ->> 'source' = 'ai_variant') x $$,
  $$ values ('false', '3') $$,
  'a wrong answer says so and gives the correct option'
);
select is(
  (select array_agg(selected_option::int || ':' || is_correct order by selected_option)
   from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'),
  array['1:false', '3:true'],
  'each answer is recorded with what I picked and whether it was right'
);

-- AC3: once answered, the question locks ------------------------------------------------
select throws_ok(
  $$ select public.submit_answer((select (item ->> 'item_id')::uuid from served where item ->> 'source' = 'ai_variant'), 3::smallint) $$,
  '23505', 'already_answered', 'a question cannot be answered twice (no second try at the score)'
);
select is(
  (select count(*)::int from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'),
  2, 'the second try is not recorded'
);
select throws_ok(
  $$ select public.submit_answer(gen_random_uuid(), 1::smallint) $$,
  '22023', 'unknown_item', 'an item that was never served is refused'
);
select throws_ok(
  $$ select public.submit_answer((select (item ->> 'item_id')::uuid from served limit 1), 6::smallint) $$,
  '22023', 'invalid_option', 'only options 1 to 5 exist'
);

-- Privacy -------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.submit_answer((select (item ->> 'item_id')::uuid from served where item ->> 'source' = 'past_paper'), 3::smallint) $$,
  '22023', 'unknown_item', 'another student cannot answer (or read the answer of) my question'
);
select is(
  (select count(*)::int from public.attempts),
  0, 'students only see their own attempts'
);

select * from finish();
rollback;

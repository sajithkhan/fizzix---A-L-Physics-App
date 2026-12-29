-- ST-34 · Print or save as PDF
-- AC1 "Print / PDF" creates an A4 PDF in exam style, in my language, with no answers
--     (get_model_paper_print gives the questions, without starting the timer).
-- AC2 An answer key is a separate page, available only inside the app (it is never in the
--     print data; finish_model_paper gives it after the paper, see 123_sit_model_paper).
-- The free plan's paper is view only: no download.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
-- Student 1 is on the free plan; student 2 is Premium.
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('22222222-2222-2222-2222-222222222222', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-2');
update public.profiles set locale_code = 'si' where id = '22222222-2222-2222-2222-222222222222';

insert into public.units (id, subject_id, position, names)
select ('a0000000-0000-0000-0000-00000000000' || u)::uuid, s.id, 90 + u, '{"en":"Test unit"}'
from public.subjects s, generate_series(1, 2) u where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, s.id,
       ('a0000000-0000-0000-0000-00000000000' || u)::uuid, l, 1, 'ai_variant'
from public.subjects s, generate_series(1, 2) u, generate_series(1, 4) g,
     lateral (select case when g <= 2 then 'ta' else 'si' end as l) x
where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid,
       ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, 1, 'Question ' || u || g, '["1","2","3","4","5"]'
from generate_series(1, 2) u, generate_series(1, 4) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid, 2, jsonb_build_object('theory', 'SECRET ' || u || g)
from generate_series(1, 2) u, generate_series(1, 4) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table free_paper as
select (public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":5}]'::jsonb) ->> 'set_id')::uuid as set_id;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000002","count":5}]'::jsonb);
create temp table paid_paper as
select (public.create_model_paper('[
  {"unit_id":"a0000000-0000-0000-0000-000000000001","count":5},
  {"unit_id":"a0000000-0000-0000-0000-000000000002","count":5}
]'::jsonb) ->> 'set_id')::uuid as set_id;

-- The free plan cannot download -----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok(
  $$ select public.get_model_paper_print((select set_id from free_paper)) $$,
  'P0402', 'premium_required', 'the free plan''s paper is view only: no download'
);

-- AC1 ---------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
create temp table printed as select public.get_model_paper_print((select set_id from paid_paper)) as p;
select is((select (p ->> 'number')::int from printed), 2, 'the paper''s number, as the preview showed it');
select is((select (p ->> 'total')::int from printed), 4, 'every question of the paper');
select is((select (p ->> 'minutes')::int from printed), 10, 'with the exam time (2.4 min per MCQ)');
select is((select p ->> 'medium' from printed), 'si', 'in my medium');
select is(
  (select array_agg((x ->> 'position')::int) from printed, jsonb_array_elements(p -> 'items') x),
  array[1, 2, 3, 4], 'in paper order'
);
select is(
  (select jsonb_agg(u -> 'count') from printed, jsonb_array_elements(p -> 'units') u),
  '[2, 2]'::jsonb, 'with each unit''s number of questions'
);
select is(
  (select array_agg(distinct k order by k) from printed, jsonb_array_elements(p -> 'items') x, jsonb_object_keys(x) k),
  array['diagram_path', 'options', 'position', 'stem'],
  'each question has only its text, options and picture'
);
select ok(
  (select p::text from printed) !~ 'SECRET|correct|explanation|item_id|set_id',
  'AC2: no answers or explanations are in the print data'
);
select is(
  (select started_at from public.practice_sets where id = (select set_id from paid_paper)), null,
  'printing does not start the timer'
);

-- Not my paper, unknown, expired -------------------------------------------------------------
select throws_ok(
  $$ select public.get_model_paper_print((select set_id from free_paper)) $$,
  'P0002', 'unknown_paper', 'nobody can print someone else''s paper'
);
select throws_ok(
  $$ select public.get_model_paper_print('00000000-0000-0000-0000-000000000000') $$,
  'P0002', 'unknown_paper', 'an unknown paper cannot be printed'
);
reset role;
update public.practice_sets set created_at = now() - interval '31 days' where id = (select set_id from paid_paper);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.get_model_paper_print((select set_id from paid_paper)) $$,
  'P0002', 'unknown_paper', 'a paper older than 30 days is gone'
);

-- Privileges -------------------------------------------------------------------------------
reset role;
select function_privs_are('public', 'get_model_paper_print', array['uuid'], 'anon', array[]::text[],
  'anon cannot call get_model_paper_print');
select function_privs_are('public', 'get_model_paper_print', array['uuid'], 'authenticated', array['EXECUTE'],
  'students can call get_model_paper_print');
set local role anon;
select throws_ok(
  $$ select public.get_model_paper_print((select set_id from paid_paper)) $$,
  '42501', null, 'anon is refused'
);

select * from finish();
rollback;

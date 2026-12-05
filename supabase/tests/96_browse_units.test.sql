-- ST-14 · Browse units
-- AC1 The units screen lists every syllabus unit with my completion %.
-- AC2 I can search by unit or topic name and filter by difficulty (All, 1, 2, 3).
-- AC3 Tapping a unit starts a practice set from that unit (at the chosen difficulty).
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

-- A test unit after the 11 seeded ones, with two topics (one no longer in the syllabus).
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"en":"Test unit","ta":"சோதனை","si":"පරීක්ෂණ"}'
from public.subjects s where s.slug = 'physics';
-- And one with no questions at all.
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000002', s.id, 98, '{"en":"Empty unit","ta":"வெறுமை"}'
from public.subjects s where s.slug = 'physics';
insert into public.topics (unit_id, position, names, in_syllabus) values
  ('a0000000-0000-0000-0000-000000000001', 2, '{"en":"Resistance","ta":"மின்தடை"}', true),
  ('a0000000-0000-0000-0000-000000000001', 1, '{"en":"Ohm law","ta":"ஓமின் விதி"}', true),
  ('a0000000-0000-0000-0000-000000000001', 3, '{"en":"Old topic","ta":"பழையது"}', false);

-- Questions: 1-3 live Tamil difficulty 1, 4 live Tamil difficulty 2, 5 Sinhala, 6 Tamil draft.
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || g)::uuid, s.id, 'a0000000-0000-0000-0000-000000000001',
       case when g = 5 then 'si' else 'ta' end,
       case when g = 4 then 2 else 1 end,
       'ai_variant'
from public.subjects s, generate_series(1, 6) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, ('b0000000-0000-0000-0000-00000000000' || g)::uuid, 1,
       'Question number ' || g, '["a","b","c","d","e"]'
from generate_series(1, 6) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, 1, '{}'::jsonb from generate_series(1, 6) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id and q.id <> 'b0000000-0000-0000-0000-000000000006';

-- Premium for both, so the free daily limit does not get in the way here (30_entitlement covers it).
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values
  ('11111111-1111-1111-1111-111111111111', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-1'),
  ('22222222-2222-2222-2222-222222222222', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-2');

set local role authenticated;

-- Student 2 answers everything in the unit; it must not count for student 1.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select public.submit_answer((i ->> 'item_id')::uuid, 1::smallint)
from jsonb_array_elements(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items') i;

-- Student 1 answers all three difficulty-1 questions, then one of them again.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select public.submit_answer((i ->> 'item_id')::uuid, 2::smallint)
from jsonb_array_elements(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 3, 1::smallint) -> 'items') i;
select public.submit_answer((i ->> 'item_id')::uuid, 1::smallint)
from jsonb_array_elements(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 1, 1::smallint) -> 'items') i;

-- AC1 ----------------------------------------------------------------------------
select is(
  (select count(*)::int from public.my_units()),
  (select count(*)::int from public.units where in_syllabus),
  'every syllabus unit is listed'
);
select is(
  (select array_agg(unit_position order by unit_position) from (select unit_position from public.my_units() limit 3) x),
  array[1, 2, 3]::smallint[],
  'units come in syllabus order'
);
select is(
  (select questions from public.my_units() where unit_id = 'a0000000-0000-0000-0000-000000000001'),
  4, 'counts live questions in my exam medium only (no drafts, no other medium)'
);
select is(
  (select done from public.my_units() where unit_id = 'a0000000-0000-0000-0000-000000000001'),
  3, 'done = different questions I answered (a repeat counts once; other students do not count)'
);
select is(
  (select questions from public.my_units(3::smallint) where unit_id = 'a0000000-0000-0000-0000-000000000001'),
  0, 'no questions at a level shows 0'
);

-- AC2 ----------------------------------------------------------------------------
select is(
  (select topics from public.my_units() where unit_id = 'a0000000-0000-0000-0000-000000000001'),
  '[{"en":"Ohm law","ta":"ஓமின் விதி"},{"en":"Resistance","ta":"மின்தடை"}]'::jsonb,
  'topic names come with each unit (in order, syllabus topics only) for search'
);
select results_eq(
  $$ select questions, done from public.my_units(1::smallint) where unit_id = 'a0000000-0000-0000-0000-000000000001' $$,
  $$ values (3, 3) $$,
  'difficulty 1 narrows both counts'
);
select results_eq(
  $$ select questions, done from public.my_units(2::smallint) where unit_id = 'a0000000-0000-0000-0000-000000000001' $$,
  $$ values (1, 0) $$,
  'difficulty 2 narrows both counts'
);
select throws_ok(
  $$ select * from public.my_units(4::smallint) $$,
  '22023', 'invalid_difficulty', 'difficulty must be 1, 2 or 3'
);

-- AC3 ----------------------------------------------------------------------------
select is(
  (select count(*)::int from jsonb_array_elements(
     public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10, 2::smallint) -> 'items') i
   where (i ->> 'difficulty')::int = 2),
  1, 'a set at difficulty 2 has only difficulty-2 questions'
);
select is(
  jsonb_array_length(public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) -> 'items'),
  4, 'without a difficulty the set uses every live question in my medium'
);
select throws_ok(
  $$ select public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10, 3::smallint) $$,
  'P0002', 'no_questions', 'no questions at that level: a clear error'
);
select throws_ok(
  $$ select public.get_practice_set('a0000000-0000-0000-0000-000000000002', 10) $$,
  'P0002', 'no_questions', 'a unit with no questions yet: a clear error'
);
select is(
  (select count(*)::int from public.practice_sets s
   where s.user_id = '11111111-1111-1111-1111-111111111111'
     and not exists (select 1 from public.practice_set_items i where i.set_id = s.id)),
  0, 'no empty practice set is left behind'
);
select throws_ok(
  $$ select public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10, 0::smallint) $$,
  '22023', 'invalid_difficulty', 'practice difficulty must be 1, 2 or 3'
);

-- Privacy --------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.my_units(smallint)', 'execute'),
  'signed-out callers cannot list units with progress'
);
reset role;
select ok(
  has_function_privilege('authenticated', 'public.my_units(smallint)', 'execute'),
  'students can list units'
);

select * from finish();
rollback;

-- ST-22 · Listen to the explanation (ADR-0033)
-- AC1 ▶ plays the explanation audio in my language: the audio files of an answered question
--     come only from get_explanation_audio, after the attempt is recorded, in play order.
-- AC2 the part being read is highlighted: each file says which part it reads (theory, step n,
--     wrong option n).
-- Storage serves a file only to a student who answered that question version.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003');
update public.profiles set role = 'reviewer' where id = '33333333-3333-3333-3333-333333333333';

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"en":"Test unit","ta":"சோதனை"}'
from public.subjects s where s.slug = 'physics';

-- Question 1 has audio; question 2 has none yet.
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || g)::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001', 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 2) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, ('b0000000-0000-0000-0000-00000000000' || g)::uuid,
       1, 'Question ' || g, '["1","2","3","4","5"]'
from generate_series(1, 2) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, 2,
       '{"theory":"t","steps":["a","b"],"wrong_options":{"3":"x"}}'
from generate_series(1, 2) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id;

-- Inserted out of order on purpose: the reply follows position.
insert into public.explanation_audio (version_id, position, part, part_ref, audio_path, duration_ms) values
  ('c0000000-0000-0000-0000-000000000001', 3, 'step', 2, 'v1/c1/step-2.mp3', 4000),
  ('c0000000-0000-0000-0000-000000000001', 1, 'theory', null, 'v1/c1/theory.mp3', 6000),
  ('c0000000-0000-0000-0000-000000000001', 4, 'wrong_option', 3, 'v1/c1/wrong-3.mp3', 3000),
  ('c0000000-0000-0000-0000-000000000001', 2, 'step', 1, 'v1/c1/step-1.mp3', 5000);

-- Students 1 and 2 were each served both questions.
insert into public.practice_sets (id, user_id, kind, unit_id) values
  ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice', 'a0000000-0000-0000-0000-000000000001'),
  ('e0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'practice', 'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (id, set_id, position, question_id, version_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 2, 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002'),
  ('f0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000002', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');

-- Data rules (as the owner, before switching role).
select throws_ok(
  $$ insert into public.explanation_audio values ('c0000000-0000-0000-0000-000000000002', 1, 'theory', 1, 'a/t.mp3', 10) $$,
  '23514', null, 'theory has no part number'
);
select throws_ok(
  $$ insert into public.explanation_audio values ('c0000000-0000-0000-0000-000000000002', 1, 'wrong_option', 6, 'a/w.mp3', 10) $$,
  '23514', null, 'a wrong option is 1 to 5'
);
select throws_ok(
  $$ insert into public.explanation_audio values ('c0000000-0000-0000-0000-000000000002', 1, 'step', 1, 'a/../../secret.mp3', 10) $$,
  '23514', null, 'a path cannot climb out of the bucket'
);
select throws_ok(
  $$ insert into public.explanation_audio values ('c0000000-0000-0000-0000-000000000001', 9, 'step', 1, 'a/again.mp3', 10) $$,
  '23505', null, 'one file per part'
);

select ok(
  (select not public from storage.buckets where id = 'explanation-audio'),
  'the audio bucket exists and is private'
);
select is(
  (select array_agg(cmd || ':' || array_to_string(roles, ',')) from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'students hear explanations they unlocked'),
  array['SELECT:authenticated'],
  'students may only read audio objects, never write them'
);
select ok(
  not has_function_privilege('anon', 'public.get_explanation_audio(uuid)', 'execute'),
  'anonymous callers cannot ask for audio'
);

-- Signed out.
set local role authenticated;
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.get_explanation_audio('f0000000-0000-0000-0000-000000000001') $$,
  '28000', 'not_authenticated', 'must be signed in');

-- Student 1.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

select is((select count(*)::int from public.explanation_audio), 0, 'students cannot list audio rows');
select throws_ok(
  $$ insert into public.explanation_audio values ('c0000000-0000-0000-0000-000000000002', 1, 'theory', null, 'a/t.mp3', 10) $$,
  '42501', null, 'students cannot add audio rows'
);
select throws_ok($$ select public.get_explanation_audio('f0000000-0000-0000-0000-000000000001') $$,
  '22023', 'not_answered', 'no audio before the answer is recorded');
select ok(not private.can_hear_audio('v1/c1/theory.mp3'), 'no download before answering');
select throws_ok($$ select public.get_explanation_audio('f0000000-0000-0000-0000-000000000003') $$,
  '22023', 'not_answered', 'another student''s item gives nothing away');
select throws_ok($$ select public.get_explanation_audio(null) $$,
  '22023', 'unknown_item', 'an item is required');

select public.submit_answer('f0000000-0000-0000-0000-000000000001', 1::smallint);
create temp table reply on commit drop as
select public.get_explanation_audio('f0000000-0000-0000-0000-000000000001') as r;

select is(
  (select jsonb_path_query_array(r, '$.parts[*].path') from reply),
  '["v1/c1/theory.mp3", "v1/c1/step-1.mp3", "v1/c1/step-2.mp3", "v1/c1/wrong-3.mp3"]'::jsonb,
  'after answering: every part, in play order'
);
select is(
  (select r -> 'parts' -> 0 from reply),
  '{"part":"theory","ref":null,"path":"v1/c1/theory.mp3","duration_ms":6000}'::jsonb,
  'theory first, with no part number'
);
select is(
  (select r -> 'parts' -> 3 from reply),
  '{"part":"wrong_option","ref":3,"path":"v1/c1/wrong-3.mp3","duration_ms":3000}'::jsonb,
  'a wrong option names its option, for the highlight'
);
select is(
  (select jsonb_object_keys(r) from reply), 'parts', 'nothing else in the reply'
);
select ok(private.can_hear_audio('v1/c1/step-2.mp3'), 'the student may download the files now');
select ok(not private.can_hear_audio('v1/c9/theory.mp3'), 'but not a file of another question');

select public.submit_answer('f0000000-0000-0000-0000-000000000002', 2::smallint);
select is(
  public.get_explanation_audio('f0000000-0000-0000-0000-000000000002'),
  '{"parts":[]}'::jsonb,
  'no audio yet: an empty list, so the app can hide the player'
);

-- Student 2 served question 1 but has not answered.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select ok(not private.can_hear_audio('v1/c1/theory.mp3'),
  'another student who has not answered cannot download it');

-- A reviewer checks audio without answering.
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select ok(private.can_hear_audio('v1/c1/theory.mp3'), 'staff can hear any file');
select is((select count(*)::int from public.explanation_audio
           where version_id = 'c0000000-0000-0000-0000-000000000001'), 4, 'staff can list audio rows');

select * from finish();
rollback;

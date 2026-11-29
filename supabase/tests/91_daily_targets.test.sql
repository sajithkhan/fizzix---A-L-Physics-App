-- ST-08 · Add a unit with a daily target.
-- Syllabus units are seeded; a student adds units with a 5–200 target in steps of 5, sees
-- only their own targets, and today's answered count per unit (Asia/Colombo day).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

-- Syllabus --------------------------------------------------------------------------
select is(
  (select count(*)::int from public.units u join public.subjects s on s.id = u.subject_id
    where s.slug = 'physics' and u.position between 1 and 11),
  11, 'the 11 A/L Physics units are seeded'
);
select is(
  (select count(*)::int from public.units
    where position between 1 and 11 and not (names ? 'ta' and names ? 'si' and names ? 'en')),
  0, 'every unit has a Tamil, Sinhala and English name'
);

create temp table u on commit drop as
  select u.position, u.id from public.units u join public.subjects s on s.id = u.subject_id
  where s.slug = 'physics' and u.position between 1 and 11;
grant select on u to authenticated;

-- Student 1 adds targets --------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

select lives_ok(
  $$ select public.add_daily_target((select id from u where position = 2), 10) $$,
  'a student adds a unit with the default target of 10'
);
select lives_ok(
  $$ select public.add_daily_target((select id from u where position = 8), 200) $$,
  'the maximum target of 200 is allowed'
);
select throws_ok(
  $$ select public.add_daily_target((select id from u where position = 2), 15) $$,
  '23505', 'target_exists', 'the same unit cannot be added twice'
);
select throws_ok(
  $$ select public.add_daily_target((select id from u where position = 3), 0) $$,
  '22023', 'invalid_target', 'a target below 5 is refused'
);
select throws_ok(
  $$ select public.add_daily_target((select id from u where position = 3), 205) $$,
  '22023', 'invalid_target', 'a target above 200 is refused'
);
select throws_ok(
  $$ select public.add_daily_target((select id from u where position = 3), 12) $$,
  '22023', 'invalid_target', 'a target that is not a step of 5 is refused'
);
select throws_ok(
  $$ select public.add_daily_target('99999999-9999-9999-9999-999999999999', 10) $$,
  '22023', 'unknown_unit', 'an unknown unit is refused'
);

select results_eq(
  $$ select unit_position::int, daily_target::int, done_today from public.my_targets() $$,
  $$ values (2, 10, 0), (8, 200, 0) $$,
  'my_targets lists my units in the order added, with today''s count'
);
select is(
  (select names ->> 'ta' from public.my_targets() limit 1), 'பொறிமுறை',
  'my_targets carries the unit names for each medium'
);

-- Student 2 sees none of it --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((select count(*)::int from public.my_targets()), 0, 'another student sees no one else''s targets');
select is((select count(*)::int from public.daily_targets), 0, 'daily_targets rows are private');

-- Today's count: answers since midnight Sri Lanka time only ------------------------------
reset role;
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000091', s.id, (select id from u where position = 2), 'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000091', 'b0000000-0000-0000-0000-000000000091', 1, 'Original stem text', '["a","b","c","d","e"]');
insert into public.practice_sets (id, user_id, unit_id)
values ('d0000000-0000-0000-0000-000000000091', '11111111-1111-1111-1111-111111111111', (select id from u where position = 2));
insert into public.practice_set_items (id, set_id, position, question_id, version_id)
select ('e0000000-0000-0000-0000-00000000009' || g)::uuid, 'd0000000-0000-0000-0000-000000000091', g,
       'b0000000-0000-0000-0000-000000000091', 'c0000000-0000-0000-0000-000000000091'
from generate_series(1, 4) g;
-- Three today, one yesterday.
insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms, answered_at)
select '11111111-1111-1111-1111-111111111111', ('e0000000-0000-0000-0000-00000000009' || g)::uuid,
       'b0000000-0000-0000-0000-000000000091', 'c0000000-0000-0000-0000-000000000091',
       (select id from u where position = 2), 1, true, 1000,
       case when g = 4 then now() - interval '1 day' else now() end
from generate_series(1, 4) g;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  (select done_today from public.my_targets() where unit_position = 2), 3,
  'done_today counts only answers since midnight Sri Lanka time'
);

-- Not callable without signing in ------------------------------------------------------
reset role;
select ok(not has_function_privilege('anon', 'public.my_targets()', 'execute'), 'anon cannot call my_targets');
select ok(
  not has_function_privilege('anon', 'public.add_daily_target(uuid, integer)', 'execute'),
  'anon cannot call add_daily_target'
);

select * from finish();
rollback;

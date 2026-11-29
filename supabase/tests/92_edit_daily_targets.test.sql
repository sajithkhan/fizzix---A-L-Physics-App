-- ST-11 · Edit or remove a unit target. Only my own targets change; removing a unit keeps my
-- past progress (attempts), which shows again if I add the unit back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

create temp table u on commit drop as
  select u.position, u.id from public.units u join public.subjects s on s.id = u.subject_id
  where s.slug = 'physics' and u.position between 1 and 11;
grant select on u to authenticated;

-- An answer today in unit 2 for student 1 (past progress that must survive a removal).
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000092', s.id, (select id from u where position = 2), 'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000092', 'b0000000-0000-0000-0000-000000000092', 1,
        'Original stem text', '["a","b","c","d","e"]');
insert into public.practice_sets (id, user_id, unit_id)
values ('d0000000-0000-0000-0000-000000000092', '11111111-1111-1111-1111-111111111111', (select id from u where position = 2));
insert into public.practice_set_items (id, set_id, position, question_id, version_id)
values ('e0000000-0000-0000-0000-000000000092', 'd0000000-0000-0000-0000-000000000092', 1,
        'b0000000-0000-0000-0000-000000000092', 'c0000000-0000-0000-0000-000000000092');
insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms)
values ('11111111-1111-1111-1111-111111111111', 'e0000000-0000-0000-0000-000000000092',
        'b0000000-0000-0000-0000-000000000092', 'c0000000-0000-0000-0000-000000000092',
        (select id from u where position = 2), 1, true, 1000);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select public.add_daily_target((select id from u where position = 2), 10);
select public.add_daily_target((select id from u where position = 3), 10);

-- AC1: − / + change the target in steps of 5 ---------------------------------------------
select lives_ok(
  $$ select public.set_daily_target((select id from u where position = 2), 15) $$,
  'a student raises a unit target by one step'
);
select is(
  (select daily_target::int from public.my_targets() where unit_position = 2), 15,
  'the new target is saved'
);
select throws_ok(
  $$ select public.set_daily_target((select id from u where position = 2), 4) $$,
  '22023', 'invalid_target', 'below 5 is refused'
);
select throws_ok(
  $$ select public.set_daily_target((select id from u where position = 2), 210) $$,
  '22023', 'invalid_target', 'above 200 is refused'
);
select throws_ok(
  $$ select public.set_daily_target((select id from u where position = 2), 17) $$,
  '22023', 'invalid_target', 'not a step of 5 is refused'
);
select throws_ok(
  $$ select public.set_daily_target((select id from u where position = 5), 10) $$,
  'P0002', 'target_not_found', 'a unit not on my list cannot be changed'
);

-- Another student can neither change nor remove my targets ---------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.set_daily_target((select id from u where position = 2), 50) $$,
  'P0002', 'target_not_found', 'another student cannot change my target'
);
select throws_ok(
  $$ select public.remove_daily_target((select id from u where position = 2)) $$,
  'P0002', 'target_not_found', 'another student cannot remove my unit'
);

-- AC2: remove after confirm; past progress is kept ------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select lives_ok(
  $$ select public.remove_daily_target((select id from u where position = 2)) $$,
  'a student removes a unit from their list'
);
select results_eq(
  $$ select unit_position::int from public.my_targets() $$,
  $$ values (3) $$,
  'the unit is gone from my list, the others stay'
);
select is(
  (select count(*)::int from public.attempts), 1,
  'my past answers in the removed unit are kept'
);
select public.add_daily_target((select id from u where position = 2), 10);
select is(
  (select done_today from public.my_targets() where unit_position = 2), 1,
  'adding the unit back shows today''s progress again'
);

select * from finish();
rollback;

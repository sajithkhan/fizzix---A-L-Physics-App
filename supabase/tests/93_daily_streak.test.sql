-- ST-12 · Daily streak: a day counts with 5+ MCQs answered (Asia/Colombo days); the streak
-- is the run of such days ending today (or yesterday, while today is not done yet); a missed
-- day resets it; only my own answers count.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000093', s.id, u.id, 'ta', 1, 'ai_variant'
from public.subjects s join public.units u on u.subject_id = s.id and u.position = 1
where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000093', 'b0000000-0000-0000-0000-000000000093', 1,
        'Original stem text', '["a","b","c","d","e"]');

-- answer(user, days_ago, n): n answers at noon Sri Lanka time, days_ago days before today.
create function pg_temp.answer(p_user uuid, p_days_ago integer, p_n integer) returns void
language plpgsql as $$
declare
  v_set uuid := gen_random_uuid();
  v_at timestamptz := (((now() at time zone 'Asia/Colombo')::date - p_days_ago) + time '12:00')
                      at time zone 'Asia/Colombo';
  v_item uuid;
begin
  insert into public.practice_sets (id, user_id, unit_id)
  select v_set, p_user, q.unit_id from public.questions q where q.id = 'b0000000-0000-0000-0000-000000000093';
  for i in 1..p_n loop
    v_item := gen_random_uuid();
    insert into public.practice_set_items (id, set_id, position, question_id, version_id)
    values (v_item, v_set, i, 'b0000000-0000-0000-0000-000000000093', 'c0000000-0000-0000-0000-000000000093');
    insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms, answered_at)
    select p_user, v_item, q.id, 'c0000000-0000-0000-0000-000000000093', q.unit_id, 1, true, 1000, v_at
    from public.questions q where q.id = 'b0000000-0000-0000-0000-000000000093';
  end loop;
end;
$$;

create function pg_temp.streak_of(p_user uuid) returns integer
language plpgsql as $$
declare v integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
  set local role authenticated;
  select public.my_streak() into v;
  reset role;
  return v;
end;
$$;

select is(pg_temp.streak_of('11111111-1111-1111-1111-111111111111'), 0, 'no answers: no streak');

-- 3 and 2 days ago (5 each), then yesterday only 4: the run is broken.
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 3, 5);
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 2, 5);
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 1, 4);
select is(pg_temp.streak_of('11111111-1111-1111-1111-111111111111'), 0,
  'missing a day (only 4 yesterday) resets the streak to 0');

-- One more yesterday makes 5: a 3-day run up to yesterday; today not done yet still shows it.
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 1, 1);
select is(pg_temp.streak_of('11111111-1111-1111-1111-111111111111'), 3,
  'while today is not done, the streak shows the run up to yesterday');

-- Today: 4 answers do not count yet, the 5th does.
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 0, 4);
select is(pg_temp.streak_of('11111111-1111-1111-1111-111111111111'), 3,
  'today counts only from the 5th answer');
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 0, 1);
select is(pg_temp.streak_of('11111111-1111-1111-1111-111111111111'), 4,
  'five answers today extend the streak to 4 days');

-- Another student sees only their own streak.
select is(pg_temp.streak_of('22222222-2222-2222-2222-222222222222'), 0,
  'another student''s answers do not count');

select ok(not has_function_privilege('anon', 'public.my_streak()', 'execute'),
  'anon cannot call my_streak');

select * from finish();
rollback;

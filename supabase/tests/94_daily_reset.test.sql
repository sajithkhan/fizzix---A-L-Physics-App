-- ST-13 · Targets reset every day: at 00:00 Sri Lanka time each unit's done count is 0
-- again and the targets stay; the day that ended is saved to daily_history.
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

insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000094', s.id, (select id from u where position = 2), 'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000094', 'b0000000-0000-0000-0000-000000000094', 1,
        'Original stem text', '["a","b","c","d","e"]');

-- answer(user, unit position, at, n)
create function pg_temp.answer(p_user uuid, p_pos integer, p_at timestamptz, p_n integer) returns void
language plpgsql as $$
declare
  v_set uuid := gen_random_uuid();
  v_unit uuid := (select id from u where position = p_pos);
  v_item uuid;
begin
  insert into public.practice_sets (id, user_id, unit_id) values (v_set, p_user, v_unit);
  for i in 1..p_n loop
    v_item := gen_random_uuid();
    insert into public.practice_set_items (id, set_id, position, question_id, version_id)
    values (v_item, v_set, i, 'b0000000-0000-0000-0000-000000000094', 'c0000000-0000-0000-0000-000000000094');
    insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms, answered_at)
    values (p_user, v_item, 'b0000000-0000-0000-0000-000000000094', 'c0000000-0000-0000-0000-000000000094',
            v_unit, 1, true, 1000, p_at);
  end loop;
end;
$$;

-- Sri Lanka midnight today, and times around it.
create temp table t on commit drop as
  select ((now() at time zone 'Asia/Colombo')::date)::timestamp at time zone 'Asia/Colombo' as midnight;
grant select on t to authenticated;

-- Student 1: targets on units 2 and 3 (set up yesterday), 7 answers in unit 2 yesterday
-- evening (23:59), 2 answers in unit 2 just after midnight, 4 in unit 5 (no target) yesterday.
insert into public.daily_targets (user_id, unit_id, daily_target, created_at) values
  ('11111111-1111-1111-1111-111111111111', (select id from u where position = 2), 10, now() - interval '3 days'),
  ('11111111-1111-1111-1111-111111111111', (select id from u where position = 3), 20, now() - interval '3 days');
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 2, (select midnight from t) - interval '1 minute', 7);
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 2, (select midnight from t) + interval '1 minute', 2);
select pg_temp.answer('11111111-1111-1111-1111-111111111111', 5, (select midnight from t) - interval '3 hours', 4);

-- AC1: done counts start again at 0 at midnight; targets stay --------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select results_eq(
  $$ select unit_position::int, daily_target::int, done_today from public.my_targets() order by unit_position $$,
  $$ values (2, 10, 2), (3, 20, 0) $$,
  'after midnight only today''s answers count, and the targets are unchanged'
);
reset role;

-- AC2: the day that ended is saved -------------------------------------------------------------
select is(
  public.snapshot_daily_history(((now() at time zone 'Asia/Colombo')::date - 1)),
  3, 'yesterday is saved: two units with targets and one unit answered without a target'
);
select results_eq(
  $$ select u.position::int, h.answered, h.daily_target::int
     from public.daily_history h join u on u.id = h.unit_id
     where h.user_id = '11111111-1111-1111-1111-111111111111' order by u.position $$,
  $$ values (2, 7, 10), (3, 0, 20), (5, 4, null::int) $$,
  'history keeps yesterday''s answers per unit (not today''s) and the target at the time'
);
select is(
  (select distinct day from public.daily_history),
  (now() at time zone 'Asia/Colombo')::date - 1,
  'the rows are dated with the Sri Lanka day that ended'
);
select lives_ok(
  $$ select public.snapshot_daily_history(((now() at time zone 'Asia/Colombo')::date - 1)) $$,
  'running the job again for the same day is safe'
);
select is((select count(*)::int from public.daily_history), 3, 'and does not add rows twice');

-- Default argument = the day that just ended.
select is(
  public.snapshot_daily_history(), 3, 'with no date, the job saves yesterday'
);

-- Privacy and safety ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((select count(*)::int from public.daily_history), 0, 'students see only their own history');
select throws_ok(
  $$ select public.snapshot_daily_history() $$,
  '42501', null, 'students cannot run the nightly job'
);
select throws_ok(
  $$ insert into public.daily_history (user_id, day, unit_id, answered)
     values ('22222222-2222-2222-2222-222222222222', current_date, (select id from u where position = 1), 99) $$,
  '42501', null, 'students cannot write history'
);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((select count(*)::int from public.daily_history), 3, 'a student reads their own history');
reset role;

create function pg_temp.nightly_job_ok() returns boolean
language plpgsql as $$
declare v boolean;
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    return true; -- plain local Postgres without pg_cron: only the schedule is skipped
  end if;
  execute $q$ select exists (select 1 from cron.job
                             where jobname = 'fizzix-daily-history' and schedule = '35 18 * * *') $q$
    into v;
  return v;
end;
$$;
select ok(pg_temp.nightly_job_ok(),
  'the nightly job is scheduled for 00:05 Sri Lanka time where pg_cron exists');

select * from finish();
rollback;

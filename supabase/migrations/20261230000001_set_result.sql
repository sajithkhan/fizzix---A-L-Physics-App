-- ST-35 · See my set result as a game score (Screen 10).
--
-- When a practice set is finished, finish_practice_set works out the result on the server and
-- stores it once: score, time, 0-3 stars, XP earned and the student's level. Nothing comes from
-- the phone: the time is the server's (set made -> last answer recorded), and each question's
-- time for the speed bonus is the gap between two recorded answers.
--
--   XP     10 for each correct answer (xp_per_correct)
--          + speed bonus: 2 for each correct answer given within 60 s (speed_bonus_per_answer,
--          speed_bonus_seconds), at most 20 a set (speed_bonus_max). Per answer, not per set,
--          so many small sets earn no more than one big one.
--   Stars  by share of correct answers: 90 % -> 3, 70 % -> 2, 50 % -> 1 (9-10, 7-8, 5-6 of 10).
--   Level  1 + total XP / xp_per_level (200).
--
-- The answers to wrong questions are already recorded, so sending their correct option and
-- explanation with the result is allowed (they came with submit_answer too).

insert into public.app_config (key, value, is_public) values
  ('xp_per_correct', '10', true),
  ('speed_bonus_per_answer', '2', true),
  ('speed_bonus_seconds', '60', true),
  ('speed_bonus_max', '20', true),
  ('xp_per_level', '200', true)
on conflict (key) do nothing;

-- One result per finished practice set. Written only by finish_practice_set; never changed.
create table public.set_results (
  set_id uuid primary key references public.practice_sets (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  correct smallint not null check (correct >= 0),
  total smallint not null check (total > 0 and correct <= total),
  seconds integer not null check (seconds >= 0),
  stars smallint not null check (stars between 0 and 3),
  correct_xp integer not null check (correct_xp >= 0),
  speed_xp integer not null check (speed_xp >= 0),
  created_at timestamptz not null default now()
);
create index set_results_user_idx on public.set_results (user_id, created_at desc);

alter table public.set_results enable row level security;
create policy "own set results readable" on public.set_results for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.set_results from anon, authenticated;
grant select on public.set_results to authenticated;

-- A student's XP so far and the level it gives.
create or replace function private.level_of(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with t as (
    select coalesce(sum(r.correct_xp + r.speed_xp), 0)::integer as xp,
           greatest(private.config_int('xp_per_level', 200), 1) as per
    from public.set_results r where r.user_id = p_user
  )
  select jsonb_build_object(
    'total_xp', t.xp,
    'level', 1 + t.xp / t.per,
    'level_xp', t.xp % t.per,
    'xp_per_level', t.per
  ) from t;
$$;
revoke all on function private.level_of(uuid) from public, anon, authenticated;

-- The result of a set, built from what is stored (the same answer every time it is asked).
create or replace function private.set_result_json(p_set_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'set_id', r.set_id,
    'correct', r.correct,
    'total', r.total,
    'seconds', r.seconds,
    'stars', r.stars,
    'xp', jsonb_build_object('correct', r.correct_xp, 'speed', r.speed_xp,
                             'total', r.correct_xp + r.speed_xp),
    'level', private.level_of(r.user_id),
    'wrong', coalesce((
      select jsonb_agg(jsonb_build_object(
               'item_id', i.id,
               'position', i.position,
               'selected_option', a.selected_option,
               'correct_option', k.correct_option,
               'explanation', k.explanation
             ) order by i.position)
      from public.practice_set_items i
      join public.attempts a on a.set_item_id = i.id
      join public.question_keys k on k.version_id = a.version_id
      where i.set_id = r.set_id and not a.is_correct
    ), '[]'::jsonb)
  )
  from public.set_results r where r.set_id = p_set_id;
$$;
revoke all on function private.set_result_json(uuid) from public, anon, authenticated;

create or replace function public.finish_practice_set(p_set_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set public.practice_sets;
  v_total integer;
  v_answered integer;
  v_correct integer;
  v_fast integer;
  v_last timestamptz;
  v_pct numeric;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_set from public.practice_sets s
  where s.id = p_set_id and s.user_id = v_user and s.kind = 'practice'
  for update;
  if not found then
    raise exception 'unknown_set' using errcode = '22023';
  end if;

  -- Asked again (a retry, or the app reopened): the stored result, no new XP.
  if exists (select 1 from public.set_results r where r.set_id = p_set_id) then
    return private.set_result_json(p_set_id);
  end if;

  perform private.check_rate_limit('finish_practice_set', private.config_int('practice_sets_per_hour', 60), 3600);

  select count(*), count(a.id), count(*) filter (where a.is_correct), max(a.answered_at)
    into v_total, v_answered, v_correct, v_last
  from public.practice_set_items i
  left join public.attempts a on a.set_item_id = i.id
  where i.set_id = p_set_id;

  if v_total = 0 or v_answered < v_total then
    raise exception 'set_not_finished' using errcode = '22023';
  end if;

  -- Each answer's time: from the previous recorded answer (or the set being made) to this one.
  select count(*) filter (where g.is_correct and g.gap <= make_interval(secs => private.config_int('speed_bonus_seconds', 60)))
    into v_fast
  from (
    select a.is_correct,
           a.answered_at - coalesce(lag(a.answered_at) over (order by a.answered_at), v_set.created_at) as gap
    from public.practice_set_items i
    join public.attempts a on a.set_item_id = i.id
    where i.set_id = p_set_id
  ) g;

  v_pct := v_correct::numeric / v_total;

  insert into public.set_results (set_id, user_id, correct, total, seconds, stars, correct_xp, speed_xp)
  values (
    p_set_id, v_user, v_correct, v_total,
    greatest(0, floor(extract(epoch from (v_last - v_set.created_at))))::integer,
    case when v_pct >= 0.9 then 3 when v_pct >= 0.7 then 2 when v_pct >= 0.5 then 1 else 0 end,
    v_correct * private.config_int('xp_per_correct', 10),
    least(v_fast * private.config_int('speed_bonus_per_answer', 2), private.config_int('speed_bonus_max', 20))
  );

  update public.practice_sets set completed_at = now() where id = p_set_id;

  return private.set_result_json(p_set_id);
end;
$$;
revoke all on function public.finish_practice_set(uuid) from public, anon;
grant execute on function public.finish_practice_set(uuid) to authenticated;

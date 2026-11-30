-- ST-13 · Targets reset every day (Screen 2, server job).
--
-- Reset: nothing to reset. A unit's "done" count is always the answers since 00:00
-- Asia/Colombo (my_targets, ST-08), so it is 0 again at midnight while the targets stay.
--
-- History: daily_history keeps, per student, day and unit, how many MCQs were answered and
-- the daily target at the time. snapshot_daily_history() writes one day and is safe to run
-- again (it overwrites that day). pg_cron runs it every night at 00:05 Sri Lanka time for
-- the day that just ended. Streaks (ST-12) and reports read it later.

create table public.daily_history (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  unit_id uuid not null references public.units (id) on delete cascade,
  answered integer not null check (answered >= 0),
  daily_target smallint check (daily_target is null or daily_target between 5 and 200),
  primary key (user_id, day, unit_id)
);
create index daily_history_user_day_idx on public.daily_history (user_id, day desc);

alter table public.daily_history enable row level security;
create policy "own history readable" on public.daily_history for select to authenticated
  using (user_id = (select auth.uid()));
-- Written only by the nightly job (security definer); students read their own rows.
grant select on public.daily_history to authenticated;

create or replace function public.snapshot_daily_history(
  p_day date default ((now() at time zone 'Asia/Colombo')::date - 1)
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := p_day::timestamp at time zone 'Asia/Colombo';
  v_end timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Colombo';
  v_rows integer;
begin
  if p_day is null then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  insert into public.daily_history (user_id, day, unit_id, answered, daily_target)
  select coalesce(a.user_id, t.user_id), p_day, coalesce(a.unit_id, t.unit_id),
         coalesce(a.answered, 0), t.daily_target
  from (
    select x.user_id, x.unit_id, count(*)::integer as answered
    from public.attempts x
    where x.answered_at >= v_start and x.answered_at < v_end
    group by x.user_id, x.unit_id
  ) a
  full join (
    select y.user_id, y.unit_id, y.daily_target
    from public.daily_targets y
    where y.created_at < v_end
  ) t on t.user_id = a.user_id and t.unit_id = a.unit_id
  on conflict (user_id, day, unit_id) do update
    set answered = excluded.answered, daily_target = excluded.daily_target;
  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.snapshot_daily_history(date) from public, anon, authenticated;
grant execute on function public.snapshot_daily_history(date) to service_role;

-- Nightly at 00:05 Asia/Colombo = 18:35 UTC. Hosted Supabase has pg_cron; a plain local
-- Postgres may not, and then only the schedule is skipped (tests call the function).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'fizzix-daily-history',
      '35 18 * * *',
      'select public.snapshot_daily_history()'
    );
  end if;
end;
$$;

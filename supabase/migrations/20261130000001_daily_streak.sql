-- ST-12 · Daily streak (Screen 2, Home).
--
-- my_streak(): days in a row, ending today, on which I answered at least 5 MCQs (days are
-- Asia/Colombo). Today counts once it reaches 5; until then the streak still shows the run
-- up to yesterday, so it does not drop to 0 every morning. Missing a whole day resets it.
-- Runs as the student: RLS limits attempts to my own rows. Looks back at most 400 days.
-- The 5-a-day rule is mirrored in @fizzix/shared (STREAK_MIN_PER_DAY).

create or replace function public.my_streak()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  with days as (
    select (a.answered_at at time zone 'Asia/Colombo')::date as d
    from public.attempts a
    where a.user_id = (select auth.uid())
      and a.answered_at >= now() - interval '400 days'
    group by 1
    having count(*) >= 5
  ),
  today as (
    select (now() at time zone 'Asia/Colombo')::date as t
  ),
  anchor as (
    select case when exists (select 1 from days, today where days.d = today.t)
                then today.t else today.t - 1 end as a
    from today
  ),
  ranked as (
    select d, row_number() over (order by d desc) as rn
    from days, anchor
    where d <= anchor.a
  )
  select count(*)::integer
  from ranked, anchor
  where ranked.d = anchor.a - (ranked.rn - 1)::integer;
$$;

revoke all on function public.my_streak() from public, anon;
grant execute on function public.my_streak() to authenticated;

-- ST-67 · Weekly squad league (Screen 18). ADR-0061.
--
-- A weekly table ranks squads of one medium by their best-10 average. A member's weekly score
-- is the rank points (ST-63) they earned this week from answers (practice, model papers,
-- squad battles) and the Fizzle, counted only from when they joined the squad, so a student
-- cannot carry a week's points from squad to squad. A squad's score is the sum of its best 10
-- member scores divided by 10: empty places count as 0, so a squad of 2 strong players does
-- not beat a squad of 10 active ones, and a squad of 40 does not win just by size.
--
-- The week runs Monday 00:00 to Monday 00:00, Asia/Colombo. When a week is over, the first
-- league call afterwards stores its top 3 squads of each medium as badges. Squads have no
-- chat: members can only cheer their squad with three fixed reactions.

insert into public.app_config (key, value, is_public) values
  ('squad_league_best_of', '10', true),
  ('squad_league_table_size', '20', false),
  ('squad_league_badge_weeks', '12', false),
  ('squad_league_reads_per_hour', '120', false),
  ('squad_cheers_per_hour', '60', false)
on conflict (key) do nothing;

-- Weekly sums read rank points by student and time.
create index if not exists rank_points_user_created_idx on public.rank_points (user_id, created_at);

-- The Monday (Colombo) of the week a moment belongs to.
create or replace function private.league_week(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('week', p_at at time zone 'Asia/Colombo')::date
$$;
revoke all on function private.league_week(timestamptz) from public, anon, authenticated;

create or replace function private.league_week_start(p_week date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_week::timestamp at time zone 'Asia/Colombo'
$$;
revoke all on function private.league_week_start(date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Stored results: which weeks are settled, and the top 3 badges.
-- ---------------------------------------------------------------------------
create table public.squad_league_weeks (
  week date not null,
  locale_code text not null references public.locales (code),
  settled_at timestamptz not null default now(),
  primary key (week, locale_code)
);

create table public.squad_league_badges (
  id uuid primary key default gen_random_uuid(),
  week date not null,
  locale_code text not null references public.locales (code),
  squad_id uuid not null references public.squads (id) on delete cascade,
  place smallint not null check (place between 1 and 3),
  score numeric(8, 1) not null check (score > 0),
  created_at timestamptz not null default now(),
  unique (week, locale_code, place),
  unique (week, squad_id)
);
create index squad_league_badges_squad_idx on public.squad_league_badges (squad_id, week desc);

-- Cheers: one of each kind per member per week, toggled.
create table public.squad_cheers (
  squad_id uuid not null references public.squads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  week date not null,
  kind text not null check (kind in ('fire', 'clap', 'trophy')),
  created_at timestamptz not null default now(),
  primary key (squad_id, user_id, week, kind)
);
create index squad_cheers_week_idx on public.squad_cheers (squad_id, week);

-- Read and written only through the league functions.
alter table public.squad_league_weeks enable row level security;
alter table public.squad_league_badges enable row level security;
alter table public.squad_cheers enable row level security;
revoke all on public.squad_league_weeks from anon, authenticated;
revoke all on public.squad_league_badges from anon, authenticated;
revoke all on public.squad_cheers from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The table for one week and medium: every squad with a score above 0, best first.
-- Ties share no place: the earlier-created squad goes first, so places are stable.
-- ---------------------------------------------------------------------------
create or replace function private.league_table(p_week date, p_locale text)
returns table (squad_id uuid, name text, score numeric, place integer)
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select private.league_week_start(p_week) as starts,
           private.league_week_start(p_week + 7) as ends,
           private.config_int('squad_league_best_of', 10) as best_of
  ),
  member_points as (
    select m.squad_id, m.user_id,
           coalesce((
             select sum(rp.points)
             from public.rank_points rp
             where rp.user_id = m.user_id
               and rp.source in ('answer', 'fizzle')
               and rp.created_at >= greatest(b.starts, m.joined_at)
               and rp.created_at < b.ends
           ), 0) as points
    from public.squad_members m
    join public.squads s on s.id = m.squad_id
    cross join bounds b
    where s.locale_code = p_locale
  ),
  ranked as (
    select mp.squad_id, mp.points,
           row_number() over (partition by mp.squad_id order by mp.points desc) as n
    from member_points mp
  ),
  scores as (
    select r.squad_id, round(sum(r.points)::numeric / (select best_of from bounds), 1) as score
    from ranked r
    where r.n <= (select best_of from bounds)
    group by r.squad_id
  )
  select s.id, s.name::text, sc.score,
         (row_number() over (order by sc.score desc, s.created_at, s.id))::integer
  from scores sc
  join public.squads s on s.id = sc.squad_id
  where sc.score > 0
$$;
revoke all on function private.league_table(date, text) from public, anon, authenticated;

-- Stores last week's top 3 for a medium, once. Safe to call from any request.
create or replace function private.settle_league_week(p_locale text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date := private.league_week(now()) - 7;
begin
  insert into public.squad_league_weeks (week, locale_code)
  values (v_week, p_locale)
  on conflict do nothing;
  if not found then
    return;
  end if;
  insert into public.squad_league_badges (week, locale_code, squad_id, place, score)
  select v_week, p_locale, t.squad_id, t.place, t.score
  from private.league_table(v_week, p_locale) t
  where t.place <= 3;
end;
$$;
revoke all on function private.settle_league_week(text) from public, anon, authenticated;

create or replace function private.squad_cheers_json(p_squad uuid, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'counts', jsonb_build_object(
      'fire', count(*) filter (where c.kind = 'fire'),
      'clap', count(*) filter (where c.kind = 'clap'),
      'trophy', count(*) filter (where c.kind = 'trophy')),
    'mine', coalesce(jsonb_agg(c.kind order by c.kind) filter (where c.user_id = p_user), '[]'::jsonb))
  from public.squad_cheers c
  where c.squad_id = p_squad and c.week = private.league_week(now())
$$;
revoke all on function private.squad_cheers_json(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- get_squad_league: this week's table for a medium (default: my squad's medium, else my exam
-- medium), my squad's place and score, last week's top 3, my squad's badges and cheers.
-- ---------------------------------------------------------------------------
create or replace function public.get_squad_league(p_locale text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_squad public.squads;
  v_locale text;
  v_week date := private.league_week(now());
  v_size integer := private.config_int('squad_league_table_size', 20);
  v_table jsonb;
  v_mine jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('squad_league',
    private.config_int('squad_league_reads_per_hour', 120), 3600);

  select s.* into v_squad
  from public.squad_members m join public.squads s on s.id = m.squad_id
  where m.user_id = v_user;

  v_locale := coalesce(p_locale, v_squad.locale_code,
    (select p.locale_code from public.profiles p where p.id = v_user), 'ta');
  if not exists (select 1 from public.locales l where l.code = v_locale and l.is_active) then
    raise exception 'unknown_locale' using errcode = '22023';
  end if;

  perform private.settle_league_week(v_locale);

  select jsonb_agg(jsonb_build_object(
           'place', t.place, 'name', t.name, 'score', t.score,
           'is_mine', t.squad_id is not distinct from v_squad.id) order by t.place),
         (array_agg(jsonb_build_object('place', t.place, 'score', t.score))
            filter (where t.squad_id = v_squad.id))[1]
    into v_table, v_mine
  from private.league_table(v_week, v_locale) t;

  return jsonb_build_object(
    'locale', v_locale,
    'week_start', v_week,
    'ends_at', private.league_week_start(v_week + 7),
    'best_of', private.config_int('squad_league_best_of', 10),
    'rows', coalesce((
      select jsonb_agg(r order by (r->>'place')::int)
      from jsonb_array_elements(coalesce(v_table, '[]'::jsonb)) r
      where (r->>'place')::int <= v_size), '[]'::jsonb),
    'squad', case when v_squad.id is null then null else jsonb_build_object(
      'name', v_squad.name::text,
      'in_this_medium', v_squad.locale_code = v_locale,
      'place', v_mine->'place',
      'score', coalesce(v_mine->'score', '0'::jsonb),
      'badges', coalesce((
        select jsonb_agg(jsonb_build_object('week', b.week, 'place', b.place, 'score', b.score)
                         order by b.week desc)
        from (select * from public.squad_league_badges b
              where b.squad_id = v_squad.id
              order by b.week desc
              limit private.config_int('squad_league_badge_weeks', 12)) b), '[]'::jsonb),
      'cheers', private.squad_cheers_json(v_squad.id, v_user)) end,
    'last_week', coalesce((
      select jsonb_agg(jsonb_build_object(
               'place', b.place, 'name', s.name::text, 'score', b.score,
               'is_mine', b.squad_id is not distinct from v_squad.id) order by b.place)
      from public.squad_league_badges b join public.squads s on s.id = b.squad_id
      where b.week = v_week - 7 and b.locale_code = v_locale), '[]'::jsonb));
end;
$$;
revoke all on function public.get_squad_league(text) from public, anon;
grant execute on function public.get_squad_league(text) to authenticated;

-- ---------------------------------------------------------------------------
-- cheer_squad: toggle one of the three cheers for my squad this week. No free text anywhere.
-- ---------------------------------------------------------------------------
create or replace function public.cheer_squad(p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_squad uuid;
  v_week date := private.league_week(now());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_kind is null or p_kind not in ('fire', 'clap', 'trophy') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select m.squad_id into v_squad from public.squad_members m where m.user_id = v_user;
  if v_squad is null then
    raise exception 'not_in_squad' using errcode = 'P0002';
  end if;
  perform private.check_rate_limit('squad_cheer',
    private.config_int('squad_cheers_per_hour', 60), 3600);

  delete from public.squad_cheers c
  where c.squad_id = v_squad and c.user_id = v_user and c.week = v_week and c.kind = p_kind;
  if not found then
    insert into public.squad_cheers (squad_id, user_id, week, kind)
    values (v_squad, v_user, v_week, p_kind);
  end if;
  return private.squad_cheers_json(v_squad, v_user);
end;
$$;
revoke all on function public.cheer_squad(text) from public, anon;
grant execute on function public.cheer_squad(text) to authenticated;

-- ST-63 · Ranks and monthly seasons (Screen 16, ADR-0057).
--
-- Ranks Bronze, Silver, Gold, Diamond and Newton (rank_tiers: data, white-label). Points are
-- counted only on the server, from what the server already records:
--   * a right answer (attempts)                         +10  (rank_points_correct)
--   * a level 3 question answered right                 +5   (rank_points_hard)
--   * today's Fizzle right (fizzle_plays)               +20  (rank_points_fizzle)
--   * a challenge win: a friend who played my challenge
--     finished behind me (challenge_plays)              +30  (rank_points_challenge_win),
--     once per challenge and at most 3 a day (rank_challenge_wins_per_day)
-- Each award is a row in rank_points, unique per source, so nothing counts twice.
--
-- A season is one calendar month (Asia/Colombo). A student's season starts lazily at their
-- first point or first look: they start at the lowest points of the rank one below where they
-- ended their last season (one rank lower for every season since), so staying active matters.
-- No cron job.

insert into public.app_config (key, value) values
  ('rank_points_correct', '10'),
  ('rank_points_hard', '5'),
  ('rank_points_fizzle', '20'),
  ('rank_points_challenge_win', '30'),
  ('rank_challenge_wins_per_day', '3')
on conflict (key) do nothing;

create table public.rank_tiers (
  slug text primary key check (slug ~ '^[a-z][a-z_]{1,29}$'),
  name text not null check (length(name) between 2 and 30),
  min_points integer not null unique check (min_points >= 0),
  colour text not null check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  position smallint not null unique
);
alter table public.rank_tiers enable row level security;
create policy "anyone reads rank tiers" on public.rank_tiers for select to anon, authenticated using (true);
revoke all on public.rank_tiers from anon, authenticated;
grant select on public.rank_tiers to anon, authenticated;

insert into public.rank_tiers (slug, name, min_points, colour, position) values
  ('bronze', 'Bronze', 0, '#C2410C', 1),
  ('silver', 'Silver', 300, '#94A3B8', 2),
  ('gold', 'Gold', 800, '#FBBF24', 3),
  ('diamond', 'Diamond', 1500, '#60A5FA', 4),
  ('newton', 'Newton', 2500, '#7C3AED', 5);

create table public.rank_seasons (
  user_id uuid not null references public.profiles (id) on delete cascade,
  season date not null check (extract(day from season) = 1),
  start_points integer not null check (start_points >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, season)
);
create table public.rank_points (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  season date not null,
  source text not null check (source in ('answer', 'fizzle', 'challenge_win')),
  source_id uuid not null,
  points integer not null check (points > 0),
  created_at timestamptz not null default now(),
  unique (source, source_id),
  foreign key (user_id, season) references public.rank_seasons (user_id, season) on delete cascade
);
create index rank_points_user_season_idx on public.rank_points (user_id, season);

-- Read only through get_my_rank and the cards: no direct access.
alter table public.rank_seasons enable row level security;
alter table public.rank_points enable row level security;
revoke all on public.rank_seasons from anon, authenticated;
revoke all on public.rank_points from anon, authenticated;

-- The season (first day of the Colombo month) a moment belongs to.
create or replace function private.rank_season(p_at timestamptz default now())
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', p_at at time zone 'Asia/Colombo')::date
$$;
revoke all on function private.rank_season(timestamptz) from public, anon, authenticated;

-- The tier for a number of points.
create or replace function private.rank_tier(p_points integer)
returns public.rank_tiers
language sql
stable
security definer
set search_path = ''
as $$
  select t.* from public.rank_tiers t
  where t.min_points <= greatest(coalesce(p_points, 0), 0)
  order by t.min_points desc limit 1
$$;
revoke all on function private.rank_tier(integer) from public, anon, authenticated;

-- Where a season starts for me: one rank below where my last season ended, one more rank lower
-- for each further season I missed (0 points if I have never played a season).
create or replace function private.season_start_points(p_user uuid, p_season date)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_prev public.rank_seasons;
  v_final integer;
  v_gap integer;
  v_start integer;
begin
  select * into v_prev from public.rank_seasons s
  where s.user_id = p_user and s.season < p_season order by s.season desc limit 1;
  if not found then
    return 0;
  end if;
  select v_prev.start_points + coalesce(sum(p.points), 0)::integer into v_final
  from public.rank_points p where p.user_id = p_user and p.season = v_prev.season;
  v_gap := ((extract(year from p_season) * 12 + extract(month from p_season))
          - (extract(year from v_prev.season) * 12 + extract(month from v_prev.season)))::integer;
  select t.min_points into v_start from public.rank_tiers t
  where t.position <= greatest((private.rank_tier(v_final)).position - v_gap, 1)
  order by t.position desc limit 1;
  return coalesce(v_start, 0);
end;
$$;
revoke all on function private.season_start_points(uuid, date) from public, anon, authenticated;

-- My season row, made on first use.
create or replace function private.ensure_rank_season(p_user uuid, p_season date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.rank_seasons s where s.user_id = p_user and s.season = p_season) then
    insert into public.rank_seasons (user_id, season, start_points)
    values (p_user, p_season, private.season_start_points(p_user, p_season))
    on conflict (user_id, season) do nothing;
  end if;
end;
$$;
revoke all on function private.ensure_rank_season(uuid, date) from public, anon, authenticated;

create or replace function private.award_rank_points(p_user uuid, p_source text, p_source_id uuid, p_points integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season date := private.rank_season();
begin
  if p_user is null or coalesce(p_points, 0) <= 0 then
    return;
  end if;
  perform private.ensure_rank_season(p_user, v_season);
  insert into public.rank_points (user_id, season, source, source_id, points)
  values (p_user, v_season, p_source, p_source_id, p_points)
  on conflict (source, source_id) do nothing;
end;
$$;
revoke all on function private.award_rank_points(uuid, text, uuid, integer) from public, anon, authenticated;

-- My points this season (without making a season row).
create or replace function private.rank_points_now(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.start_points from public.rank_seasons s
                   where s.user_id = p_user and s.season = private.rank_season()), 0)
       + coalesce((select sum(p.points)::integer from public.rank_points p
                   where p.user_id = p_user and p.season = private.rank_season()), 0)
$$;
revoke all on function private.rank_points_now(uuid) from public, anon, authenticated;

-- The rank shown on cards (challenge and share pages): name and colour only. A student with
-- no season row yet is shown the rank they will start this season with.
create or replace function private.rank_badge(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_user is null then null else (
    select jsonb_build_object('slug', t.slug, 'name', t.name, 'colour', t.colour)
    from private.rank_tier(
      case when exists (select 1 from public.rank_seasons s
                        where s.user_id = p_user and s.season = private.rank_season())
           then private.rank_points_now(p_user)
           else private.season_start_points(p_user, private.rank_season()) end) t)
  end
$$;
revoke all on function private.rank_badge(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Where points come from
-- ---------------------------------------------------------------------------
create or replace function private.rank_on_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_difficulty smallint;
begin
  if new.is_correct then
    select q.difficulty into v_difficulty from public.questions q where q.id = new.question_id;
    perform private.award_rank_points(new.user_id, 'answer', new.id,
      private.config_int('rank_points_correct', 10)
      + case when v_difficulty = 3 then private.config_int('rank_points_hard', 5) else 0 end);
  end if;
  return null;
end;
$$;
revoke all on function private.rank_on_attempt() from public, anon, authenticated;
create trigger attempts_rank_points after insert on public.attempts
  for each row execute function private.rank_on_attempt();

create or replace function private.rank_on_fizzle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.finished_at is not null and old.finished_at is null and new.is_correct then
    perform private.award_rank_points(new.user_id, 'fizzle', new.id,
      private.config_int('rank_points_fizzle', 20));
  end if;
  return null;
end;
$$;
revoke all on function private.rank_on_fizzle() from public, anon, authenticated;
create trigger fizzle_plays_rank_points after update on public.fizzle_plays
  for each row execute function private.rank_on_fizzle();

-- A friend finished my challenge behind me: I won it (once per challenge, a few a day).
create or replace function private.rank_on_challenge_play()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges;
  v_today integer;
begin
  if new.finished_at is null or old.finished_at is not null or new.score is null then
    return null;
  end if;
  select * into v_challenge from public.challenges c where c.id = new.challenge_id;
  if v_challenge.id is null
     or not (new.score < v_challenge.score
             or (new.score = v_challenge.score and new.seconds > v_challenge.seconds)) then
    return null;
  end if;
  select count(*) into v_today from public.rank_points p
  where p.user_id = v_challenge.user_id and p.source = 'challenge_win'
    and (p.created_at at time zone 'Asia/Colombo')::date = (now() at time zone 'Asia/Colombo')::date;
  if v_today >= private.config_int('rank_challenge_wins_per_day', 3) then
    return null;
  end if;
  perform private.award_rank_points(v_challenge.user_id, 'challenge_win', v_challenge.id,
    private.config_int('rank_points_challenge_win', 30));
  return null;
end;
$$;
revoke all on function private.rank_on_challenge_play() from public, anon, authenticated;
create trigger challenge_plays_rank_points after update on public.challenge_plays
  for each row execute function private.rank_on_challenge_play();

-- ---------------------------------------------------------------------------
-- get_my_rank: my rank screen (Screen 16)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_rank()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_season date := private.rank_season();
  v_points integer;
  v_tier public.rank_tiers;
  v_next public.rank_tiers;
  v_ends timestamptz := ((v_season + interval '1 month')::timestamp at time zone 'Asia/Colombo');
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.ensure_rank_season(v_user, v_season);
  v_points := private.rank_points_now(v_user);
  v_tier := private.rank_tier(v_points);
  select * into v_next from public.rank_tiers t where t.min_points > v_points order by t.min_points limit 1;

  return jsonb_build_object(
    'season', v_season,
    'season_ends_at', v_ends,
    'days_left', greatest(ceil(extract(epoch from (v_ends - now())) / 86400.0)::integer, 0),
    'points', v_points,
    'tier', jsonb_build_object('slug', v_tier.slug, 'name', v_tier.name, 'colour', v_tier.colour,
                               'min_points', v_tier.min_points),
    'next', case when v_next.slug is null then null else
              jsonb_build_object('slug', v_next.slug, 'name', v_next.name, 'colour', v_next.colour,
                                 'min_points', v_next.min_points) end,
    'tiers', (select jsonb_agg(jsonb_build_object('slug', t.slug, 'name', t.name, 'colour', t.colour,
                                                  'min_points', t.min_points) order by t.position desc)
              from public.rank_tiers t),
    'rules', jsonb_build_object(
      'correct', private.config_int('rank_points_correct', 10),
      'hard', private.config_int('rank_points_hard', 5),
      'fizzle', private.config_int('rank_points_fizzle', 20),
      'challenge_win', private.config_int('rank_points_challenge_win', 30))
  );
end;
$$;
revoke all on function public.get_my_rank() from public, anon;
grant execute on function public.get_my_rank() to authenticated;

-- ---------------------------------------------------------------------------
-- The rank on challenge and share cards
-- ---------------------------------------------------------------------------
create or replace function public.get_challenge(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_brand public.brand_config;
  v_challenge public.challenges;
  v_first text;
  v_medium text;
  v_names jsonb;
begin
  select * into v_brand from public.brand_config b where b.is_default;

  if p_token is not null and p_token ~ '^[A-Za-z0-9_-]{22}$' then
    select * into v_challenge from public.challenges c where c.token = p_token;
  end if;
  if v_challenge.id is null or v_challenge.expires_at <= now() then
    return jsonb_build_object(
      'status', case when v_challenge.id is null then 'unknown' else 'expired' end,
      'app_name', v_brand.app_name,
      'download_url', v_brand.download_url
    );
  end if;

  -- First name only: the first word of the display name (no surname, username or phone).
  select nullif(split_part(btrim(coalesce(p.display_name, '')), ' ', 1), '') into v_first
  from public.profiles p where p.id = v_challenge.user_id;

  select min(q.locale_code) into v_medium
  from public.practice_set_items i
  join public.questions q on q.id = i.question_id
  where i.set_id = v_challenge.set_id;

  select u.names into v_names from public.units u where u.id = v_challenge.unit_id;

  return jsonb_build_object(
    'status', 'open',
    'app_name', v_brand.app_name,
    'download_url', v_brand.download_url,
    'sender', v_first,
    'sender_rank', private.rank_badge(v_challenge.user_id),
    'score', v_challenge.score,
    'total', v_challenge.total,
    'seconds', v_challenge.seconds,
    'unit', v_names,
    'medium', v_medium,
    'expires_at', v_challenge.expires_at
  );
end;
$$;
revoke all on function public.get_challenge(text) from public;
grant execute on function public.get_challenge(text) to anon, authenticated;

create or replace function public.get_fizzle_share(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_brand public.brand_config;
  v_play public.fizzle_plays;
  v_fizzle public.fizzles;
  v_first text;
  v_day_number integer;
begin
  select * into v_brand from public.brand_config b where b.is_default;

  if p_token is not null and p_token ~ '^[A-Za-z0-9_-]{22}$' then
    select * into v_play from public.fizzle_plays p where p.share_token = p_token;
  end if;
  if v_play.id is null or v_play.finished_at is null then
    return jsonb_build_object('status', 'unknown', 'app_name', v_brand.app_name,
                              'download_url', v_brand.download_url);
  end if;

  select * into v_fizzle from public.fizzles f where f.id = v_play.fizzle_id;
  select count(*)::integer into v_day_number
  from public.fizzles f where f.locale_code = v_fizzle.locale_code and f.day <= v_fizzle.day;

  -- First name only: the first word of the display name (no surname, username or phone).
  select nullif(split_part(btrim(coalesce(p.display_name, '')), ' ', 1), '') into v_first
  from public.profiles p where p.id = v_play.user_id;

  return jsonb_build_object(
    'status', 'open',
    'app_name', v_brand.app_name,
    'download_url', v_brand.download_url,
    'sender', v_first,
    'sender_rank', private.rank_badge(v_play.user_id),
    'day_number', v_day_number,
    'medium', v_fizzle.locale_code,
    'is_correct', v_play.is_correct,
    'timed_out', v_play.selected_option is null,
    'seconds', round(v_play.time_ms / 1000.0)::integer,
    'top_percent', private.fizzle_top_percent(v_play),
    'today', v_fizzle.day = private.fizzle_day()
  );
end;
$$;
revoke all on function public.get_fizzle_share(text) from public;
grant execute on function public.get_fizzle_share(text) to anon, authenticated;

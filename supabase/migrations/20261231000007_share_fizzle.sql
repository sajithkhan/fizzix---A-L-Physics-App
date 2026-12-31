-- ST-61 · Share my Fizzle result (ADR-0055).
-- After playing, "Share" gets a link for my play: https://<share host>/f/<token>. The token is
-- random and names only my play. The page behind it (and the app) shows my first name, the
-- day number, right or wrong, my time and my place among today's players: never the
-- question, the options or the answer.

alter table public.fizzle_plays
  add column share_token text unique check (share_token ~ '^[A-Za-z0-9_-]{22}$');

-- Top N % of a play among its Fizzle's finished plays (right answers first, then faster);
-- null for a wrong or late answer. Same rule as get_fizzle.
create or replace function private.fizzle_top_percent(p_play public.fizzle_plays)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_play.is_correct then
    greatest(1, ceil(100.0 * (count(*) filter (where p.is_correct and (p.time_ms < p_play.time_ms
                     or (p.time_ms = p_play.time_ms and p.started_at < p_play.started_at))) + 1)
                 / greatest(count(*), 1)))::integer
  end
  from public.fizzle_plays p where p.fizzle_id = p_play.fizzle_id and p.finished_at is not null;
$$;
revoke all on function private.fizzle_top_percent(public.fizzle_plays) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- share_fizzle: the link for today's finished play (the same link if asked again)
-- ---------------------------------------------------------------------------
create or replace function public.share_fizzle()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_play public.fizzle_plays;
  v_base text;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_play from public.fizzle_plays p
  where p.user_id = v_user and p.day = private.fizzle_day() for update;
  if not found or v_play.finished_at is null then
    raise exception 'not_played' using errcode = '22023';
  end if;

  select b.share_base_url into v_base from public.brand_config b where b.is_default;
  if v_base is null then
    raise exception 'internal' using errcode = 'P0001';
  end if;

  if v_play.share_token is null then
    perform private.check_rate_limit('share_fizzle', 20, 3600);
    update public.fizzle_plays p
    set share_token = rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=')
    where p.id = v_play.id
    returning * into v_play;
  end if;

  return jsonb_build_object('url', v_base || '/f/' || v_play.share_token);
end;
$$;
revoke all on function public.share_fizzle() from public, anon;
grant execute on function public.share_fizzle() to authenticated;

-- ---------------------------------------------------------------------------
-- get_fizzle_share: what a shared link shows, for anyone (signed in or not)
-- ---------------------------------------------------------------------------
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

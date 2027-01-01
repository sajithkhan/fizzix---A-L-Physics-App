-- ST-65 · Join a squad (Screen 17). ADR-0059.
--
-- A friend's invite link (share_base_url/s/<code>) or code shows the squad's name, its
-- captain's username and how many members it has, with a Join button. Joining needs Premium;
-- the server refuses the free plan with premium_required and the app opens Premium. A student
-- can leave their squad at any time (the captain too: the member who joined first takes over,
-- and the last one out closes the squad, as ST-64's trigger does).

insert into public.app_config (key, value, is_public) values
  ('squad_joins_per_hour', '20', false),
  ('squad_lookups_per_hour', '120', false)
on conflict (key) do nothing;

-- Whatever a friend typed ("pnd-a27", "PND A27") as the stored code, or null.
create or replace function private.squad_code(p_input text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when c ~ '^[A-HJ-NP-Z2-9]{6}$' then c end
  from (select upper(regexp_replace(coalesce(p_input, ''), '[\s-]', '', 'g')) as c) t
$$;
revoke all on function private.squad_code(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- get_squad_invite: what the link or code shows (signed in or not): the squad's name and
-- school tag, the captain's username and the member count. Nothing about other members.
-- ---------------------------------------------------------------------------
create or replace function public.get_squad_invite(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_brand public.brand_config;
  v_code text := private.squad_code(p_code);
  v_squad public.squads;
  v_mine uuid;
begin
  -- Signed-in lookups are counted, so codes cannot be tried one after another.
  if v_user is not null then
    perform private.check_rate_limit('squad_lookup', private.config_int('squad_lookups_per_hour', 120), 3600);
  end if;
  select * into v_brand from public.brand_config b where b.is_default;
  if v_code is not null then
    select * into v_squad from public.squads s where s.code = v_code;
  end if;
  if v_squad.id is null then
    return jsonb_build_object(
      'status', 'unknown',
      'app_name', v_brand.app_name,
      'download_url', v_brand.download_url
    );
  end if;

  if v_user is not null then
    select m.squad_id into v_mine from public.squad_members m where m.user_id = v_user;
  end if;

  return jsonb_build_object(
    'status', 'open',
    'app_name', v_brand.app_name,
    'download_url', v_brand.download_url,
    'code', v_squad.code,
    'name', v_squad.name::text,
    'school', v_squad.school,
    'captain', (select p.username::text from public.squad_members m
                join public.profiles p on p.id = m.user_id
                where m.squad_id = v_squad.id and m.role = 'captain'),
    'member_count', (select count(*) from public.squad_members m where m.squad_id = v_squad.id),
    -- For a signed-in student: am I already in it, or in another squad? Can my plan join?
    'me', case when v_user is null then null else jsonb_build_object(
      'in_this_squad', v_mine is not distinct from v_squad.id and v_mine is not null,
      'in_other_squad', v_mine is not null and v_mine <> v_squad.id,
      'can_join', coalesce(private.is_premium(v_user), false)
    ) end
  );
end;
$$;
revoke all on function public.get_squad_invite(text) from public;
grant execute on function public.get_squad_invite(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- join_squad: Premium only; one squad at a time. Joining my own squad again changes nothing.
-- ---------------------------------------------------------------------------
create or replace function public.join_squad(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_code text := private.squad_code(p_code);
  v_squad uuid;
  v_mine uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('join_squad', private.config_int('squad_joins_per_hour', 20), 3600);

  if v_code is not null then
    select s.id into v_squad from public.squads s where s.code = v_code;
  end if;
  if v_squad is null then
    raise exception 'unknown_squad' using errcode = 'P0002';
  end if;

  select m.squad_id into v_mine from public.squad_members m where m.user_id = v_user;
  if v_mine = v_squad then
    return jsonb_build_object('squad', private.squad_view(v_user),
      'can_create', coalesce(private.is_premium(v_user), false));
  end if;

  -- Entitlement is the server's call.
  if not coalesce(private.is_premium(v_user), false) then
    raise exception 'premium_required' using errcode = 'P0402';
  end if;
  if v_mine is not null then
    raise exception 'already_in_squad' using errcode = '23505';
  end if;

  begin
    insert into public.squad_members (squad_id, user_id, role) values (v_squad, v_user, 'member');
  exception
    when unique_violation then
      raise exception 'already_in_squad' using errcode = '23505';
    when foreign_key_violation then
      -- The squad closed a moment ago.
      raise exception 'unknown_squad' using errcode = 'P0002';
  end;

  return jsonb_build_object('squad', private.squad_view(v_user), 'can_create', true);
end;
$$;
revoke all on function public.join_squad(text) from public, anon;
grant execute on function public.join_squad(text) to authenticated;

-- ---------------------------------------------------------------------------
-- leave_squad: anyone, at any time (no Premium needed).
-- ---------------------------------------------------------------------------
create or replace function public.leave_squad()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('squad_change', private.config_int('squad_changes_per_hour', 60), 3600);

  delete from public.squad_members m where m.user_id = v_user;
  if not found then
    raise exception 'not_in_squad' using errcode = 'P0002';
  end if;

  return jsonb_build_object('squad', null, 'can_create', coalesce(private.is_premium(v_user), false));
end;
$$;
revoke all on function public.leave_squad() from public, anon;
grant execute on function public.leave_squad() to authenticated;

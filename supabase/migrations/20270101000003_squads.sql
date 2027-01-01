-- ST-64 · Create a squad (Screen 17). ADR-0058.
--
-- A Premium student creates a squad: a name (checked for rude words) and an optional school
-- tag. They become its captain and get a short invite code and a link to share on WhatsApp.
-- The captain can remove members and hand the captain role to someone else. A student belongs
-- to one squad at a time; squads have no size limit. Joining by code or link is ST-65.
--
-- Rude words live in blocked_names (kind 'word'), the list admins already keep on the admin
-- panel's Names page (ST-62). A word on it also stops a question going live.
--
-- Nobody reads or writes the squad tables directly: everything goes through the functions
-- below, which return only usernames and roles (no user ids, phone numbers or real names).

insert into public.app_config (key, value, is_public) values
  ('squad_creates_per_day', '5', false),
  ('squad_changes_per_hour', '60', false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Rude words: a fourth kind on the blocked names list.
-- ---------------------------------------------------------------------------
alter table public.blocked_names drop constraint blocked_names_kind_check;
alter table public.blocked_names
  add constraint blocked_names_kind_check check (kind in ('person', 'brand', 'school', 'word'));

create or replace function public.admin_save_blocked_name(p_term text, p_kind text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_term text := regexp_replace(btrim(coalesce(p_term, '')), '\s+', ' ', 'g');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_save_blocked_name', 300, 3600);
  if length(v_term) not between 3 and 80 or v_term ~ '[\\^$*+?()\[\]{}|]' then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('person', 'brand', 'school', 'word') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_note is not null and length(v_note) > 200 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  insert into public.blocked_names (term, kind, note, updated_by)
  values (v_term, p_kind, v_note, (select auth.uid()))
  on conflict (term) do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'name_taken' using errcode = '23505';
  end if;
  perform private.audit('blocked_name.added', 'blocked_names', v_id::text,
    jsonb_build_object('term', v_term, 'kind', p_kind));
  return v_id;
end;
$$;
revoke all on function public.admin_save_blocked_name(text, text, text) from public, anon;
grant execute on function public.admin_save_blocked_name(text, text, text) to authenticated;

-- A starting list of English rude words. Admins add Tamil and Sinhala words (and more English
-- ones) on the Names page; matching follows blocked_names_in (whole words for English).
insert into public.blocked_names (term, kind, note)
select w, 'word', 'starting list'
from unnest(array[
  'fuck', 'fucker', 'fucking', 'shit', 'bitch', 'bastard', 'asshole', 'cunt',
  'pussy', 'slut', 'whore', 'porn', 'nigger', 'retard'
]) w
on conflict (term) do nothing;

-- The generation prompt lists only real names to avoid; rude words stay out of prompts (a
-- question that uses one still cannot go live).
create or replace function public.pipeline_question_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'contexts', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name,
                                                              'guidance', c.guidance) order by c.position)
                          from public.question_contexts c where c.is_active), '[]'::jsonb),
    'blocked_names', coalesce((select jsonb_agg(b.term::text order by b.term::text)
                               from public.blocked_names b where b.kind <> 'word'), '[]'::jsonb)
  )
$$;
revoke all on function public.pipeline_question_settings() from public, anon, authenticated;
grant execute on function public.pipeline_question_settings() to service_role;

-- The rude words a text uses (same matching as blocked_names_in, rude words only).
create or replace function private.rude_words_in(p_text text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(b.term::text order by b.term::text), '{}')
  from public.blocked_names b
  where b.kind = 'word'
    and case
      when b.term::text ~ '^[ -~]+$' then
        coalesce(p_text, '') ~* ('(^|[^[:alnum:]])' || replace(b.term::text, '.', '\.') || '($|[^[:alnum:]])')
      else strpos(lower(coalesce(p_text, '')), lower(b.term::text)) > 0
    end
$$;
revoke all on function private.rude_words_in(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- squads and squad_members
-- ---------------------------------------------------------------------------
create table public.squads (
  id uuid primary key default gen_random_uuid(),
  name extensions.citext not null check (length(name) between 3 and 30),
  school text check (school is null or length(school) between 2 and 60),
  -- The invite code: 6 characters without look-alikes (no I, O, 0 or 1), shown as ABC-123.
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.squad_members (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references public.squads (id) on delete cascade,
  -- One squad at a time.
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('captain', 'member')),
  joined_at timestamptz not null default now()
);
create index squad_members_squad_idx on public.squad_members (squad_id, joined_at);
-- One captain per squad.
create unique index squad_members_one_captain on public.squad_members (squad_id) where role = 'captain';

-- Default deny: RLS on, no policies, no grants. Only the functions below touch these rows.
alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
revoke all on public.squads from anon, authenticated;
revoke all on public.squad_members from anon, authenticated;

-- A squad never stays without a captain: when the captain's row goes (account deleted, or
-- leaving in ST-65), the member who joined first takes over. The last member out closes it.
create or replace function private.squad_after_member_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  if not exists (select 1 from public.squads s where s.id = old.squad_id) then
    return null;
  end if;
  select m.id into v_next
  from public.squad_members m
  where m.squad_id = old.squad_id
  order by m.joined_at, m.id
  limit 1;
  if v_next is null then
    delete from public.squads s where s.id = old.squad_id;
  elsif old.role = 'captain' then
    update public.squad_members set role = 'captain' where id = v_next;
  end if;
  return null;
end;
$$;
revoke all on function private.squad_after_member_gone() from public, anon, authenticated;
create trigger squad_members_after_delete after delete on public.squad_members
  for each row execute function private.squad_after_member_gone();

-- A new, unused invite code.
create or replace function private.new_squad_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
begin
  loop
    v_bytes := extensions.gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.squads s where s.code = v_code);
  end loop;
  return v_code;
end;
$$;
revoke all on function private.new_squad_code() from public, anon, authenticated;

-- A squad name or school tag as typed: spaces tidied; null when it is not allowed text.
create or replace function private.squad_text(p_text text, p_min integer, p_max integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when v is null or length(v) not between p_min and p_max then null
    -- No control characters, markup, links or handles.
    when v ~ '[[:cntrl:]<>{}\[\]\\|^`"@#$%*=+/]' or v ~* '(www\.|https?:)' then null
    else v
  end
  from (select regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g') as v) t
$$;
revoke all on function private.squad_text(text, integer, integer) from public, anon, authenticated;

-- What the app shows for my squad (null when I have none).
create or replace function private.squad_view(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me public.squad_members;
  v_squad public.squads;
  v_base text;
begin
  select * into v_me from public.squad_members m where m.user_id = p_user;
  if not found then
    return null;
  end if;
  select * into v_squad from public.squads s where s.id = v_me.squad_id;
  select b.share_base_url into v_base from public.brand_config b where b.is_default;

  return jsonb_build_object(
    'id', v_squad.id,
    'name', v_squad.name::text,
    'school', v_squad.school,
    'code', v_squad.code,
    'link', case when v_base is null then null else v_base || '/s/' || v_squad.code end,
    'created_at', v_squad.created_at,
    'my_role', v_me.role,
    'member_count', (select count(*) from public.squad_members m where m.squad_id = v_squad.id),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
          'member_id', m.id,
          'username', p.username::text,
          'role', m.role,
          'joined_at', m.joined_at,
          'is_me', m.user_id = p_user
        ) order by (m.role = 'captain') desc, m.joined_at, m.id)
      from public.squad_members m
      join public.profiles p on p.id = m.user_id
      where m.squad_id = v_squad.id
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function private.squad_view(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- get_my_squad: my squad, and whether my plan lets me create one.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_squad()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return jsonb_build_object(
    'squad', private.squad_view(v_user),
    'can_create', coalesce(private.is_premium(v_user), false)
  );
end;
$$;
revoke all on function public.get_my_squad() from public, anon;
grant execute on function public.get_my_squad() to authenticated;

-- ---------------------------------------------------------------------------
-- create_squad: Premium only; I become the captain.
-- ---------------------------------------------------------------------------
create or replace function public.create_squad(p_name text, p_school text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_name text := private.squad_text(p_name, 3, 30);
  v_school text := nullif(regexp_replace(btrim(coalesce(p_school, '')), '\s+', ' ', 'g'), '');
  v_squad uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_name is null then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if v_school is not null then
    v_school := private.squad_text(v_school, 2, 60);
    if v_school is null then
      raise exception 'invalid_school' using errcode = '22023';
    end if;
  end if;
  if cardinality(private.rude_words_in(v_name || ' ' || coalesce(v_school, ''))) > 0 then
    raise exception 'name_not_allowed' using errcode = '22023';
  end if;

  -- Entitlement is the server's call.
  if not coalesce(private.is_premium(v_user), false) then
    raise exception 'premium_required' using errcode = 'P0402';
  end if;
  if exists (select 1 from public.squad_members m where m.user_id = v_user) then
    raise exception 'already_in_squad' using errcode = '23505';
  end if;
  perform private.check_rate_limit('create_squad', private.config_int('squad_creates_per_day', 5), 86400);

  insert into public.squads (name, school, code, created_by)
  values (v_name, v_school, private.new_squad_code(), v_user)
  returning id into v_squad;
  begin
    insert into public.squad_members (squad_id, user_id, role) values (v_squad, v_user, 'captain');
  exception when unique_violation then
    -- Two taps at once: the other one won.
    raise exception 'already_in_squad' using errcode = '23505';
  end;

  return jsonb_build_object('squad', private.squad_view(v_user), 'can_create', true);
end;
$$;
revoke all on function public.create_squad(text, text) from public, anon;
grant execute on function public.create_squad(text, text) to authenticated;

-- The captain's squad, or an error.
create or replace function private.require_captain(p_user uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_squad uuid;
begin
  select m.squad_id into v_squad
  from public.squad_members m
  where m.user_id = p_user and m.role = 'captain';
  if v_squad is null then
    raise exception 'not_captain' using errcode = '42501';
  end if;
  return v_squad;
end;
$$;
revoke all on function private.require_captain(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- remove_squad_member: the captain removes someone else from the squad.
-- ---------------------------------------------------------------------------
create or replace function public.remove_squad_member(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_squad uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_squad := private.require_captain(v_user);
  perform private.check_rate_limit('squad_change', private.config_int('squad_changes_per_hour', 60), 3600);

  delete from public.squad_members m
  where m.id = p_member_id and m.squad_id = v_squad and m.user_id <> v_user;
  if not found then
    raise exception 'unknown_member' using errcode = 'P0002';
  end if;

  return jsonb_build_object('squad', private.squad_view(v_user),
    'can_create', coalesce(private.is_premium(v_user), false));
end;
$$;
revoke all on function public.remove_squad_member(uuid) from public, anon;
grant execute on function public.remove_squad_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- transfer_squad_captain: the captain hands the role to another member.
-- ---------------------------------------------------------------------------
create or replace function public.transfer_squad_captain(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_squad uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_squad := private.require_captain(v_user);
  perform private.check_rate_limit('squad_change', private.config_int('squad_changes_per_hour', 60), 3600);

  if not exists (
    select 1 from public.squad_members m
    where m.id = p_member_id and m.squad_id = v_squad and m.user_id <> v_user
  ) then
    raise exception 'unknown_member' using errcode = 'P0002';
  end if;

  -- Step down first: a squad has one captain at a time.
  update public.squad_members set role = 'member' where user_id = v_user;
  update public.squad_members set role = 'captain' where id = p_member_id;

  return jsonb_build_object('squad', private.squad_view(v_user),
    'can_create', coalesce(private.is_premium(v_user), false));
end;
$$;
revoke all on function public.transfer_squad_captain(uuid) from public, anon;
grant execute on function public.transfer_squad_captain(uuid) to authenticated;

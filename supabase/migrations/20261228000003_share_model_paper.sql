-- ST-33 · Share the paper on WhatsApp (Screen 8). ADR-0043.
--
-- A Premium student makes a share link for one of their model papers. The link is a random,
-- unguessable token; anyone holding it can read the paper's questions (no answers, no
-- explanations, nothing about the student) on the public web page /p/<token>, with the app
-- name and download link. The free plan's paper is view only (no WhatsApp share), so the
-- server refuses it with premium_required. A link works while the paper is kept (30 days).

insert into public.app_config (key, value, is_public) values
  ('model_paper_keep_days', '30', true),
  ('paper_shares_per_hour', '30', false)
on conflict (key) do nothing;

-- Where the shared page lives and where friends get the app: per brand (white-label).
alter table public.brand_config
  add column share_base_url text check (share_base_url is null or share_base_url ~ '^https://[a-z0-9.-]+(:[0-9]+)?$'),
  add column download_url text check (download_url is null or download_url ~ '^https://');

update public.brand_config
set share_base_url = 'https://fizzix-a-l-physics-app.vercel.app',
    download_url = 'https://play.google.com/store/apps/details?id=lk.fizzix.app'
where slug = 'fizzix';

-- ---------------------------------------------------------------------------
-- paper_shares: one link per paper. Students see only their own rows; nobody writes directly.
-- ---------------------------------------------------------------------------
create table public.paper_shares (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{22}$'),
  set_id uuid not null unique references public.practice_sets (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index paper_shares_user_idx on public.paper_shares (user_id);

alter table public.paper_shares enable row level security;
create policy "own paper shares readable" on public.paper_shares
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.paper_shares from anon, authenticated;
grant select on public.paper_shares to authenticated;

-- The set behind a live link (null when the token is unknown or the paper has expired).
create or replace function private.shared_paper_set(p_token text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.paper_shares sh
  join public.practice_sets s on s.id = sh.set_id
  where sh.token = p_token
    and s.kind = 'model_paper'
    and s.created_at > now() - make_interval(days => private.config_int('model_paper_keep_days', 30));
$$;
revoke all on function private.shared_paper_set(text) from public;

-- ---------------------------------------------------------------------------
-- create_paper_share: the link for my paper (the same link if I share it again).
-- ---------------------------------------------------------------------------
create or replace function public.create_paper_share(p_set_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set public.practice_sets;
  v_base text;
  v_token text;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('create_paper_share', private.config_int('paper_shares_per_hour', 30), 3600);

  select * into v_set from public.practice_sets s
  where s.id = p_set_id and s.user_id = v_user and s.kind = 'model_paper'
    and s.created_at > now() - make_interval(days => private.config_int('model_paper_keep_days', 30));
  if not found then
    raise exception 'unknown_paper' using errcode = 'P0002';
  end if;

  -- Entitlement: the free plan's paper is view only (no WhatsApp share).
  if not coalesce(private.is_premium(v_user), false) then
    raise exception 'premium_required' using errcode = 'P0402';
  end if;

  select b.share_base_url into v_base from public.brand_config b where b.is_default;
  if v_base is null then
    raise exception 'internal' using errcode = 'P0001';
  end if;

  select sh.token into v_token from public.paper_shares sh where sh.set_id = v_set.id;
  if v_token is null then
    v_token := rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=');
    insert into public.paper_shares (token, set_id, user_id) values (v_token, v_set.id, v_user);
  end if;

  return jsonb_build_object('url', v_base || '/p/' || v_token);
end;
$$;
revoke all on function public.create_paper_share(uuid) from public, anon;
grant execute on function public.create_paper_share(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- get_shared_paper: what a friend sees. Questions only: no answers, explanations, item ids
-- or anything about the student who shared it.
-- ---------------------------------------------------------------------------
create or replace function public.get_shared_paper(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_set uuid;
  v_total integer;
  v_items jsonb;
  v_units jsonb;
  v_medium text;
  v_brand public.brand_config;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'unknown_paper' using errcode = 'P0002';
  end if;
  v_set := private.shared_paper_set(p_token);
  if v_set is null then
    raise exception 'unknown_paper' using errcode = 'P0002';
  end if;

  select count(*), min(q.locale_code)
    into v_total, v_medium
  from public.practice_set_items i
  join public.questions q on q.id = i.question_id
  where i.set_id = v_set;

  select coalesce(jsonb_agg(jsonb_build_object(
           'position', i.position,
           'stem', v.stem,
           'options', v.options,
           'diagram_path', v.diagram_path
         ) order by i.position), '[]'::jsonb)
    into v_items
  from public.practice_set_items i
  join public.question_versions v on v.id = i.version_id
  where i.set_id = v_set;

  select coalesce(jsonb_agg(jsonb_build_object('names', u.names, 'count', u.n) order by u.first_position), '[]'::jsonb)
    into v_units
  from (
    select un.names, count(*) as n, min(i.position) as first_position
    from public.practice_set_items i
    join public.questions q on q.id = i.question_id
    join public.units un on un.id = q.unit_id
    where i.set_id = v_set
    group by un.id, un.names
  ) u;

  select * into v_brand from public.brand_config b where b.is_default;

  return jsonb_build_object(
    'app_name', v_brand.app_name,
    'download_url', v_brand.download_url,
    'medium', v_medium,
    'total', v_total,
    'minutes', round(v_total * private.config_int('model_paper_minutes_full', 120)::numeric
                     / private.config_int('model_paper_max_questions', 50))::integer,
    'units', v_units,
    'items', v_items
  );
end;
$$;
revoke all on function public.get_shared_paper(text) from public;
grant execute on function public.get_shared_paper(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pictures: anyone may get a short-lived link to a picture of a question on a live shared
-- paper (the page cannot show the question without it). Paths start with the question's
-- random id, and only pictures of shared questions qualify.
-- ---------------------------------------------------------------------------
create or replace function private.is_shared_question_image(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.paper_shares sh
    join public.practice_sets s on s.id = sh.set_id
    join public.practice_set_items i on i.set_id = s.id
    where i.question_id::text = split_part(p_path, '/', 1)
      and s.created_at > now() - make_interval(days => private.config_int('model_paper_keep_days', 30))
  );
$$;
revoke all on function private.is_shared_question_image(text) from public;
-- The storage policy below runs as anon, so anon may look into the private schema. Only this
-- one function there is executable by anon (checked in supabase/tests/124_share_model_paper).
grant usage on schema private to anon;
-- These older helpers kept Postgres' default EXECUTE for PUBLIC. Take it from anon (authenticated
-- keeps what it had; triggers do not check it when they fire).
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname in ('colombo_day_start', 'handle_new_user', 'prevent_audit_change',
                        'prevent_version_update', 'set_updated_at')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;
grant execute on function private.is_shared_question_image(text) to anon, authenticated;

create policy "anyone sees pictures of shared paper questions" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'question-images' and private.is_shared_question_image(name));

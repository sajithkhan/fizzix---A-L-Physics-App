-- ST-36 · Send a challenge on WhatsApp (Screen 10).
--
-- From a finished practice set's result, create_challenge makes one challenge link per set.
-- The link holds a random challenge token only: never answers, item ids or the student's phone
-- number. The challenge is the same questions in the same order (the set's own items, by
-- position) with the score and time to beat taken from the stored result (ST-35), and it
-- expires after challenge_expiry_days (7). Opening and playing the link are GU-01 to GU-03.

insert into public.app_config (key, value, is_public) values
  ('challenge_expiry_days', '7', true),
  ('challenges_per_hour', '30', false)
on conflict (key) do nothing;

-- One challenge per finished set. Students read their own; written only by create_challenge.
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{22}$'),
  set_id uuid not null unique references public.practice_sets (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  score smallint not null check (score >= 0),
  total smallint not null check (total > 0 and score <= total),
  seconds integer not null check (seconds >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index challenges_user_idx on public.challenges (user_id, created_at desc);

alter table public.challenges enable row level security;
create policy "own challenges readable" on public.challenges for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.challenges from anon, authenticated;
grant select on public.challenges to authenticated;

create or replace function public.create_challenge(p_set_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set public.practice_sets;
  v_result public.set_results;
  v_base text;
  v_challenge public.challenges;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_set from public.practice_sets s
  where s.id = p_set_id and s.user_id = v_user and s.kind = 'practice';
  if not found then
    raise exception 'unknown_set' using errcode = '22023';
  end if;

  select * into v_result from public.set_results r where r.set_id = p_set_id;
  if not found then
    raise exception 'set_not_finished' using errcode = '22023';
  end if;

  select b.share_base_url into v_base from public.brand_config b where b.is_default;
  if v_base is null then
    raise exception 'internal' using errcode = 'P0001';
  end if;

  -- Sending again gives the same link (and its first expiry).
  select * into v_challenge from public.challenges c where c.set_id = p_set_id;
  if not found then
    perform private.check_rate_limit('create_challenge', private.config_int('challenges_per_hour', 30), 3600);
    insert into public.challenges (token, set_id, user_id, unit_id, score, total, seconds, expires_at)
    values (
      rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '='),
      p_set_id, v_user, v_set.unit_id, v_result.correct, v_result.total, v_result.seconds,
      now() + make_interval(days => private.config_int('challenge_expiry_days', 7))
    )
    returning * into v_challenge;
  end if;

  return jsonb_build_object(
    'url', v_base || '/c/' || v_challenge.token,
    'expires_at', v_challenge.expires_at
  );
end;
$$;
revoke all on function public.create_challenge(uuid) from public, anon;
grant execute on function public.create_challenge(uuid) to authenticated;

-- ST-66 · Squad vs squad battle (Screen 18). ADR-0060.
--
-- A captain enters another squad's code and picks a unit. Both squads get the same 10
-- questions, open for 24 hours. Each member plays once, sat like a model paper: the server
-- starts the clock, keeps the answers without feedback, and records attempts (with answers
-- and explanations) only at the end. A squad's score is the average of its best 10 members'
-- scores, so a big squad does not win just by size. When the battle closes, both squads see
-- the result and can share it.
--
-- Squads battle in one medium: a squad takes its creator's exam medium, and both squads of a
-- battle must share it (the questions are in that medium).

insert into public.app_config (key, value, is_public) values
  ('squad_battle_questions', '10', true),
  ('squad_battle_open_hours', '24', true),
  ('squad_battle_best_of', '10', true),
  ('squad_battles_per_day', '3', false),
  ('squad_battle_history_days', '30', false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- A squad's medium.
-- ---------------------------------------------------------------------------
alter table public.squads add column locale_code text references public.locales (code);
update public.squads s set locale_code = coalesce(
  (select p.locale_code from public.profiles p where p.id = s.created_by), 'ta');
alter table public.squads alter column locale_code set not null;

create or replace function private.squad_locale_default()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.locale_code is null then
    select p.locale_code into new.locale_code from public.profiles p where p.id = new.created_by;
    new.locale_code := coalesce(new.locale_code, 'ta');
  end if;
  return new;
end;
$$;
revoke all on function private.squad_locale_default() from public, anon, authenticated;
create trigger squads_locale_default before insert on public.squads
  for each row execute function private.squad_locale_default();

-- ---------------------------------------------------------------------------
-- Tables. Nobody reads or writes them directly; only the functions below.
-- ---------------------------------------------------------------------------
create table public.squad_battles (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references public.squads (id) on delete cascade,
  opponent_id uuid not null references public.squads (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  locale_code text not null references public.locales (code),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  closes_at timestamptz not null,
  check (challenger_id <> opponent_id),
  check (closes_at > created_at)
);
create index squad_battles_challenger_idx on public.squad_battles (challenger_id, created_at desc);
create index squad_battles_opponent_idx on public.squad_battles (opponent_id, created_at desc);

create table public.squad_battle_items (
  battle_id uuid not null references public.squad_battles (id) on delete cascade,
  position smallint not null check (position between 1 and 50),
  question_id uuid not null references public.questions (id) on delete restrict,
  version_id uuid not null references public.question_versions (id) on delete restrict,
  primary key (battle_id, position)
);

create table public.squad_battle_plays (
  id uuid primary key default gen_random_uuid(),
  battle_id uuid not null references public.squad_battles (id) on delete cascade,
  squad_id uuid not null references public.squads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  set_id uuid not null unique references public.practice_sets (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Each member plays once.
  unique (battle_id, user_id)
);
create index squad_battle_plays_battle_idx on public.squad_battle_plays (battle_id, squad_id);

alter table public.squad_battles enable row level security;
alter table public.squad_battle_items enable row level security;
alter table public.squad_battle_plays enable row level security;
revoke all on public.squad_battles from anon, authenticated;
revoke all on public.squad_battle_items from anon, authenticated;
revoke all on public.squad_battle_plays from anon, authenticated;

-- ---------------------------------------------------------------------------
-- A battle set is sat like a model paper and is never answered through submit_answer, so
-- no answer reaches the app before the play ends. (Same as 20261231000006, with
-- 'squad_battle' added.)
-- ---------------------------------------------------------------------------
create or replace function public.submit_answer(p_item_id uuid, p_selected smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_item record;
  v_key record;
  v_correct boolean;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_selected is null or p_selected < 1 or p_selected > 5 then
    raise exception 'invalid_option' using errcode = '22023';
  end if;

  perform private.check_rate_limit('submit_answer', private.config_int('answers_per_hour', 300), 3600);

  select i.id, i.question_id, i.version_id, i.served_at, q.unit_id
    into v_item
  from public.practice_set_items i
  join public.practice_sets s on s.id = i.set_id
  join public.questions q on q.id = i.question_id
  where i.id = p_item_id and s.user_id = v_user
    and s.kind not in ('model_paper', 'fizzle', 'squad_battle');

  if not found then
    raise exception 'unknown_item' using errcode = '22023';
  end if;
  if exists (select 1 from public.attempts a where a.set_item_id = p_item_id) then
    raise exception 'already_answered' using errcode = '23505';
  end if;
  if private.mcq_limit_reached(v_user, v_item.unit_id) then
    raise exception 'free_limit_reached' using errcode = 'P0402';
  end if;

  select k.correct_option, k.explanation into v_key
  from public.question_keys k where k.version_id = v_item.version_id;
  if not found then
    raise exception 'answer_key_missing' using errcode = 'P0001';
  end if;

  v_correct := (p_selected = v_key.correct_option);

  insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms)
  values (
    v_user, p_item_id, v_item.question_id, v_item.version_id, v_item.unit_id, p_selected, v_correct,
    greatest(0, (extract(epoch from (now() - v_item.served_at)) * 1000)::integer)
  );

  return jsonb_build_object(
    'is_correct', v_correct,
    'correct_option', v_key.correct_option,
    'explanation', v_key.explanation
  );
end;
$$;

-- Battle answers are not the free plan's monthly practice questions either.
create or replace function private.answered_this_month(p_user uuid, p_unit uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.attempts a
  join public.practice_set_items i on i.id = a.set_item_id
  join public.practice_sets s on s.id = i.set_id
  where a.user_id = p_user
    and a.unit_id = p_unit
    and s.kind not in ('model_paper', 'fizzle', 'squad_battle')
    and a.answered_at >= private.colombo_month_start();
$$;
revoke all on function private.answered_this_month(uuid, uuid) from public, anon, authenticated;

-- A paper of mine (a model paper or a battle play), locked for this call. The sit functions
-- (start_model_paper, save_paper_answer, finish_model_paper) use it, so a battle play runs on
-- the same server clock. Sharing and printing still take model papers only.
create or replace function private.my_model_paper(p_set_id uuid)
returns public.practice_sets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_set public.practice_sets;
begin
  select * into v_set from public.practice_sets s
  where s.id = p_set_id and s.user_id = (select auth.uid()) and s.kind in ('model_paper', 'squad_battle')
  for update;
  if not found then
    raise exception 'unknown_paper' using errcode = '22023';
  end if;
  return v_set;
end;
$$;
revoke all on function private.my_model_paper(uuid) from public, anon, authenticated;

-- (Same as 20261228000002, with battle plays allowed.)
create or replace function public.save_paper_answer(p_item_id uuid, p_selected smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set_id uuid;
  v_set public.practice_sets;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_selected is null or p_selected < 1 or p_selected > 5 then
    raise exception 'invalid_option' using errcode = '22023';
  end if;

  perform private.check_rate_limit('save_paper_answer', private.config_int('paper_answers_per_hour', 600), 3600);

  select i.set_id into v_set_id
  from public.practice_set_items i
  join public.practice_sets s on s.id = i.set_id
  where i.id = p_item_id and s.user_id = v_user and s.kind in ('model_paper', 'squad_battle');
  if not found then
    raise exception 'unknown_item' using errcode = '22023';
  end if;

  v_set := private.my_model_paper(v_set_id);
  if v_set.completed_at is not null then
    raise exception 'paper_finished' using errcode = '22023';
  end if;
  if v_set.started_at is null then
    raise exception 'paper_not_started' using errcode = '22023';
  end if;
  -- A few seconds' grace for a choice made at the last moment on a slow connection.
  if now() > v_set.started_at + make_interval(secs => v_set.time_limit_seconds
                                                     + private.config_int('model_paper_grace_seconds', 15)) then
    raise exception 'time_up' using errcode = '22023';
  end if;

  insert into public.paper_answers (set_item_id, user_id, selected_option)
  values (p_item_id, v_user, p_selected)
  on conflict (set_item_id) do update set selected_option = excluded.selected_option, saved_at = now();

  return jsonb_build_object('saved', true, 'seconds_left', private.paper_seconds_left(v_set));
end;
$$;
revoke all on function public.save_paper_answer(uuid, smallint) from public, anon;
grant execute on function public.save_paper_answer(uuid, smallint) to authenticated;

-- ---------------------------------------------------------------------------
-- Scoring (all on the server).
-- ---------------------------------------------------------------------------

-- A play is over when it was finished or its clock ran out. Only plays that are over count
-- anywhere, so a score never says whether an answer still being changed is right.
create or replace function private.battle_play_over(p_set public.practice_sets)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_set.started_at is not null
     and (p_set.completed_at is not null
          or now() > p_set.started_at + make_interval(secs => p_set.time_limit_seconds
                                                     + private.config_int('model_paper_grace_seconds', 15)))
$$;
revoke all on function private.battle_play_over(public.practice_sets) from public, anon, authenticated;

-- A play's score: right answers saved before its deadline (plus grace).
create or replace function private.battle_play_score(p_set_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.practice_sets s
  join public.practice_set_items i on i.set_id = s.id
  join public.paper_answers a on a.set_item_id = i.id
  join public.question_keys k on k.version_id = i.version_id
  where s.id = p_set_id
    and s.started_at is not null
    and a.saved_at <= s.started_at + make_interval(secs => s.time_limit_seconds
                                                  + private.config_int('model_paper_grace_seconds', 15))
    and a.selected_option = k.correct_option
$$;
revoke all on function private.battle_play_score(uuid) from public, anon, authenticated;

-- One side of a battle: the average of its best N scores (1 decimal), and how many played.
create or replace function private.battle_side(p_battle uuid, p_squad uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with scores as (
    select private.battle_play_score(p.set_id) as score
    from public.squad_battle_plays p
    join public.practice_sets s on s.id = p.set_id
    where p.battle_id = p_battle and p.squad_id = p_squad and private.battle_play_over(s)
  ), best as (
    select score from scores order by score desc limit private.config_int('squad_battle_best_of', 10)
  )
  select jsonb_build_object(
    'squad_id', sq.id,
    'name', sq.name::text,
    'members', (select count(*) from public.squad_members m where m.squad_id = sq.id),
    'played', (select count(*) from scores),
    'score', (select round(avg(score)::numeric, 1) from best)
  )
  from public.squads sq where sq.id = p_squad
$$;
revoke all on function private.battle_side(uuid, uuid) from public, anon, authenticated;

-- The longest a play can run, so a battle's result waits for plays started just before it closed.
create or replace function private.battle_final_at(p_battle public.squad_battles)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select p_battle.closes_at + make_interval(secs =>
    greatest(60, round((select count(*) from public.squad_battle_items i where i.battle_id = p_battle.id)
                       * private.config_int('model_paper_minutes_full', 120) * 60.0
                       / private.config_int('model_paper_max_questions', 50))::integer)
    + private.config_int('model_paper_grace_seconds', 15))
$$;
revoke all on function private.battle_final_at(public.squad_battles) from public, anon, authenticated;

-- A battle as my squad sees it.
create or replace function private.battle_json(p_battle public.squad_battles, p_user uuid, p_squad uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mine jsonb := private.battle_side(p_battle.id, p_squad);
  v_theirs jsonb := private.battle_side(p_battle.id,
    case when p_battle.challenger_id = p_squad then p_battle.opponent_id else p_battle.challenger_id end);
  v_play public.squad_battle_plays;
  v_set public.practice_sets;
  v_final boolean := now() >= private.battle_final_at(p_battle);
  v_outcome text;
begin
  select * into v_play from public.squad_battle_plays p where p.battle_id = p_battle.id and p.user_id = p_user;
  if v_play.id is not null then
    select * into v_set from public.practice_sets s where s.id = v_play.set_id;
  end if;
  if v_final then
    v_outcome := case
      when coalesce((v_mine->>'score')::numeric, -1) > coalesce((v_theirs->>'score')::numeric, -1) then 'won'
      when coalesce((v_mine->>'score')::numeric, -1) < coalesce((v_theirs->>'score')::numeric, -1) then 'lost'
      else 'draw' end;
  end if;

  return jsonb_build_object(
    'id', p_battle.id,
    'unit', (select u.names from public.units u where u.id = p_battle.unit_id),
    'total', (select count(*) from public.squad_battle_items i where i.battle_id = p_battle.id),
    'challenged_by_us', p_battle.challenger_id = p_squad,
    'created_at', p_battle.created_at,
    'closes_at', p_battle.closes_at,
    'open', now() < p_battle.closes_at,
    'final', v_final,
    'outcome', v_outcome,
    'us', v_mine,
    'them', v_theirs,
    'me', jsonb_build_object(
      'set_id', v_play.set_id,
      'started', v_set.started_at is not null,
      'finished', coalesce(private.battle_play_over(v_set), false),
      -- My score only once my play is over.
      'score', case when private.battle_play_over(v_set) then private.battle_play_score(v_set.id) end,
      -- Start (no play yet, battle open) or carry on (my clock still runs).
      'can_play', (v_play.id is null and now() < p_battle.closes_at)
        or (v_play.id is not null and not coalesce(private.battle_play_over(v_set), false)
            and (v_set.started_at is not null or now() < p_battle.closes_at))
    )
  );
end;
$$;
revoke all on function private.battle_json(public.squad_battles, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_squad_battle: the captain challenges another squad (by its code) in one unit.
-- ---------------------------------------------------------------------------
create or replace function public.create_squad_battle(p_code text, p_unit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_squad public.squads;
  v_other public.squads;
  v_battle public.squad_battles;
  v_count integer := private.config_int('squad_battle_questions', 10);
  v_served integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_squad from public.squads s where s.id = private.require_captain(v_user);
  if not coalesce(private.is_premium(v_user), false) then
    raise exception 'premium_required' using errcode = 'P0402';
  end if;

  select * into v_other from public.squads s where s.code = private.squad_code(p_code);
  if v_other.id is null then
    raise exception 'unknown_squad' using errcode = 'P0002';
  end if;
  if v_other.id = v_squad.id then
    raise exception 'own_squad' using errcode = '22023';
  end if;
  if v_other.locale_code <> v_squad.locale_code then
    raise exception 'other_medium' using errcode = '22023';
  end if;
  if p_unit_id is null or not exists (select 1 from public.units u where u.id = p_unit_id) then
    raise exception 'unknown_unit' using errcode = '22023';
  end if;
  -- One open battle at a time between the same two squads.
  if exists (
    select 1 from public.squad_battles b
    where b.closes_at > now()
      and ((b.challenger_id = v_squad.id and b.opponent_id = v_other.id)
        or (b.challenger_id = v_other.id and b.opponent_id = v_squad.id))
  ) then
    raise exception 'battle_open' using errcode = '23505';
  end if;
  if (select count(*) from public.squad_battles b
      where b.challenger_id = v_squad.id and b.created_at > now() - interval '1 day')
     >= private.config_int('squad_battles_per_day', 3) then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;

  insert into public.squad_battles (challenger_id, opponent_id, unit_id, locale_code, created_by, closes_at)
  values (v_squad.id, v_other.id, p_unit_id, v_squad.locale_code, v_user,
          now() + make_interval(hours => private.config_int('squad_battle_open_hours', 24)))
  returning * into v_battle;

  insert into public.squad_battle_items (battle_id, position, question_id, version_id)
  select v_battle.id, row_number() over (), p.id, p.live_version_id
  from (
    select q.id, q.live_version_id
    from public.questions q
    where q.unit_id = p_unit_id
      and q.locale_code = v_battle.locale_code
      and q.status = 'live'
      and q.live_version_id is not null
    order by random()
    limit v_count
  ) p;
  get diagnostics v_served = row_count;
  -- A battle needs the full set: raising rolls the empty battle back.
  if v_served < v_count then
    raise exception 'no_questions' using errcode = 'P0002';
  end if;

  return private.battle_json(v_battle, v_user, v_squad.id);
end;
$$;
revoke all on function public.create_squad_battle(text, uuid) from public, anon;
grant execute on function public.create_squad_battle(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- get_squad_battles: my squad's open and recent battles, newest first.
-- ---------------------------------------------------------------------------
create or replace function public.get_squad_battles()
returns jsonb
language plpgsql
stable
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
  select m.squad_id into v_squad from public.squad_members m where m.user_id = v_user;
  if v_squad is null then
    return jsonb_build_object('battles', '[]'::jsonb);
  end if;
  return jsonb_build_object('battles', coalesce((
    select jsonb_agg(private.battle_json(b, v_user, v_squad) order by b.created_at desc)
    from public.squad_battles b
    where (b.challenger_id = v_squad or b.opponent_id = v_squad)
      and b.created_at > now() - make_interval(days => private.config_int('squad_battle_history_days', 30))
  ), '[]'::jsonb));
end;
$$;
revoke all on function public.get_squad_battles() from public, anon;
grant execute on function public.get_squad_battles() to authenticated;

-- ---------------------------------------------------------------------------
-- play_squad_battle: my one play. Makes my battle set (the battle's questions, in order) the
-- first time; later calls return the same set so I can resume it. The app then sits it with
-- start_model_paper / save_paper_answer / finish_model_paper.
-- ---------------------------------------------------------------------------
create or replace function public.play_squad_battle(p_battle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_squad uuid;
  v_battle public.squad_battles;
  v_play public.squad_battle_plays;
  v_set uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select m.squad_id into v_squad from public.squad_members m where m.user_id = v_user;
  select * into v_battle from public.squad_battles b
  where b.id = p_battle_id and v_squad in (b.challenger_id, b.opponent_id);
  if v_battle.id is null then
    raise exception 'unknown_battle' using errcode = 'P0002';
  end if;

  select * into v_play from public.squad_battle_plays p where p.battle_id = v_battle.id and p.user_id = v_user;
  if v_play.id is not null then
    if now() >= v_battle.closes_at
       and (select s.started_at is null from public.practice_sets s where s.id = v_play.set_id) then
      raise exception 'battle_closed' using errcode = '22023';
    end if;
    return jsonb_build_object('set_id', v_play.set_id);
  end if;
  if now() >= v_battle.closes_at then
    raise exception 'battle_closed' using errcode = '22023';
  end if;

  insert into public.practice_sets (user_id, kind, unit_id)
  values (v_user, 'squad_battle', v_battle.unit_id)
  returning id into v_set;
  insert into public.practice_set_items (set_id, position, question_id, version_id)
  select v_set, i.position, i.question_id, i.version_id
  from public.squad_battle_items i where i.battle_id = v_battle.id;
  begin
    insert into public.squad_battle_plays (battle_id, squad_id, user_id, set_id)
    values (v_battle.id, v_squad, v_user, v_set);
  exception when unique_violation then
    -- Two taps at once: the other one made my play.
    raise exception 'already_played' using errcode = '23505';
  end;

  return jsonb_build_object('set_id', v_set);
end;
$$;
revoke all on function public.play_squad_battle(uuid) from public, anon;
grant execute on function public.play_squad_battle(uuid) to authenticated;

-- A battle play's clock cannot start once the battle has closed, whatever starts it.
create or replace function private.refuse_late_battle_start()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'squad_battle' and old.started_at is null and new.started_at is not null
     and exists (
       select 1 from public.squad_battle_plays p
       join public.squad_battles b on b.id = p.battle_id
       where p.set_id = new.id and b.closes_at <= now()
     ) then
    raise exception 'battle_closed' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.refuse_late_battle_start() from public, anon, authenticated;
create trigger practice_sets_refuse_late_battle_start before update of started_at on public.practice_sets
  for each row execute function private.refuse_late_battle_start();

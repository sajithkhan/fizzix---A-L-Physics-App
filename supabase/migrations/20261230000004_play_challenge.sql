-- GU-02 · Play without installing (Screens 12 and 4, web).
--
-- A friend without the app accepts a challenge in the browser with a nickname only (no phone
-- number, no sign-in). They get the same questions in the same order, with a timer. The clock
-- and the score are the server's: start_challenge_play stamps started_at, every answer is
-- checked against the server's time limit, and finish_challenge_play counts the right answers
-- from question_keys and the time from started_at. The browser never sees an answer.
--
-- The browser holds a random play token (128 bits) that names its play; it is the only key to
-- that play, so reloading the page resumes it. Plays of a challenge are capped so one link
-- cannot be used to flood the database.

insert into public.app_config (key, value, is_public) values
  ('challenge_seconds_per_question', '120', true),
  ('challenge_max_plays', '200', false)
on conflict (key) do nothing;

-- One browser play of a challenge. Nobody reads or writes it directly; only the functions below.
create table public.challenge_plays (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  play_token text not null unique check (play_token ~ '^[A-Za-z0-9_-]{22}$'),
  nickname text not null check (length(nickname) between 1 and 20),
  started_at timestamptz not null default now(),
  time_limit_seconds integer not null check (time_limit_seconds > 0),
  finished_at timestamptz,
  score smallint check (score >= 0),
  seconds integer check (seconds >= 0)
);
create index challenge_plays_challenge_idx on public.challenge_plays (challenge_id);

create table public.challenge_play_answers (
  play_id uuid not null references public.challenge_plays (id) on delete cascade,
  position smallint not null check (position between 1 and 50),
  selected_option smallint not null check (selected_option between 1 and 5),
  saved_at timestamptz not null default now(),
  primary key (play_id, position)
);

alter table public.challenge_plays enable row level security;
alter table public.challenge_play_answers enable row level security;
-- No policies: default deny. The sender sees results through later stories' functions.
revoke all on public.challenge_plays from anon, authenticated;
revoke all on public.challenge_play_answers from anon, authenticated;

-- A live play by its token, locked for this call (null when unknown).
create or replace function private.challenge_play(p_play_token text)
returns public.challenge_plays
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_play public.challenge_plays;
begin
  if p_play_token is null or p_play_token !~ '^[A-Za-z0-9_-]{22}$' then
    return null;
  end if;
  select * into v_play from public.challenge_plays p where p.play_token = p_play_token for update;
  return v_play;
end;
$$;
revoke all on function private.challenge_play(text) from public, anon, authenticated;

-- Seconds left on a play, by the server's clock (never below 0).
create or replace function private.play_seconds_left(p_play public.challenge_plays)
returns integer
language sql
stable
set search_path = ''
as $$
  select greatest(0, ceil(extract(epoch from (p_play.started_at + make_interval(secs => p_play.time_limit_seconds) - now())))::integer);
$$;
revoke all on function private.play_seconds_left(public.challenge_plays) from public, anon, authenticated;

-- Ends a play once: score from the keys, time from the server's clock (at most the limit).
create or replace function private.finish_play(p_play public.challenge_plays)
returns public.challenge_plays
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_play public.challenge_plays := p_play;
begin
  if v_play.finished_at is not null then
    return v_play;
  end if;
  update public.challenge_plays p set
    finished_at = now(),
    seconds = least(p.time_limit_seconds,
                    greatest(0, floor(extract(epoch from (now() - p.started_at))))::integer),
    score = (
      select count(*) from public.challenge_play_answers a
      join public.challenges c on c.id = p.challenge_id
      join public.practice_set_items i on i.set_id = c.set_id and i.position = a.position
      join public.question_keys k on k.version_id = i.version_id
      where a.play_id = p.id and a.selected_option = k.correct_option
    )
  where p.id = v_play.id
  returning * into v_play;
  return v_play;
end;
$$;
revoke all on function private.finish_play(public.challenge_plays) from public, anon, authenticated;

-- What the browser needs to sit a play: the questions (no answers), my saved choices, the clock.
create or replace function private.play_json(p_play public.challenge_plays)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'play_token', p_play.play_token,
    'nickname', p_play.nickname,
    'time_limit_seconds', p_play.time_limit_seconds,
    'seconds_left', private.play_seconds_left(p_play),
    'finished', p_play.finished_at is not null,
    'medium', (select min(q.locale_code) from public.practice_set_items i
               join public.questions q on q.id = i.question_id where i.set_id = c.set_id),
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'position', i.position,
               'stem', v.stem,
               'options', v.options,
               'diagram_path', v.diagram_path
             ) order by i.position), '[]'::jsonb)
      from public.practice_set_items i
      join public.question_versions v on v.id = i.version_id
      where i.set_id = c.set_id
    ),
    'answers', (
      select coalesce(jsonb_agg(jsonb_build_object('position', a.position, 'selected', a.selected_option)
                                order by a.position), '[]'::jsonb)
      from public.challenge_play_answers a where a.play_id = p_play.id
    )
  )
  from public.challenges c where c.id = p_play.challenge_id;
$$;
revoke all on function private.play_json(public.challenge_plays) from public, anon, authenticated;

-- The result of a finished play: my score and time only (who won is GU-03).
create or replace function private.play_result_json(p_play public.challenge_plays)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'nickname', p_play.nickname,
    'score', p_play.score,
    'total', (select c.total from public.challenges c where c.id = p_play.challenge_id),
    'seconds', p_play.seconds
  );
$$;
revoke all on function private.play_result_json(public.challenge_plays) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- start_challenge_play: accept with a nickname, or resume my play (its token) after a reload.
-- ---------------------------------------------------------------------------
create or replace function public.start_challenge_play(p_token text, p_nickname text, p_play_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges;
  v_play public.challenge_plays;
  v_name text := btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g'));
begin
  if p_token is not null and p_token ~ '^[A-Za-z0-9_-]{22}$' then
    select * into v_challenge from public.challenges c where c.token = p_token;
  end if;
  if v_challenge.id is null then
    raise exception 'unknown_challenge' using errcode = 'P0002';
  end if;

  -- Resume: the same browser's play of this challenge.
  v_play := private.challenge_play(p_play_token);
  if v_play.id is not null and v_play.challenge_id = v_challenge.id then
    if v_play.finished_at is null and private.play_seconds_left(v_play) = 0 then
      v_play := private.finish_play(v_play);
    end if;
    return private.play_json(v_play);
  end if;

  if v_challenge.expires_at <= now() then
    raise exception 'challenge_expired' using errcode = 'P0002';
  end if;
  -- A nickname only: 1-20 characters, no links, no markup, no phone number.
  if length(v_name) not between 1 and 20
     or v_name ~ '[<>/\\:@{}\[\]]'
     or v_name ~ '[[:cntrl:]]'
     or regexp_replace(v_name, '[^0-9]', '', 'g') ~ '^[0-9]{7,}$' then
    raise exception 'invalid_nickname' using errcode = '22023';
  end if;
  if (select count(*) from public.challenge_plays p where p.challenge_id = v_challenge.id)
     >= private.config_int('challenge_max_plays', 200) then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;

  insert into public.challenge_plays (challenge_id, play_token, nickname, time_limit_seconds)
  values (
    v_challenge.id,
    rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '='),
    v_name,
    v_challenge.total * private.config_int('challenge_seconds_per_question', 120)
  )
  returning * into v_play;
  return private.play_json(v_play);
end;
$$;
revoke all on function public.start_challenge_play(text, text, text) from public;
grant execute on function public.start_challenge_play(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- save_challenge_answer: one choice per question, changeable until the end. Says nothing
-- about being right.
-- ---------------------------------------------------------------------------
create or replace function public.save_challenge_answer(p_play_token text, p_position smallint, p_selected smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_play public.challenge_plays;
  v_total integer;
begin
  v_play := private.challenge_play(p_play_token);
  if v_play.id is null then
    raise exception 'unknown_play' using errcode = 'P0002';
  end if;
  if v_play.finished_at is not null then
    raise exception 'play_finished' using errcode = '22023';
  end if;
  if private.play_seconds_left(v_play) = 0 then
    perform private.finish_play(v_play);
    raise exception 'time_up' using errcode = '22023';
  end if;
  if p_selected is null or p_selected not between 1 and 5 then
    raise exception 'invalid_option' using errcode = '22023';
  end if;
  select c.total into v_total from public.challenges c where c.id = v_play.challenge_id;
  if p_position is null or p_position not between 1 and v_total then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  insert into public.challenge_play_answers (play_id, position, selected_option)
  values (v_play.id, p_position, p_selected)
  on conflict (play_id, position) do update set selected_option = excluded.selected_option, saved_at = now();

  return jsonb_build_object('saved', true, 'seconds_left', private.play_seconds_left(v_play));
end;
$$;
revoke all on function public.save_challenge_answer(text, smallint, smallint) from public;
grant execute on function public.save_challenge_answer(text, smallint, smallint) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- finish_challenge_play: ends the play (or returns it, already ended) with my score and time.
-- ---------------------------------------------------------------------------
create or replace function public.finish_challenge_play(p_play_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_play public.challenge_plays;
begin
  v_play := private.challenge_play(p_play_token);
  if v_play.id is null then
    raise exception 'unknown_play' using errcode = 'P0002';
  end if;
  v_play := private.finish_play(v_play);
  return private.play_result_json(v_play);
end;
$$;
revoke all on function public.finish_challenge_play(text) from public;
grant execute on function public.finish_challenge_play(text) to anon, authenticated;

-- Pictures: also those of questions in a live challenge (the browser cannot show the
-- question without them). Same rules as shared papers otherwise.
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
  ) or exists (
    select 1
    from public.challenges c
    join public.practice_set_items i on i.set_id = c.set_id
    where i.question_id::text = split_part(p_path, '/', 1)
      and c.expires_at > now()
  );
$$;

-- ST-60 · Fizzle: one daily question for everyone (ADR-0054).
--
-- Each Fizzle day starts at 06:00 Asia/Colombo (app_config fizzle_start_hour). The first
-- student to open the Fizzle that day picks it for their medium: one live question from the
-- reviewed bank, not used as a Fizzle in the last year; every other student in that medium
-- gets the same one. No scheduler is needed and nothing is picked for a medium nobody opens.
--
-- A student gets one try a day: start_fizzle starts a 60-second clock on the server
-- (fizzle_seconds) and answer_fizzle records the answer; an answer after the time (plus a few
-- seconds for the network) is a timeout. The play is a one-question practice set of kind
-- 'fizzle', so the attempt, explanation audio and error reports work as for any question. It
-- does not count toward the free plan's monthly questions, and submit_answer refuses it.
-- No answer or explanation leaves the server before the attempt is recorded.

insert into public.app_config (key, value) values
  ('fizzle_start_hour', '6'),
  ('fizzle_seconds', '60'),
  ('fizzle_grace_seconds', '5'),
  ('fizzle_repeat_days', '365')
on conflict (key) do nothing;

-- The Fizzle day a moment belongs to: the Colombo date, shifted so the day starts at 06:00.
create or replace function private.fizzle_day(p_at timestamptz default now())
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select ((p_at at time zone 'Asia/Colombo')
          - make_interval(hours => private.config_int('fizzle_start_hour', 6)))::date;
$$;
revoke all on function private.fizzle_day(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables: today's question per medium, and each student's one play a day
-- ---------------------------------------------------------------------------
create table public.fizzles (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  locale_code text not null references public.locales (code),
  question_id uuid not null references public.questions (id) on delete restrict,
  version_id uuid not null references public.question_versions (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (locale_code, day)
);
create index fizzles_question_idx on public.fizzles (question_id);

create table public.fizzle_plays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  fizzle_id uuid not null references public.fizzles (id) on delete cascade,
  day date not null,
  set_id uuid not null unique references public.practice_sets (id) on delete cascade,
  item_id uuid not null unique references public.practice_set_items (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  selected_option smallint check (selected_option between 1 and 5),
  is_correct boolean,
  time_ms integer check (time_ms >= 0),
  unique (user_id, day),
  constraint finished_has_result check ((finished_at is null) = (is_correct is null))
);
create index fizzle_plays_fizzle_idx on public.fizzle_plays (fizzle_id) where finished_at is not null;

-- Both are read and written only through the functions below.
alter table public.fizzles enable row level security;
alter table public.fizzle_plays enable row level security;
revoke all on public.fizzles, public.fizzle_plays from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Picking today's Fizzle for a medium (once; later calls read it)
-- ---------------------------------------------------------------------------
create or replace function private.todays_fizzle(p_locale text)
returns public.fizzles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := private.fizzle_day();
  v_row public.fizzles;
  v_question uuid;
  v_version uuid;
begin
  select * into v_row from public.fizzles f where f.locale_code = p_locale and f.day = v_day;
  if found then
    return v_row;
  end if;

  select q.id, q.live_version_id into v_question, v_version
  from public.questions q
  join public.units u on u.id = q.unit_id and u.in_syllabus
  join public.question_keys k on k.version_id = q.live_version_id
  where q.status = 'live' and q.locale_code = p_locale and q.live_version_id is not null
    and not exists (
      select 1 from public.fizzles f
      where f.question_id = q.id
        and f.day > v_day - private.config_int('fizzle_repeat_days', 365)
    )
  order by random()
  limit 1;
  if v_question is null then
    -- Every question was a Fizzle this year: take the one used longest ago.
    select q.id, q.live_version_id into v_question, v_version
    from public.questions q
    join public.units u on u.id = q.unit_id and u.in_syllabus
    join public.question_keys k on k.version_id = q.live_version_id
    left join lateral (select max(f.day) as last_day from public.fizzles f where f.question_id = q.id) l on true
    where q.status = 'live' and q.locale_code = p_locale and q.live_version_id is not null
    order by l.last_day nulls first, random()
    limit 1;
  end if;
  if v_question is null then
    return null; -- no live questions in this medium yet
  end if;

  insert into public.fizzles (day, locale_code, question_id, version_id)
  values (v_day, p_locale, v_question, v_version)
  on conflict (locale_code, day) do nothing;
  select * into v_row from public.fizzles f where f.locale_code = p_locale and f.day = v_day;
  return v_row;
end;
$$;
revoke all on function private.todays_fizzle(text) from public, anon, authenticated;

-- A finished play that ran out of time, closed by the server's clock.
create or replace function private.close_expired_fizzle(p_play public.fizzle_plays)
returns public.fizzle_plays
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_play public.fizzle_plays := p_play;
begin
  if v_play.finished_at is null
     and now() > v_play.started_at + make_interval(secs => private.config_int('fizzle_seconds', 60)
                                                        + private.config_int('fizzle_grace_seconds', 5)) then
    update public.fizzle_plays p
    set finished_at = v_play.started_at + make_interval(secs => private.config_int('fizzle_seconds', 60)),
        is_correct = false,
        time_ms = private.config_int('fizzle_seconds', 60) * 1000
    where p.id = v_play.id
    returning * into v_play;
  end if;
  return v_play;
end;
$$;
revoke all on function private.close_expired_fizzle(public.fizzle_plays) from public, anon, authenticated;

-- The whole state the app shows: today's Fizzle, my play, my streak and my week.
create or replace function private.fizzle_state(p_user uuid, p_locale text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := private.fizzle_day();
  v_play public.fizzle_plays;
  v_fizzle public.fizzles;
  v_seconds integer := private.config_int('fizzle_seconds', 60);
  v_state text;
  v_item jsonb;
  v_result jsonb;
  v_unit jsonb;
  v_streak integer := 0;
  v_week jsonb;
  v_top integer;
  v_ahead integer;
  v_players integer;
  v_day_number integer;
  v_cursor date;
begin
  -- Today's play, in whatever medium it was played; otherwise today's Fizzle in my medium.
  select * into v_play from public.fizzle_plays p where p.user_id = p_user and p.day = v_day for update;
  if found then
    v_play := private.close_expired_fizzle(v_play);
    select * into v_fizzle from public.fizzles f where f.id = v_play.fizzle_id;
  else
    v_fizzle := private.todays_fizzle(p_locale);
  end if;

  -- Streak: days in a row with a play, up to today (or yesterday, if today is still open).
  v_cursor := case when v_play.id is not null then v_day else v_day - 1 end;
  while exists (select 1 from public.fizzle_plays p where p.user_id = p_user and p.day = v_cursor) loop
    v_streak := v_streak + 1;
    v_cursor := v_cursor - 1;
  end loop;

  -- My last 7 Fizzle days, oldest first: true right, false wrong or late, null not played.
  select jsonb_agg(jsonb_build_object('day', d::date, 'correct', p.is_correct) order by d)
    into v_week
  from generate_series(v_day - 6, v_day, interval '1 day') d
  left join public.fizzle_plays p on p.user_id = p_user and p.day = d::date and p.finished_at is not null;

  if v_fizzle.id is null then
    return jsonb_build_object('state', 'none', 'day', v_day, 'streak', v_streak, 'week', v_week,
                              'seconds', v_seconds);
  end if;

  select count(*)::integer into v_day_number
  from public.fizzles f where f.locale_code = v_fizzle.locale_code and f.day <= v_fizzle.day;

  select jsonb_build_object('id', u.id, 'position', u.position,
                            'name', coalesce(u.names ->> v_fizzle.locale_code, u.names ->> 'ta'))
    into v_unit
  from public.questions q join public.units u on u.id = q.unit_id where q.id = v_fizzle.question_id;

  v_state := case
    when v_play.id is null then 'new'
    when v_play.finished_at is null then 'playing'
    else 'done' end;

  -- The question itself only once my clock runs (never before start_fizzle).
  if v_state <> 'new' then
    select jsonb_build_object(
             'item_id', v_play.item_id,
             'position', 1,
             'stem', v.stem,
             'options', v.options,
             'diagram_path', v.diagram_path,
             'difficulty', q.difficulty,
             'source', q.source)
      into v_item
    from public.question_versions v join public.questions q on q.id = v.question_id
    where v.id = v_fizzle.version_id;
  end if;

  -- The answer and explanation only after my try is recorded.
  if v_state = 'done' then
    -- Top N % among today's players in this medium: right answers first, then faster.
    select count(*) filter (where p.is_correct and (p.time_ms < v_play.time_ms
                                                     or (p.time_ms = v_play.time_ms and p.started_at < v_play.started_at))),
           count(*)
      into v_ahead, v_players
    from public.fizzle_plays p where p.fizzle_id = v_fizzle.id and p.finished_at is not null;
    v_top := case when v_play.is_correct
                  then greatest(1, ceil(100.0 * (v_ahead + 1) / greatest(v_players, 1)))::integer end;

    select jsonb_build_object(
             'is_correct', v_play.is_correct,
             'timed_out', v_play.selected_option is null,
             'selected', v_play.selected_option,
             'time_ms', v_play.time_ms,
             'top_percent', v_top,
             'correct_option', k.correct_option,
             'explanation', k.explanation)
      into v_result
    from public.question_keys k where k.version_id = v_fizzle.version_id;
  end if;

  return jsonb_build_object(
    'state', v_state,
    'day', v_fizzle.day,
    'day_number', v_day_number,
    'medium', v_fizzle.locale_code,
    'seconds', v_seconds,
    'seconds_left', case when v_state = 'playing' then greatest(0, ceil(extract(epoch from (
                      v_play.started_at + make_interval(secs => v_seconds) - now())))::integer) end,
    'unit', v_unit,
    'item', v_item,
    'result', v_result,
    'streak', v_streak,
    'week', v_week
  );
end;
$$;
revoke all on function private.fizzle_state(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The API: get, start, answer
-- ---------------------------------------------------------------------------
create or replace function public.get_fizzle()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_locale text;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('get_fizzle', 120, 3600);
  select p.locale_code into v_locale from public.profiles p where p.id = v_user;
  return private.fizzle_state(v_user, v_locale);
end;
$$;
revoke all on function public.get_fizzle() from public, anon;
grant execute on function public.get_fizzle() to authenticated;

create or replace function public.start_fizzle()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_locale text;
  v_day date := private.fizzle_day();
  v_fizzle public.fizzles;
  v_set uuid;
  v_item uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('start_fizzle', 30, 3600);
  select p.locale_code into v_locale from public.profiles p where p.id = v_user;

  -- One try a day: a second start resumes the same clock.
  perform 1 from public.fizzle_plays p where p.user_id = v_user and p.day = v_day;
  if not found then
    v_fizzle := private.todays_fizzle(v_locale);
    if v_fizzle.id is null then
      raise exception 'no_fizzle' using errcode = '22023';
    end if;
    insert into public.practice_sets (user_id, kind, unit_id)
    select v_user, 'fizzle', q.unit_id from public.questions q where q.id = v_fizzle.question_id
    returning id into v_set;
    insert into public.practice_set_items (set_id, position, question_id, version_id)
    values (v_set, 1, v_fizzle.question_id, v_fizzle.version_id)
    returning id into v_item;
    insert into public.fizzle_plays (user_id, fizzle_id, day, set_id, item_id)
    values (v_user, v_fizzle.id, v_day, v_set, v_item)
    on conflict (user_id, day) do nothing;
  end if;
  return private.fizzle_state(v_user, v_locale);
end;
$$;
revoke all on function public.start_fizzle() from public, anon;
grant execute on function public.start_fizzle() to authenticated;

-- p_selected null = the time ran out on my screen.
create or replace function public.answer_fizzle(p_selected smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_locale text;
  v_play public.fizzle_plays;
  v_fizzle public.fizzles;
  v_correct smallint;
  v_time integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_selected is not null and (p_selected < 1 or p_selected > 5) then
    raise exception 'invalid_option' using errcode = '22023';
  end if;
  perform private.check_rate_limit('answer_fizzle', 30, 3600);
  select p.locale_code into v_locale from public.profiles p where p.id = v_user;

  select * into v_play from public.fizzle_plays p
  where p.user_id = v_user and p.day = private.fizzle_day() for update;
  if not found then
    raise exception 'not_started' using errcode = '22023';
  end if;
  v_play := private.close_expired_fizzle(v_play);
  if v_play.finished_at is not null then
    if p_selected is null then
      return private.fizzle_state(v_user, v_locale); -- the timeout was already recorded
    end if;
    raise exception 'already_answered' using errcode = '23505';
  end if;

  v_time := least(private.config_int('fizzle_seconds', 60) * 1000,
                  greatest(0, (extract(epoch from (now() - v_play.started_at)) * 1000)::integer));

  if p_selected is null then
    -- Too early for a timeout by the server's clock: keep playing.
    if v_time < private.config_int('fizzle_seconds', 60) * 1000 - 2000 then
      return private.fizzle_state(v_user, v_locale);
    end if;
    update public.fizzle_plays p
    set finished_at = now(), is_correct = false, time_ms = v_time
    where p.id = v_play.id;
    return private.fizzle_state(v_user, v_locale);
  end if;

  select * into v_fizzle from public.fizzles f where f.id = v_play.fizzle_id;
  select k.correct_option into v_correct from public.question_keys k where k.version_id = v_fizzle.version_id;
  if not found then
    raise exception 'answer_key_missing' using errcode = 'P0001';
  end if;

  -- Record the attempt first; only then does the state carry the answer and explanation.
  insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms)
  select v_user, v_play.item_id, v_fizzle.question_id, v_fizzle.version_id, q.unit_id,
         p_selected, p_selected = v_correct, v_time
  from public.questions q where q.id = v_fizzle.question_id;

  update public.fizzle_plays p
  set finished_at = now(), selected_option = p_selected, is_correct = (p_selected = v_correct), time_ms = v_time
  where p.id = v_play.id;
  update public.practice_sets s set completed_at = now() where s.id = v_play.set_id;

  return private.fizzle_state(v_user, v_locale);
end;
$$;
revoke all on function public.answer_fizzle(smallint) from public, anon;
grant execute on function public.answer_fizzle(smallint) to authenticated;

-- ---------------------------------------------------------------------------
-- A Fizzle is answered only through answer_fizzle (its clock), and is not one of the free
-- plan's monthly practice questions. (Same as 20261228000002, with 'fizzle' added.)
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
  where i.id = p_item_id and s.user_id = v_user and s.kind not in ('model_paper', 'fizzle');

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

-- The free plan's practice questions a month count practice answers only, not model papers.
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
    and s.kind not in ('model_paper', 'fizzle')
    and a.answered_at >= private.colombo_month_start();
$$;
revoke all on function private.answered_this_month(uuid, uuid) from public, anon, authenticated;

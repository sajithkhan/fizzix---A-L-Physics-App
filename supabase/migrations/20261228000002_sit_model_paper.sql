-- ST-32 · Sit my model paper with a timer (Screens 8 and 4).
--
-- "Write now" starts a countdown for the paper's time (50 MCQs = 2 hours, scaled). The clock
-- is the server's: start_model_paper stamps started_at and the time limit once, and every
-- later call measures against them, so a phone's clock (or killing the app) changes nothing.
-- Answers are saved one by one (they can be changed until the end) without saying whether
-- they are right. finish_model_paper ends the paper (or the server ends it at the deadline),
-- records an attempt for each answered question, and only then returns the score, the time
-- taken, a per-unit breakdown, and each question's correct option and explanation.
--
-- Answers to a model paper never come from submit_answer (it refuses paper items), and paper
-- answers do not use up the free plan's practice questions (ST-43): the paper has its own
-- monthly allowance, checked when it is made (ST-31).

insert into public.app_config (key, value, is_public) values
  ('model_paper_grace_seconds', '15', false),
  ('paper_answers_per_hour', '600', false)
on conflict (key) do nothing;

alter table public.practice_sets
  add column started_at timestamptz,
  add column time_limit_seconds integer check (time_limit_seconds is null or time_limit_seconds > 0);

-- One saved choice per question of a paper being sat. Written only by save_paper_answer.
create table public.paper_answers (
  set_item_id uuid primary key references public.practice_set_items (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  selected_option smallint not null check (selected_option between 1 and 5),
  saved_at timestamptz not null default now()
);
create index paper_answers_user_idx on public.paper_answers (user_id);

alter table public.paper_answers enable row level security;
create policy "own paper answers readable" on public.paper_answers for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.paper_answers from anon, authenticated;
grant select on public.paper_answers to authenticated;

-- ---------------------------------------------------------------------------
-- Practice answers only: a model paper's answers wait for the end of the paper.
-- (Same as 20261207000001 with the kind check added.)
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
  where i.id = p_item_id and s.user_id = v_user and s.kind <> 'model_paper';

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
    and s.kind <> 'model_paper'
    and a.answered_at >= private.colombo_month_start();
$$;
revoke all on function private.answered_this_month(uuid, uuid) from public, anon, authenticated;

-- A paper of mine, locked for this call. Raises unknown_paper for anything else.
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
  where s.id = p_set_id and s.user_id = (select auth.uid()) and s.kind = 'model_paper'
  for update;
  if not found then
    raise exception 'unknown_paper' using errcode = '22023';
  end if;
  return v_set;
end;
$$;
revoke all on function private.my_model_paper(uuid) from public, anon, authenticated;

-- Seconds left on a started paper, by the server's clock (never below 0).
create or replace function private.paper_seconds_left(p_set public.practice_sets)
returns integer
language sql
stable
set search_path = ''
as $$
  select greatest(0, ceil(extract(epoch from (p_set.started_at + make_interval(secs => p_set.time_limit_seconds) - now())))::integer);
$$;
revoke all on function private.paper_seconds_left(public.practice_sets) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- start_model_paper: "Write now". Starts the clock once (later calls resume it) and
-- returns the questions, my saved choices and the seconds left. No answers.
-- ---------------------------------------------------------------------------
create or replace function public.start_model_paper(p_set_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set public.practice_sets;
  v_count integer;
  v_items jsonb;
  v_answers jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('start_model_paper', private.config_int('model_papers_per_hour', 30) * 4, 3600);

  v_set := private.my_model_paper(p_set_id);
  if v_set.completed_at is not null then
    raise exception 'paper_finished' using errcode = '22023';
  end if;

  if v_set.started_at is null then
    select count(*) into v_count from public.practice_set_items i where i.set_id = v_set.id;
    update public.practice_sets s
    set started_at = now(),
        time_limit_seconds = greatest(60, round(v_count * private.config_int('model_paper_minutes_full', 120) * 60.0
                                               / private.config_int('model_paper_max_questions', 50))::integer)
    where s.id = v_set.id
    returning * into v_set;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'item_id', i.id,
           'position', i.position,
           'unit_id', q.unit_id,
           'stem', v.stem,
           'options', v.options,
           'diagram_path', v.diagram_path,
           'difficulty', q.difficulty,
           'source', q.source
         ) order by i.position), '[]'::jsonb)
    into v_items
  from public.practice_set_items i
  join public.question_versions v on v.id = i.version_id
  join public.questions q on q.id = i.question_id
  where i.set_id = v_set.id;

  select coalesce(jsonb_agg(jsonb_build_object('item_id', a.set_item_id, 'selected', a.selected_option)), '[]'::jsonb)
    into v_answers
  from public.paper_answers a
  join public.practice_set_items i on i.id = a.set_item_id
  where i.set_id = v_set.id;

  return jsonb_build_object(
    'set_id', v_set.id,
    'time_limit_seconds', v_set.time_limit_seconds,
    'seconds_left', private.paper_seconds_left(v_set),
    'items', v_items,
    'answers', v_answers
  );
end;
$$;
revoke all on function public.start_model_paper(uuid) from public, anon;
grant execute on function public.start_model_paper(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- save_paper_answer: keeps (or changes) one choice while the clock runs. Says nothing about
-- whether it is right.
-- ---------------------------------------------------------------------------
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
  where i.id = p_item_id and s.user_id = v_user and s.kind = 'model_paper';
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
-- finish_model_paper: ends the paper (once; later calls show the same result), records an
-- attempt per answered question, then returns the result with answers and explanations.
-- ---------------------------------------------------------------------------
create or replace function public.finish_model_paper(p_set_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set public.practice_sets;
  v_deadline timestamptz;
  v_items jsonb;
  v_units jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('finish_model_paper', private.config_int('model_papers_per_hour', 30) * 4, 3600);

  v_set := private.my_model_paper(p_set_id);
  if v_set.started_at is null then
    raise exception 'paper_not_started' using errcode = '22023';
  end if;
  v_deadline := v_set.started_at + make_interval(secs => v_set.time_limit_seconds);

  if v_set.completed_at is null then
    -- Time taken stops at the deadline, even if the app finishes later.
    update public.practice_sets s set completed_at = least(now(), v_deadline)
    where s.id = v_set.id
    returning * into v_set;

    insert into public.attempts (user_id, set_item_id, question_id, version_id, unit_id, selected_option, is_correct, time_ms)
    select v_user, i.id, i.question_id, i.version_id, q.unit_id, a.selected_option,
           a.selected_option = k.correct_option,
           greatest(0, (extract(epoch from (least(a.saved_at, v_deadline) - v_set.started_at)) * 1000)::integer)
    from public.paper_answers a
    join public.practice_set_items i on i.id = a.set_item_id
    join public.questions q on q.id = i.question_id
    join public.question_keys k on k.version_id = i.version_id
    where i.set_id = v_set.id
    on conflict (set_item_id) do nothing;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'item_id', i.id,
           'position', i.position,
           'unit_id', q.unit_id,
           'selected', at.selected_option,
           'is_correct', coalesce(at.is_correct, false),
           'correct_option', k.correct_option,
           'explanation', k.explanation
         ) order by i.position), '[]'::jsonb)
    into v_items
  from public.practice_set_items i
  join public.questions q on q.id = i.question_id
  left join public.question_keys k on k.version_id = i.version_id
  left join public.attempts at on at.set_item_id = i.id
  where i.set_id = v_set.id;

  select coalesce(jsonb_agg(to_jsonb(u) - 'first_position' order by u.first_position), '[]'::jsonb)
    into v_units
  from (
    select q.unit_id,
           min(i.position) as first_position,
           count(*)::integer as total,
           count(*) filter (where at.is_correct)::integer as correct
    from public.practice_set_items i
    join public.questions q on q.id = i.question_id
    left join public.attempts at on at.set_item_id = i.id
    where i.set_id = v_set.id
    group by q.unit_id
  ) u;

  return jsonb_build_object(
    'set_id', v_set.id,
    'total', jsonb_array_length(v_items),
    'answered', (select count(*)::integer from jsonb_array_elements(v_items) e where e -> 'selected' <> 'null'::jsonb),
    'score', (select count(*)::integer from jsonb_array_elements(v_items) e where (e ->> 'is_correct')::boolean),
    'time_taken_seconds', greatest(0, round(extract(epoch from (v_set.completed_at - v_set.started_at)))::integer),
    'time_limit_seconds', v_set.time_limit_seconds,
    'units', v_units,
    'items', v_items
  );
end;
$$;
revoke all on function public.finish_model_paper(uuid) from public, anon;
grant execute on function public.finish_model_paper(uuid) to authenticated;

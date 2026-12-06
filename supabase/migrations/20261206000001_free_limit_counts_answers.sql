-- Fix (staging feedback, 2026-12-06): the free daily limit counted questions *served*, so
-- opening a set (which serves up to 10 at once) used up the day even if only one was
-- answered. "10 questions a day" means 10 answered.
--
-- * private.answered_today(user): answers since 00:00 Sri Lanka time.
-- * get_practice_set and get_similar_question: a free student may start a set while answers
--   remain, and a set holds at most what remains. Opening or leaving sets costs nothing.
-- * submit_answer: refuses an answer past the limit (P0402), so questions served earlier
--   cannot be answered beyond it. Answers and explanations stay behind the limit; question
--   text alone was never secret.
-- * get_similar_question: "not seen" means not answered (and not later in the same set).
--   Serving counted as seen, so leaving a set of 10 after one answer used up every similar
--   question. Same root cause, same fix.
-- Premium is unchanged (no limit).

create or replace function private.answered_today(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.attempts a
  where a.user_id = p_user and a.answered_at >= private.colombo_day_start();
$$;
revoke all on function private.answered_today(uuid) from public, anon, authenticated;

create or replace function public.get_practice_set(
  p_unit_id uuid,
  p_size integer default 10,
  p_difficulty smallint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_locale text;
  v_premium boolean;
  v_answered_today integer;
  v_free_limit integer;
  v_allowed integer;
  v_set_id uuid;
  v_items jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_size is null or p_size < 1 or p_size > private.config_int('max_set_size', 50) then
    raise exception 'invalid_size' using errcode = '22023';
  end if;
  if p_difficulty is not null and p_difficulty not between 1 and 3 then
    raise exception 'invalid_difficulty' using errcode = '22023';
  end if;
  if not exists (select 1 from public.units u where u.id = p_unit_id and u.in_syllabus) then
    raise exception 'unknown_unit' using errcode = '22023';
  end if;

  perform private.check_rate_limit('get_practice_set', private.config_int('practice_sets_per_hour', 60), 3600);

  select p.locale_code into v_locale from public.profiles p where p.id = v_user;
  v_premium := private.is_premium(v_user);

  v_allowed := p_size;
  if not v_premium then
    v_free_limit := private.config_int('free_daily_mcq', 10);
    v_answered_today := private.answered_today(v_user);
    v_allowed := least(p_size, greatest(v_free_limit - v_answered_today, 0));
    if v_allowed = 0 then
      raise exception 'daily_limit_reached' using errcode = 'P0402';
    end if;
  end if;

  insert into public.practice_sets (user_id, kind, unit_id)
  values (v_user, 'practice', p_unit_id)
  returning id into v_set_id;

  -- Prefer questions the student has not answered yet; fall back to older ones.
  with picked as (
    select q.id as question_id, q.live_version_id as version_id
    from public.questions q
    where q.unit_id = p_unit_id
      and q.locale_code = v_locale
      and q.status = 'live'
      and q.live_version_id is not null
      and (p_difficulty is null or q.difficulty = p_difficulty)
    order by (exists (select 1 from public.attempts a where a.user_id = v_user and a.question_id = q.id)), random()
    limit v_allowed
  ),
  numbered as (
    select question_id, version_id, row_number() over () as position from picked
  )
  insert into public.practice_set_items (set_id, position, question_id, version_id)
  select v_set_id, n.position, n.question_id, n.version_id from numbered n;

  select coalesce(jsonb_agg(jsonb_build_object(
           'item_id', i.id,
           'position', i.position,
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
  where i.set_id = v_set_id;

  -- ST-14: nothing to practise here yet. Raising rolls back the empty set.
  if v_items = '[]'::jsonb then
    raise exception 'no_questions' using errcode = 'P0002';
  end if;

  return jsonb_build_object('set_id', v_set_id, 'premium', v_premium, 'items', v_items);
end;
$$;

create or replace function public.get_similar_question(p_item_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_source record;
  v_locale text;
  v_premium boolean;
  v_answered_today integer;
  v_pick record;
  v_set_id uuid;
  v_item_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- The question it should be like: one of mine, already answered.
  select q.unit_id, q.topic_id, q.difficulty, i.set_id
    into v_source
  from public.practice_set_items i
  join public.practice_sets s on s.id = i.set_id
  join public.questions q on q.id = i.question_id
  where i.id = p_item_id and s.user_id = v_user;
  if not found then
    raise exception 'unknown_item' using errcode = '22023';
  end if;
  if not exists (select 1 from public.attempts a where a.set_item_id = p_item_id) then
    raise exception 'not_answered' using errcode = '22023';
  end if;

  perform private.check_rate_limit('get_practice_set', private.config_int('practice_sets_per_hour', 60), 3600);

  select p.locale_code into v_locale from public.profiles p where p.id = v_user;
  v_premium := private.is_premium(v_user);
  if not v_premium then
    v_answered_today := private.answered_today(v_user);
    if v_answered_today >= private.config_int('free_daily_mcq', 10) then
      raise exception 'daily_limit_reached' using errcode = 'P0402';
    end if;
  end if;

  -- Same level first, then the next one up; never one I have been served before.
  select q.id as question_id, q.live_version_id as version_id, q.difficulty, q.source,
         v.stem, v.options, v.diagram_path
    into v_pick
  from public.questions q
  join public.question_versions v on v.id = q.live_version_id
  where q.unit_id = v_source.unit_id
    and (v_source.topic_id is null or q.topic_id = v_source.topic_id)
    and q.locale_code = v_locale
    and q.status = 'live'
    and q.difficulty in (v_source.difficulty, least(v_source.difficulty + 1, 3))
    -- "Not seen": not answered before, and not waiting later in the same set. A question
    -- that was only served in a set the student left (never shown) still counts as new.
    and not exists (
      select 1 from public.attempts a where a.user_id = v_user and a.question_id = q.id
    )
    and not exists (
      select 1 from public.practice_set_items i
      where i.set_id = v_source.set_id and i.question_id = q.id
    )
  order by (q.difficulty <> v_source.difficulty), random()
  limit 1;
  if not found then
    raise exception 'no_similar' using errcode = 'P0002';
  end if;

  insert into public.practice_sets (user_id, kind, unit_id)
  values (v_user, 'practice', v_source.unit_id)
  returning id into v_set_id;
  insert into public.practice_set_items (set_id, position, question_id, version_id)
  values (v_set_id, 1, v_pick.question_id, v_pick.version_id)
  returning id into v_item_id;

  return jsonb_build_object(
    'set_id', v_set_id,
    'premium', v_premium,
    'items', jsonb_build_array(jsonb_build_object(
      'item_id', v_item_id,
      'position', 1,
      'stem', v_pick.stem,
      'options', v_pick.options,
      'diagram_path', v_pick.diagram_path,
      'difficulty', v_pick.difficulty,
      'source', v_pick.source
    ))
  );
end;
$$;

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
  where i.id = p_item_id and s.user_id = v_user;

  if not found then
    raise exception 'unknown_item' using errcode = '22023';
  end if;
  if exists (select 1 from public.attempts a where a.set_item_id = p_item_id) then
    raise exception 'already_answered' using errcode = '23505';
  end if;
  -- The free daily limit counts answers (fix 2026-12-06): checked here too, so questions
  -- served earlier cannot be answered past the limit.
  if not private.is_premium(v_user)
     and private.answered_today(v_user) >= private.config_int('free_daily_mcq', 10) then
    raise exception 'daily_limit_reached' using errcode = 'P0402';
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

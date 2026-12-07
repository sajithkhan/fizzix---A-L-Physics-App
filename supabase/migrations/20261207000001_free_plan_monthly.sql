-- ST-43 follow-up · The free plan is monthly (product owner, 2026-12-07; ADR-0028).
--
-- Free, per calendar month (resets on the 1st, 00:00 Asia/Colombo, for everyone):
--   * 5 MCQs answered in each unit                (free_monthly_mcq_per_unit)
--   * 1 model paper generated, view only          (free_monthly_model_paper)
--     – downloading and sharing is Premium only
--   * 1 Photo AI sample question                  (free_monthly_photo)
--   * nothing else
-- Premium (LKR 1,999 a month from the purchase date, as Google Play renews it): unlimited
-- MCQs and model papers with download and share, 5 photos a day (premium_daily_photo).
--
-- Replaces the daily allowances of 20261206000002_free_plan.sql and the daily MCQ count of
-- 20261206000001. The limit error is now `free_limit_reached` (P0402): it is no longer daily.

delete from public.app_config
where key in ('free_daily_mcq', 'free_daily_model_paper', 'free_daily_photo');

insert into public.app_config (key, value, is_public) values
  ('free_monthly_mcq_per_unit', '5', true),
  ('free_monthly_model_paper', '1', true),
  ('free_monthly_photo', '1', true)
on conflict (key) do nothing;

-- 00:00 on the 1st of this month, Sri Lanka time: when free allowances started.
create or replace function private.colombo_month_start()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (date_trunc('month', now() at time zone 'Asia/Colombo')) at time zone 'Asia/Colombo';
$$;
revoke all on function private.colombo_month_start() from public, anon, authenticated;

-- 00:00 on the 1st of next month, Sri Lanka time: when free allowances renew. Computed in
-- local time (adding a month to a UTC instant lands on the wrong day).
create or replace function private.colombo_next_month_start()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (date_trunc('month', now() at time zone 'Asia/Colombo') + interval '1 month')
         at time zone 'Asia/Colombo';
$$;
revoke all on function private.colombo_next_month_start() from public, anon, authenticated;

-- Questions a student answered in one unit since the 1st (Sri Lanka time).
create or replace function private.answered_this_month(p_user uuid, p_unit uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.attempts a
  where a.user_id = p_user
    and a.unit_id = p_unit
    and a.answered_at >= private.colombo_month_start();
$$;
revoke all on function private.answered_this_month(uuid, uuid) from public, anon, authenticated;

-- How many of a feature a student may use in its period. null = unlimited.
--   mcq:         per unit per month (free) · unlimited (Premium)
--   model_paper: per month (free)          · unlimited (Premium)
--   photo:       per month (free)          · per day (Premium)
create or replace function private.plan_allowance(p_user uuid, p_feature text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_premium boolean := coalesce(private.is_premium(p_user), false);
begin
  case p_feature
    when 'mcq' then
      return case when v_premium then null else private.config_int('free_monthly_mcq_per_unit', 5) end;
    when 'model_paper' then
      return case when v_premium then null else private.config_int('free_monthly_model_paper', 1) end;
    when 'photo' then
      return case
        when v_premium then private.config_int('premium_daily_photo', 5)
        else private.config_int('free_monthly_photo', 1)
      end;
    else
      raise exception 'invalid_input' using errcode = '22023';
  end case;
end;
$$;
revoke all on function private.plan_allowance(uuid, text) from public, anon, authenticated;

-- When the current allowance period began, for counting use. null = unlimited, nothing to count.
create or replace function private.plan_period_start(p_user uuid, p_feature text)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_premium boolean := coalesce(private.is_premium(p_user), false);
begin
  if p_feature not in ('mcq', 'model_paper', 'photo') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if not v_premium then
    return private.colombo_month_start();
  end if;
  return case when p_feature = 'photo' then private.colombo_day_start() else null end;
end;
$$;
revoke all on function private.plan_period_start(uuid, text) from public, anon, authenticated;

-- True when a free student has used this month's questions in the unit.
create or replace function private.mcq_limit_reached(p_user uuid, p_unit uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := private.plan_allowance(p_user, 'mcq');
begin
  return v_limit is not null and private.answered_this_month(p_user, p_unit) >= v_limit;
end;
$$;
revoke all on function private.mcq_limit_reached(uuid, uuid) from public, anon, authenticated;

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
  v_limit integer;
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

  -- Free: a set holds at most the questions left in this unit this month. Opening or
  -- leaving a set costs nothing; only answers count (ADR-0026).
  v_allowed := p_size;
  v_limit := private.plan_allowance(v_user, 'mcq');
  if v_limit is not null then
    v_allowed := least(p_size, greatest(v_limit - private.answered_this_month(v_user, p_unit_id), 0));
    if v_allowed = 0 then
      raise exception 'free_limit_reached' using errcode = 'P0402';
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
  if private.mcq_limit_reached(v_user, v_source.unit_id) then
    raise exception 'free_limit_reached' using errcode = 'P0402';
  end if;

  -- Same level first, then the next one up; never one I have answered or that waits later
  -- in the same set.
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
  -- Checked here too, so questions served earlier (or last month) cannot be answered past
  -- this month's free questions in the unit. Nothing is recorded or revealed.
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

-- What the signed-in student's plan allows, for the Premium screen and limit messages.
-- p_unit_id (optional): also how many questions are used and left in that unit this month.
-- Read only; decides nothing.
drop function if exists public.my_plan();
create or replace function public.my_plan(p_unit_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_premium boolean;
  v_unit jsonb := null;
  v_limit integer;
  v_used integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_premium := coalesce(private.is_premium(v_user), false);
  v_limit := private.plan_allowance(v_user, 'mcq');

  if p_unit_id is not null then
    if not exists (select 1 from public.units u where u.id = p_unit_id) then
      raise exception 'unknown_unit' using errcode = '22023';
    end if;
    v_used := private.answered_this_month(v_user, p_unit_id);
    v_unit := jsonb_build_object(
      'unit_id', p_unit_id,
      'mcq_used', v_used,
      'mcq_left', case when v_limit is null then null else greatest(v_limit - v_used, 0) end
    );
  end if;

  return jsonb_build_object(
    'premium', v_premium,
    'mcq_per_unit', v_limit,
    'model_paper_limit', private.plan_allowance(v_user, 'model_paper'),
    'model_paper_save', v_premium,
    'photo_limit', private.plan_allowance(v_user, 'photo'),
    'photo_period', case when v_premium then 'day' else 'month' end,
    'free', jsonb_build_object(
      'mcq_per_unit', private.config_int('free_monthly_mcq_per_unit', 5),
      'model_paper', private.config_int('free_monthly_model_paper', 1),
      'photo', private.config_int('free_monthly_photo', 1)
    ),
    'premium_photo', private.config_int('premium_daily_photo', 5),
    'price_monthly_lkr', private.config_int('premium_monthly_lkr', 1999),
    'resets_at', private.colombo_next_month_start(),
    'unit', v_unit
  );
end;
$$;
revoke all on function public.my_plan(uuid) from public, anon;
grant execute on function public.my_plan(uuid) to authenticated;

drop function if exists private.answered_today(uuid);

-- ST-31 · Generate and preview my model paper (Screen 8).
--
-- The student picks units, a count for each (steps of 5, at least 5) and a difficulty
-- (1, 2, 3, or null for mixed); ST-29/ST-30 build that choice in the app. This function
-- draws the paper from the verified bank (live questions in the student's medium), avoids
-- questions served to the student in the last 7 days where it can, records the paper as a
-- 'model_paper' set, and returns only what the preview shows: the paper number, time and
-- total, a per-unit summary and the first question (stem, options, picture). Never an answer
-- or explanation, and no item ids (answering the paper is ST-32).
--
-- Entitlement is decided here: free students get private.plan_allowance('model_paper')
-- papers a month (1 by default, ST-43); Premium is unlimited.

insert into public.app_config (key, value, is_public) values
  ('model_paper_max_questions', '50', true),
  ('model_paper_minutes_full', '120', true),
  ('model_paper_no_repeat_days', '7', false),
  ('model_papers_per_hour', '30', false)
on conflict (key) do nothing;

create or replace function public.create_model_paper(p_units jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_max integer := private.config_int('model_paper_max_questions', 50);
  v_rows integer;
  v_distinct integer;
  v_known integer;
  v_total integer;
  v_valid boolean;
  v_locale text;
  v_premium boolean;
  v_limit integer;
  v_used integer;
  v_since timestamptz;
  v_set_id uuid;
  v_unit record;
  v_position integer := 0;
  v_served integer;
  v_summary jsonb := '[]'::jsonb;
  v_number integer;
  v_first jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Input: a non-empty array of {unit_id, count, difficulty}, each unit once, counts in
  -- steps of 5 from 5, difficulty 1-3 or null (mixed), at most 50 questions in all.
  if p_units is null or jsonb_typeof(p_units) <> 'array' or jsonb_array_length(p_units) = 0 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  begin
    select count(*),
           count(distinct (e ->> 'unit_id')::uuid),
           coalesce(sum((e ->> 'count')::integer), 0),
           coalesce(bool_and(coalesce(
             jsonb_typeof(e) = 'object'
             and jsonb_typeof(e -> 'count') = 'number'
             and (e ->> 'count')::numeric = trunc((e ->> 'count')::numeric)
             and (e ->> 'count')::integer >= 5
             and (e ->> 'count')::integer % 5 = 0
             and (coalesce(jsonb_typeof(e -> 'difficulty'), 'null') = 'null'
                  or (jsonb_typeof(e -> 'difficulty') = 'number' and e ->> 'difficulty' in ('1', '2', '3'))),
             false)), false)
      into v_rows, v_distinct, v_total, v_valid
    from jsonb_array_elements(p_units) e;
  exception when invalid_text_representation or numeric_value_out_of_range or cannot_coerce then
    raise exception 'invalid_input' using errcode = '22023';
  end;
  if not v_valid or v_distinct <> v_rows or v_total < 5 or v_total > v_max then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select count(*) into v_known
  from public.units u
  where u.in_syllabus and u.id in (select (e ->> 'unit_id')::uuid from jsonb_array_elements(p_units) e);
  if v_known <> v_rows then
    raise exception 'unknown_unit' using errcode = '22023';
  end if;

  perform private.check_rate_limit('create_model_paper', private.config_int('model_papers_per_hour', 30), 3600);

  select p.locale_code into v_locale from public.profiles p where p.id = v_user;
  v_premium := coalesce(private.is_premium(v_user), false);

  -- Free: papers a month (Premium: unlimited).
  v_limit := private.plan_allowance(v_user, 'model_paper');
  if v_limit is not null then
    v_since := private.plan_period_start(v_user, 'model_paper');
    select count(*) into v_used
    from public.practice_sets s
    where s.user_id = v_user and s.kind = 'model_paper' and s.created_at >= v_since;
    if v_used >= v_limit then
      raise exception 'free_limit_reached' using errcode = 'P0402';
    end if;
  end if;

  insert into public.practice_sets (user_id, kind)
  values (v_user, 'model_paper')
  returning id into v_set_id;

  -- Unit by unit, in the order picked: questions not served to me lately come first, then
  -- (only if the bank is too small) older ones, at random within each group.
  for v_unit in
    select (e ->> 'unit_id')::uuid as unit_id,
           (e ->> 'count')::integer as requested,
           (e ->> 'difficulty')::smallint as difficulty
    from jsonb_array_elements(p_units) with ordinality as x(e, n)
    order by x.n
  loop
    with picked as (
      select q.id as question_id, q.live_version_id as version_id,
             row_number() over (
               order by exists (
                 select 1 from public.practice_set_items i
                 join public.practice_sets s on s.id = i.set_id
                 where s.user_id = v_user and i.question_id = q.id
                   and i.served_at >= now() - make_interval(days => private.config_int('model_paper_no_repeat_days', 7))
               ), random()
             ) as rn
      from public.questions q
      where q.unit_id = v_unit.unit_id
        and q.locale_code = v_locale
        and q.status = 'live'
        and q.live_version_id is not null
        and (v_unit.difficulty is null or q.difficulty = v_unit.difficulty)
    )
    insert into public.practice_set_items (set_id, position, question_id, version_id)
    select v_set_id, v_position + p.rn, p.question_id, p.version_id
    from picked p
    where p.rn <= v_unit.requested;
    get diagnostics v_served = row_count;
    v_position := v_position + v_served;
    v_summary := v_summary || jsonb_build_array(jsonb_build_object(
      'unit_id', v_unit.unit_id,
      'requested', v_unit.requested,
      'served', v_served,
      'difficulty', v_unit.difficulty
    ));
  end loop;

  -- Nothing to put on the paper: raising rolls back the empty set (and does not use up the
  -- free paper).
  if v_position = 0 then
    raise exception 'no_questions' using errcode = 'P0002';
  end if;

  select count(*) into v_number
  from public.practice_sets s
  where s.user_id = v_user and s.kind = 'model_paper';

  select jsonb_build_object('stem', v.stem, 'options', v.options, 'diagram_path', v.diagram_path)
    into v_first
  from public.practice_set_items i
  join public.question_versions v on v.id = i.version_id
  where i.set_id = v_set_id and i.position = 1;

  return jsonb_build_object(
    'set_id', v_set_id,
    'number', v_number,
    'total', v_position,
    'minutes', round(v_position * private.config_int('model_paper_minutes_full', 120)::numeric / v_max)::integer,
    'premium', v_premium,
    'units', v_summary,
    'first', v_first
  );
end;
$$;
revoke all on function public.create_model_paper(jsonb) from public, anon;
grant execute on function public.create_model_paper(jsonb) to authenticated;

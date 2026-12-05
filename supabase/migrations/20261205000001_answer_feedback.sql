-- ST-15 · Answer an MCQ with instant feedback
--
-- Each served question now carries its source (past paper based / AI variant / Photo AI), so
-- the practice screen can show its tags: unit, difficulty and source. Still no answer or
-- explanation: those come only from submit_answer, after the attempt is recorded.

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
  v_served_today integer;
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
    select count(*) into v_served_today
    from public.practice_set_items i
    join public.practice_sets s on s.id = i.set_id
    where s.user_id = v_user and i.served_at >= private.colombo_day_start();
    v_allowed := least(p_size, greatest(v_free_limit - v_served_today, 0));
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

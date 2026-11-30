-- ST-14 · Browse units
--
-- 1. my_units(difficulty): every syllabus unit with its topic names (for search), how many live
--    questions it has in the student's exam medium, and how many of those the student has
--    answered at least once (completion % = done / questions). The difficulty filter narrows
--    both counts to that level. Security definer: students cannot read questions directly
--    (content protection); this returns counts only, never question text or answers.
-- 2. get_practice_set() gains an optional difficulty (the filter the student chose) and
--    refuses with no_questions instead of creating an empty set.

create or replace function public.my_units(p_difficulty smallint default null)
returns table (
  unit_id uuid,
  unit_position smallint,
  names jsonb,
  topics jsonb,
  questions integer,
  done integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := (select auth.uid());
  v_locale text;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_difficulty is not null and p_difficulty not between 1 and 3 then
    raise exception 'invalid_difficulty' using errcode = '22023';
  end if;
  select p.locale_code into v_locale from public.profiles p where p.id = v_user;

  return query
  with live as (
    select q.id, q.unit_id
    from public.questions q
    where q.status = 'live'
      and q.live_version_id is not null
      and q.locale_code = v_locale
      and (p_difficulty is null or q.difficulty = p_difficulty)
  )
  select u.id, u.position, u.names,
         coalesce((select jsonb_agg(t.names order by t.position)
                   from public.topics t
                   where t.unit_id = u.id and t.in_syllabus), '[]'::jsonb),
         (select count(*)::integer from live l where l.unit_id = u.id),
         (select count(distinct a.question_id)::integer
            from public.attempts a
            join live l on l.id = a.question_id
           where a.user_id = v_user and l.unit_id = u.id)
  from public.units u
  where u.in_syllabus
  order by u.position;
end;
$$;
revoke all on function public.my_units(smallint) from public, anon;
grant execute on function public.my_units(smallint) to authenticated;

drop function public.get_practice_set(uuid, integer);

create function public.get_practice_set(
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
           'difficulty', q.difficulty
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

revoke all on function public.get_practice_set(uuid, integer, smallint) from public, anon;
grant execute on function public.get_practice_set(uuid, integer, smallint) to authenticated;

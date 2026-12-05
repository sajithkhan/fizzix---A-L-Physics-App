-- ST-20 · Practise a similar question
--
-- get_similar_question(item): after answering a question, serve one more like it: same unit,
-- same topic (when the question has one), same difficulty or the next one up, in the
-- student's medium, and never served to this student before. Same rules as any practice set:
-- signed in, rate limited, the free daily limit decided here on the server, and the question
-- goes out without its answer. Returns the get_practice_set shape (a one-question set).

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
  v_served_today integer;
  v_pick record;
  v_set_id uuid;
  v_item_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- The question it should be like: one of mine, already answered.
  select q.unit_id, q.topic_id, q.difficulty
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
    select count(*) into v_served_today
    from public.practice_set_items i
    join public.practice_sets s on s.id = i.set_id
    where s.user_id = v_user and i.served_at >= private.colombo_day_start();
    if v_served_today >= private.config_int('free_daily_mcq', 10) then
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
    and not exists (
      select 1 from public.practice_set_items i
      join public.practice_sets s on s.id = i.set_id
      where s.user_id = v_user and i.question_id = q.id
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
revoke all on function public.get_similar_question(uuid) from public, anon;
grant execute on function public.get_similar_question(uuid) to authenticated;

-- ST-34 · Print or save as PDF (Screen 8).
--
-- "Print / PDF" needs the whole paper without starting its timer (start_model_paper starts
-- the clock). get_model_paper_print returns the questions only, in exam order, for the
-- student's own paper while it is kept (30 days). The free plan's paper is view only (no
-- download), so it is Premium only. The answer key is never printed: it comes only inside
-- the app, with the result, once the paper is finished (finish_model_paper, ST-32).

insert into public.app_config (key, value, is_public) values
  ('paper_prints_per_hour', '30', false)
on conflict (key) do nothing;

create or replace function public.get_model_paper_print(p_set_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set public.practice_sets;
  v_number integer;
  v_total integer;
  v_medium text;
  v_items jsonb;
  v_units jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('get_model_paper_print', private.config_int('paper_prints_per_hour', 30), 3600);

  select * into v_set from public.practice_sets s
  where s.id = p_set_id and s.user_id = v_user and s.kind = 'model_paper'
    and s.created_at > now() - make_interval(days => private.config_int('model_paper_keep_days', 30));
  if not found then
    raise exception 'unknown_paper' using errcode = 'P0002';
  end if;

  -- Entitlement: the free plan's paper is view only (no download).
  if not coalesce(private.is_premium(v_user), false) then
    raise exception 'premium_required' using errcode = 'P0402';
  end if;

  -- The paper's number among my papers, as the preview showed it.
  select count(*) into v_number
  from public.practice_sets s
  where s.user_id = v_user and s.kind = 'model_paper' and s.created_at <= v_set.created_at;

  select count(*), min(q.locale_code) into v_total, v_medium
  from public.practice_set_items i
  join public.questions q on q.id = i.question_id
  where i.set_id = v_set.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'position', i.position,
           'stem', v.stem,
           'options', v.options,
           'diagram_path', v.diagram_path
         ) order by i.position), '[]'::jsonb)
    into v_items
  from public.practice_set_items i
  join public.question_versions v on v.id = i.version_id
  where i.set_id = v_set.id;

  select coalesce(jsonb_agg(jsonb_build_object('unit_id', u.unit_id, 'count', u.n) order by u.first_position), '[]'::jsonb)
    into v_units
  from (
    select q.unit_id, count(*) as n, min(i.position) as first_position
    from public.practice_set_items i
    join public.questions q on q.id = i.question_id
    where i.set_id = v_set.id
    group by q.unit_id
  ) u;

  return jsonb_build_object(
    'number', v_number,
    'total', v_total,
    'minutes', round(v_total * private.config_int('model_paper_minutes_full', 120)::numeric
                     / private.config_int('model_paper_max_questions', 50))::integer,
    'medium', v_medium,
    'units', v_units,
    'items', v_items
  );
end;
$$;
revoke all on function public.get_model_paper_print(uuid) from public, anon;
grant execute on function public.get_model_paper_print(uuid) to authenticated;

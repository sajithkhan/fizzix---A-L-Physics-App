-- Past-paper diagrams redrawn as clean pictures (ADR-0038).
--
-- The scan crops of past-paper diagrams are blurred. Clean redrawings are kept in the repo
-- (content/diagrams/<year>/<medium>/qNN/*.svg), rendered to PNG and stored by the staging
-- release. pipeline_redraw_pictures then makes them a new version of the question:
--   * the stem, answer and explanation are copied unchanged; only the pictures differ
--   * the live version (if any) stays live: students see the redrawing only after a reviewer
--     approves it (review reason new_diagram), like any other correction
--   * picture names carry a hash of the drawing (diagram-r1a2b3c4d.png), so re-running the
--     release with the same drawings changes nothing, and a changed drawing never overwrites
--     a picture an older version points at
-- review_save_and_approve now also accepts these option picture names.

-- ---------------------------------------------------------------------------
-- pipeline_redraw_pictures (service role only)
-- ---------------------------------------------------------------------------
create or replace function public.pipeline_redraw_pictures(
  p_question_id uuid,
  p_diagram_path text,
  p_option_paths jsonb,
  p_run_by text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q public.questions;
  v_base public.question_versions;
  v_options jsonb;
  v_diagram text;
  v_new uuid;
  v_path jsonb;
  v_i integer;
  v_folder text := p_question_id::text || '/';
begin
  select * into v_q from public.questions where id = p_question_id for update;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  if p_diagram_path is null and (p_option_paths is null or p_option_paths = 'null'::jsonb) then
    raise exception 'nothing_to_redraw' using errcode = '22023';
  end if;
  v_base := private.latest_version(p_question_id);
  v_options := v_base.options;
  v_diagram := v_base.diagram_path;

  if p_diagram_path is not null then
    if p_diagram_path !~ ('^' || v_folder || 'diagram-r[0-9a-f]{8}\.png$') then
      raise exception 'invalid_path' using errcode = '22023';
    end if;
    if not exists (select 1 from storage.objects where bucket_id = 'question-images' and name = p_diagram_path) then
      raise exception 'file_not_found' using errcode = 'P0002';
    end if;
    v_diagram := p_diagram_path;
  end if;

  if p_option_paths is not null and p_option_paths <> 'null'::jsonb then
    if jsonb_typeof(p_option_paths) <> 'array' or jsonb_array_length(p_option_paths) <> 5 then
      raise exception 'invalid_options' using errcode = '22023';
    end if;
    for v_i in 0..4 loop
      v_path := p_option_paths -> v_i;
      continue when v_path = 'null'::jsonb;
      if jsonb_typeof(v_path) <> 'string'
         or (v_path #>> '{}') !~ ('^' || v_folder || 'option-' || (v_i + 1) || '-r[0-9a-f]{8}\.png$') then
        raise exception 'invalid_options' using errcode = '22023';
      end if;
      -- A redrawing replaces a picture option; it never turns words into a picture.
      if jsonb_typeof(v_options -> v_i) <> 'object' then
        raise exception 'option_is_text' using errcode = '22023';
      end if;
      if not exists (select 1 from storage.objects
                     where bucket_id = 'question-images' and name = v_path #>> '{}') then
        raise exception 'file_not_found' using errcode = 'P0002';
      end if;
      v_options := jsonb_set(v_options, array[v_i::text], jsonb_build_object('image', v_path #>> '{}'));
    end loop;
  end if;

  -- Same drawings as the latest version: nothing to do (the release runs again and again).
  if v_options = v_base.options and v_diagram is not distinct from v_base.diagram_path then
    return jsonb_build_object('question_id', p_question_id, 'version_id', v_base.id, 'created', false);
  end if;

  insert into public.question_versions (question_id, version, stem, options, diagram_path,
                                        prompt_version, model)
  values (p_question_id, v_base.version + 1, v_base.stem, v_options, v_diagram, 'redraw.v1', null)
  returning id into v_new;
  insert into public.question_keys (version_id, correct_option, explanation, spoken_script, audio_path)
  select v_new, k.correct_option, k.explanation, k.spoken_script, k.audio_path
  from public.question_keys k where k.version_id = v_base.id;

  perform private.open_review_item(p_question_id, 'new_diagram',
    jsonb_build_object('version_id', v_new, 'from_version_id', v_base.id));
  perform private.audit('question.redrawn', 'questions', p_question_id::text,
    jsonb_build_object('from_version_id', v_base.id, 'version_id', v_new,
                       'diagram', v_diagram is distinct from v_base.diagram_path,
                       'options', v_options <> v_base.options,
                       'run_by', left(coalesce(p_run_by, ''), 60)));
  return jsonb_build_object('question_id', p_question_id, 'version_id', v_new, 'created', true);
end;
$$;
revoke all on function public.pipeline_redraw_pictures(uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.pipeline_redraw_pictures(uuid, text, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- review_save_and_approve: also accepts redrawn option pictures (option-2-r1a2b3c4d.png)
-- ---------------------------------------------------------------------------
create or replace function public.review_save_and_approve(
  p_question_id uuid,
  p_base_version_id uuid,
  p_stem text,
  p_options jsonb,
  p_correct_option integer,
  p_topic_code text,
  p_difficulty integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q public.questions;
  v_base public.question_versions;
  v_key public.question_keys;
  v_new uuid;
  v_topic uuid;
  v_unit uuid;
  v_option jsonb;
  v_path text;
  v_changed text[] := array[]::text[];
  v_closed integer;
begin
  perform private.require_reviewer();
  perform private.check_rate_limit('review_action', 600, 3600);
  v_base := private.lock_for_review(p_question_id, p_base_version_id);
  select * into v_q from public.questions where id = p_question_id;
  select * into v_key from public.question_keys where version_id = v_base.id;

  if p_stem is null or length(btrim(p_stem)) not between 5 and 4000 then
    raise exception 'invalid_stem' using errcode = '22023';
  end if;
  if p_options is null or jsonb_typeof(p_options) <> 'array' or jsonb_array_length(p_options) <> 5 then
    raise exception 'invalid_options' using errcode = '22023';
  end if;
  for v_option in select value from jsonb_array_elements(p_options) loop
    if jsonb_typeof(v_option) = 'string' then
      if length(btrim(v_option #>> '{}')) not between 1 and 1000 then
        raise exception 'invalid_options' using errcode = '22023';
      end if;
    elsif jsonb_typeof(v_option) = 'object' then
      v_path := v_option ->> 'image';
      if v_path is null or (select count(*) from jsonb_object_keys(v_option)) <> 1
         or v_path !~ ('^' || p_question_id::text || '/option-[1-5](-r[0-9a-f]{8})?\.(png|jpg|webp)$')
         or not exists (select 1 from storage.objects where bucket_id = 'question-images' and name = v_path) then
        raise exception 'invalid_options' using errcode = '22023';
      end if;
    else
      raise exception 'invalid_options' using errcode = '22023';
    end if;
  end loop;
  if p_correct_option is null or p_correct_option not between 1 and 5 then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  if p_difficulty is null or p_difficulty not between 1 and 3 then
    raise exception 'invalid_difficulty' using errcode = '22023';
  end if;
  select u.id, t.id into v_unit, v_topic
  from public.topics t
  join public.units u on u.id = t.unit_id
  where u.subject_id = v_q.subject_id
    and p_topic_code ~ '^[0-9]{1,2}\.[0-9]{1,2}$'
    and u.position = split_part(p_topic_code, '.', 1)::integer
    and t.position = split_part(p_topic_code, '.', 2)::integer;
  if v_topic is null then
    raise exception 'invalid_topic' using errcode = '22023';
  end if;

  if btrim(p_stem) <> v_base.stem then v_changed := array_append(v_changed, 'stem'); end if;
  if p_options <> v_base.options then v_changed := array_append(v_changed, 'options'); end if;
  if p_correct_option is distinct from v_key.correct_option then v_changed := array_append(v_changed, 'answer'); end if;
  if v_topic is distinct from v_q.topic_id then v_changed := array_append(v_changed, 'topic'); end if;
  if p_difficulty <> v_q.difficulty then v_changed := array_append(v_changed, 'difficulty'); end if;

  if cardinality(v_changed) = 0 then
    raise exception 'nothing_changed' using errcode = '22023';
  end if;

  update public.questions set unit_id = v_unit, topic_id = v_topic, difficulty = p_difficulty
  where id = p_question_id;

  if v_changed && array['stem', 'options', 'answer'] then
    insert into public.question_versions (question_id, version, stem, options, diagram_path,
                                          prompt_version, model, created_by)
    values (p_question_id, v_base.version + 1, btrim(p_stem), p_options, v_base.diagram_path,
            null, null, (select auth.uid()))
    returning id into v_new;
    -- An explanation written for another answer would be wrong: it is kept only when the
    -- answer is unchanged, and AD-05 regenerates it otherwise.
    insert into public.question_keys (version_id, correct_option, explanation)
    values (v_new, p_correct_option,
            case when p_correct_option = v_key.correct_option then coalesce(v_key.explanation, '{}'::jsonb)
                 else '{}'::jsonb end);
  else
    v_new := v_base.id;
  end if;

  update public.questions set status = 'live', live_version_id = v_new where id = p_question_id;
  v_closed := private.close_review_items(p_question_id, 'approved');
  perform private.audit('question.corrected', 'questions', p_question_id::text,
    jsonb_build_object('from_version_id', v_base.id, 'version_id', v_new, 'changed', to_jsonb(v_changed),
                       'items_closed', v_closed));
  return jsonb_build_object('question_id', p_question_id, 'version_id', v_new, 'status', 'live',
                            'changed', to_jsonb(v_changed));
end;
$$;
revoke all on function public.review_save_and_approve(uuid, uuid, text, jsonb, integer, text, integer) from public, anon;
grant execute on function public.review_save_and_approve(uuid, uuid, text, jsonb, integer, text, integer) to authenticated;

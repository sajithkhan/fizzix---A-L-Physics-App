-- ADR-0039 · Past papers read by hand (content/papers) are imported with redrawn pictures.
-- pipeline_import_past_question now also takes the hashed picture names the redraw step uses
-- (<id>/diagram-r1a2b3c4d.png, <id>/option-2-r1a2b3c4d.png), so a hand-read question starts
-- with its clean drawings and the redraw step later finds nothing to change. Everything else
-- is as in 20261221000001_past_questions.sql.

create or replace function public.pipeline_import_past_question(
  p_question_id uuid,
  p_paper_id uuid,
  p_number integer,
  p_stem text,
  p_options jsonb,
  p_diagram_path text,
  p_correct_option integer,
  p_topic_code text,
  p_difficulty integer,
  p_prompt_version text,
  p_model text,
  p_run_by text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paper public.past_papers;
  v_existing record;
  v_unit uuid;
  v_topic uuid;
  v_version uuid;
  v_folder text := p_question_id::text || '/';
  v_option jsonb;
  v_path text;
begin
  select * into v_paper from public.past_papers where id = p_paper_id;
  if not found then
    raise exception 'paper_not_found' using errcode = 'P0002';
  end if;
  if v_paper.kind <> 'paper' or v_paper.locale_code is null then
    raise exception 'invalid_paper' using errcode = '22023';
  end if;
  if p_number is null or p_number not between 1 and 60 then
    raise exception 'invalid_number' using errcode = '22023';
  end if;

  -- Re-running the pipeline is safe: the first import stays (corrections are new versions).
  select q.id, q.live_version_id,
         (select v.id from public.question_versions v where v.question_id = q.id order by v.version limit 1) as first_version
    into v_existing
  from public.questions q
  where q.past_paper_id = p_paper_id and q.past_paper_number = p_number;
  if found then
    return jsonb_build_object('question_id', v_existing.id, 'version_id', v_existing.first_version, 'created', false);
  end if;

  if p_question_id is null then
    raise exception 'invalid_question_id' using errcode = '22023';
  end if;
  if exists (select 1 from public.questions where id = p_question_id) then
    raise exception 'id_in_use' using errcode = '23505';
  end if;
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
         or v_path !~ ('^' || v_folder || 'option-[1-5](-r[0-9a-f]{8})?\.(png|jpg|webp)$') then
        raise exception 'invalid_options' using errcode = '22023';
      end if;
      if not exists (select 1 from storage.objects where bucket_id = 'question-images' and name = v_path) then
        raise exception 'file_not_found' using errcode = 'P0002';
      end if;
    else
      raise exception 'invalid_options' using errcode = '22023';
    end if;
  end loop;
  if p_diagram_path is not null then
    if p_diagram_path !~ ('^' || v_folder || 'diagram(-r[0-9a-f]{8})?\.(png|jpg|webp)$') then
      raise exception 'invalid_path' using errcode = '22023';
    end if;
    if not exists (select 1 from storage.objects where bucket_id = 'question-images' and name = p_diagram_path) then
      raise exception 'file_not_found' using errcode = 'P0002';
    end if;
  end if;
  if p_correct_option is null or p_correct_option not between 1 and 5 then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  if p_difficulty is null or p_difficulty not between 1 and 3 then
    raise exception 'invalid_difficulty' using errcode = '22023';
  end if;

  select u.id, t.id into v_unit, v_topic
  from public.topics t
  join public.units u on u.id = t.unit_id
  where u.subject_id = v_paper.subject_id
    and p_topic_code ~ '^[0-9]{1,2}\.[0-9]{1,2}$'
    and u.position = split_part(p_topic_code, '.', 1)::integer
    and t.position = split_part(p_topic_code, '.', 2)::integer;
  if v_topic is null then
    raise exception 'invalid_topic' using errcode = '22023';
  end if;

  insert into public.questions (id, subject_id, unit_id, topic_id, locale_code, difficulty, source,
                                past_paper_year, past_paper_id, past_paper_number, status)
  values (p_question_id, v_paper.subject_id, v_unit, v_topic, v_paper.locale_code, p_difficulty, 'past_paper',
          v_paper.year, p_paper_id, p_number, 'draft');

  insert into public.question_versions (question_id, version, stem, options, diagram_path, prompt_version, model)
  values (p_question_id, 1, btrim(p_stem), p_options, p_diagram_path,
          left(p_prompt_version, 80), left(p_model, 80))
  returning id into v_version;

  insert into public.question_keys (version_id, correct_option, explanation)
  values (v_version, p_correct_option, '{}'::jsonb);

  perform private.audit('question.imported', 'questions', p_question_id::text,
    jsonb_build_object('year', v_paper.year, 'medium', v_paper.locale_code, 'number', p_number,
                       'run_by', left(coalesce(p_run_by, ''), 60)));

  return jsonb_build_object('question_id', p_question_id, 'version_id', v_version, 'created', true);
end;
$$;
revoke all on function public.pipeline_import_past_question(uuid, uuid, integer, text, jsonb, text, integer, text, integer, text, text, text)
  from public, anon, authenticated;
grant execute on function public.pipeline_import_past_question(uuid, uuid, integer, text, jsonb, text, integer, text, integer, text, text, text)
  to service_role;

-- AD-05 · Hand-written explanations (ADR-0042)
--
-- Explanations written by hand in content/explanations/<year>.json (no Claude API) are stored
-- by the staging release through pipeline_set_explanation, for past-paper questions found by
-- year, medium and number.
--
--   * service_role only (the release step); never students or staff from the client
--   * the explanation must have the AD-05 parts: theory, numbered steps and one reason per
--     wrong option (formula and what_if are optional)
--   * it is written only when the question's latest version still has the answer it was
--     written for. If a reviewer changed the answer, nothing is written (answer_differs): an
--     explanation for another answer would teach the wrong thing.
--   * it goes to every version of the question with that answer, so students who were served
--     an older version see it too. The same text again changes nothing.
--   * explanations are shown only after an attempt is recorded (submit_answer), as before.

create or replace function public.pipeline_set_explanation(
  p_year integer,
  p_medium text,
  p_number integer,
  p_answer integer,
  p_explanation jsonb,
  p_written_by text,
  p_run_by text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_question uuid;
  v_latest public.question_versions;
  v_latest_answer smallint;
  v_text jsonb;
  v_wrong text[];
  v_updated integer;
begin
  if p_answer is null or p_answer not between 1 and 5 then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  if p_written_by is null or length(btrim(p_written_by)) not between 1 and 100
     or p_run_by is null or length(btrim(p_run_by)) not between 1 and 100 then
    raise exception 'invalid_source' using errcode = '22023';
  end if;
  select array_agg(n::text) into v_wrong from generate_series(1, 5) n where n <> p_answer;
  if p_explanation is null or jsonb_typeof(p_explanation) <> 'object'
     or length(p_explanation::text) > 20000
     or jsonb_typeof(p_explanation -> 'theory') is distinct from 'string'
     or length(btrim(p_explanation ->> 'theory')) < 10
     or jsonb_typeof(p_explanation -> 'steps') is distinct from 'array'
     or jsonb_array_length(p_explanation -> 'steps') not between 1 and 30
     or exists (select 1 from jsonb_array_elements(p_explanation -> 'steps') s
                where jsonb_typeof(s) <> 'string' or length(btrim(s #>> '{}')) = 0)
     or (p_explanation ? 'formula' and jsonb_typeof(p_explanation -> 'formula') <> 'string')
     or jsonb_typeof(p_explanation -> 'wrong_options') is distinct from 'object'
     or (select array_agg(k order by k) from jsonb_object_keys(p_explanation -> 'wrong_options') k) <> v_wrong
     or exists (select 1 from jsonb_each(p_explanation -> 'wrong_options') w
                where jsonb_typeof(w.value) <> 'string' or length(btrim(w.value #>> '{}')) = 0)
     or (p_explanation ? 'what_if' and (
           jsonb_typeof(p_explanation -> 'what_if') <> 'object'
           or exists (select 1 from jsonb_each(p_explanation -> 'what_if') w
                      where not (w.key = any (v_wrong)) or jsonb_typeof(w.value) <> 'string'))) then
    raise exception 'invalid_explanation' using errcode = '22023';
  end if;

  select q.id into v_question
  from public.questions q
  where q.source = 'past_paper' and q.past_paper_year = p_year and q.locale_code = p_medium
    and q.past_paper_number = p_number
  for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  v_latest := private.latest_version(v_question);
  select k.correct_option into v_latest_answer from public.question_keys k where k.version_id = v_latest.id;
  if v_latest_answer is distinct from p_answer then
    return jsonb_build_object('status', 'answer_differs', 'question_id', v_question);
  end if;

  v_text := p_explanation || jsonb_build_object('written_by', btrim(p_written_by));
  with written as (
    update public.question_keys k
       set explanation = v_text
      from public.question_versions v
     where v.id = k.version_id and v.question_id = v_question
       and k.correct_option = p_answer and k.explanation is distinct from v_text
    returning 1
  )
  select count(*)::integer into v_updated from written;

  if v_updated = 0 then
    return jsonb_build_object('status', 'unchanged', 'question_id', v_question);
  end if;
  perform private.audit('explanation.written', 'questions', v_question::text,
    jsonb_build_object('versions', v_updated, 'written_by', btrim(p_written_by), 'run_by', btrim(p_run_by)));
  return jsonb_build_object('status', 'written', 'question_id', v_question, 'versions', v_updated);
end;
$$;
revoke all on function public.pipeline_set_explanation(integer, text, integer, integer, jsonb, text, text)
  from public, anon, authenticated;
grant execute on function public.pipeline_set_explanation(integer, text, integer, integer, jsonb, text, text)
  to service_role;

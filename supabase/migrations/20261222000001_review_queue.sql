-- AD-08 · Review queue
--
-- 1. review_items: why a question needs a human. One open item per question and reason.
--    Reasons: new_import (every past-paper draft: correct it beside the scan, AD-03),
--    answer_mismatch and doubtful (AD-07's second model disagrees or is unsure),
--    spot_check (a random share of auto-checked questions) and student_reports (AD-09).
--    Items are closed, never deleted, so the history of every decision stays.
-- 2. Every past-paper question imported as a draft opens a new_import item (trigger), and
--    existing drafts are backfilled. A question that becomes auto_checked is sent for a spot
--    check with the probability in app_config.review_spot_check_rate (default 0.05).
-- 3. Reviewers act only through these functions, and only with a two-factor session (aal2):
--      review_queue        the open items, oldest first, with filters
--      review_detail       one question: latest version, answer, explanation, open items, and
--                          the scan and marking scheme it came from
--      review_approve      the latest version goes live
--      review_save_and_approve  corrections become a new version, which goes live
--      review_reject       the question never reaches students (or is taken off)
--    Each action names the version the reviewer looked at, so two reviewers cannot overwrite
--    each other, closes the open items, and writes audit_log (ADR-0037).

create type public.review_reason as enum
  ('new_import', 'answer_mismatch', 'doubtful', 'spot_check', 'student_reports');

create table public.review_items (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  reason public.review_reason not null,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references auth.users (id) on delete set null,
  outcome text check (outcome in ('approved', 'rejected')),
  constraint review_item_closed_complete check ((closed_at is null) = (outcome is null))
);
create unique index review_items_one_open_idx on public.review_items (question_id, reason)
  where closed_at is null;
create index review_items_queue_idx on public.review_items (opened_at, question_id)
  where closed_at is null;

alter table public.review_items enable row level security;
create policy "staff read review items" on public.review_items
  for select to authenticated using (private.is_staff());

revoke all on public.review_items from anon, authenticated;
grant select on public.review_items to authenticated;

insert into public.app_config (key, value, is_public)
values ('review_spot_check_rate', '0.05', false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Opening items
-- ---------------------------------------------------------------------------
create or replace function private.open_review_item(p_question uuid, p_reason public.review_reason,
                                                    p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.review_items (question_id, reason, details)
  values (p_question, p_reason, coalesce(p_details, '{}'::jsonb))
  on conflict (question_id, reason) where closed_at is null do nothing;
$$;
revoke all on function private.open_review_item(uuid, public.review_reason, jsonb) from public, anon, authenticated;

create or replace function private.queue_question_for_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rate numeric;
begin
  if tg_op = 'INSERT' then
    if new.source = 'past_paper' and new.status = 'draft' then
      perform private.open_review_item(new.id, 'new_import');
    end if;
  elsif new.status = 'auto_checked' and old.status is distinct from 'auto_checked' then
    select coalesce((value #>> '{}')::numeric, 0.05) into v_rate
    from public.app_config where key = 'review_spot_check_rate';
    if random() < coalesce(v_rate, 0.05) then
      perform private.open_review_item(new.id, 'spot_check');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.queue_question_for_review() from public, anon, authenticated;

create trigger questions_queue_for_review
  after insert or update of status on public.questions
  for each row execute function private.queue_question_for_review();

-- Past-paper drafts imported before this migration (AD-03 runs on staging).
insert into public.review_items (question_id, reason, opened_at)
select q.id, 'new_import', q.created_at
from public.questions q
where q.source = 'past_paper' and q.status = 'draft'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------
-- A reviewer or admin whose session passed two-factor sign-in (Supabase MFA, aal2).
create or replace function private.require_reviewer()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') <> 'aal2' then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_reviewer() from public, anon, authenticated;

create or replace function private.latest_version(p_question uuid)
returns public.question_versions
language sql
stable
security definer
set search_path = ''
as $$
  select v.* from public.question_versions v
  where v.question_id = p_question
  order by v.version desc
  limit 1;
$$;
revoke all on function private.latest_version(uuid) from public, anon, authenticated;

-- Locks the question and checks the reviewer saw its latest version.
create or replace function private.lock_for_review(p_question uuid, p_version uuid)
returns public.question_versions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_latest public.question_versions;
begin
  perform 1 from public.questions where id = p_question for update;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  v_latest := private.latest_version(p_question);
  if v_latest.id is null or v_latest.id is distinct from p_version then
    raise exception 'version_changed' using errcode = '40001';
  end if;
  return v_latest;
end;
$$;
revoke all on function private.lock_for_review(uuid, uuid) from public, anon, authenticated;

create or replace function private.close_review_items(p_question uuid, p_outcome text)
returns integer
language sql
security definer
set search_path = ''
as $$
  with closed as (
    update public.review_items
       set closed_at = now(), closed_by = (select auth.uid()), outcome = p_outcome
     where question_id = p_question and closed_at is null
    returning 1
  )
  select count(*)::integer from closed;
$$;
revoke all on function private.close_review_items(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- review_queue
-- ---------------------------------------------------------------------------
create or replace function public.review_queue(
  p_reason public.review_reason default null,
  p_medium text default null,
  p_year integer default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  question_id uuid,
  reasons public.review_reason[],
  opened_at timestamptz,
  medium text,
  year smallint,
  paper_number smallint,
  topic_code text,
  difficulty smallint,
  status public.question_status,
  source public.question_source,
  stem text,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_reviewer();
  if p_limit is null or p_limit not between 1 and 200 or p_offset is null or p_offset < 0 then
    raise exception 'invalid_page' using errcode = '22023';
  end if;

  return query
  with open_items as (
    select i.question_id,
           array_agg(i.reason order by i.reason) as reasons,
           min(i.opened_at) as opened_at
    from public.review_items i
    where i.closed_at is null
    group by i.question_id
    having p_reason is null or p_reason = any (array_agg(i.reason))
  )
  select o.question_id, o.reasons, o.opened_at, q.locale_code, q.past_paper_year, q.past_paper_number,
         u.position || '.' || t.position, q.difficulty, q.status, q.source,
         left(v.stem, 160), count(*) over ()
  from open_items o
  join public.questions q on q.id = o.question_id
  left join public.topics t on t.id = q.topic_id
  left join public.units u on u.id = t.unit_id
  cross join lateral private.latest_version(q.id) v
  where (p_medium is null or q.locale_code = p_medium)
    and (p_year is null or q.past_paper_year = p_year)
  order by o.opened_at, q.past_paper_year desc nulls last, q.past_paper_number nulls last, o.question_id
  limit p_limit offset p_offset;
end;
$$;
revoke all on function public.review_queue(public.review_reason, text, integer, integer, integer) from public, anon;
grant execute on function public.review_queue(public.review_reason, text, integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- review_detail
-- ---------------------------------------------------------------------------
create or replace function public.review_detail(p_question_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q public.questions;
  v_v public.question_versions;
  v_key public.question_keys;
  v_paper public.past_papers;
  v_scheme text;
begin
  perform private.require_reviewer();
  select * into v_q from public.questions where id = p_question_id;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  v_v := private.latest_version(p_question_id);
  select * into v_key from public.question_keys where version_id = v_v.id;
  if v_q.past_paper_id is not null then
    select * into v_paper from public.past_papers where id = v_q.past_paper_id;
    select p.storage_path into v_scheme from public.past_papers p
    where p.subject_id = v_paper.subject_id and p.year = v_paper.year and p.kind = 'answers'
      and p.duplicate_of is null
    order by p.uploaded_at
    limit 1;
  end if;

  return jsonb_build_object(
    'question_id', v_q.id,
    'status', v_q.status,
    'source', v_q.source,
    'medium', v_q.locale_code,
    'difficulty', v_q.difficulty,
    'topic_code', (select u.position || '.' || t.position from public.topics t
                   join public.units u on u.id = t.unit_id where t.id = v_q.topic_id),
    'year', v_q.past_paper_year,
    'paper_number', v_q.past_paper_number,
    'live_version_id', v_q.live_version_id,
    'version', jsonb_build_object('id', v_v.id, 'number', v_v.version, 'stem', v_v.stem,
                                  'options', v_v.options, 'diagram_path', v_v.diagram_path,
                                  'model', v_v.model, 'prompt_version', v_v.prompt_version),
    'correct_option', v_key.correct_option,
    'explanation', coalesce(v_key.explanation, '{}'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('reason', i.reason, 'details', i.details,
                                                          'opened_at', i.opened_at) order by i.opened_at)
                       from public.review_items i
                       where i.question_id = v_q.id and i.closed_at is null), '[]'::jsonb),
    'scan_path', v_paper.storage_path,
    'scheme_path', v_scheme
  );
end;
$$;
revoke all on function public.review_detail(uuid) from public, anon;
grant execute on function public.review_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- review_approve
-- ---------------------------------------------------------------------------
create or replace function public.review_approve(p_question_id uuid, p_version_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_v public.question_versions;
  v_closed integer;
begin
  perform private.require_reviewer();
  perform private.check_rate_limit('review_action', 600, 3600);
  v_v := private.lock_for_review(p_question_id, p_version_id);
  if not exists (select 1 from public.question_keys where version_id = v_v.id) then
    raise exception 'no_answer' using errcode = '22023';
  end if;

  update public.questions set status = 'live', live_version_id = v_v.id where id = p_question_id;
  v_closed := private.close_review_items(p_question_id, 'approved');
  perform private.audit('question.approved', 'questions', p_question_id::text,
    jsonb_build_object('version_id', v_v.id, 'version', v_v.version, 'items_closed', v_closed));
  return jsonb_build_object('question_id', p_question_id, 'version_id', v_v.id, 'status', 'live');
end;
$$;
revoke all on function public.review_approve(uuid, uuid) from public, anon;
grant execute on function public.review_approve(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- review_save_and_approve: corrections become a new version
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
         or v_path !~ ('^' || p_question_id::text || '/option-[1-5]\.(png|jpg|webp)$')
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

-- ---------------------------------------------------------------------------
-- review_reject
-- ---------------------------------------------------------------------------
create or replace function public.review_reject(p_question_id uuid, p_version_id uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_v public.question_versions;
  v_closed integer;
begin
  perform private.require_reviewer();
  perform private.check_rate_limit('review_action', 600, 3600);
  if p_note is null or length(btrim(p_note)) not between 3 and 500 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  v_v := private.lock_for_review(p_question_id, p_version_id);

  update public.questions set status = 'rejected' where id = p_question_id;
  v_closed := private.close_review_items(p_question_id, 'rejected');
  perform private.audit('question.rejected', 'questions', p_question_id::text,
    jsonb_build_object('version_id', v_v.id, 'note', btrim(p_note), 'items_closed', v_closed));
  return jsonb_build_object('question_id', p_question_id, 'status', 'rejected');
end;
$$;
revoke all on function public.review_reject(uuid, uuid, text) from public, anon;
grant execute on function public.review_reject(uuid, uuid, text) to authenticated;

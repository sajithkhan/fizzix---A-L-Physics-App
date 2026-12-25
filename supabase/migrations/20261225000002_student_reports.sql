-- AD-09 · Handle student error reports
--
-- Reports from ST-21 (report_error) now reach the review queue:
-- 1. Every new report opens a student_reports review item for its question (one open item per
--    question, however many reports). Reports already waiting are backfilled.
-- 2. A live question with app_config.reports_hide_at (default 3) or more open reports is taken
--    out of new sets until a reviewer looks at it: its status becomes in_review, which every
--    set picker already skips. Students who already have it in a set can still answer it.
-- 3. review_queue returns each question's open report count, and lists the most-reported first
--    when filtered to student reports.
-- 4. review_detail shows the open reports (reason, note, date; never who sent them).
-- 5. Any review decision closes all the question's open reports: "fixed" when the question was
--    corrected (the live version is not the one reported) or rejected, "dismissed" when it was
--    approved unchanged. Closing writes audit_log.
-- 6. Approve all never approves a question with open student reports: a person must read them.

alter table public.error_reports
  add column closed_at timestamptz,
  add column closed_by uuid references auth.users (id) on delete set null;
update public.error_reports set closed_at = created_at where status <> 'open';
alter table public.error_reports
  add constraint error_report_closed_complete check ((status = 'open') = (closed_at is null));

-- Staff may also change a report's status directly (RLS "staff update reports"): when and by
-- whom it was closed is filled in either way.
create or replace function private.stamp_report_closed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'open' then
    new.closed_at := null;
    new.closed_by := null;
  elsif old.status = 'open' then
    new.closed_at := coalesce(new.closed_at, now());
    new.closed_by := coalesce(new.closed_by, (select auth.uid()));
  end if;
  return new;
end;
$$;
revoke all on function private.stamp_report_closed() from public, anon, authenticated;

create trigger error_reports_stamp_closed
  before update of status on public.error_reports
  for each row execute function private.stamp_report_closed();

insert into public.app_config (key, value, is_public)
values ('reports_hide_at', '3', false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 1-2. A report opens a review item and may hide the question
-- ---------------------------------------------------------------------------
create or replace function private.hold_reported_question(p_question uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.question_status;
  v_open integer;
begin
  -- Lock the question so two reports at the same moment still count each other.
  select q.status into v_status from public.questions q where q.id = p_question for update;
  perform private.open_review_item(p_question, 'student_reports');
  if v_status is distinct from 'live' then
    return false;
  end if;
  select count(*) into v_open
  from public.error_reports r
  where r.question_id = p_question and r.status = 'open';
  if v_open < greatest(private.config_int('reports_hide_at', 3), 1) then
    return false;
  end if;
  update public.questions set status = 'in_review' where id = p_question;
  update public.review_items
     set details = details || jsonb_build_object('hidden_at', now(), 'open_reports', v_open)
   where question_id = p_question and reason = 'student_reports' and closed_at is null;
  return true;
end;
$$;
revoke all on function private.hold_reported_question(uuid) from public, anon, authenticated;

create or replace function private.on_error_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hold_reported_question(new.question_id);
  return new;
end;
$$;
revoke all on function private.on_error_report() from public, anon, authenticated;

create trigger error_reports_to_review
  after insert on public.error_reports
  for each row execute function private.on_error_report();

-- Reports sent before this migration.
select private.hold_reported_question(r.question_id)
from (select distinct question_id from public.error_reports where status = 'open') r;

-- ---------------------------------------------------------------------------
-- 5. A review decision closes the question's reports
-- ---------------------------------------------------------------------------
create or replace function private.close_review_items(p_question uuid, p_outcome text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_items integer;
  v_live uuid;
  v_fixed integer;
  v_dismissed integer;
begin
  with closed as (
    update public.review_items
       set closed_at = now(), closed_by = (select auth.uid()), outcome = p_outcome
     where question_id = p_question and closed_at is null
    returning 1
  )
  select count(*)::integer into v_items from closed;

  select q.live_version_id into v_live from public.questions q where q.id = p_question;
  with closed as (
    update public.error_reports r
       set status = case when p_outcome = 'rejected' or r.version_id is distinct from v_live
                         then 'fixed'::public.report_status
                         else 'dismissed'::public.report_status end,
           closed_at = now(),
           closed_by = (select auth.uid())
     where r.question_id = p_question and r.status = 'open'
    returning r.status
  )
  select count(*) filter (where status = 'fixed'), count(*) filter (where status = 'dismissed')
    into v_fixed, v_dismissed
  from closed;

  if v_fixed + v_dismissed > 0 then
    perform private.audit('reports.closed', 'questions', p_question::text,
      jsonb_build_object('outcome', p_outcome, 'fixed', v_fixed, 'dismissed', v_dismissed));
  end if;
  return v_items;
end;
$$;
revoke all on function private.close_review_items(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. review_queue: report counts, most-reported first
-- ---------------------------------------------------------------------------
drop function public.review_queue(public.review_reason, text, integer, integer, integer);

create function public.review_queue(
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
  reports integer,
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
  ),
  open_reports as (
    select r.question_id, count(*)::integer as reports
    from public.error_reports r
    where r.status = 'open'
    group by r.question_id
  )
  select o.question_id, o.reasons, o.opened_at, q.locale_code, q.past_paper_year, q.past_paper_number,
         u.position || '.' || t.position, q.difficulty, q.status, q.source,
         left(v.stem, 160), coalesce(r.reports, 0), count(*) over ()
  from open_items o
  join public.questions q on q.id = o.question_id
  left join open_reports r on r.question_id = o.question_id
  left join public.topics t on t.id = q.topic_id
  left join public.units u on u.id = t.unit_id
  cross join lateral private.latest_version(q.id) v
  where (p_medium is null or q.locale_code = p_medium)
    and (p_year is null or q.past_paper_year = p_year)
  order by case when p_reason = 'student_reports' then coalesce(r.reports, 0) end desc nulls last,
           o.opened_at, q.past_paper_year desc nulls last, q.past_paper_number nulls last, o.question_id
  limit p_limit offset p_offset;
end;
$$;
revoke all on function public.review_queue(public.review_reason, text, integer, integer, integer) from public, anon;
grant execute on function public.review_queue(public.review_reason, text, integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. review_detail: the open reports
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
    -- Who sent a report is never shown, only what they said.
    'reports', coalesce((select jsonb_agg(jsonb_build_object('reason', r.reason, 'note', r.note,
                                                            'version', rv.version,
                                                            'created_at', r.created_at)
                                          order by r.created_at desc)
                         from public.error_reports r
                         join public.question_versions rv on rv.id = r.version_id
                         where r.question_id = v_q.id and r.status = 'open'), '[]'::jsonb),
    'scan_path', v_paper.storage_path,
    'scheme_path', v_scheme
  );
end;
$$;
revoke all on function public.review_detail(uuid) from public, anon;
grant execute on function public.review_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Approve all skips questions with open student reports (they stay in the queue)
-- ---------------------------------------------------------------------------
create or replace function public.review_approve_all(
  p_expected integer,
  p_reason public.review_reason default null,
  p_medium text default null,
  p_year integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_id uuid;
  v_q public.questions;
  v_v public.question_versions;
  v_closed integer;
  v_approved integer := 0;
  v_skipped integer := 0;
begin
  perform private.require_reviewer();
  if not private.current_role_is('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.check_rate_limit('review_approve_all', 30, 3600);
  if p_expected is null or p_expected not between 1 and 5000 then
    raise exception 'invalid_count' using errcode = '22023';
  end if;

  -- The same questions review_queue lists for these filters, locked in a fixed order.
  select array_agg(q.id order by q.id) into v_ids
  from (
    select q.id
    from public.questions q
    where exists (select 1 from public.review_items i
                  where i.question_id = q.id and i.closed_at is null
                    and (p_reason is null or i.reason = p_reason))
      and (p_medium is null or q.locale_code = p_medium)
      and (p_year is null or q.past_paper_year = p_year)
    order by q.id
    for update
  ) q;

  if coalesce(cardinality(v_ids), 0) <> p_expected then
    raise exception 'queue_changed' using errcode = '40001';
  end if;

  foreach v_id in array v_ids loop
    select * into v_q from public.questions where id = v_id;
    v_v := private.latest_version(v_id);
    if v_q.status in ('rejected', 'retired') or v_v.id is null
       or not exists (select 1 from public.question_keys where version_id = v_v.id)
       or exists (select 1 from public.error_reports r
                  where r.question_id = v_id and r.status = 'open') then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    update public.questions set status = 'live', live_version_id = v_v.id where id = v_id;
    v_closed := private.close_review_items(v_id, 'approved');
    perform private.audit('question.approved', 'questions', v_id::text,
      jsonb_build_object('version_id', v_v.id, 'version', v_v.version, 'items_closed', v_closed,
                         'bulk', true));
    v_approved := v_approved + 1;
  end loop;

  perform private.audit('question.approved_all', 'questions', null,
    jsonb_build_object('reason', p_reason, 'medium', p_medium, 'year', p_year,
                       'approved', v_approved, 'skipped', v_skipped));
  return jsonb_build_object('approved', v_approved, 'skipped', v_skipped);
end;
$$;
revoke all on function public.review_approve_all(integer, public.review_reason, text, integer) from public, anon;
grant execute on function public.review_approve_all(integer, public.review_reason, text, integer) to authenticated;

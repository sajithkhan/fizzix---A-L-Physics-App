-- AD-08 · Approve all (ADR-0040)
--
-- review_approve_all approves, in one go, every question in the review queue that matches the
-- queue's filters (reason, medium, year): each question's latest version goes live and its
-- open items close, exactly as review_approve does one at a time.
--
--   * admins only, with a two-factor (aal2) session; reviewers keep approving one by one
--   * p_expected is the count the admin saw in the queue: if the queue changed since, nothing
--     is approved (queue_changed), so a new import is never approved unseen
--   * a question with no answer, or one that was rejected or retired, is skipped and stays in
--     the queue
--   * every approved question writes its own audit_log row, plus one row for the whole run
--   * one transaction: all of it is approved or none of it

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
       or not exists (select 1 from public.question_keys where version_id = v_v.id) then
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

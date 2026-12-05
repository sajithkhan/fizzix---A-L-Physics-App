-- ST-21 · Report an error
--
-- report_error already saves a report for the admin queue (AD-09). Two fixes:
-- 1. "One open report per student per question version" was only a comment. Now a unique
--    index enforces it, and a repeat report returns the open one instead of adding another
--    (tapping twice, or reporting again before it is handled, is harmless).
-- 2. The reply says whether this was a new report, so the app can say "already reported".

create unique index error_reports_one_open
  on public.error_reports (user_id, version_id)
  where status = 'open';

drop function public.report_error(uuid, public.error_reason, text);

create function public.report_error(
  p_item_id uuid,
  p_reason public.error_reason,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_item record;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_reason is null then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  perform private.check_rate_limit('report_error', private.config_int('reports_per_day', 20), 86400);

  select i.question_id, i.version_id into v_item
  from public.practice_set_items i
  join public.practice_sets s on s.id = i.set_id
  where i.id = p_item_id and s.user_id = v_user;
  if not found then
    raise exception 'unknown_item' using errcode = '22023';
  end if;

  select r.id into v_id
  from public.error_reports r
  where r.user_id = v_user and r.version_id = v_item.version_id and r.status = 'open';
  if found then
    return jsonb_build_object('report_id', v_id, 'already_reported', true);
  end if;

  insert into public.error_reports (user_id, question_id, version_id, reason, note)
  values (v_user, v_item.question_id, v_item.version_id, p_reason, nullif(left(trim(p_note), 500), ''))
  returning id into v_id;
  return jsonb_build_object('report_id', v_id, 'already_reported', false);
end;
$$;
revoke all on function public.report_error(uuid, public.error_reason, text) from public, anon;
grant execute on function public.report_error(uuid, public.error_reason, text) to authenticated;

-- ST-46 · Cancel any time (ADR-0030). my_plan also returns the subscription that gives
-- Premium now: its status, source, paid-until date and whether it renews, so Settings can
-- show "Renews on 8 Jan" or "Cancelled, Premium until 8 Jan" and the app can remind the
-- student 3 days before a renewal. Read only; decides nothing.

-- What the signed-in student's plan allows, for the Premium screen and limit messages.
-- p_unit_id (optional): also how many questions are used and left in that unit this month.
-- Read only; decides nothing.
create or replace function public.my_plan(p_unit_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_premium boolean;
  v_unit jsonb := null;
  v_limit integer;
  v_used integer;
  v_sub jsonb := null;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_premium := coalesce(private.is_premium(v_user), false);
  v_limit := private.plan_allowance(v_user, 'mcq');

  if p_unit_id is not null then
    if not exists (select 1 from public.units u where u.id = p_unit_id) then
      raise exception 'unknown_unit' using errcode = '22023';
    end if;
    v_used := private.answered_this_month(v_user, p_unit_id);
    v_unit := jsonb_build_object(
      'unit_id', p_unit_id,
      'mcq_used', v_used,
      'mcq_left', case when v_limit is null then null else greatest(v_limit - v_used, 0) end
    );
  end if;

  -- ST-46: the subscription that gives Premium now (latest paid-until first).
  select jsonb_build_object(
           'status', s.status,
           'source', s.source,
           'period_end', s.current_period_end,
           'renews', s.status in ('active', 'grace') and s.source = 'play'
         )
    into v_sub
  from public.subscriptions s
  where s.user_id = v_user
    and s.status in ('active', 'grace', 'cancelled')
    and s.current_period_end > now()
  order by s.current_period_end desc
  limit 1;

  return jsonb_build_object(
    'premium', v_premium,
    'subscription', v_sub,
    'mcq_per_unit', v_limit,
    'model_paper_limit', private.plan_allowance(v_user, 'model_paper'),
    'model_paper_save', v_premium,
    'photo_limit', private.plan_allowance(v_user, 'photo'),
    'photo_period', case when v_premium then 'day' else 'month' end,
    'free', jsonb_build_object(
      'mcq_per_unit', private.config_int('free_monthly_mcq_per_unit', 5),
      'model_paper', private.config_int('free_monthly_model_paper', 1),
      'photo', private.config_int('free_monthly_photo', 1)
    ),
    'premium_photo', private.config_int('premium_daily_photo', 5),
    'price_monthly_lkr', private.config_int('premium_monthly_lkr', 1999),
    'resets_at', private.colombo_next_month_start(),
    'unit', v_unit
  );
end;
$$;
revoke all on function public.my_plan(uuid) from public, anon;
grant execute on function public.my_plan(uuid) to authenticated;


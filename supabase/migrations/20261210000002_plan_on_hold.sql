-- ST-52 · Renew without losing Premium (ADR-0032). my_plan's subscription now also shows a
-- Play subscription on hold (renewal payment still failing after the grace period): the
-- student is on the free plan and the app says how to get Premium back. Everything else as
-- in 20261208000002.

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
    and (
      (s.status in ('active', 'grace', 'cancelled') and s.current_period_end > now())
      -- ST-52: renewal still failing after the grace period: Premium paused (free plan),
      -- shown so the student knows why and how to get it back.
      or s.status = 'on_hold'
    )
  order by (s.status = 'on_hold'), s.current_period_end desc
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


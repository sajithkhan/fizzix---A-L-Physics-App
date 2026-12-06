-- ST-43 · Free plan, defined in one place on the server (ADR-0027).
--
-- Free, per Sri Lanka day (resets 00:00 Asia/Colombo):
--   * 10 MCQs answered, across any units           (free_daily_mcq, already enforced)
--   * 1 model paper generated, view only in the app (free_daily_model_paper)
--     – downloading and sharing a model paper is Premium only
--   * 1 Photo AI sample question                    (free_daily_photo, already seeded)
--   * nothing else
-- Premium: unlimited MCQs and model papers (with download and share), 5 photos a day
-- (premium_daily_photo), weekly parent report. Price LKR 1,999 a month (premium_monthly_lkr).
--
-- Every value is in app_config so it can change without a release (AD-11). The app shows
-- them; the server decides them. Model papers and Photo AI arrive in their own stories and
-- read their allowance from private.plan_allowance().

insert into public.app_config (key, value, is_public) values
  ('free_daily_model_paper', '1', true),
  ('premium_monthly_lkr', '1999', true)
on conflict (key) do nothing;

-- A student's daily allowance for one feature: null = unlimited.
create or replace function private.plan_allowance(p_user uuid, p_feature text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_premium boolean := coalesce(private.is_premium(p_user), false);
begin
  case p_feature
    when 'mcq' then
      return case when v_premium then null else private.config_int('free_daily_mcq', 10) end;
    when 'model_paper' then
      return case when v_premium then null else private.config_int('free_daily_model_paper', 1) end;
    when 'photo' then
      return case
        when v_premium then private.config_int('premium_daily_photo', 5)
        else private.config_int('free_daily_photo', 1)
      end;
    else
      raise exception 'invalid_input' using errcode = '22023';
  end case;
end;
$$;
revoke all on function private.plan_allowance(uuid, text) from public, anon, authenticated;

-- What the signed-in student's plan allows today, for the Premium screen and limit messages.
-- Read only; nothing secret.
create or replace function public.my_plan()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_premium boolean;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_premium := coalesce(private.is_premium(v_user), false);
  return jsonb_build_object(
    'premium', v_premium,
    'mcq_limit', private.plan_allowance(v_user, 'mcq'),
    'mcq_used', private.answered_today(v_user),
    'model_paper_limit', private.plan_allowance(v_user, 'model_paper'),
    'model_paper_save', v_premium,
    'photo_limit', private.plan_allowance(v_user, 'photo'),
    'free', jsonb_build_object(
      'mcq', private.config_int('free_daily_mcq', 10),
      'model_paper', private.config_int('free_daily_model_paper', 1),
      'photo', private.config_int('free_daily_photo', 1)
    ),
    'premium_photo', private.config_int('premium_daily_photo', 5),
    'price_monthly_lkr', private.config_int('premium_monthly_lkr', 1999),
    'resets_at', private.colombo_day_start() + interval '1 day'
  );
end;
$$;
revoke all on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

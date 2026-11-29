-- ST-11 · Edit or remove a unit target (Screen 2, Home).
--
-- set_daily_target(): change a unit's daily target (5–200, steps of 5).
-- remove_daily_target(): take a unit off my list. Only the target row goes: attempts (my
-- past progress in the unit) do not reference it and stay, so adding the unit again later
-- picks up today's count where it was.
-- Both run as the student (security invoker), so RLS and the explicit grants still apply.
-- Errors: not_authenticated · invalid_target · target_not_found

create or replace function public.set_daily_target(p_unit_id uuid, p_target integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_target is null or p_target < 5 or p_target > 200 or p_target % 5 <> 0 then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  update public.daily_targets
  set daily_target = p_target::smallint
  where user_id = v_user and unit_id = p_unit_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_daily_target(uuid, integer) from public, anon;
grant execute on function public.set_daily_target(uuid, integer) to authenticated;

create or replace function public.remove_daily_target(p_unit_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from public.daily_targets where user_id = v_user and unit_id = p_unit_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.remove_daily_target(uuid) from public, anon;
grant execute on function public.remove_daily_target(uuid) to authenticated;

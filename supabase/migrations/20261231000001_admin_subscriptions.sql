-- AD-14 · Keep subscriptions in sync from every source (ADR-0051).
--
-- The record itself (public.subscriptions: source play/payhere/agent/manual, plan, status,
-- paid-until) and Google Play's side (purchase check, acknowledge, real-time notifications)
-- were built in ST-44, ST-46, ST-51 and ST-52 (ADR-0029, ADR-0032). This adds the admin's
-- side: find a student, see their payment history, and grant Premium by hand for a support
-- case, or end such a grant. Admins only, after two-factor sign-in, every change audited.

-- ---------------------------------------------------------------------------
-- Guards and helpers
-- ---------------------------------------------------------------------------
create or replace function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_reviewer(); -- signed in, staff, aal2
  if not private.current_role_is('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_admin() from public, anon, authenticated;

/** A phone number with only the last 3 digits shown: "+94 77 ••• •123". Null stays null. */
create or replace function private.mask_phone(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_phone is null or p_phone = '' then null
    else '+94 ' || substr(ltrim(p_phone, '+'), 3, 2) || ' ••• •' || right(p_phone, 3)
  end
$$;
revoke all on function private.mask_phone(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Find a student: by username (start of it) or by full phone number
-- ---------------------------------------------------------------------------
create or replace function public.admin_find_students(p_query text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := btrim(coalesce(p_query, ''));
  v_digits text := regexp_replace(v_query, '[^0-9]', '', 'g');
  v_phone text := null;
begin
  perform private.require_admin();
  if length(v_query) not between 3 and 40 then
    raise exception 'invalid_query' using errcode = '22023';
  end if;

  -- 0771234567, 771234567, +94 77 123 4567 → 94771234567 (as auth.users stores it).
  if v_query ~ '^[+0-9 ()-]+$' then
    v_phone := case
      when v_digits ~ '^947[0-9]{8}$' then v_digits
      when v_digits ~ '^07[0-9]{8}$' then '94' || substr(v_digits, 2)
      when v_digits ~ '^7[0-9]{8}$' then '94' || v_digits
    end;
    if v_phone is null then
      raise exception 'invalid_query' using errcode = '22023';
    end if;
  end if;

  return coalesce((
    select jsonb_agg(r order by r ->> 'username' nulls last)
    from (
      select jsonb_build_object(
               'id', p.id,
               'display_name', p.display_name,
               'username', p.username::text,
               'exam_year', p.exam_year,
               'phone', private.mask_phone(u.phone),
               'premium', coalesce(private.is_premium(p.id), false)
             ) as r
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.role = 'student'
        and case
              when v_phone is not null then ltrim(u.phone, '+') = v_phone
              else p.username::text ilike replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
            end
      order by p.username
      limit 20
    ) s
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_find_students(text) from public, anon;
grant execute on function public.admin_find_students(text) to authenticated;

-- ---------------------------------------------------------------------------
-- One student's payment history
-- ---------------------------------------------------------------------------
create or replace function public.admin_student_payments(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student jsonb;
begin
  perform private.require_admin();

  select jsonb_build_object(
           'id', p.id,
           'display_name', p.display_name,
           'username', p.username::text,
           'exam_year', p.exam_year,
           'phone', private.mask_phone(u.phone),
           'joined_at', p.created_at
         )
    into v_student
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id = p_user and p.role = 'student';
  if v_student is null then
    raise exception 'unknown_student' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'student', v_student,
    'premium', coalesce(private.is_premium(p_user), false),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id,
               'source', s.source,
               'plan', s.plan,
               'status', s.status,
               'period_end', s.current_period_end,
               'created_at', s.created_at,
               'updated_at', s.updated_at,
               -- Only grants made here can be ended here (not test accounts, not Play).
               'can_end', s.source = 'manual' and s.external_ref like 'admin-%'
                          and s.status = 'active' and s.current_period_end > now(),
               'note', g.details ->> 'reason'
             ) order by s.created_at desc)
      from public.subscriptions s
      left join lateral (
        select a.details from public.audit_log a
        where a.entity = 'subscription' and a.entity_id = s.id::text
          and a.action = 'premium_granted'
        order by a.id desc limit 1
      ) g on true
      where s.user_id = p_user
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_student_payments(uuid) from public, anon;
grant execute on function public.admin_student_payments(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Grant Premium by hand (support cases)
-- ---------------------------------------------------------------------------
create or replace function public.admin_grant_premium(p_user uuid, p_days integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_from timestamptz;
  v_end timestamptz;
  v_id uuid := gen_random_uuid();
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_grant_premium', 30, 3600);
  if p_days is null or p_days not between 1 and 366 then
    raise exception 'invalid_days' using errcode = '22023';
  end if;
  if length(v_reason) not between 5 and 200 then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  -- Lock the student so two grants at once cannot both start from the same date.
  perform 1 from public.profiles p where p.id = p_user and p.role = 'student' for update;
  if not found then
    raise exception 'unknown_student' using errcode = '22023';
  end if;

  -- A grant adds days after any Premium the student already has, so nothing is lost.
  select greatest(now(), coalesce(max(s.current_period_end), now())) into v_from
  from public.subscriptions s
  where s.user_id = p_user and s.status in ('active', 'grace', 'cancelled');
  v_end := v_from + make_interval(days => p_days);

  insert into public.subscriptions (id, user_id, source, plan, status, current_period_end, external_ref)
  values (v_id, p_user, 'manual', (case when p_days >= 365 then 'yearly' else 'monthly' end)::public.subscription_plan,
          'active', v_end, 'admin-' || v_id::text);

  perform private.audit('premium_granted', 'subscription', v_id::text,
    jsonb_build_object('user_id', p_user, 'days', p_days, 'period_end', v_end, 'reason', v_reason));

  return jsonb_build_object('subscription_id', v_id, 'period_end', v_end);
end;
$$;
revoke all on function public.admin_grant_premium(uuid, integer, text) from public, anon;
grant execute on function public.admin_grant_premium(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- End a grant made by hand (a mistake, or the case is resolved)
-- ---------------------------------------------------------------------------
create or replace function public.admin_end_premium_grant(p_subscription uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_sub public.subscriptions;
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_end_premium_grant', 30, 3600);
  if length(v_reason) not between 5 and 200 then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;

  select * into v_sub from public.subscriptions s where s.id = p_subscription for update;
  if v_sub.id is null or v_sub.source <> 'manual' or v_sub.external_ref not like 'admin-%' then
    raise exception 'not_a_grant' using errcode = '22023';
  end if;
  if v_sub.status <> 'active' or v_sub.current_period_end <= now() then
    raise exception 'grant_already_ended' using errcode = '22023';
  end if;

  update public.subscriptions
     set status = 'expired', current_period_end = now()
   where id = v_sub.id;

  perform private.audit('premium_grant_ended', 'subscription', v_sub.id::text,
    jsonb_build_object('user_id', v_sub.user_id, 'was_until', v_sub.current_period_end,
                       'reason', v_reason));
end;
$$;
revoke all on function public.admin_end_premium_grant(uuid, text) from public, anon;
grant execute on function public.admin_end_premium_grant(uuid, text) to authenticated;

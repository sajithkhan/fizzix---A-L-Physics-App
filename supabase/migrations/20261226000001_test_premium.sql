-- Testing · Premium test accounts on staging
--
-- Testers need a Premium account to try everything past the free limit. Premium normally
-- opens only after a purchase verified with Google (or PayHere / an agent). For testing,
-- app_config.test_premium_phones lists phone numbers (E.164 without "+", e.g. 94770000099)
-- whose accounts get a manual Premium subscription, whether the account exists already or is
-- created later.
--
--   * The list is set only by supabase/seeds/test_premium.sql (local, CI and staging). A
--     production release never loads seeds, so there the list is empty and nothing happens.
--   * Only phone numbers that are also Supabase test-OTP numbers should be listed.
--   * The subscription is source 'manual', external_ref 'test-premium-<phone>'; removing a
--     number from the list and calling private.sync_test_premium() expires it.
--   * Every grant and expiry writes audit_log.

create or replace function private.test_premium_phones()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array(select jsonb_array_elements_text(value) from public.app_config
                         where key = 'test_premium_phones' and jsonb_typeof(value) = 'array'),
                  '{}');
$$;
revoke all on function private.test_premium_phones() from public, anon, authenticated;

-- Grants Premium to every listed account and expires it for numbers no longer listed.
create or replace function private.sync_test_premium()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phones text[] := private.test_premium_phones();
  v_granted integer;
  v_expired integer;
begin
  with granted as (
    insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
    select p.id, 'manual', 'yearly', 'active', '2099-12-31T00:00:00Z', 'test-premium-' || ltrim(u.phone, '+')
    from auth.users u
    join public.profiles p on p.id = u.id
    where ltrim(u.phone, '+') = any (v_phones)
    on conflict (source, external_ref) do update
      set user_id = excluded.user_id, status = 'active', current_period_end = excluded.current_period_end
      where public.subscriptions.status <> 'active'
         or public.subscriptions.user_id <> excluded.user_id
    returning user_id
  )
  select count(*)::integer into v_granted from granted;

  with expired as (
    update public.subscriptions s
       set status = 'expired', current_period_end = now()
     where s.source = 'manual' and s.external_ref like 'test-premium-%' and s.status = 'active'
       and not (substr(s.external_ref, 14) = any (v_phones))
    returning 1
  )
  select count(*)::integer into v_expired from expired;

  if v_granted + v_expired > 0 then
    perform private.audit('test_premium.synced', 'subscriptions', null,
      jsonb_build_object('granted', v_granted, 'expired', v_expired));
  end if;
  return v_granted;
end;
$$;
revoke all on function private.sync_test_premium() from public, anon, authenticated;

-- A listed number that signs up later gets Premium at once.
create or replace function private.grant_test_premium_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users u
             where u.id = new.id and ltrim(u.phone, '+') = any (private.test_premium_phones())) then
    perform private.sync_test_premium();
  end if;
  return new;
end;
$$;
revoke all on function private.grant_test_premium_on_signup() from public, anon, authenticated;

create trigger profiles_test_premium
  after insert on public.profiles
  for each row execute function private.grant_test_premium_on_signup();

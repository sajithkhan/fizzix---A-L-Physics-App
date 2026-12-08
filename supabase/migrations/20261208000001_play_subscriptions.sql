-- ST-44 · Subscribe to Premium through Google Play (ADR-0029).
--
-- One plan: monthly, LKR 1,999 (premium_monthly_lkr). The app buys it with Google Play
-- Billing; the verify-purchase Edge Function asks Google about the purchase token, and only
-- then records the subscription here. Premium is never opened on the client's word.
--
--   play_product_id   'premium'  – the subscription product in Play Console
--   play_base_plan_id 'monthly'  – its only base plan (auto-renewing, 1 month)
--
-- Each purchase carries an obfuscated account id (sha-256 of the student's id) so a token
-- bought on one account cannot be claimed by another. Tokens are stored only as a sha-256
-- hash (external_ref); the raw token never reaches the database or the logs.

insert into public.app_config (key, value, is_public) values
  ('play_product_id', '"premium"', true),
  ('play_base_plan_id', '"monthly"', true)
on conflict (key) do nothing;

-- The id Play stores with a purchase for this student: hex sha-256 of the user id.
-- Not a secret; it binds a purchase to one account without sending the id itself.
create or replace function private.play_account_id(p_user uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_user::text, 'UTF8')), 'hex');
$$;
revoke all on function private.play_account_id(uuid) from public, anon, authenticated;

-- What the app needs to start a purchase: product, base plan and this student's account id.
create or replace function public.play_purchase_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return jsonb_build_object(
    'product_id', (select c.value #>> '{}' from public.app_config c where c.key = 'play_product_id'),
    'base_plan_id', (select c.value #>> '{}' from public.app_config c where c.key = 'play_base_plan_id'),
    'account_id', private.play_account_id(v_user),
    'premium', coalesce(private.is_premium(v_user), false)
  );
end;
$$;
revoke all on function public.play_purchase_context() from public, anon;
grant execute on function public.play_purchase_context() to authenticated;

-- verify-purchase (service role only): record what Google said about a purchase.
-- p_token_hash is the hex sha-256 of the purchase token. A token already recorded for
-- another student is refused (purchase_in_use). Returns whether the student is Premium now.
create or replace function public.edge_record_play_subscription(
  p_user uuid,
  p_token_hash text,
  p_status public.subscription_status,
  p_period_end timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if p_user is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_period_end is null then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  select s.user_id into v_owner
  from public.subscriptions s
  where s.source = 'play' and s.external_ref = p_token_hash
  for update;

  if found and v_owner <> p_user then
    raise exception 'purchase_in_use' using errcode = '23505';
  end if;

  insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
  values (p_user, 'play', 'monthly', p_status, p_period_end, p_token_hash)
  on conflict (source, external_ref) do update
    set status = excluded.status,
        current_period_end = excluded.current_period_end;

  return coalesce(private.is_premium(p_user), false);
end;
$$;
revoke all on function public.edge_record_play_subscription(uuid, text, public.subscription_status, timestamptz)
  from public, anon, authenticated;
grant execute on function public.edge_record_play_subscription(uuid, text, public.subscription_status, timestamptz)
  to service_role;

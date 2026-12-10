-- ST-52 / AD-14 · Google Play real-time developer notifications (ADR-0032). The
-- play-notifications Edge Function (service role) records renewals, grace periods, holds,
-- cancels and expiries with edge_record_play_subscription (ST-44), and uses these two:

-- Which student a Play purchase belongs to: by its token hash, else by the token it replaced
-- (resubscribe, plan change), else by the obfuscated account id set at purchase
-- (sha-256 of the user id). null when none matches.
create or replace function public.edge_play_owner(
  p_token_hash text,
  p_linked_hash text,
  p_account_id text
)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  select s.user_id into v_user
  from public.subscriptions s
  where s.source = 'play' and s.external_ref = p_token_hash;
  if found then return v_user; end if;

  if p_linked_hash ~ '^[0-9a-f]{64}$' then
    select s.user_id into v_user
    from public.subscriptions s
    where s.source = 'play' and s.external_ref = p_linked_hash;
    if found then return v_user; end if;
  end if;

  -- A purchase the app never confirmed (e.g. the phone went offline for good). Scans
  -- profiles; fine at this scale, and only for purchases not yet linked.
  if p_account_id ~ '^[0-9a-f]{64}$' then
    select p.id into v_user
    from public.profiles p
    where private.play_account_id(p.id) = p_account_id
    limit 1;
    if found then return v_user; end if;
  end if;

  return null;
end;
$$;
revoke all on function public.edge_play_owner(text, text, text) from public, anon, authenticated;
grant execute on function public.edge_play_owner(text, text, text) to service_role;

-- Refund or chargeback (voided purchase): Premium from that purchase ends now.
-- Progress, streak and history are untouched. Returns whether a purchase was found.
create or replace function public.edge_void_play_subscription(p_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  update public.subscriptions s
     set status = 'expired',
         current_period_end = least(s.current_period_end, now())
   where s.source = 'play' and s.external_ref = p_token_hash;
  return found;
end;
$$;
revoke all on function public.edge_void_play_subscription(text) from public, anon, authenticated;
grant execute on function public.edge_void_play_subscription(text) to service_role;

-- ST-52 / AD-14 · Google Play notifications keep Premium in step without the app:
-- renewals extend it, a grace period keeps it, a hold or expiry ends it (progress kept),
-- a refund ends it now.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

-- Some progress (history behind the streak) to keep.
insert into public.daily_history (user_id, day, unit_id, answered, daily_target)
select '11111111-1111-1111-1111-111111111111', current_date - g, u.id, 12, 10
from generate_series(1, 12) g, (select id from public.units order by position limit 1) u;

select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'active', now() + interval '2 days');

-- Owner lookup.
select is(public.edge_play_owner(repeat('a', 64), null, null),
  '11111111-1111-1111-1111-111111111111'::uuid, 'by the token it was confirmed with');
select is(public.edge_play_owner(repeat('b', 64), repeat('a', 64), null),
  '11111111-1111-1111-1111-111111111111'::uuid, 'a new token that replaces a known one');
select is(public.edge_play_owner(repeat('c', 64), null,
    encode(sha256(convert_to('22222222-2222-2222-2222-222222222222', 'UTF8')), 'hex')),
  '22222222-2222-2222-2222-222222222222'::uuid, 'never confirmed by the app: by account id');
select is(public.edge_play_owner(repeat('d', 64), null, repeat('e', 64)),
  null, 'unknown purchase: nobody');
select throws_ok($$ select public.edge_play_owner('raw-token', null, null) $$,
  '22023', 'invalid_input', 'only token hashes, never raw tokens');

-- Renewal: Google moves the paid-until date; Premium continues.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'active', now() + interval '32 days');
select ok(private.is_premium('11111111-1111-1111-1111-111111111111'), 'renewed: still Premium');
select ok(
  (select current_period_end > now() + interval '31 days' from public.subscriptions
   where external_ref = repeat('a', 64)),
  'renewed: paid until a month later'
);

-- Renewal failed (low balance): grace period, Premium stays on.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'grace', now() + interval '3 days');
select ok(private.is_premium('11111111-1111-1111-1111-111111111111'), 'grace period: Premium stays');

-- Still failing: on hold → free plan. Progress kept.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'on_hold', now() + interval '3 days');
select ok(not private.is_premium('11111111-1111-1111-1111-111111111111'), 'on hold: free plan');
select is(
  (select count(*)::int from public.daily_history where user_id = '11111111-1111-1111-1111-111111111111'),
  12, 'progress and streak history kept'
);
select is(
  (select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  1, 'account kept'
);

-- Paid again: back to Premium.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'active', now() + interval '30 days');
select ok(private.is_premium('11111111-1111-1111-1111-111111111111'), 'paid again: Premium');

-- Refund / chargeback: Premium ends now.
select is(public.edge_void_play_subscription(repeat('a', 64)), true, 'refund found the purchase');
select ok(not private.is_premium('11111111-1111-1111-1111-111111111111'), 'refunded: no Premium');
select is(public.edge_void_play_subscription(repeat('f', 64)), false, 'unknown refund: nothing changes');

-- Only the Edge Function (service role) may call these.
select ok(
  not has_function_privilege('authenticated', 'public.edge_play_owner(text, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.edge_play_owner(text, text, text)', 'execute'),
  'students cannot look up owners'
);
select ok(
  not has_function_privilege('authenticated', 'public.edge_void_play_subscription(text)', 'execute')
  and has_function_privilege('service_role', 'public.edge_void_play_subscription(text)', 'execute'),
  'students cannot void purchases; the Edge Function can'
);

select * from finish();
rollback;

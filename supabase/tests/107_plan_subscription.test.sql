-- ST-46 · Cancel any time: my_plan shows the subscription that gives Premium, its paid-until
-- date and whether it renews. After cancelling, Premium stays until the paid period ends.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(public.my_plan() -> 'subscription', 'null'::jsonb, 'free student: no subscription');
reset role;

-- Bought through Play: renews on its date.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'active', '2099-01-08 10:00+00');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  (public.my_plan() -> 'subscription') - 'period_end',
  '{"status": "active", "source": "play", "renews": true}'::jsonb,
  'active Play subscription: renews'
);
select is(
  (public.my_plan() -> 'subscription' ->> 'period_end')::timestamptz,
  '2099-01-08 10:00+00'::timestamptz,
  'on its paid-until date'
);
reset role;

-- Cancelled in Google Play: Premium stays until the paid period ends; no renewal.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'cancelled', '2099-01-08 10:00+00');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((public.my_plan() ->> 'premium')::boolean, true, 'cancelled: still Premium until the end date');
select is(
  (public.my_plan() -> 'subscription') - 'period_end',
  '{"status": "cancelled", "source": "play", "renews": false}'::jsonb,
  'cancelled: does not renew'
);
reset role;

-- Paid period over: no Premium, no subscription shown.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'cancelled', now() - interval '1 minute');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((public.my_plan() ->> 'premium')::boolean, false, 'after the end date: free again');
select is(public.my_plan() -> 'subscription', 'null'::jsonb, 'and no subscription is shown');

-- Only my own subscription is shown.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is(public.my_plan() -> 'subscription', 'null'::jsonb, 'another student''s subscription is not mine');
reset role;

-- Premium given by the team (not Play): shown, but it does not renew through Play.
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('22222222-2222-2222-2222-222222222222', 'manual', 'monthly', 'active', '2099-02-01 00:00+00', 'm-1');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is(
  (public.my_plan() -> 'subscription') - 'period_end',
  '{"status": "active", "source": "manual", "renews": false}'::jsonb,
  'manual Premium: no Play renewal'
);

select * from finish();
rollback;

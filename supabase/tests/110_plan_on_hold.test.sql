-- ST-52 · a renewal still failing after the grace period puts Premium on hold: the student
-- is on the free plan, and my_plan says why so the app can show how to get it back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '+94770000001');
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'grace', now() + interval '3 days');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  (public.my_plan() -> 'subscription') - 'period_end',
  '{"status": "grace", "source": "play", "renews": true}'::jsonb,
  'grace: Premium on, renewing, payment to fix'
);
reset role;

select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('a', 64), 'on_hold', now() - interval '1 day');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((public.my_plan() ->> 'premium')::boolean, false, 'on hold: free plan');
select is(
  (public.my_plan() -> 'subscription') - 'period_end',
  '{"status": "on_hold", "source": "play", "renews": false}'::jsonb,
  'on hold: shown, so the app can say how to get Premium back'
);
reset role;

-- An active purchase wins over an old hold.
select public.edge_record_play_subscription('11111111-1111-1111-1111-111111111111',
  repeat('b', 64), 'active', now() + interval '30 days');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(public.my_plan() -> 'subscription' ->> 'status', 'active', 'paid again: the active one is shown');

select * from finish();
rollback;

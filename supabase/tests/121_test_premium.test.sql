-- Testing · Premium test accounts on staging (migration 20261226000001)
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

select ok(not has_function_privilege('authenticated', 'private.sync_test_premium()', 'execute'),
          'students cannot grant themselves Premium');

-- Start from an empty list, as in production.
delete from public.app_config where key = 'test_premium_phones';
insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000099');
select is(private.sync_test_premium(), 0, 'with no list (production) nobody gets Premium');
select ok(not private.is_premium('22222222-2222-2222-2222-222222222222'), 'so the tester is free');

-- Staging: the seed lists the tester's number.
insert into public.app_config (key, value) values ('test_premium_phones', '["94770000099", "94770000098"]');
select is(private.sync_test_premium(), 1, 'an existing listed account gets Premium');
select ok(private.is_premium('22222222-2222-2222-2222-222222222222'), 'the tester is Premium');
select ok(not private.is_premium('11111111-1111-1111-1111-111111111111'), 'an unlisted account stays free');
select is(private.sync_test_premium(), 0, 'running it again changes nothing');

-- A listed number that signs up later is Premium at once.
insert into auth.users (id, phone) values ('33333333-3333-3333-3333-333333333333', '94770000098');
select ok(private.is_premium('33333333-3333-3333-3333-333333333333'), 'signing up with a listed number gives Premium');

-- Taking a number off the list ends its Premium.
update public.app_config set value = '["94770000098"]' where key = 'test_premium_phones';
select private.sync_test_premium();
select ok(not private.is_premium('22222222-2222-2222-2222-222222222222'), 'a number taken off the list loses Premium');
select ok((select count(*) from public.audit_log where action = 'test_premium.synced') >= 2, 'grants and expiries are audited');

select * from finish();
rollback;

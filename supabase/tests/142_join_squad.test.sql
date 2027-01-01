-- ST-65 · Join a squad (ADR-0059).
-- AC1 The link or code shows the squad name, the captain's username and the member count.
-- AC2 Joining needs Premium (the free plan is told and sent to Premium).
-- AC3 I can leave my squad at any time.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),  -- free plan
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),  -- Premium, captain
  ('33333333-3333-3333-3333-333333333333', '+94770000003'),  -- Premium, joins
  ('44444444-4444-4444-4444-444444444444', '+94770000004');  -- Premium, other squad's captain
update public.profiles p set username = u.name, display_name = u.name || ' Fullname'
from (values ('11111111-1111-1111-1111-111111111111'::uuid, 'free_one'),
             ('22222222-2222-2222-2222-222222222222'::uuid, 'arjun_27'),
             ('33333333-3333-3333-3333-333333333333'::uuid, 'kavi_s'),
             ('44444444-4444-4444-4444-444444444444'::uuid, 'nila_07')) u(id, name)
where p.id = u.id;
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
select id, 'play', 'monthly', 'active', now() + interval '30 days', 'ref-' || id
from (values ('22222222-2222-2222-2222-222222222222'::uuid),
             ('33333333-3333-3333-3333-333333333333'::uuid),
             ('44444444-4444-4444-4444-444444444444'::uuid)) v(id);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select set_config('t.code', public.create_squad('Physics Pandas', 'Jaffna Hindu') #>> '{squad,code}', true);
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
select set_config('t.other', public.create_squad('Newton Crew', null) #>> '{squad,code}', true);
reset role;

select ok(
  has_function_privilege('anon', 'public.get_squad_invite(text)', 'execute')
  and not has_function_privilege('anon', 'public.join_squad(text)', 'execute')
  and not has_function_privilege('anon', 'public.leave_squad()', 'execute')
  and has_function_privilege('authenticated', 'public.join_squad(text)', 'execute'),
  'anyone can look at an invite; only signed-in students join or leave'
);

-- AC1: what the link shows ------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '', true);
select set_config('t.invite', public.get_squad_invite(current_setting('t.code'))::text, true);
select is(current_setting('t.invite')::jsonb->>'status', 'open', 'a real code opens the invite');
select is(current_setting('t.invite')::jsonb->>'name', 'Physics Pandas', 'the squad name');
select is(current_setting('t.invite')::jsonb->>'school', 'Jaffna Hindu', 'the school tag');
select is(current_setting('t.invite')::jsonb->>'captain', 'arjun_27', 'the captain''s username');
select is(current_setting('t.invite')::jsonb->>'member_count', '1', 'the member count');
select ok(current_setting('t.invite')::jsonb ? 'download_url' and current_setting('t.invite')::jsonb ? 'app_name',
  'the page can offer the app');
select is(current_setting('t.invite')::jsonb->'me', 'null'::jsonb, 'nothing about "me" when signed out');
select is(
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('t.invite')::jsonb) k),
  array['app_name', 'captain', 'code', 'download_url', 'me', 'member_count', 'name', 'school', 'status'],
  'no ids, phones, real names or member list'
);
select is(public.get_squad_invite(lower(substr(current_setting('t.code'), 1, 3)) || '-' || lower(substr(current_setting('t.code'), 4)))->>'name',
  'Physics Pandas', 'a code typed in small letters with a dash works');
select is(public.get_squad_invite('ZZZZZZ')->>'status', 'unknown', 'an unknown code says so');
select is(public.get_squad_invite('bad code!')->>'status', 'unknown', 'a malformed code says so');
reset role;

-- AC2: Premium only -------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(public.get_squad_invite(current_setting('t.code')) #>> '{me,can_join}', 'false',
  'the invite tells the free plan it cannot join');
select throws_ok(format($$ select public.join_squad(%L) $$, current_setting('t.code')),
  'P0402', 'premium_required', 'the free plan cannot join');

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select is(public.get_squad_invite(current_setting('t.code'))->'me',
  '{"can_join": true, "in_this_squad": false, "in_other_squad": false}'::jsonb,
  'a Premium student not in a squad can join');
select throws_ok($$ select public.join_squad('ZZZZZZ') $$, 'P0002', 'unknown_squad', 'an unknown code is refused');
select set_config('t.joined', public.join_squad(current_setting('t.code'))::text, true);
select is(current_setting('t.joined')::jsonb #>> '{squad,name}', 'Physics Pandas', 'I joined the squad');
select is(current_setting('t.joined')::jsonb #>> '{squad,my_role}', 'member', 'as a member');
select is(current_setting('t.joined')::jsonb #>> '{squad,member_count}', '2', 'the squad has two members');
select is(public.join_squad(current_setting('t.code')) #>> '{squad,member_count}', '2',
  'joining my own squad again changes nothing');
select is(public.get_squad_invite(current_setting('t.code')) #>> '{me,in_this_squad}', 'true',
  'the invite knows I am in this squad');

-- One squad at a time.
select is(public.get_squad_invite(current_setting('t.other')) #>> '{me,in_other_squad}', 'true',
  'another squad''s invite knows I am in a different squad');
select throws_ok(format($$ select public.join_squad(%L) $$, current_setting('t.other')),
  '23505', 'already_in_squad', 'I cannot join a second squad');

-- AC3: leave at any time --------------------------------------------------------------------------
select is(public.leave_squad(), '{"squad": null, "can_create": true}'::jsonb, 'I leave my squad');
select throws_ok($$ select public.leave_squad() $$, 'P0002', 'not_in_squad', 'leaving twice says I am in none');
select is(public.join_squad(current_setting('t.other')) #>> '{squad,name}', 'Newton Crew',
  'after leaving I can join another squad');

-- Premium lapsing does not stop me leaving.
reset role;
update public.subscriptions set status = 'expired', current_period_end = now() - interval '1 day'
where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
select lives_ok($$ select public.leave_squad() $$, 'leaving needs no Premium');

-- The captain leaves: the next member takes over; the last one out closes the squad.
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
select lives_ok($$ select public.leave_squad() $$, 'the captain can leave too');
reset role;
select ok(not exists (select 1 from public.squads s where s.code = current_setting('t.other')),
  'the last member out closes the squad');
set local role anon;
select set_config('request.jwt.claims', '', true);
select is(public.get_squad_invite(current_setting('t.other'))->>'status', 'unknown',
  'a closed squad''s link says it is gone');
reset role;

select * from finish();
rollback;

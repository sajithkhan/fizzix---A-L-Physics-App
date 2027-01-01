-- ST-64 · Create a squad (ADR-0058).
-- AC1 "Create a squad" asks for a name (checked for rude words) and an optional school tag.
-- AC2 I become the captain and get an invite link and code to share.
-- AC3 The captain can remove members and hand the captain role to someone else.
-- AC4 A student belongs to one squad at a time. Squads have no size limit.
-- AC5 Creating a squad needs Premium.
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),  -- free plan
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),  -- Premium, captain
  ('33333333-3333-3333-3333-333333333333', '+94770000003'),  -- Premium
  ('44444444-4444-4444-4444-444444444444', '+94770000004'),  -- member
  ('55555555-5555-5555-5555-555555555555', '+94770000005');  -- member
update public.profiles p set username = u.name
from (values ('11111111-1111-1111-1111-111111111111'::uuid, 'free_one'),
             ('22222222-2222-2222-2222-222222222222'::uuid, 'arjun_27'),
             ('33333333-3333-3333-3333-333333333333'::uuid, 'kavi_s'),
             ('44444444-4444-4444-4444-444444444444'::uuid, 'nila_07'),
             ('55555555-5555-5555-5555-555555555555'::uuid, 'mathi')) u(id, name)
where p.id = u.id;
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref) values
  ('22222222-2222-2222-2222-222222222222', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-2'),
  ('33333333-3333-3333-3333-333333333333', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-3');

-- Who may use it ---------------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.squads'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.squad_members'::regclass),
  'both squad tables have row level security'
);
select ok(
  not has_table_privilege('authenticated', 'public.squads', 'select')
  and not has_table_privilege('authenticated', 'public.squad_members', 'select')
  and not has_table_privilege('anon', 'public.squads', 'select')
  and not has_table_privilege('anon', 'public.squad_members', 'select'),
  'nobody reads the squad tables directly'
);
select ok(
  not has_function_privilege('anon', 'public.get_my_squad()', 'execute')
  and not has_function_privilege('anon', 'public.create_squad(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.remove_squad_member(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.transfer_squad_captain(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.create_squad(text, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.rude_words_in(text)', 'execute'),
  'signed-in students use the squad functions; signed-out callers cannot'
);

set local role anon;
select throws_ok($$ select public.get_my_squad() $$, '42501', null, 'anon cannot read squads');
reset role;

-- AC5: Premium only ------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(public.get_my_squad(), '{"squad": null, "can_create": false}'::jsonb,
  'a free student has no squad and may not create one');
select throws_ok($$ select public.create_squad('Physics Pandas', null) $$,
  'P0402', 'premium_required', 'the free plan cannot create a squad');

-- AC1: the name and school tag -------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((public.get_my_squad())->>'can_create', 'true', 'a Premium student may create a squad');
select throws_ok($$ select public.create_squad('  P ', null) $$,
  '22023', 'invalid_name', 'a name needs 3 or more characters');
select throws_ok($$ select public.create_squad(repeat('a', 31), null) $$,
  '22023', 'invalid_name', 'a name has at most 30 characters');
select throws_ok($$ select public.create_squad('Visit www.spam.lk', null) $$,
  '22023', 'invalid_name', 'a name cannot hold a link');
select throws_ok($$ select public.create_squad('Pandas <b>', null) $$,
  '22023', 'invalid_name', 'a name cannot hold markup');
select throws_ok($$ select public.create_squad('Shit Squad', null) $$,
  '22023', 'name_not_allowed', 'a rude word in the name is refused');
select throws_ok($$ select public.create_squad('Pandas', 'SHIT school') $$,
  '22023', 'name_not_allowed', 'a rude word in the school tag is refused, in any case');
select throws_ok($$ select public.create_squad('Pandas', 'x') $$,
  '22023', 'invalid_school', 'a school tag needs 2 or more characters');

-- A rude word an admin adds in Tamil counts too (anywhere in the text).
reset role;
insert into public.blocked_names (term, kind) values ('கெட்டசொல்', 'word');
set local role authenticated;
select throws_ok($$ select public.create_squad('அணிகெட்டசொல்', null) $$,
  '22023', 'name_not_allowed', 'a Tamil rude word is refused inside a longer word');
reset role;
select is(private.rude_words_in('Shitake Classic Asshole-free'), array['asshole'],
  'English rude words match whole words only, so ordinary words that contain one pass');
set local role authenticated;

-- AC2: I become the captain, with a code and a link ----------------------------------------------
select set_config('t.created', public.create_squad('  Physics   Pandas ', ' Jaffna  Hindu ')::text, true);
select is(current_setting('t.created')::jsonb #>> '{squad,name}', 'Physics Pandas', 'the name is saved with spaces tidied');
select is(current_setting('t.created')::jsonb #>> '{squad,school}', 'Jaffna Hindu', 'the school tag is saved');
select is(current_setting('t.created')::jsonb #>> '{squad,my_role}', 'captain', 'I am the captain');
select ok(current_setting('t.created')::jsonb #>> '{squad,code}' ~ '^[A-HJ-NP-Z2-9]{6}$',
  'the invite code has 6 characters without look-alikes');
select is(current_setting('t.created')::jsonb #>> '{squad,link}',
  (select b.share_base_url from public.brand_config b where b.is_default) || '/s/'
    || (current_setting('t.created')::jsonb #>> '{squad,code}'),
  'the invite link carries the code, on the brand''s share address');
select is(current_setting('t.created')::jsonb #>> '{squad,member_count}', '1', 'one member so far');
select is(
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('t.created')::jsonb #> '{squad,members,0}') k),
  array['is_me', 'joined_at', 'member_id', 'role', 'username'],
  'a member row shows only the username and role: no user id, phone or real name'
);
select is(public.get_my_squad(), current_setting('t.created')::jsonb, 'get_my_squad shows the same squad');

-- AC4: one squad at a time ----------------------------------------------------------------------
select throws_ok($$ select public.create_squad('Second Squad', null) $$,
  '23505', 'already_in_squad', 'I cannot create a second squad while I am in one');

-- Members join (joining by code is ST-65; here they are added directly).
reset role;
insert into public.squad_members (squad_id, user_id, joined_at)
select (current_setting('t.created')::jsonb #>> '{squad,id}')::uuid, u, now() + make_interval(secs => n)
from (values ('44444444-4444-4444-4444-444444444444'::uuid, 1),
             ('55555555-5555-5555-5555-555555555555'::uuid, 2)) v(u, n);
select throws_ok(
  format($$ insert into public.squad_members (squad_id, user_id) values (%L, '44444444-4444-4444-4444-444444444444') $$,
    current_setting('t.created')::jsonb #>> '{squad,id}'),
  '23505', null, 'the database itself keeps a student in one squad');
select throws_ok(
  format($$ update public.squad_members set role = 'captain' where user_id = '44444444-4444-4444-4444-444444444444' $$),
  '23505', null, 'the database itself keeps one captain per squad');
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
select set_config('t.member_view', public.get_my_squad()::text, true);
select is(current_setting('t.member_view')::jsonb #>> '{squad,my_role}', 'member', 'a member sees the squad as a member');
select is(current_setting('t.member_view')::jsonb #>> '{squad,member_count}', '3', 'three members');
select is(current_setting('t.member_view')::jsonb #>> '{squad,members,0,username}', 'arjun_27', 'the captain is listed first');
select is(
  (select count(*)::int from jsonb_array_elements(current_setting('t.member_view')::jsonb #> '{squad,members}') m
   where (m->>'is_me')::boolean and m->>'username' = 'nila_07'),
  1, 'my own row is marked');

-- AC3: only the captain manages ------------------------------------------------------------------
select set_config('t.mathi', (
  select m->>'member_id' from jsonb_array_elements(current_setting('t.member_view')::jsonb #> '{squad,members}') m
  where m->>'username' = 'mathi'), true);
select set_config('t.nila', (
  select m->>'member_id' from jsonb_array_elements(current_setting('t.member_view')::jsonb #> '{squad,members}') m
  where m->>'username' = 'nila_07'), true);
select set_config('t.arjun', (
  select m->>'member_id' from jsonb_array_elements(current_setting('t.member_view')::jsonb #> '{squad,members}') m
  where m->>'username' = 'arjun_27'), true);
select throws_ok(format($$ select public.remove_squad_member(%L) $$, current_setting('t.mathi')),
  '42501', 'not_captain', 'a member cannot remove anyone');
select throws_ok(format($$ select public.transfer_squad_captain(%L) $$, current_setting('t.nila')),
  '42501', 'not_captain', 'a member cannot make themselves captain');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(format($$ select public.remove_squad_member(%L) $$, current_setting('t.arjun')),
  'P0002', 'unknown_member', 'the captain cannot remove themselves (leaving is ST-65)');
select throws_ok($$ select public.remove_squad_member('99999999-9999-9999-9999-999999999999') $$,
  'P0002', 'unknown_member', 'an unknown member is refused');

-- Another squad's member cannot be touched.
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select lives_ok($$ select public.create_squad('Newton Crew', null) $$, 'a second Premium student creates their own squad');
select throws_ok(format($$ select public.remove_squad_member(%L) $$, current_setting('t.mathi')),
  'P0002', 'unknown_member', 'a captain cannot remove someone from another squad');
select throws_ok(format($$ select public.transfer_squad_captain(%L) $$, current_setting('t.mathi')),
  'P0002', 'unknown_member', 'a captain cannot hand the role to someone in another squad');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is(public.remove_squad_member(current_setting('t.mathi')::uuid) #>> '{squad,member_count}', '2',
  'the captain removes a member');
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
select is(public.get_my_squad()->'squad', 'null'::jsonb, 'the removed student has no squad now');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is(public.transfer_squad_captain(current_setting('t.nila')::uuid) #>> '{squad,my_role}', 'member',
  'after handing over, I am a member');
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
select is((public.get_my_squad()) #>> '{squad,my_role}', 'captain', 'the new captain sees the captain role');

-- A squad never stays without a captain ----------------------------------------------------------
reset role;
delete from auth.users where id = '44444444-4444-4444-4444-444444444444';
select is(
  (select p.username::text from public.squad_members m join public.profiles p on p.id = m.user_id
   where m.squad_id = (current_setting('t.created')::jsonb #>> '{squad,id}')::uuid and m.role = 'captain'),
  'arjun_27', 'when the captain''s account goes, the longest-standing member becomes captain');
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
select ok(not exists (select 1 from public.squads s where s.id = (current_setting('t.created')::jsonb #>> '{squad,id}')::uuid),
  'the last member out closes the squad');

-- Rude words are kept by admins on the Names page -------------------------------------------------
select ok(exists (select 1 from public.blocked_names b where b.kind = 'word' and b.term = 'shit'),
  'a starting list of rude words is in place');

select * from finish();
rollback;

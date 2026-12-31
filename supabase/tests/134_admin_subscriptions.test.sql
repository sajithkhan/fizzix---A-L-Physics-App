-- AD-14 · Keep subscriptions in sync from every source (ADR-0051).
-- An admin finds a student, sees every subscription record they have (Play, PayHere, agent or
-- by hand) and grants Premium by hand for a support case, or ends such a grant. Admins only,
-- with two-factor sign-in; every change is audited; Play records cannot be touched here.
begin;
create extension if not exists pgtap with schema extensions;

-- The admin's view of a student's grants made by hand (subscriptions RLS hides other students' rows).
create function pg_temp.grants(p_user uuid) returns setof jsonb
language sql as $$
  select x from jsonb_array_elements(public.admin_student_payments(p_user) -> 'subscriptions') x
  where x ->> 'source' = 'manual'
$$;
select plan(31);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94771234567'),  -- student kavi
  ('11111111-1111-1111-1111-222222222222', '+94779999888'),  -- student kavitha
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),  -- reviewer
  ('33333333-3333-3333-3333-333333333333', '+94770000003');  -- admin
update public.profiles set display_name = 'Kavi', username = 'kavi_s', exam_year = 2027
where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set display_name = 'Kavitha', username = 'kavitha', exam_year = 2028
where id = '11111111-1111-1111-1111-222222222222';
update public.profiles set role = 'reviewer', username = 'kav_reviewer' where id = '22222222-2222-2222-2222-222222222222';
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

-- Kavi paid through Google Play last month; that renewal is on hold now.
insert into public.subscriptions (id, user_id, source, plan, status, current_period_end, external_ref, created_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'play', 'monthly',
        'on_hold', now() - interval '2 days', 'hash-play-1', now() - interval '32 days');

-- Who may use it --------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.admin_find_students(text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_student_payments(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_grant_premium(uuid, integer, text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_end_premium_grant(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.require_admin()', 'execute')
  and not has_function_privilege('authenticated', 'private.mask_phone(text)', 'execute'),
  'signed-out callers cannot use the admin payment functions, and the helpers are private'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","aal":"aal2"}', true);
select throws_ok($$ select public.admin_grant_premium('11111111-1111-1111-1111-111111111111', 30, 'I want it free') $$,
  '42501', 'forbidden', 'a student cannot grant themselves Premium');
select throws_ok($$ select public.admin_find_students('kavi') $$, '42501', 'forbidden', 'a student cannot search students');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select throws_ok($$ select public.admin_student_payments('11111111-1111-1111-1111-111111111111') $$,
  '42501', 'forbidden', 'a reviewer cannot see payment history');
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal1"}', true);
select throws_ok($$ select public.admin_find_students('kavi') $$, '42501', 'mfa_required',
  'an admin needs two-factor sign-in');

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);

-- Find a student -------------------------------------------------------------------------------
select is(jsonb_array_length(public.admin_find_students('kavi')), 2,
  'the start of a username finds both students (not the reviewer)');
select is(public.admin_find_students('KAVI_') -> 0 ->> 'username', 'kavi_s',
  'the search ignores case and an underscore is matched as itself');
select is(public.admin_find_students('0771234567') -> 0 ->> 'id', '11111111-1111-1111-1111-111111111111',
  'a full local phone number finds the student');
select is(jsonb_array_length(public.admin_find_students('+94 77 123 4567')), 1,
  'the same number written the international way finds the same student');
select is(public.admin_find_students('0771234567') -> 0 ->> 'phone', '+94 77 ••• •567',
  'the phone number is shown with only its last 3 digits');
select is(public.admin_find_students('kavi_s') -> 0 -> 'premium', 'false'::jsonb,
  'a subscription on hold does not count as Premium');
select throws_ok($$ select public.admin_find_students('ka') $$, '22023', 'invalid_query', 'a search needs 3 characters');
select throws_ok($$ select public.admin_find_students('07712') $$, '22023', 'invalid_query',
  'part of a phone number is not searched');
select is(public.admin_find_students('nobody_here'), '[]'::jsonb, 'no match gives an empty list');

-- Payment history ------------------------------------------------------------------------------
select is(public.admin_student_payments('11111111-1111-1111-1111-111111111111') -> 'subscriptions' -> 0 ->> 'source',
  'play', 'the Play subscription is in the history');
select is(public.admin_student_payments('11111111-1111-1111-1111-111111111111') -> 'subscriptions' -> 0 -> 'can_end',
  'false'::jsonb, 'a Play subscription cannot be ended here');
select ok(not (public.admin_student_payments('11111111-1111-1111-1111-111111111111')::text like '%hash-play-1%'),
  'the purchase reference never leaves the server');
select throws_ok($$ select public.admin_student_payments('22222222-2222-2222-2222-222222222222') $$,
  '22023', 'unknown_student', 'staff accounts are not students');

-- Grant Premium by hand ------------------------------------------------------------------------
select throws_ok($$ select public.admin_grant_premium('11111111-1111-1111-1111-111111111111', 0, 'Paid by bank transfer') $$,
  '22023', 'invalid_days', 'at least one day');
select throws_ok($$ select public.admin_grant_premium('11111111-1111-1111-1111-111111111111', 367, 'Paid by bank transfer') $$,
  '22023', 'invalid_days', 'at most 366 days');
select throws_ok($$ select public.admin_grant_premium('11111111-1111-1111-1111-111111111111', 30, ' ok ') $$,
  '22023', 'invalid_reason', 'a reason is required');

select lives_ok($$ select public.admin_grant_premium('11111111-1111-1111-1111-111111111111', 30, '  Play refund case #12  ') $$,
  'an admin grants 30 days');
select is(public.admin_student_payments('11111111-1111-1111-1111-111111111111') -> 'premium', 'true'::jsonb,
  'the student is Premium now');
select ok(
  (select abs(extract(epoch from ((g ->> 'period_end')::timestamptz - (now() + interval '30 days')))) < 5
   from pg_temp.grants('11111111-1111-1111-1111-111111111111') g),
  'the grant runs 30 days from now');
select is(
  (select jsonb_build_object('note', x ->> 'note', 'can_end', x -> 'can_end', 'plan', x ->> 'plan')
   from jsonb_array_elements(public.admin_student_payments('11111111-1111-1111-1111-111111111111') -> 'subscriptions') x
   where x ->> 'source' = 'manual'),
  '{"note": "Play refund case #12", "can_end": true, "plan": "monthly"}'::jsonb,
  'the history shows the grant, its reason, and that it can be ended');

-- A second grant adds on after the first, so no days are lost.
select public.admin_grant_premium('11111111-1111-1111-1111-111111111111', 10, 'Extra days for the outage');
select ok(
  (select abs(extract(epoch from (max((g ->> 'period_end')::timestamptz) - (now() + interval '40 days')))) < 5
   from pg_temp.grants('11111111-1111-1111-1111-111111111111') g),
  'a second grant starts where the first one ends');

-- End a grant ----------------------------------------------------------------------------------
select throws_ok($$ select public.admin_end_premium_grant('aaaaaaaa-0000-0000-0000-000000000001', 'Granted by mistake') $$,
  '22023', 'not_a_grant', 'a Play subscription cannot be ended by an admin');
select lives_ok($$ select public.admin_end_premium_grant((g ->> 'id')::uuid, 'Granted by mistake')
                   from pg_temp.grants('11111111-1111-1111-1111-111111111111') g $$,
  'an admin ends both grants');
select is(public.admin_student_payments('11111111-1111-1111-1111-111111111111') -> 'premium', 'false'::jsonb,
  'the student is back on the free plan');
select throws_ok($$ select public.admin_end_premium_grant((g ->> 'id')::uuid, 'Again by mistake')
                    from pg_temp.grants('11111111-1111-1111-1111-111111111111') g limit 1 $$,
  '22023', 'grant_already_ended', 'an ended grant cannot be ended again');
reset role;

-- Audit ----------------------------------------------------------------------------------------
select is(
  (select array_agg(a.action order by a.id) from public.audit_log a
   where a.entity = 'subscription' and a.actor_id = '33333333-3333-3333-3333-333333333333'),
  array['premium_granted', 'premium_granted', 'premium_grant_ended', 'premium_grant_ended'],
  'every grant and every end is in the audit log, with the admin who did it'
);

select * from finish();
rollback;

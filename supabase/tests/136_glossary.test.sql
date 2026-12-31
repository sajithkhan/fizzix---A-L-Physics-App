-- AD-10 · Manage languages and glossary (ADR-0053).
-- Admins keep a glossary: each concept with its Tamil and Sinhala exam term. Staff can read it,
-- students cannot; only admins (two-factor) change it, through audited functions; the
-- generation pipeline reads the terms of one medium through pipeline_glossary().
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94771234567'),  -- student
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),  -- reviewer
  ('33333333-3333-3333-3333-333333333333', '+94770000003');  -- admin
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

-- Who may use it --------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.admin_save_glossary_term(uuid, text, text, jsonb, text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_remove_glossary_term(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.pipeline_glossary(text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.pipeline_glossary(text, text)', 'execute')
  and has_function_privilege('service_role', 'public.pipeline_glossary(text, text)', 'execute'),
  'only the pipeline reads the glossary for a prompt; signed-out callers can change nothing'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.glossary_terms'::regclass),
  'the glossary has row level security'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","aal":"aal2"}', true);
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'force', '{"ta":"விசை","si":"බලය"}', null) $$,
  '42501', 'forbidden', 'a student cannot add a term');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'force', '{"ta":"விசை","si":"බලය"}', null) $$,
  '42501', 'forbidden', 'a reviewer cannot add a term');
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal1"}', true);
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'force', '{"ta":"விசை","si":"බලය"}', null) $$,
  '42501', 'mfa_required', 'an admin needs two-factor sign-in');

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);

-- Add ------------------------------------------------------------------------------------------
select set_config('t.emf', public.admin_save_glossary_term(null, 'physics', '  electromotive   force ',
  '{"ta":" மின்னியக்க விசை ","si":"විද්‍යුත් ගාමක බලය"}', 'Use for a cell, not "voltage"')::text, true);
select is(
  (select jsonb_build_object('concept', concept::text, 'terms', terms, 'note', note) from public.glossary_terms
   where id = current_setting('t.emf')::uuid),
  '{"concept":"electromotive force","terms":{"ta":"மின்னியக்க விசை","si":"විද්‍යුත් ගාමක බලය"},"note":"Use for a cell, not \"voltage\""}'::jsonb,
  'an admin adds a concept with its Tamil and Sinhala term (spaces trimmed)'
);
select public.admin_save_glossary_term(null, 'physics', 'Force', '{"ta":"விசை","si":"බලය"}', '');

select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'FORCE', '{"ta":"விசை","si":"බලය"}', null) $$,
  '23505', 'concept_taken', 'a concept is listed once per subject (any letter case)');
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'velocity', '{"ta":"வேகம்"}', null) $$,
  '22023', 'invalid_terms', 'every active medium needs its term');
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'velocity', '{"ta":"வேகம்","si":"  "}', null) $$,
  '22023', 'invalid_terms', 'a blank term is refused');
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'velocity', '{"ta":"வேகம்","si":"ප්‍රවේගය","en":"velocity"}', null) $$,
  '22023', 'invalid_terms', 'a language that is not an active medium is refused');
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'velocity', '{"ta":1,"si":"ප්‍රවේගය"}', null) $$,
  '22023', 'invalid_terms', 'a term must be text');
select throws_ok($$ select public.admin_save_glossary_term(null, 'physics', 'v', '{"ta":"வேகம்","si":"ප්‍රවේගය"}', null) $$,
  '22023', 'invalid_concept', 'a concept needs at least two letters');
select throws_ok($$ select public.admin_save_glossary_term(null, 'chemistry', 'velocity', '{"ta":"வேகம்","si":"ප්‍රවේගය"}', null) $$,
  '22023', 'unknown_subject', 'an unknown subject is refused');

-- Change ---------------------------------------------------------------------------------------
select lives_ok(format($$ select public.admin_save_glossary_term(%L, 'physics', 'electromotive force',
  '{"ta":"மின்னியக்கவிசை","si":"විද්‍යුත් ගාමක බලය"}', null) $$, current_setting('t.emf')),
  'an admin changes a term');
select is((select terms ->> 'ta' from public.glossary_terms where id = current_setting('t.emf')::uuid),
  'மின்னியக்கவிசை', 'the new term is saved');
select throws_ok(format($$ select public.admin_save_glossary_term(%L, 'physics', 'force', '{"ta":"விசை","si":"බලය"}', null) $$,
  current_setting('t.emf')), '23505', 'concept_taken', 'renaming onto another concept is refused');
select throws_ok($$ select public.admin_save_glossary_term('00000000-0000-0000-0000-000000000000', 'physics', 'mass', '{"ta":"திணிவு","si":"ස්කන්ධය"}', null) $$,
  '22023', 'unknown_term', 'changing a term that does not exist is refused');

-- Read -----------------------------------------------------------------------------------------
select is((select count(*)::int from public.glossary_terms), 2, 'an admin reads the glossary');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select is((select count(*)::int from public.glossary_terms), 2, 'a reviewer reads the glossary');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","aal":"aal2"}', true);
select is((select count(*)::int from public.glossary_terms), 0, 'a student reads nothing');
select throws_ok($$ update public.glossary_terms set note = 'x' $$, '42501', null, 'nobody writes the table directly');

-- Remove ---------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select public.admin_remove_glossary_term((select id from public.glossary_terms where concept = 'force'));
select throws_ok($$ select public.admin_remove_glossary_term('00000000-0000-0000-0000-000000000000') $$,
  '22023', 'unknown_term', 'removing a term that does not exist is refused');
reset role;

-- Pipeline -------------------------------------------------------------------------------------
select is(public.pipeline_glossary('physics', 'si'),
  '[{"concept":"electromotive force","term":"විද්‍යුත් ගාමක බලය"}]'::jsonb,
  'the pipeline gets each concept with the term of the medium it writes in');

-- Audit ----------------------------------------------------------------------------------------
select is(
  (select array_agg(a.action order by a.id) from public.audit_log a
   where a.entity = 'glossary_terms' and a.actor_id = '33333333-3333-3333-3333-333333333333'),
  array['glossary.added', 'glossary.added', 'glossary.changed', 'glossary.removed'],
  'every add, change and removal is in the audit log, with the admin who did it'
);

select * from finish();
rollback;

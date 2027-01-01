-- ST-62 · Questions set in Sri Lankan life (ADR-0056).
-- AC1 Generated questions may use Sri Lankan settings while testing the same concept.
-- AC2 Each question carries a context tag; reviewers check the setting on the review page.
-- AC3 Questions never name real people, brands or schools.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94771234567'),  -- student
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),  -- reviewer
  ('33333333-3333-3333-3333-333333333333', '+94770000003');  -- admin
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || n)::uuid, s.id, u.id, 'ta', 1, 'ai_variant'
from public.subjects s
join lateral (select id from public.units where subject_id = s.id order by position limit 1) u on true,
generate_series(1, 3) n
where s.slug = 'physics';

-- Who may use it --------------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.question_contexts'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.blocked_names'::regclass),
  'both new tables have row level security'
);
select ok(
  not has_function_privilege('anon', 'public.admin_save_blocked_name(text, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_remove_blocked_name(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.pipeline_question_settings()', 'execute')
  and has_function_privilege('service_role', 'public.pipeline_question_settings()', 'execute')
  and not has_function_privilege('authenticated', 'private.blocked_names_in(text)', 'execute'),
  'only the pipeline reads the prompt settings; signed-out callers change nothing'
);

-- AC2: every version carries a context tag -----------------------------------------------------
insert into public.question_versions (id, question_id, version, stem, options, context_tag)
values ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1,
        'ஒரு முச்சக்கர வண்டி 2 s இல் நிறுத்தப்படுகிறது.', '["1","2","3","4","5"]', 'transport');
select is((select context_tag from public.question_versions where id = 'c0000000-0000-0000-0000-000000000001'),
  'transport', 'a generated version names its setting');
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 2,
        'ஒரு முச்சக்கர வண்டி 3 s இல் நிறுத்தப்படுகிறது.', '["1","2","3","4","5"]');
select is((select context_tag from public.question_versions where id = 'c0000000-0000-0000-0000-000000000002'),
  'transport', 'a corrected version keeps the setting of the version before it');
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 1,
        'A body falls freely from rest.', '["1","2","3","4","5"]');
select is((select context_tag from public.question_versions where id = 'c0000000-0000-0000-0000-000000000003'),
  'textbook', 'a question with no setting is "textbook"');
select ok(
  not exists (select 1 from public.question_versions where context_tag is null),
  'every version (past papers too) has a tag'
);
select throws_ok($$ insert into public.question_versions (question_id, version, stem, options, context_tag)
  values ('b0000000-0000-0000-0000-000000000002', 2, 'A body falls freely.', '["1","2","3","4","5"]', 'space_opera') $$,
  '22023', 'unknown_context', 'only a known setting can be used');
select ok((select count(*) from public.question_contexts where is_active) >= 7,
  'the settings list comes with Sri Lankan settings to choose from');

-- AC3: admins keep the blocked names ----------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select throws_ok($$ select public.admin_save_blocked_name('Keells', 'brand', null) $$,
  '42501', 'forbidden', 'a reviewer cannot change the list');
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select set_config('t.keells', public.admin_save_blocked_name('  Keells ', 'brand', 'supermarket')::text, true);
select public.admin_save_blocked_name('Royal College', 'school', null);
select public.admin_save_blocked_name('கீல்ஸ்', 'brand', null);
select throws_ok($$ select public.admin_save_blocked_name('KEELLS', 'brand', null) $$,
  '23505', 'name_taken', 'a name is listed once, in any case');
select throws_ok($$ select public.admin_save_blocked_name('a(b)+', 'brand', null) $$,
  '22023', 'invalid_name', 'a name is plain text');
select throws_ok($$ select public.admin_save_blocked_name('Someone', 'actor', null) $$,
  '22023', 'invalid_kind', 'a person, a brand or a school');
reset role;
select is(
  (select array_agg(action order by created_at, action) from public.audit_log where entity = 'blocked_names'),
  array['blocked_name.added', 'blocked_name.added', 'blocked_name.added'],
  'each change is written to the audit log'
);

select is(private.blocked_names_in('Buy milk at KEELLS today'), array['Keells'], 'an English name matches in any case');
select is(private.blocked_names_in('Keellsville road'), '{}'::text[], 'but only as a whole word');
select is(private.blocked_names_in('கீல்ஸ் கடையில்'), array['கீல்ஸ்'], 'a Tamil name matches too');

-- AC3: a question that names one never goes live ------------------------------------------------
insert into public.question_versions (id, question_id, version, stem, options, context_tag)
values ('c0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000003', 1,
        'A boy from Royal College throws a ball upward.', '["1","2","3","4","5"]', 'sport');
insert into public.question_keys (version_id, correct_option, explanation) values
  ('c0000000-0000-0000-0000-000000000002', 1, '{}'),
  ('c0000000-0000-0000-0000-000000000003', 1, '{}'),
  ('c0000000-0000-0000-0000-000000000004', 1, '{}');
select private.open_review_item(id, 'new_import') from public.questions
where id::text like 'b0000000-0000-0000-0000-00000000000%';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select is(
  public.review_detail('b0000000-0000-0000-0000-000000000001') -> 'context',
  '{"slug":"transport","name":"Transport"}'::jsonb,
  'the review page shows the setting to check'
);
select is(
  public.review_detail('b0000000-0000-0000-0000-000000000003') -> 'blocked_names',
  '["Royal College"]'::jsonb,
  'and the blocked names it found'
);
select throws_ok($$ select public.review_approve('b0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000004') $$,
  '22023', 'names_blocked', 'a reviewer cannot approve it');
select lives_ok($$ select public.review_approve('b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002') $$,
  'a question in a setting with no blocked name is approved as usual');

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select is(
  public.review_approve_all(2, null, null, null),
  '{"approved":1,"skipped":1}'::jsonb,
  'Approve all leaves a question with a blocked name in the queue'
);
reset role;
select is((select status::text from public.questions where id = 'b0000000-0000-0000-0000-000000000003'),
  'draft', 'so it stays a draft');

select is(
  (public.pipeline_question_settings() -> 'blocked_names'),
  '["Keells", "Royal College", "கீல்ஸ்"]'::jsonb,
  'the generation prompt gets the names to avoid'
);

select * from finish();
rollback;

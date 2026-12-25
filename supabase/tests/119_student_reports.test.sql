-- AD-09 · Handle student error reports
-- AC1 Reports from ST-21 are listed by question, most reports first.
-- AC2 A question with 3 or more open reports is hidden from new sets until reviewed.
-- AC3 Fixing it closes all its reports.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),  -- students 1-4
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),
  ('44444444-4444-4444-4444-444444444444', '+94770000004'),
  ('55555555-5555-5555-5555-555555555555', '+94770000005'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003'),  -- reviewer
  ('66666666-6666-6666-6666-666666666666', '+94770000006');  -- admin
update public.profiles set role = 'reviewer' where id = '33333333-3333-3333-3333-333333333333';
update public.profiles set role = 'admin' where id = '66666666-6666-6666-6666-666666666666';

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"en":"Test unit"}'
from public.subjects s where s.slug = 'physics';
insert into public.topics (id, unit_id, position, names) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, '{"en":"Test topic"}');

-- Three live questions: A (b..1), B (b..2), C (b..3).
insert into public.questions (id, subject_id, unit_id, topic_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || n)::uuid, s.id, 'a0000000-0000-0000-0000-000000000001',
       'a1000000-0000-0000-0000-000000000001', 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 3) n where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-00000000000' || n)::uuid, ('b0000000-0000-0000-0000-00000000000' || n)::uuid, 1,
       'Question ' || n, '["1","2","3","4","5"]'
from generate_series(1, 3) n;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || n)::uuid, 2, '{}' from generate_series(1, 3) n;
update public.questions set status = 'live', live_version_id = ('c' || substr(id::text, 2))::uuid
where id::text like 'b0000000-0000-0000-0000-00000000000_';

-- Students 1-3 each have a set with A, B and C. Item ids: f<student>..0<question>.
insert into public.practice_sets (id, user_id, kind, unit_id)
select ('e0000000-0000-0000-0000-00000000000' || s)::uuid, u, 'practice', 'a0000000-0000-0000-0000-000000000001'
from (values (1, '11111111-1111-1111-1111-111111111111'::uuid), (2, '22222222-2222-2222-2222-222222222222'::uuid),
             (3, '44444444-4444-4444-4444-444444444444'::uuid)) v(s, u);
insert into public.practice_set_items (id, set_id, position, question_id, version_id)
select ('f' || s || '000000-0000-0000-0000-00000000000' || q)::uuid, ('e0000000-0000-0000-0000-00000000000' || s)::uuid,
       q, ('b0000000-0000-0000-0000-00000000000' || q)::uuid, ('c0000000-0000-0000-0000-00000000000' || q)::uuid
from generate_series(1, 3) s, generate_series(1, 3) q;

select ok(not has_function_privilege('authenticated', 'private.hold_reported_question(uuid)', 'execute'),
          'students cannot hide questions themselves');

set local role authenticated;

-- Reports reach the queue ----------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select public.report_error('f1000000-0000-0000-0000-000000000001', 'wrong_answer', 'Answer is (3)');
select public.report_error('f1000000-0000-0000-0000-000000000002', 'other', null);
select public.report_error('f1000000-0000-0000-0000-000000000003', 'unclear_explanation', null);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select public.report_error('f2000000-0000-0000-0000-000000000001', 'wrong_answer', null);
select public.report_error('f2000000-0000-0000-0000-000000000003', 'other', 'Typo in option 4');
reset role;

select is((select count(*)::int from public.review_items where reason = 'student_reports' and closed_at is null), 3,
          'each reported question opens one student_reports item');
select is((select count(*)::int from public.review_items
           where question_id = 'b0000000-0000-0000-0000-000000000001' and reason = 'student_reports'), 1,
          'two reports on A still open one item');
select is((select status::text from public.questions where id = 'b0000000-0000-0000-0000-000000000001'), 'live',
          'with 2 open reports A is still live');

-- AC2: the third report hides it ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
select public.report_error('f3000000-0000-0000-0000-000000000001', 'wrong_answer', null);
reset role;
select is((select status::text from public.questions where id = 'b0000000-0000-0000-0000-000000000001'), 'in_review',
          'the third open report takes A out of new sets');
select ok((select details ? 'hidden_at' from public.review_items
           where question_id = 'b0000000-0000-0000-0000-000000000001' and closed_at is null),
          'the queue item says when it was hidden');
select is((select status::text from public.questions where id = 'b0000000-0000-0000-0000-000000000003'), 'live',
          'C with 2 reports stays live');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
create temp table new_set on commit drop as
select public.get_practice_set('a0000000-0000-0000-0000-000000000001', 10) as r;
select is((select jsonb_array_length(r -> 'items') from new_set), 2, 'a new set has only the two other questions');
select is((select count(*)::int from new_set, jsonb_array_elements(r -> 'items') i
           where i ->> 'stem' = 'Question 1'), 0, 'and not A');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select lives_ok($$ select public.submit_answer('f1000000-0000-0000-0000-000000000001', 3::smallint) $$,
                'a student who already has A in a set can still answer it');

-- AC1: the queue, most reports first -----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select results_eq(
  $$ select question_id, reports from public.review_queue('student_reports') $$,
  $$ values ('b0000000-0000-0000-0000-000000000001'::uuid, 3),
            ('b0000000-0000-0000-0000-000000000003'::uuid, 2),
            ('b0000000-0000-0000-0000-000000000002'::uuid, 1) $$,
  'grouped by question, most reports first'
);
select is((select status::text from public.review_queue('student_reports')
           where question_id = 'b0000000-0000-0000-0000-000000000001'), 'in_review',
          'the queue shows A is hidden');
select is((select jsonb_array_length(public.review_detail('b0000000-0000-0000-0000-000000000001') -> 'reports')), 3,
          'the question shows its three reports');
select is((select count(*)::int from jsonb_array_elements(public.review_detail('b0000000-0000-0000-0000-000000000001') -> 'reports') r
           where r ->> 'note' = 'Answer is (3)' and r ->> 'reason' = 'wrong_answer' and (r ->> 'version')::int = 1), 1,
          'with each reason, note and the version the student saw');
select is((select count(*)::int from jsonb_array_elements(public.review_detail('b0000000-0000-0000-0000-000000000001') -> 'reports') r
           where r ? 'user_id'), 0, 'but never who sent it');

-- Approve all never skips a person reading the reports -------------------------------------------
select set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666","aal":"aal2"}', true);
select is(public.review_approve_all(3, 'student_reports'), '{"approved": 0, "skipped": 3}'::jsonb,
          'approve all skips questions with open student reports');
reset role;
select is((select count(*)::int from public.error_reports where status = 'open'), 6, 'their reports stay open');
select is((select status::text from public.questions where id = 'b0000000-0000-0000-0000-000000000001'), 'in_review',
          'and A stays hidden');

-- AC3: fixing closes all its reports ----------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select lives_ok($$ select public.review_save_and_approve('b0000000-0000-0000-0000-000000000001',
                    'c0000000-0000-0000-0000-000000000001', 'Question 1', '["1","2","3","4","5"]', 3, '99.1', 1) $$,
                'the reviewer corrects A''s answer');
reset role;
select is((select array_agg(distinct status::text) from public.error_reports
           where question_id = 'b0000000-0000-0000-0000-000000000001'), array['fixed'],
          'all three of A''s reports are closed as fixed');
select is((select count(*)::int from public.error_reports
           where question_id = 'b0000000-0000-0000-0000-000000000001'
             and closed_by = '33333333-3333-3333-3333-333333333333' and closed_at is not null), 3,
          'with who closed them and when');
select is((select status::text from public.questions where id = 'b0000000-0000-0000-0000-000000000001'), 'live',
          'A is back in new sets, as its corrected version');
select is((select count(*)::int from public.review_items
           where question_id = 'b0000000-0000-0000-0000-000000000001' and closed_at is null), 0,
          'and leaves the queue');
select is((select details from public.audit_log
           where action = 'reports.closed' and entity_id = 'b0000000-0000-0000-0000-000000000001'),
          '{"outcome": "approved", "fixed": 3, "dismissed": 0}'::jsonb, 'closing the reports is audited');

-- Approving unchanged dismisses them; rejecting fixes them.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select lives_ok($$ select public.review_approve('b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002') $$,
                'the reviewer finds nothing wrong with B');
select lives_ok($$ select public.review_reject('b0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'Option 4 is broken') $$,
                'and takes C off');
reset role;
select is((select status::text from public.error_reports where question_id = 'b0000000-0000-0000-0000-000000000002'),
          'dismissed', 'B approved unchanged: its report is dismissed');
select is((select array_agg(distinct status::text) from public.error_reports
           where question_id = 'b0000000-0000-0000-0000-000000000003'), array['fixed'],
          'C rejected: its reports are closed as fixed');
select is((select count(*)::int from public.error_reports where status = 'open'), 0, 'no report is left open');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select is((select count(*)::int from public.review_queue('student_reports')), 0, 'the student reports list is empty');

-- A new report after the fix starts counting again.
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555"}', true);
select is((public.report_error((select (i ->> 'item_id')::uuid from new_set, jsonb_array_elements(r -> 'items') i
                                where i ->> 'stem' = 'Question 2'), 'other', null) ->> 'already_reported'),
          'false', 'B can be reported again');
reset role;
select is((select status::text from public.questions where id = 'b0000000-0000-0000-0000-000000000002'), 'live',
          'one new report does not hide it');
select is((select count(*)::int from public.review_items
           where question_id = 'b0000000-0000-0000-0000-000000000002' and reason = 'student_reports' and closed_at is null), 1,
          'it is back in the queue');

update public.error_reports set status = 'dismissed'
where question_id = 'b0000000-0000-0000-0000-000000000002' and status = 'open';
select is((select count(*)::int from public.error_reports where status <> 'open' and closed_at is null), 0,
          'a report closed directly by staff also records when');

select * from finish();
rollback;

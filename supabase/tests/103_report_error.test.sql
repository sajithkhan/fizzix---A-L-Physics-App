-- ST-21 · Report an error
-- AC1 A short form: wrong answer / unclear explanation / other, plus an optional note.
-- AC2 The report goes to the admin queue (AD-09) with the question ID.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"en":"Test unit"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000001', s.id, 'a0000000-0000-0000-0000-000000000001', 'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options) values
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 'Question one', '["1","2","3","4","5"]');
insert into public.question_keys (version_id, correct_option, explanation)
values ('c0000000-0000-0000-0000-000000000001', 2, '{}');
update public.questions set status = 'live', live_version_id = 'c0000000-0000-0000-0000-000000000001'
where id = 'b0000000-0000-0000-0000-000000000001';

insert into public.practice_sets (id, user_id, kind, unit_id) values
  ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice', 'a0000000-0000-0000-0000-000000000001'),
  ('e0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'practice', 'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (id, set_id, position, question_id, version_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

create temp table first_report on commit drop as
select public.report_error('f0000000-0000-0000-0000-000000000001', 'wrong_answer', '  Answer should be (3)  ') as r;

select is((select r ->> 'already_reported' from first_report), 'false', 'a new report');
select results_eq(
  $$ select question_id, version_id, reason::text, note, status::text from public.error_reports $$,
  $$ values ('b0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000001'::uuid,
             'wrong_answer', 'Answer should be (3)', 'open') $$,
  'saved for the admin queue with the question, the version I saw, the reason and my note'
);
select is(
  (select (r ->> 'report_id')::uuid from first_report),
  (select id from public.error_reports limit 1),
  'the reply names the report'
);

-- Reporting again before it is handled is harmless.
select is(
  (public.report_error('f0000000-0000-0000-0000-000000000001', 'other', 'again') ->> 'already_reported'),
  'true', 'a second report says it is already reported'
);
select is((select count(*)::int from public.error_reports), 1, 'and adds nothing');

select throws_ok(
  $$ select public.report_error('f0000000-0000-0000-0000-000000000002', 'other', null) $$,
  '22023', 'unknown_item', 'only questions I was served'
);
select throws_ok(
  $$ select public.report_error('f0000000-0000-0000-0000-000000000001', null, null) $$,
  '22023', 'invalid_reason', 'a reason is required'
);
select throws_ok(
  $$ insert into public.error_reports (user_id, question_id, version_id, reason)
     values ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000001',
             'c0000000-0000-0000-0000-000000000001', 'other') $$,
  '42501', null, 'students cannot write reports directly'
);

-- Another student: optional note left empty; sees only their own report.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is(
  (public.report_error('f0000000-0000-0000-0000-000000000002', 'unclear_explanation', '   ') ->> 'already_reported'),
  'false', 'another student can report the same question'
);
select results_eq(
  $$ select reason::text, note from public.error_reports $$,
  $$ values ('unclear_explanation', null::text) $$,
  'an empty note is saved as no note, and students only see their own reports'
);

-- Once handled, the same student can report it again.
reset role;
update public.error_reports set status = 'fixed' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  (public.report_error('f0000000-0000-0000-0000-000000000001', 'other', null) ->> 'already_reported'),
  'false', 'after a report is handled, a new one can be made'
);

reset role;
select ok(
  not has_function_privilege('anon', 'public.report_error(uuid, public.error_reason, text)', 'execute'),
  'signed-out callers cannot report'
);
update public.error_reports set status = 'dismissed' where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select public.report_error('f0000000-0000-0000-0000-000000000001', 'other', repeat('x', 600));
select is(
  (select length(note) from public.error_reports where status = 'open'), 500,
  'a long note is cut to 500 characters'
);

select * from finish();
rollback;

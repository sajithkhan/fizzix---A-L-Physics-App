-- AD-08 · Review queue
-- AC1 Each item shows the question, the answer(s), the explanation and the reason it was flagged.
-- AC2 I can approve, edit and approve, or reject. Only approved items reach students.
-- AC3 A sample of auto-checked items (for example 5%) is also sent for spot checks.
-- Plus: past-paper drafts are corrected beside their scan (AD-03 AC1), only two-factor staff
-- sessions act, two reviewers cannot overwrite each other, every action is audited.
begin;
create extension if not exists pgtap with schema extensions;
select plan(55);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),  -- student
  ('22222222-2222-2222-2222-222222222222', '+94770000002');  -- reviewer
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';

insert into storage.objects (bucket_id, name) values
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000001.pdf'),
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000003.pdf'),
  ('question-images', 'c0000000-0000-0000-0000-000000000002/option-2.png');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000001', 2026, 'ta', 'paper',
  '2026/b0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), '2026_ta_paper1.pdf', 10, 'ci');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000003', 2026, null, 'answers',
  '2026/b0000000-0000-0000-0000-000000000003.pdf', repeat('c', 64), '2026_answers.pdf', 10, 'ci');

-- Three imported drafts.
select public.pipeline_import_past_question(('c0000000-0000-0000-0000-00000000000' || n)::uuid, 'b0000000-0000-0000-0000-000000000001', n,
  'கேள்வி ' || n || ': பின்வருவனவற்றில் எது சரியானது?',
  case when n = 2 then '["அ", {"image": "c0000000-0000-0000-0000-000000000002/option-2.png"}, "இ", "ஈ", "உ"]'::jsonb
       else '["அ", "ஆ", "இ", "ஈ", "உ"]'::jsonb end,
  null, 3, '1.3', 1, 'extract-questions.v1', 'claude-opus-5-5', 'ci')
from generate_series(1, 3) n;

-- Grants and RLS -----------------------------------------------------------------------------
select is((select relrowsecurity from pg_class where oid = 'public.review_items'::regclass), true,
          'review_items has RLS');
select table_privs_are('public', 'review_items', 'authenticated', array['SELECT'],
                       'review_items: staff read, written only through the review functions');
select table_privs_are('public', 'review_items', 'anon', array[]::text[], 'review_items: nothing for anon');
select ok(not has_function_privilege('anon', 'public.review_queue(public.review_reason, text, integer, integer, integer)', 'execute'),
          'anon cannot open the queue');
select ok(not has_function_privilege('anon', 'public.review_approve(uuid, uuid)', 'execute'), 'anon cannot approve');
select ok(not has_function_privilege('authenticated', 'private.open_review_item(uuid, public.review_reason, jsonb)', 'execute'),
          'nobody signed in can open an item by hand');

-- Every imported draft is queued as new_import -------------------------------------------------
select is((select count(*)::int from public.review_items where reason = 'new_import' and closed_at is null), 3,
          'each imported past-paper draft opens a new_import item');
select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1,
  'கேள்வி 1: மீண்டும்', '["அ", "ஆ", "இ", "ஈ", "உ"]', null, 3, '1.3', 1, 'v1', 'm', 'ci');
select is((select count(*)::int from public.review_items where question_id = 'c0000000-0000-0000-0000-000000000001'), 1,
          're-running the import does not queue the question twice');

-- Who may use it ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","aal":"aal2"}', true);
select throws_ok($$ select * from public.review_queue() $$, '42501', 'forbidden', 'a student cannot open the queue');
select is((select count(*)::int from public.review_items), 0, 'a student reads no review items');
select throws_ok($$ select public.review_detail('c0000000-0000-0000-0000-000000000001') $$, '42501', 'forbidden',
                 'a student cannot open a question');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal1"}', true);
select throws_ok($$ select * from public.review_queue() $$, '42501', 'mfa_required',
                 'a reviewer without two-factor sign-in cannot open the queue');
select throws_ok($$ select public.review_approve('c0000000-0000-0000-0000-000000000001',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000001')) $$,
                 '42501', 'mfa_required', 'nor approve');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);

-- AC1: the queue and one item ----------------------------------------------------------------------
select is((select count(*)::int from public.review_queue()), 3, 'the reviewer sees the three drafts');
select is((select array_agg(paper_number order by paper_number) from public.review_queue()), array[1, 2, 3]::smallint[],
          'in paper order');
select is((select row(reasons, medium, year, topic_code, difficulty, status, total)::text
           from public.review_queue() where paper_number = 1),
          row(array['new_import']::public.review_reason[], 'ta', 2026::smallint, '1.3', 1::smallint,
              'draft'::public.question_status, 3::bigint)::text,
          'each row shows why, medium, year, topic, level, status and the total');
select is((select count(*)::int from public.review_queue(p_reason => 'spot_check')), 0, 'filter by reason');
select is((select count(*)::int from public.review_queue(p_medium => 'si')), 0, 'filter by medium');
select is((select count(*)::int from public.review_queue(p_year => 2026)), 3, 'filter by year');
select is((select count(*)::int from public.review_queue(p_limit => 2, p_offset => 2)), 1, 'pages');
select throws_ok($$ select * from public.review_queue(p_limit => 500) $$, '22023', 'invalid_page', 'page size is capped');

select is(public.review_detail('c0000000-0000-0000-0000-000000000002') #>> '{version,options,1,image}',
          'c0000000-0000-0000-0000-000000000002/option-2.png', 'detail: the options, pictures included');
select is((public.review_detail('c0000000-0000-0000-0000-000000000002') ->> 'correct_option')::int, 3,
          'detail: the answer');
select is(public.review_detail('c0000000-0000-0000-0000-000000000002') -> 'explanation', '{}'::jsonb,
          'detail: the explanation (none yet for past papers)');
select is(public.review_detail('c0000000-0000-0000-0000-000000000002') #>> '{items,0,reason}', 'new_import',
          'detail: the reason it is in the queue');
select is(public.review_detail('c0000000-0000-0000-0000-000000000002') ->> 'scan_path',
          '2026/b0000000-0000-0000-0000-000000000001.pdf', 'detail: the scan it came from');
select is(public.review_detail('c0000000-0000-0000-0000-000000000002') ->> 'scheme_path',
          '2026/b0000000-0000-0000-0000-000000000003.pdf', 'detail: and that year''s marking scheme');
select throws_ok($$ select public.review_detail('99999999-9999-9999-9999-999999999999') $$, 'P0002',
                 'question_not_found', 'an unknown question');

-- AC2: approve ------------------------------------------------------------------------------------
select is(public.review_approve('c0000000-0000-0000-0000-000000000001',
            (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000001')) ->> 'status',
          'live', 'approve: the question goes live');
reset role;
select is((select row(q.status, q.live_version_id = v.id)::text from public.questions q
           join public.question_versions v on v.question_id = q.id
           where q.id = 'c0000000-0000-0000-0000-000000000001'),
          row('live'::public.question_status, true)::text, 'with the version the reviewer looked at');
select is((select row(outcome, closed_by)::text from public.review_items
           where question_id = 'c0000000-0000-0000-0000-000000000001'),
          row('approved', '22222222-2222-2222-2222-222222222222'::uuid)::text, 'its item is closed as approved, by whom');
select is((select count(*)::int from public.audit_log
           where action = 'question.approved' and entity_id = 'c0000000-0000-0000-0000-000000000001'
             and actor_id = '22222222-2222-2222-2222-222222222222'), 1, 'and audited');
set local role authenticated;
select is((select count(*)::int from public.review_queue()), 2, 'it leaves the queue');

-- AC2: edit and approve ---------------------------------------------------------------------------
select throws_ok($$ select public.review_save_and_approve('c0000000-0000-0000-0000-000000000002',
                    '99999999-9999-9999-9999-999999999999', 'கேள்வி 2 திருத்தம்',
                    '["அ", "ஆ", "இ", "ஈ", "உ"]', 3, '1.3', 1) $$, '40001', 'version_changed',
                 'saving over a version the reviewer did not see is refused');
select throws_ok($$ select public.review_save_and_approve('c0000000-0000-0000-0000-000000000002',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002'),
                    'கேள்வி 2: பின்வருவனவற்றில் எது சரியானது?',
                    '["அ", {"image": "c0000000-0000-0000-0000-000000000002/option-2.png"}, "இ", "ஈ", "உ"]', 3, '1.3', 1) $$,
                 '22023', 'nothing_changed', 'saving without a change is refused');
select throws_ok($$ select public.review_save_and_approve('c0000000-0000-0000-0000-000000000002',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002'),
                    'கேள்வி 2', '["அ", "ஆ", "இ", "ஈ"]', 3, '1.3', 1) $$,
                 '22023', 'invalid_options', 'five options are required');
select throws_ok($$ select public.review_save_and_approve('c0000000-0000-0000-0000-000000000002',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002'),
                    'கேள்வி 2', '["அ", {"image": "c0000000-0000-0000-0000-000000000001/option-2.png"}, "இ", "ஈ", "உ"]', 3, '1.3', 1) $$,
                 '22023', 'invalid_options', 'a picture option must be this question''s own picture');
select throws_ok($$ select public.review_save_and_approve('c0000000-0000-0000-0000-000000000002',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002'),
                    'கேள்வி 2 திருத்தம்', '["அ", "ஆ", "இ", "ஈ", "உ"]', 3, '99.1', 1) $$,
                 '22023', 'invalid_topic', 'the topic must be in the syllabus');
select throws_ok($$ select public.review_save_and_approve('c0000000-0000-0000-0000-000000000002',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002'),
                    'கேள்வி 2 திருத்தம்', '["அ", "ஆ", "இ", "ஈ", "உ"]', 6, '1.3', 1) $$,
                 '22023', 'invalid_answer', 'the answer is 1 to 5');

select is(public.review_save_and_approve('c0000000-0000-0000-0000-000000000002',
            (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002'),
            'கேள்வி 2: பின்வருவனவற்றில் எது சரியானது? (திருத்தப்பட்டது)',
            '["அ", {"image": "c0000000-0000-0000-0000-000000000002/option-2.png"}, "இ", "ஈ", "ஊ"]', 4, '2.1', 2) -> 'changed',
          '["stem", "options", "answer", "topic", "difficulty"]'::jsonb, 'edit and approve: reports what changed');
reset role;
select is((select array_agg(v.version order by v.version) from public.question_versions v
           where v.question_id = 'c0000000-0000-0000-0000-000000000002'), array[1, 2],
          'the correction is a new version; version 1 is kept');
select is((select row(v.version, v.stem, v.options -> 4, k.correct_option, v.created_by)::text
           from public.questions q join public.question_versions v on v.id = q.live_version_id
           join public.question_keys k on k.version_id = v.id
           where q.id = 'c0000000-0000-0000-0000-000000000002'),
          row(2, 'கேள்வி 2: பின்வருவனவற்றில் எது சரியானது? (திருத்தப்பட்டது)', '"ஊ"'::jsonb, 4::smallint,
              '22222222-2222-2222-2222-222222222222'::uuid)::text,
          'the live version is the corrected one, with the new answer and who wrote it');
select is((select row(q.status, u.position || '.' || t.position, q.difficulty)::text from public.questions q
           join public.topics t on t.id = q.topic_id join public.units u on u.id = q.unit_id
           where q.id = 'c0000000-0000-0000-0000-000000000002'),
          row('live'::public.question_status, '2.1', 2::smallint)::text, 'topic and level are updated and it is live');
select is((select details -> 'changed' from public.audit_log
           where action = 'question.corrected' and entity_id = 'c0000000-0000-0000-0000-000000000002'),
          '["stem", "options", "answer", "topic", "difficulty"]'::jsonb, 'the correction is audited');
set local role authenticated;
select throws_ok($$ select public.review_approve('c0000000-0000-0000-0000-000000000002',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002' and version = 1)) $$,
                 '40001', 'version_changed', 'approving an old version is refused');

-- AC2: reject -------------------------------------------------------------------------------------
select throws_ok($$ select public.review_reject('c0000000-0000-0000-0000-000000000003',
                    (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000003'), '') $$,
                 '22023', 'invalid_note', 'a rejection needs a reason');
select is(public.review_reject('c0000000-0000-0000-0000-000000000003',
            (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000003'),
            'Diagram missing from the scan') ->> 'status', 'rejected', 'reject');
reset role;
select is((select row(q.status, q.live_version_id)::text from public.questions q
           where q.id = 'c0000000-0000-0000-0000-000000000003'),
          row('rejected'::public.question_status, null::uuid)::text, 'a rejected question never goes live');
select is((select details ->> 'note' from public.audit_log
           where action = 'question.rejected' and entity_id = 'c0000000-0000-0000-0000-000000000003'),
          'Diagram missing from the scan', 'the rejection and its reason are audited');
select is((select count(*)::int from public.review_items where closed_at is null), 0, 'the queue is empty');

-- Only approved items reach students ---------------------------------------------------------------
select is((select count(*)::int from public.questions
           where past_paper_id = 'b0000000-0000-0000-0000-000000000001' and status = 'live'), 2,
          'only the two approved questions are live');

-- AC3: spot checks of auto-checked questions -----------------------------------------------------
update public.app_config set value = '1' where key = 'review_spot_check_rate';
insert into public.questions (id, subject_id, unit_id, topic_id, locale_code, difficulty, source, status)
select 'd0000000-0000-0000-0000-000000000001', q.subject_id, q.unit_id, q.topic_id, 'ta', 1, 'ai_variant', 'draft'
from public.questions q where q.id = 'c0000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.review_items where question_id = 'd0000000-0000-0000-0000-000000000001'), 0,
          'an AI draft is not queued as a new import');
update public.questions set status = 'auto_checked' where id = 'd0000000-0000-0000-0000-000000000001';
select is((select reason from public.review_items where question_id = 'd0000000-0000-0000-0000-000000000001'),
          'spot_check'::public.review_reason, 'an auto-checked question is sampled for a spot check');
update public.app_config set value = '0' where key = 'review_spot_check_rate';
update public.questions set status = 'draft' where id = 'd0000000-0000-0000-0000-000000000001';
delete from public.review_items where question_id = 'd0000000-0000-0000-0000-000000000001';
update public.questions set status = 'auto_checked' where id = 'd0000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.review_items where question_id = 'd0000000-0000-0000-0000-000000000001'), 0,
          'with the rate at 0 nothing is sampled');
select is((select value from public.app_config where key = 'review_spot_check_rate') is not null, true,
          'the spot-check rate is a setting');

select * from finish();
rollback;

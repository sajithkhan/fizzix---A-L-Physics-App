-- AD-08 · Approve all (ADR-0040)
-- An admin approves every question the queue shows for the chosen filters in one action.
-- Only admins with two-factor sign-in; nothing happens if the queue changed since they looked;
-- questions without an answer are skipped; every approval is audited.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),  -- student
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),  -- reviewer
  ('33333333-3333-3333-3333-333333333333', '+94770000003');  -- admin
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

insert into storage.objects (bucket_id, name) values
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000001.pdf'),
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000002.pdf');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000001', 2026, 'ta', 'paper',
  '2026/b0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), '2026_ta_paper1.pdf', 10, 'ci');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000002', 2026, 'si', 'paper',
  '2026/b0000000-0000-0000-0000-000000000002.pdf', repeat('b', 64), '2026_si_paper1.pdf', 10, 'ci');

-- Tamil: Q1-Q3 with answers, Q4 without. Sinhala: Q1.
select public.pipeline_import_past_question(('c0000000-0000-0000-0000-00000000000' || n)::uuid,
  'b0000000-0000-0000-0000-000000000001', n, 'கேள்வி ' || n || ': பின்வருவனவற்றில் எது சரியானது?',
  '["அ", "ஆ", "இ", "ஈ", "உ"]', null, 3, '1.3', 1, 'v1', 'm', 'ci')
from generate_series(1, 4) n;
select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000009',
  'b0000000-0000-0000-0000-000000000002', 1, 'ප්‍රශ්නය 1: පහත සඳහන් කුමක් නිවැරදි ද?',
  '["අ", "ආ", "ඇ", "ඈ", "ඉ"]', null, 2, '1.3', 1, 'v1', 'm', 'ci');
-- Q4's answer is not known yet (as if the marking scheme left it out).
delete from public.question_keys
where version_id = (select id from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000004');

select ok(not has_function_privilege('anon', 'public.review_approve_all(integer, public.review_reason, text, integer)', 'execute'),
          'anon cannot approve all');

set local role authenticated;

-- Who may use it --------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","aal":"aal2"}', true);
select throws_ok($$ select public.review_approve_all(4, p_medium => 'ta') $$, '42501', 'forbidden',
                 'a student cannot approve all');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select throws_ok($$ select public.review_approve_all(4, p_medium => 'ta') $$, '42501', 'forbidden',
                 'a reviewer cannot approve all (one by one only)');
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal1"}', true);
select throws_ok($$ select public.review_approve_all(4, p_medium => 'ta') $$, '42501', 'mfa_required',
                 'an admin needs two-factor sign-in');

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);

-- The count the admin saw must still be right ----------------------------------------------------
select throws_ok($$ select public.review_approve_all(0) $$, '22023', 'invalid_count', 'a count of 0 is refused');
select throws_ok($$ select public.review_approve_all(null) $$, '22023', 'invalid_count', 'a missing count is refused');
select throws_ok($$ select public.review_approve_all(3, p_medium => 'ta') $$, '40001', 'queue_changed',
                 'a count that no longer matches the queue approves nothing');
select is((select count(*)::int from public.questions where status = 'live' and id::text like 'c0000000%'), 0,
          'so nothing went live');

-- Approve the Tamil paper -----------------------------------------------------------------------
select is(public.review_approve_all(4, p_medium => 'ta', p_year => 2026),
          '{"approved": 3, "skipped": 1}'::jsonb, 'three approved, the one without an answer skipped');
reset role;
select is((select array_agg(past_paper_number order by past_paper_number) from public.questions
           where status = 'live' and id::text like 'c0000000%' and locale_code = 'ta'), array[1, 2, 3]::smallint[],
          'Tamil Q1-Q3 are live');
select is((select count(*)::int from public.questions
           where status = 'live' and id::text like 'c0000000%' and live_version_id is distinct from (private.latest_version(id)).id), 0,
          'each live question shows its latest version');
select is((select status::text from public.questions where id = 'c0000000-0000-0000-0000-000000000004'), 'draft',
          'the question without an answer stays a draft');
select is((select count(*)::int from public.review_items
           where question_id = 'c0000000-0000-0000-0000-000000000004' and closed_at is null), 1,
          'and stays in the queue');
select is((select count(*)::int from public.review_items
           where question_id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002',
                                 'c0000000-0000-0000-0000-000000000003')
             and outcome = 'approved' and closed_by = '33333333-3333-3333-3333-333333333333'), 3,
          'the approved questions'' items are closed by the admin');
select is((select status::text from public.questions where id = 'c0000000-0000-0000-0000-000000000009'), 'draft',
          'the Sinhala paper is untouched by the Tamil filter');

-- Audit ------------------------------------------------------------------------------------------
select is((select count(*)::int from public.audit_log
           where action = 'question.approved' and (details ->> 'bulk')::boolean
             and actor_id = '33333333-3333-3333-3333-333333333333'), 3, 'each approval is audited');
select is((select details from public.audit_log where action = 'question.approved_all'),
          '{"reason": null, "medium": "ta", "year": 2026, "approved": 3, "skipped": 1}'::jsonb,
          'and the run itself, with its filters');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);

-- Rejected questions are never approved -------------------------------------------------------
reset role;
update public.questions set status = 'rejected' where id = 'c0000000-0000-0000-0000-000000000009';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select is(public.review_approve_all(1, p_medium => 'si'), '{"approved": 0, "skipped": 1}'::jsonb,
          'a rejected question is skipped');
select is((select status::text from public.questions where id = 'c0000000-0000-0000-0000-000000000009'), 'rejected',
          'and stays rejected');

-- No filter: everything still open --------------------------------------------------------------
select is((select count(*)::int from public.review_queue()), 2, 'two items are left in the queue');
select is(public.review_approve_all(2), '{"approved": 0, "skipped": 2}'::jsonb,
          'approving all again changes nothing that cannot go live');
select throws_ok($$ select public.review_approve_all(2, p_reason => 'spot_check') $$, '40001', 'queue_changed',
                 'the reason filter counts only that reason');

-- Rate limit ------------------------------------------------------------------------------------
select lives_ok($$ select public.review_approve_all(2) from generate_series(1, 27) $$,
                'up to 30 runs an hour');
select throws_ok($$ select public.review_approve_all(2) $$, 'P0429', 'rate_limited', 'then it is rate limited');

select * from finish();
rollback;

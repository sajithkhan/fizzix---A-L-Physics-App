-- AD-15 · Version and roll back content (ADR-0052).
-- AC1 Editing a live item creates a new version; students see the latest approved one
--     (versions are immutable: 40_integrity, review tests).
-- AC2 Each attempt records the version the student saw (attempts.version_id: 40_integrity).
-- AC3 A whole batch can be rolled back to its previous versions in one action, logged in the
--     audit log. Here: every change of the live version or an explanation is kept in a batch;
--     an admin rolls a batch back; items changed again since are left alone; the roll back can
--     itself be undone; history is never edited.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, phone, email) values
  ('22222222-2222-2222-2222-222222222222', '+94770000002', 'reviewer@example.test'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003', 'admin@example.test');
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

insert into storage.objects (bucket_id, name) values
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000001.pdf');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000001', 2026, 'ta', 'paper',
  '2026/b0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), '2026_ta_paper1.pdf', 10, 'ci');
select public.pipeline_import_past_question(('c0000000-0000-0000-0000-00000000000' || n)::uuid,
  'b0000000-0000-0000-0000-000000000001', n, 'கேள்வி ' || n || ': பின்வருவனவற்றில் எது சரியானது?',
  '["அ", "ஆ", "இ", "ஈ", "உ"]', null, 3, '1.3', 1, 'v1', 'm', 'ci')
from generate_series(1, 3) n;

create function pg_temp.status(p_id text) returns text language sql as $$
  select status::text from public.questions where id = p_id::uuid $$;
create function pg_temp.theory(p_id text) returns text language sql as $$
  select k.explanation ->> 'theory' from public.question_keys k
  join public.question_versions v on v.id = k.version_id where v.question_id = p_id::uuid $$;
-- Only this test's batches (seed data made some before).
create temp table t0 as select clock_timestamp() as ts;
grant select on t0 to authenticated;
create function pg_temp.batches() returns jsonb language sql as $$
  select coalesce(jsonb_agg(b order by o), '[]') from jsonb_array_elements(public.admin_content_batches()) with ordinality x(b, o)
  where (b ->> 'created_at')::timestamptz > (select ts from t0) $$;

select is((select count(*)::int from private.content_changes where question_id::text like 'c0000000%'), 0,
  'importing drafts changes nothing live');

-- Who may use it --------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.admin_content_batches(integer, integer)', 'execute')
  and not has_function_privilege('anon', 'public.admin_rollback_batch(uuid, integer, text)', 'execute')
  and not has_table_privilege('authenticated', 'private.content_changes', 'select')
  and not has_table_privilege('authenticated', 'private.content_batches', 'select'),
  'signed-out callers cannot use the roll back functions, and nobody reads the history tables directly'
);

-- Batch A: an admin approves the whole paper ----------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select public.review_approve_all(3, p_medium => 'ta', p_year => 2026);
select is(pg_temp.status('c0000000-0000-0000-0000-000000000001'), 'live', 'Q1 is live');
select is(jsonb_array_length(pg_temp.batches()), 1, 'one action is one batch');
select is(pg_temp.batches() -> 0 ->> 'kind', 'review', 'made by staff');
select is(pg_temp.batches() -> 0 -> 'changes', '3'::jsonb, 'with its 3 questions');
select is(pg_temp.batches() -> 0 ->> 'by', 'admin@example.test', 'and who did it');

-- Batch B: the release writes explanations for Q1 and Q2, in two calls of one run -------------
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('request.headers', '{"x-fizzix-batch":"explanations/9001"}', true);
select public.pipeline_set_explanation(2026, 'ta', 1, 3,
  '{"theory":"Version two theory text","steps":["one"],"wrong_options":{"1":"a","2":"b","4":"c","5":"d"}}',
  'hand', 'ci');
select public.pipeline_set_explanation(2026, 'ta', 2, 3,
  '{"theory":"Version two theory text","steps":["one"],"wrong_options":{"1":"a","2":"b","4":"c","5":"d"}}',
  'hand', 'ci');
select set_config('request.headers', '', true);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select is(jsonb_array_length(pg_temp.batches()), 2, 'the release run is one batch, not one per call');
select is(pg_temp.batches() -> 0 ->> 'kind', 'explanations', 'named by the release step');
select is(pg_temp.batches() -> 0 ->> 'run', '9001', 'with its run');
select is(pg_temp.batches() -> 0 -> 'explanations', '2'::jsonb, 'two explanations changed');
select is(pg_temp.theory('c0000000-0000-0000-0000-000000000001'), 'Version two theory text', 'Q1 has the new explanation');

-- Who may roll back -----------------------------------------------------------------------------
select set_config('t.batch', pg_temp.batches() -> 0 ->> 'id', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select throws_ok(format($$ select public.admin_rollback_batch(%L, 2, 'Wrong explanations') $$,
                        current_setting('t.batch')),
  '42501', 'forbidden', 'a reviewer cannot roll back');
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);

-- Roll back the explanations ---------------------------------------------------------------------
select throws_ok(format($$ select public.admin_rollback_batch(%L, 5, 'Wrong explanations') $$,
                        (pg_temp.batches() -> 0 ->> 'id')),
  '40001', 'batch_changed', 'the count the admin saw must match');
select throws_ok(format($$ select public.admin_rollback_batch(%L, 2, 'no') $$, (pg_temp.batches() -> 0 ->> 'id')),
  '22023', 'invalid_reason', 'a reason is needed');
select is(public.admin_rollback_batch((pg_temp.batches() -> 0 ->> 'id')::uuid, 2, 'Wrong explanations'),
  '{"restored": 2, "skipped": 0}'::jsonb, 'both explanations are put back in one action');
select is(pg_temp.theory('c0000000-0000-0000-0000-000000000001'), null, 'Q1 has its earlier (empty) explanation again');
select ok((pg_temp.batches() -> 1 ->> 'rolled_back_at') is not null, 'the batch shows it was rolled back');
select is(pg_temp.batches() -> 0 ->> 'kind', 'rollback', 'the roll back is a batch of its own');
select throws_ok(format($$ select public.admin_rollback_batch(%L, 2, 'Again please') $$, (pg_temp.batches() -> 1 ->> 'id')),
  '22023', 'already_rolled_back', 'a batch is rolled back once');

-- Undo the roll back: the explanations come back --------------------------------------------------
select is(public.admin_rollback_batch((pg_temp.batches() -> 0 ->> 'id')::uuid, 2, 'Rolled back by mistake'),
  '{"restored": 2, "skipped": 0}'::jsonb, 'a roll back can itself be undone');
select is(pg_temp.theory('c0000000-0000-0000-0000-000000000002'), 'Version two theory text', 'Q2 has the new explanation again');

-- Roll back the approvals after Q3 was changed again ------------------------------------------------
reset role;
update public.questions set status = 'retired' where id = 'c0000000-0000-0000-0000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","aal":"aal2"}', true);
select is(public.admin_rollback_batch(
            (select (b ->> 'id')::uuid from jsonb_array_elements(pg_temp.batches()) b
             where b ->> 'kind' = 'review' and b ->> 'rollback_of' is null and b -> 'changes' = '3'), 3,
            'Approved too early'),
  '{"restored": 2, "skipped": 1}'::jsonb, 'Q1 and Q2 go back to drafts; Q3, changed since, is left alone');
reset role;
select is(array[pg_temp.status('c0000000-0000-0000-0000-000000000001'), pg_temp.status('c0000000-0000-0000-0000-000000000003')],
  array['draft', 'retired'], 'students no longer get Q1, and Q3 keeps its later change');
select is((select array_agg(question_id::text order by question_id) from public.review_items
           where reason = 'rolled_back' and closed_at is null),
  array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002'],
  'Q1 and Q2 wait in the review queue again');

-- Audit and history ----------------------------------------------------------------------------
select is((select count(*)::int from public.audit_log where action = 'content.rolled_back'
           and actor_id = '33333333-3333-3333-3333-333333333333'), 3, 'every roll back is in the audit log');
select throws_ok($$ delete from private.content_changes $$, 'P0001', 'content history is append-only',
  'the history cannot be deleted');

select * from finish();
rollback;

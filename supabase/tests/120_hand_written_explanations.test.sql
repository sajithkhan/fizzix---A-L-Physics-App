-- AD-05 · Hand-written explanations (ADR-0042)
-- Each explanation has: theory and key formula, numbered steps, one reason per wrong option,
-- and a "what if" for each wrong option. Stored by the release step only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into storage.objects (bucket_id, name) values
  ('past-papers', '2021/b0000000-0000-0000-0000-000000000001.pdf');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000001', 2021, 'ta', 'paper',
  '2021/b0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), '2021_ta_paper1.pdf', 10, 'ci');
select public.pipeline_import_past_question(('c0000000-0000-0000-0000-00000000000' || n)::uuid,
  'b0000000-0000-0000-0000-000000000001', n, 'கேள்வி ' || n || ': பின்வருவனவற்றில் எது சரியானது?',
  '["அ", "ஆ", "இ", "ஈ", "உ"]', null, 2, '1.3', 1, 'v1', 'm', 'ci')
from generate_series(1, 2) n;

create temp table good on commit drop as select
  '{"theory": "பரிமாணங்கள் ஒன்றே.", "formula": "W = F s", "steps": ["ஒன்று", "இரண்டு"],
    "wrong_options": {"1": "a", "3": "c", "4": "d", "5": "e"},
    "what_if": {"1": "a?", "3": "c?", "4": "d?", "5": "e?"}}'::jsonb as e;

select ok(not has_function_privilege('anon', 'public.pipeline_set_explanation(integer, text, integer, integer, jsonb, text, text)', 'execute'),
          'signed-out callers cannot write explanations');
select ok(not has_function_privilege('authenticated', 'public.pipeline_set_explanation(integer, text, integer, integer, jsonb, text, text)', 'execute'),
          'students and staff cannot write them from the app');
select ok(has_function_privilege('service_role', 'public.pipeline_set_explanation(integer, text, integer, integer, jsonb, text, text)', 'execute'),
          'the release step can');

-- Every part is checked -------------------------------------------------------------------------
select throws_ok($$ select public.pipeline_set_explanation(2021, 'ta', 1, 6, (select e from good), 'hand', 'ci') $$,
                 '22023', 'invalid_answer', 'the answer is 1 to 5');
select throws_ok($$ select public.pipeline_set_explanation(2021, 'ta', 1, 2, (select e - 'steps' from good), 'hand', 'ci') $$,
                 '22023', 'invalid_explanation', 'numbered steps are required');
select throws_ok($$ select public.pipeline_set_explanation(2021, 'ta', 1, 2, (select e - 'theory' from good), 'hand', 'ci') $$,
                 '22023', 'invalid_explanation', 'the theory is required');
select throws_ok($$ select public.pipeline_set_explanation(2021, 'ta', 1, 2,
                    (select jsonb_set(e, '{wrong_options}', '{"1": "a", "3": "c", "4": "d"}') from good), 'hand', 'ci') $$,
                 '22023', 'invalid_explanation', 'every wrong option needs its reason');
select throws_ok($$ select public.pipeline_set_explanation(2021, 'ta', 1, 3, (select e from good), 'hand', 'ci') $$,
                 '22023', 'invalid_explanation', 'and the right answer gets none');
select throws_ok($$ select public.pipeline_set_explanation(2021, 'ta', 1, 2,
                    (select jsonb_set(e, '{what_if}', '{"2": "x"}') from good), 'hand', 'ci') $$,
                 '22023', 'invalid_explanation', 'a what-if is only for a wrong option');
select throws_ok($$ select public.pipeline_set_explanation(2021, 'ta', 1, 2, (select e from good), '', 'ci') $$,
                 '22023', 'invalid_source', 'who wrote it is recorded');

-- Writing ---------------------------------------------------------------------------------------
select is(public.pipeline_set_explanation(2021, 'ta', 9, 2, (select e from good), 'hand', 'ci') ->> 'status',
          'not_found', 'a question that is not imported is reported, not an error');
select is(public.pipeline_set_explanation(2021, 'ta', 1, 2, (select e from good), 'claude-opus-5-5', 'ci') ->> 'status',
          'written', 'the explanation is written');
select is((select explanation from public.question_keys where version_id = (private.latest_version('c0000000-0000-0000-0000-000000000001')).id),
          (select e || '{"written_by": "claude-opus-5-5"}' from good), 'with every part and who wrote it');
select is(public.pipeline_set_explanation(2021, 'ta', 1, 2, (select e from good), 'claude-opus-5-5', 'ci') ->> 'status',
          'unchanged', 'the same text again changes nothing');
select is((select count(*)::int from public.audit_log where action = 'explanation.written'
             and entity_id = 'c0000000-0000-0000-0000-000000000001'), 1, 'writing it is audited once');

-- A reviewer corrected Q1's text (version 2, same answer): both versions get the new text.
insert into public.question_versions (question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000001', 2, 'கேள்வி 1 (திருத்தம்)', '["அ", "ஆ", "இ", "ஈ", "உ"]');
insert into public.question_keys (version_id, correct_option, explanation)
select id, 2, '{}' from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000001' and version = 2;
select is(public.pipeline_set_explanation(2021, 'ta', 1, 2, (select jsonb_set(e, '{theory}', '"புதியது: பரிமாணங்கள்."') from good),
                                          'claude-opus-5-5', 'ci') ->> 'versions',
          '2', 'every version with that answer gets it, so older sets see it too');

-- A reviewer changed Q2's answer: the explanation for the old answer is not written.
insert into public.question_versions (question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000002', 2, 'கேள்வி 2', '["அ", "ஆ", "இ", "ஈ", "உ"]');
insert into public.question_keys (version_id, correct_option, explanation)
select id, 4, '{}' from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000002' and version = 2;
select is(public.pipeline_set_explanation(2021, 'ta', 2, 2, (select e from good), 'hand', 'ci') ->> 'status',
          'answer_differs', 'an explanation for another answer is refused');
select is((select count(*)::int from public.question_keys k join public.question_versions v on v.id = k.version_id
           where v.question_id = 'c0000000-0000-0000-0000-000000000002' and k.explanation <> '{}'), 0,
          'and nothing is written for that question');

-- Students still get it only after answering (submit_answer); the key table stays closed.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((select count(*)::int from public.question_keys), 0, 'students cannot read explanations directly');

select * from finish();
rollback;

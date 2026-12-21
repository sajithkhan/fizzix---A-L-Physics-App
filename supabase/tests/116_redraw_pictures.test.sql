-- ADR-0038 · Past-paper diagrams redrawn as clean pictures (pipeline_redraw_pictures)
-- A redrawing is a new version: same stem, answer and explanation, new pictures. It waits in
-- the review queue (new_diagram); a live question stays on its approved version until then.
-- Re-running with the same drawings changes nothing. Only the service role may call it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, phone) values
  ('22222222-2222-2222-2222-222222222222', '+94770000002');  -- reviewer
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';

insert into storage.objects (bucket_id, name) values
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000001.pdf'),
  ('question-images', 'd0000000-0000-0000-0000-000000000001/diagram.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-1.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-2.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-3.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-4.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-5.png'),
  -- the redrawn pictures, as the release uploads them
  ('question-images', 'd0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000001/diagram-r4567ef01.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-1-raaaaaaaa.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-2-rbbbbbbbb.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-3-rcccccccc.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-4-rdddddddd.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000002/option-5-reeeeeeee.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000003/diagram-r0123abcd.png'),
  ('question-images', 'd0000000-0000-0000-0000-000000000003/option-1-r0123abcd.png');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000001', 2026, 'ta', 'paper',
  '2026/b0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), '2026_ta_paper1.pdf', 10, 'ci');

-- Q1 has a scanned diagram, Q2 five scanned picture options, Q3 words only.
select public.pipeline_import_past_question('d0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1,
  'கேள்வி 1: உருவில் காட்டப்பட்டுள்ளது', '["அ", "ஆ", "இ", "ஈ", "உ"]',
  'd0000000-0000-0000-0000-000000000001/diagram.png', 3, '1.3', 1, 'extract-questions.v1', 'claude-opus-5-5', 'ci');
select public.pipeline_import_past_question('d0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 2,
  'கேள்வி 2: எந்த வரைபு சரியானது?',
  (select jsonb_agg(jsonb_build_object('image', 'd0000000-0000-0000-0000-000000000002/option-' || n || '.png') order by n)
   from generate_series(1, 5) n),
  null, 2, '1.3', 2, 'extract-questions.v1', 'claude-opus-5-5', 'ci');
select public.pipeline_import_past_question('d0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', 3,
  'கேள்வி 3: பின்வருவனவற்றில் எது சரியானது?', '["அ", "ஆ", "இ", "ஈ", "உ"]',
  null, 1, '1.3', 1, 'extract-questions.v1', 'claude-opus-5-5', 'ci');
update public.question_keys k set explanation = '{"theory": "விளக்கம்"}', spoken_script = 'script'
from public.question_versions v
where v.id = k.version_id and v.question_id = 'd0000000-0000-0000-0000-000000000001';

-- Who may call it ------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.pipeline_redraw_pictures(uuid, text, jsonb, text)', 'execute'),
          'anon cannot redraw');
select ok(not has_function_privilege('authenticated', 'public.pipeline_redraw_pictures(uuid, text, jsonb, text)', 'execute'),
          'a signed-in user (even staff) cannot redraw: only the release does');
select ok(has_function_privilege('service_role', 'public.pipeline_redraw_pictures(uuid, text, jsonb, text)', 'execute'),
          'the service role can');
select ok('new_diagram' = any(enum_range(null::public.review_reason)::text[]), 'new_diagram is a review reason');

-- A redrawn diagram ----------------------------------------------------------------------------
select is(public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000001',
            'd0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png', null, 'ci') -> 'created',
          'true'::jsonb, 'a redrawn diagram makes a new version');
select is((select row(v.version, v.stem, v.options, v.diagram_path, v.prompt_version)::text
           from public.question_versions v
           where v.question_id = 'd0000000-0000-0000-0000-000000000001' order by v.version desc limit 1),
          row(2, 'கேள்வி 1: உருவில் காட்டப்பட்டுள்ளது', '["அ", "ஆ", "இ", "ஈ", "உ"]'::jsonb,
              'd0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png', 'redraw.v1')::text,
          'same stem and options, the new diagram');
select is((select row(k.correct_option, k.explanation, k.spoken_script)::text
           from public.question_keys k join public.question_versions v on v.id = k.version_id
           where v.question_id = 'd0000000-0000-0000-0000-000000000001' and v.version = 2),
          row(3::smallint, '{"theory": "விளக்கம்"}'::jsonb, 'script')::text,
          'the answer and explanation are copied');
select is((select array_agg(reason::text order by reason) from public.review_items
           where question_id = 'd0000000-0000-0000-0000-000000000001' and closed_at is null),
          array['new_import', 'new_diagram'], 'it waits in the review queue as a new diagram');
select is((select details ->> 'version_id' from public.review_items
           where question_id = 'd0000000-0000-0000-0000-000000000001' and reason = 'new_diagram'),
          (select id::text from public.question_versions
           where question_id = 'd0000000-0000-0000-0000-000000000001' and version = 2),
          'the item names the redrawn version');
select is((select row(status, live_version_id)::text from public.questions where id = 'd0000000-0000-0000-0000-000000000001'),
          row('draft'::public.question_status, null::uuid)::text, 'a draft stays a draft');
select is((select count(*)::int from public.audit_log
           where action = 'question.redrawn' and entity_id = 'd0000000-0000-0000-0000-000000000001'
             and details ->> 'diagram' = 'true' and details ->> 'options' = 'false'), 1, 'the redrawing is audited');

-- Re-running the release changes nothing ---------------------------------------------------------
select is(public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000001',
            'd0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png', null, 'ci') -> 'created',
          'false'::jsonb, 'the same drawing again is not a new version');
select is((select count(*)::int from public.question_versions where question_id = 'd0000000-0000-0000-0000-000000000001'),
          2, 'still two versions');
select is((select count(*)::int from public.audit_log
           where action = 'question.redrawn' and entity_id = 'd0000000-0000-0000-0000-000000000001'), 1,
          'and nothing more is audited');

-- Redrawn picture options ------------------------------------------------------------------------
select is(public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000002', null,
            '["d0000000-0000-0000-0000-000000000002/option-1-raaaaaaaa.png", "d0000000-0000-0000-0000-000000000002/option-2-rbbbbbbbb.png", null,
              "d0000000-0000-0000-0000-000000000002/option-4-rdddddddd.png", "d0000000-0000-0000-0000-000000000002/option-5-reeeeeeee.png"]',
            'ci') -> 'created', 'true'::jsonb, 'redrawn picture options make a new version');
select is((select options from public.question_versions
           where question_id = 'd0000000-0000-0000-0000-000000000002' and version = 2),
          '[{"image": "d0000000-0000-0000-0000-000000000002/option-1-raaaaaaaa.png"},
            {"image": "d0000000-0000-0000-0000-000000000002/option-2-rbbbbbbbb.png"},
            {"image": "d0000000-0000-0000-0000-000000000002/option-3.png"},
            {"image": "d0000000-0000-0000-0000-000000000002/option-4-rdddddddd.png"},
            {"image": "d0000000-0000-0000-0000-000000000002/option-5-reeeeeeee.png"}]'::jsonb,
          'each given option is replaced; a null keeps the old picture');

-- A live question keeps its approved version until a reviewer approves the redrawing ------------
update public.questions set status = 'live',
  live_version_id = (select id from public.question_versions where question_id = 'd0000000-0000-0000-0000-000000000001' and version = 2)
where id = 'd0000000-0000-0000-0000-000000000001';
update public.review_items set closed_at = now(), outcome = 'approved'
where question_id = 'd0000000-0000-0000-0000-000000000001';
select is(public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000001',
            'd0000000-0000-0000-0000-000000000001/diagram-r4567ef01.png', null, 'ci') -> 'created',
          'true'::jsonb, 'a changed drawing of a live question makes version 3');
select is((select row(q.status, v.version)::text from public.questions q
           join public.question_versions v on v.id = q.live_version_id
           where q.id = 'd0000000-0000-0000-0000-000000000001'),
          row('live'::public.question_status, 2)::text, 'students still get the approved version 2');
select is((select count(*)::int from public.review_items
           where question_id = 'd0000000-0000-0000-0000-000000000001' and reason = 'new_diagram' and closed_at is null),
          1, 'and it is back in the queue');

-- The reviewer approves it, and can also save options with redrawn picture names ------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","aal":"aal2"}', true);
select is(public.review_approve('d0000000-0000-0000-0000-000000000001',
            (select id from public.question_versions where question_id = 'd0000000-0000-0000-0000-000000000001' and version = 3)) ->> 'status',
          'live', 'the reviewer approves the redrawing');
select is(public.review_save_and_approve('d0000000-0000-0000-0000-000000000002',
            (select id from public.question_versions where question_id = 'd0000000-0000-0000-0000-000000000002' and version = 2),
            'கேள்வி 2: எந்த வரைபு சரியானது? (திருத்தம்)',
            '[{"image": "d0000000-0000-0000-0000-000000000002/option-1-raaaaaaaa.png"},
              {"image": "d0000000-0000-0000-0000-000000000002/option-2-rbbbbbbbb.png"},
              {"image": "d0000000-0000-0000-0000-000000000002/option-3.png"},
              {"image": "d0000000-0000-0000-0000-000000000002/option-4-rdddddddd.png"},
              {"image": "d0000000-0000-0000-0000-000000000002/option-5-reeeeeeee.png"}]', 2, '1.3', 2) -> 'changed',
          '["stem"]'::jsonb, 'edit and approve accepts the redrawn option pictures');
reset role;
select is((select v.diagram_path from public.questions q join public.question_versions v on v.id = q.live_version_id
           where q.id = 'd0000000-0000-0000-0000-000000000001'),
          'd0000000-0000-0000-0000-000000000001/diagram-r4567ef01.png', 'students now get the redrawn diagram');

-- Refused ------------------------------------------------------------------------------------------
select throws_ok($$ select public.pipeline_redraw_pictures('99999999-9999-9999-9999-999999999999',
                    '99999999-9999-9999-9999-999999999999/diagram-r0123abcd.png', null, 'ci') $$,
                 'P0002', 'question_not_found', 'an unknown question');
select throws_ok($$ select public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000003', null, null, 'ci') $$,
                 '22023', 'nothing_to_redraw', 'nothing to redraw');
select throws_ok($$ select public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000003',
                    'd0000000-0000-0000-0000-000000000003/diagram.png', null, 'ci') $$,
                 '22023', 'invalid_path', 'a redrawn diagram name carries its hash');
select throws_ok($$ select public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000003',
                    'd0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png', null, 'ci') $$,
                 '22023', 'invalid_path', 'a picture of another question is refused');
select throws_ok($$ select public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000003',
                    'd0000000-0000-0000-0000-000000000003/diagram-r99999999.png', null, 'ci') $$,
                 'P0002', 'file_not_found', 'the picture must be stored first');
select throws_ok($$ select public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000003', null,
                    '["d0000000-0000-0000-0000-000000000003/option-1-r0123abcd.png", null, null, null, null]', 'ci') $$,
                 '22023', 'option_is_text', 'words are never turned into a picture');
select throws_ok($$ select public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000002', null,
                    '["d0000000-0000-0000-0000-000000000002/option-2-rbbbbbbbb.png", null, null, null, null]', 'ci') $$,
                 '22023', 'invalid_options', 'option 1 cannot take option 2''s picture');
select throws_ok($$ select public.pipeline_redraw_pictures('d0000000-0000-0000-0000-000000000002', null,
                    '["d0000000-0000-0000-0000-000000000002/option-1-raaaaaaaa.png"]', 'ci') $$,
                 '22023', 'invalid_options', 'five entries are required');
select is((select count(*)::int from public.question_versions where question_id = 'd0000000-0000-0000-0000-000000000003'),
          1, 'refused calls make no version');

select * from finish();
rollback;

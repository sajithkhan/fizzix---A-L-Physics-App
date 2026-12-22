-- ADR-0039 · Hand-read past papers are imported with their redrawn pictures.
-- pipeline_import_past_question takes the hashed names the redraw step stores
-- (<id>/diagram-r1a2b3c4d.png, <id>/option-N-r1a2b3c4d.png) as well as the scan crops'
-- names, and nothing else. The redraw step then finds the same pictures and makes no version.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into storage.objects (bucket_id, name) values
  ('past-papers', '2021/b0000000-0000-0000-0000-000000000021.pdf'),
  ('question-images', 'e0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000002/option-1-r11111111.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000002/option-2-r22222222.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000002/option-3-r33333333.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000002/option-4-r44444444.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000002/option-5-r55555555.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000003/diagram-rABCDEF12.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000003/diagram-r0123abcd.jpg.png'),
  ('question-images', 'e0000000-0000-0000-0000-000000000003/option-6-r0123abcd.png');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000021', 2021, 'ta', 'paper',
  '2021/b0000000-0000-0000-0000-000000000021.pdf', repeat('d', 64), '2021_ta_paper1.pdf', 10, 'ci');

-- A redrawn diagram -----------------------------------------------------------------------------
select is(public.pipeline_import_past_question('e0000000-0000-0000-0000-000000000001',
            'b0000000-0000-0000-0000-000000000021', 1, 'கேள்வி 1: உருவில் காட்டப்பட்டுள்ளது',
            '["அ", "ஆ", "இ", "ஈ", "உ"]', 'e0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png',
            2, '1.3', 1, 'hand.v1', 'claude-opus-5-5', 'ci') -> 'created',
          'true'::jsonb, 'a question imports with a redrawn diagram');
select is((select diagram_path from public.question_versions
           where question_id = 'e0000000-0000-0000-0000-000000000001'),
          'e0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png', 'its first version shows it');
select is((select row(prompt_version, model)::text from public.question_versions
           where question_id = 'e0000000-0000-0000-0000-000000000001'),
          row('hand.v1', 'claude-opus-5-5')::text, 'it records that it was read by hand');
select is((select status::text from public.questions where id = 'e0000000-0000-0000-0000-000000000001'),
          'draft', 'it is a draft: nobody sees it before review');

-- Redrawn picture options ---------------------------------------------------------------------
select is(public.pipeline_import_past_question('e0000000-0000-0000-0000-000000000002',
            'b0000000-0000-0000-0000-000000000021', 2, 'கேள்வி 2: எந்த வரைபு சரியானது?',
            (select jsonb_agg(jsonb_build_object('image',
               'e0000000-0000-0000-0000-000000000002/option-' || n || '-r' || repeat(n::text, 8) || '.png') order by n)
             from generate_series(1, 5) n),
            null, 4, '1.3', 2, 'hand.v1', 'claude-opus-5-5', 'ci') -> 'created',
          'true'::jsonb, 'a question imports with redrawn picture options');

-- The redraw step finds the same pictures: no second version -------------------------------
select is(public.pipeline_redraw_pictures('e0000000-0000-0000-0000-000000000001',
            'e0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png', null, 'ci') -> 'created',
          'false'::jsonb, 'the redraw step makes no new version of a hand-read diagram');
select is(public.pipeline_redraw_pictures('e0000000-0000-0000-0000-000000000002', null,
            (select jsonb_agg('e0000000-0000-0000-0000-000000000002/option-' || n || '-r' || repeat(n::text, 8) || '.png' order by n)
             from generate_series(1, 5) n), 'ci') -> 'created',
          'false'::jsonb, 'nor of hand-read picture options');
select is((select count(*)::int from public.review_items
           where question_id in ('e0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002')
             and reason = 'new_diagram'),
          0, 'so no extra review item');

-- Other names are still refused -----------------------------------------------------------------
select throws_ok($$select public.pipeline_import_past_question('e0000000-0000-0000-0000-000000000003',
    'b0000000-0000-0000-0000-000000000021', 3, 'கேள்வி 3: உருவில் காட்டப்பட்டுள்ளது', '["அ", "ஆ", "இ", "ஈ", "உ"]',
    'e0000000-0000-0000-0000-000000000003/diagram-rABCDEF12.png', 1, '1.3', 1, 'hand.v1', 'm', 'ci')$$,
  '22023', 'invalid_path', 'the hash is lower-case hex');
select throws_ok($$select public.pipeline_import_past_question('e0000000-0000-0000-0000-000000000003',
    'b0000000-0000-0000-0000-000000000021', 3, 'கேள்வி 3: உருவில் காட்டப்பட்டுள்ளது', '["அ", "ஆ", "இ", "ஈ", "உ"]',
    'e0000000-0000-0000-0000-000000000003/diagram-r0123abcd.jpg.png', 1, '1.3', 1, 'hand.v1', 'm', 'ci')$$,
  '22023', 'invalid_path', 'nothing after the hash but the extension');
select throws_ok($$select public.pipeline_import_past_question('e0000000-0000-0000-0000-000000000003',
    'b0000000-0000-0000-0000-000000000021', 3, 'கேள்வி 3: உருவில் காட்டப்பட்டுள்ளது',
    '["அ", "ஆ", "இ", "ஈ", {"image": "e0000000-0000-0000-0000-000000000003/option-6-r0123abcd.png"}]',
    null, 1, '1.3', 1, 'hand.v1', 'm', 'ci')$$,
  '22023', 'invalid_options', 'option numbers stay 1 to 5');
select throws_ok($$select public.pipeline_import_past_question('e0000000-0000-0000-0000-000000000003',
    'b0000000-0000-0000-0000-000000000021', 3, 'கேள்வி 3: உருவில் காட்டப்பட்டுள்ளது', '["அ", "ஆ", "இ", "ஈ", "உ"]',
    'e0000000-0000-0000-0000-000000000001/diagram-r0123abcd.png', 1, '1.3', 1, 'hand.v1', 'm', 'ci')$$,
  '22023', 'invalid_path', 'a redrawn diagram must still be in the question''s own folder');

select * from finish();
rollback;

-- AD-03 · Digitise and tag MCQs
-- AC1 OCR suggests text and options (the pipeline imports them as drafts; correcting them
--     side by side with the scan is AD-08's review screen).
-- AC2 Diagrams are cropped and stored as images.
-- AC3 Each question is tagged with unit, topic, difficulty 1–3, year and source = past paper.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),  -- student who is served q2
  ('44444444-4444-4444-4444-444444444444', '+94770000004'),  -- another student
  ('22222222-2222-2222-2222-222222222222', '+94770000002');  -- reviewer
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';

-- The 2026 papers, as AD-02 registers them.
insert into storage.objects (bucket_id, name) values
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000001.pdf'),
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000002.pdf'),
  ('past-papers', '2026/b0000000-0000-0000-0000-000000000003.pdf');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000001', 2026, 'ta', 'paper',
  '2026/b0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), '2026_ta_paper1.pdf', 10, 'ci');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000002', 2026, 'si', 'paper',
  '2026/b0000000-0000-0000-0000-000000000002.pdf', repeat('b', 64), '2026_si_paper1.pdf', 10, 'ci');
select public.pipeline_register_past_paper('b0000000-0000-0000-0000-000000000003', 2026, null, 'answers',
  '2026/b0000000-0000-0000-0000-000000000003.pdf', repeat('c', 64), '2026_answers.pdf', 10, 'ci');

-- Pictures the pipeline cropped for question 2 (Tamil).
insert into storage.objects (bucket_id, name) values
  ('question-images', 'c0000000-0000-0000-0000-000000000002/diagram.png'),
  ('question-images', 'c0000000-0000-0000-0000-000000000002/option-2.png');

-- Storage for question pictures -----------------------------------------------------------
select is((select public from storage.buckets where id = 'question-images'), false,
          'question pictures are in a private bucket');
select is((select allowed_mime_types from storage.buckets where id = 'question-images'),
          array['image/png', 'image/jpeg', 'image/webp'], 'it only takes images');
select is((select file_size_limit from storage.buckets where id = 'question-images'), 2097152::bigint,
          'up to 2 MB a picture');

select ok(has_function_privilege('service_role',
  'public.pipeline_import_past_question(uuid, uuid, integer, text, jsonb, text, integer, text, integer, text, text, text)',
  'execute'), 'the pipeline can import a question');
select ok(not has_function_privilege('authenticated',
  'public.pipeline_import_past_question(uuid, uuid, integer, text, jsonb, text, integer, text, integer, text, text, text)',
  'execute'), 'signed-in users cannot');
select ok(not has_function_privilege('anon',
  'public.pipeline_import_past_question(uuid, uuid, integer, text, jsonb, text, integer, text, integer, text, text, text)',
  'execute'), 'anon cannot');

-- AC1 + AC3: a text question ---------------------------------------------------------------
select is(
  public.pipeline_import_past_question(
    'c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1,
    'பின்வரும் சோடிகளில் எது ஒரே பரிமாணங்களைக் கொண்டிருக்கவில்லை?',
    '["தகைப்பும் அமுக்கமும்", "உந்தமும் கணத்தாக்கும்", "விசையும் மேற்பரப்பு இழுவையும்", "கதியும் வேகமும்", "வேலையும் சக்தியும்"]',
    null, 3, '1.3', 1, 'extract-questions.v1', 'claude-opus-5-5', 'sajithkhan') - 'version_id',
  '{"question_id": "c0000000-0000-0000-0000-000000000001", "created": true}'::jsonb,
  'a Tamil past-paper question is imported');
select is(
  (select row(q.source, q.past_paper_year, q.locale_code, q.status, q.difficulty, q.past_paper_number)::text
   from public.questions q where q.id = 'c0000000-0000-0000-0000-000000000001'),
  row('past_paper'::public.question_source, 2026::smallint, 'ta', 'draft'::public.question_status, 1::smallint,
      1::smallint)::text,
  'tagged: source past paper, year 2026, Tamil, level 1, question 1, and kept as a draft');
select is(
  (select row(u.position, t.position)::text from public.questions q
   join public.units u on u.id = q.unit_id join public.topics t on t.id = q.topic_id
   where q.id = 'c0000000-0000-0000-0000-000000000001'),
  row(1, 3)::text, 'tagged with unit 1 and topic 1.3 (Dimensions)');
select is((select past_paper_id from public.questions where id = 'c0000000-0000-0000-0000-000000000001'),
          'b0000000-0000-0000-0000-000000000001'::uuid, 'linked to the paper it came from (for side-by-side review)');
select is(
  (select row(v.version, v.options -> 2, v.diagram_path, v.prompt_version, v.model)::text
   from public.question_versions v where v.question_id = 'c0000000-0000-0000-0000-000000000001'),
  row(1, '"விசையும் மேற்பரப்பு இழுவையும்"'::jsonb, null::text, 'extract-questions.v1', 'claude-opus-5-5')::text,
  'version 1 holds the text, the five options and which prompt and model read it');
select is(
  (select row(k.correct_option, k.explanation)::text from public.question_keys k
   join public.question_versions v on v.id = k.version_id
   where v.question_id = 'c0000000-0000-0000-0000-000000000001'),
  row(3::smallint, '{}'::jsonb)::text, 'the answer comes from the marking scheme; explanations come later (AD-05)');
select is(
  (select details from public.audit_log where action = 'question.imported'
     and entity_id = 'c0000000-0000-0000-0000-000000000001'),
  '{"year": 2026, "medium": "ta", "number": 1, "run_by": "sajithkhan"}'::jsonb, 'the import is in the audit log');

-- Running the pipeline again changes nothing.
select is(
  public.pipeline_import_past_question(
    'c0000000-0000-0000-0000-000000000099', 'b0000000-0000-0000-0000-000000000001', 1,
    'ஒரு வேறு வாசிப்பு, மாறக்கூடாது', '["a", "b", "c", "d", "e"]', null, 2, '1.3', 1,
    'extract-questions.v1', 'claude-opus-5-5', 'sajithkhan') - 'version_id',
  '{"question_id": "c0000000-0000-0000-0000-000000000001", "created": false}'::jsonb,
  'the same paper and number again returns the question already there');
select is((select count(*)::integer from public.questions where past_paper_id = 'b0000000-0000-0000-0000-000000000001'), 1,
          'no second copy');
select is((select stem from public.question_versions where question_id = 'c0000000-0000-0000-0000-000000000001'),
          'பின்வரும் சோடிகளில் எது ஒரே பரிமாணங்களைக் கொண்டிருக்கவில்லை?',
          'and the first reading is kept (corrections are new versions, AD-08)');

-- The same number in the Sinhala paper is its own question.
select is(
  public.pipeline_import_past_question(
    'c0000000-0000-0000-0000-000000000011', 'b0000000-0000-0000-0000-000000000002', 1,
    'පහත යුගල අතරින් එකම මාන නොමැති යුගලය කුමක්ද?', '["ආතතිය සහ පීඩනය", "ගම්‍යතාව සහ ආවේගය", "බලය සහ පෘෂ්ඨික ආතතිය", "වේගය සහ ප්‍රවේගය", "කාර්යය සහ ශක්තිය"]',
    null, 3, '1.3', 1, 'extract-questions.v1', 'claude-opus-5-5', 'sajithkhan') ->> 'created',
  'true', 'the Sinhala question 1 is imported separately');
select is((select locale_code from public.questions where id = 'c0000000-0000-0000-0000-000000000011'), 'si',
          'in Sinhala');

-- AC2: a question with a diagram and a picture option --------------------------------------
select is(
  public.pipeline_import_past_question(
    'c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 7,
    'உருவில் காட்டப்பட்டுள்ள அலைத்துடிப்புகள் ஒன்றையொன்று நோக்கி இயங்குகின்றன.',
    '["A", {"image": "c0000000-0000-0000-0000-000000000002/option-2.png"}, "C", "D", "E"]',
    'c0000000-0000-0000-0000-000000000002/diagram.png', 4, '3.3', 2,
    'extract-questions.v1', 'claude-opus-5-5', 'sajithkhan') ->> 'created',
  'true', 'a question with a diagram and a picture option is imported');
select is(
  (select row(v.diagram_path, v.options -> 1)::text from public.question_versions v
   where v.question_id = 'c0000000-0000-0000-0000-000000000002'),
  row('c0000000-0000-0000-0000-000000000002/diagram.png',
      '{"image": "c0000000-0000-0000-0000-000000000002/option-2.png"}'::jsonb)::text,
  'the cropped diagram and option picture are stored with the version');

-- Bad input is refused with a code -------------------------------------------------------
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000009', 2, 'A stem here', '["a","b","c","d","e"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  'P0002', 'paper_not_found', 'the paper must be registered');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000003', 2, 'A stem here', '["a","b","c","d","e"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_paper', 'a marking scheme is not a question paper');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 61, 'A stem here', '["a","b","c","d","e"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_number', 'question numbers are 1 to 60');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'Hi', '["a","b","c","d","e"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_stem', 'a stem has some text');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_options', 'five options');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","","d","e"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_options', 'no empty option');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here',
  '["a",{"image":"c0000000-0000-0000-0000-000000000002/option-2.png"},"c","d","e"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_options', 'an option picture must be in the question''s own folder');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d","e"]', null, 6, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_answer', 'the answer is option 1 to 5');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d","e"]', null, 1, '1.1', 4, 'p', 'm', 'x') $$,
  '22023', 'invalid_difficulty', 'difficulty is 1 to 3');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d","e"]', null, 1, '12.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_topic', 'the topic must be in the syllabus tree');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d","e"]',
  'c0000000-0000-0000-0000-000000000002/diagram.png', 1, '1.1', 1, 'p', 'm', 'x') $$,
  '22023', 'invalid_path', 'a diagram must be in the question''s own folder');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d","e"]',
  'c0000000-0000-0000-0000-000000000003/diagram.png', 1, '1.1', 1, 'p', 'm', 'x') $$,
  'P0002', 'file_not_found', 'the cropped picture must already be stored');
select throws_ok($$ select public.pipeline_import_past_question('c0000000-0000-0000-0000-000000000001',
  'b0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d","e"]', null, 1, '1.1', 1, 'p', 'm', 'x') $$,
  '23505', 'id_in_use', 'a question id is used once');
select throws_ok($$ insert into public.question_versions (question_id, version, stem, options, diagram_path)
  values ('c0000000-0000-0000-0000-000000000001', 2, 'A stem here', '["a","b","c","d","e"]', '../secret.png') $$,
  '23514', null, 'a diagram path cannot point outside the question''s folder');

-- Who can open the pictures -----------------------------------------------------------------
insert into public.practice_sets (id, user_id, unit_id)
select 'd0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', unit_id
from public.questions where id = 'c0000000-0000-0000-0000-000000000002';
insert into public.practice_set_items (set_id, position, question_id, version_id)
select 'd0000000-0000-0000-0000-000000000001', 1, q.id, v.id
from public.questions q join public.question_versions v on v.question_id = q.id
where q.id = 'c0000000-0000-0000-0000-000000000002';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((select count(*)::integer from storage.objects where bucket_id = 'question-images'), 2,
          'a student opens the pictures of a question served to them');
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
select is((select count(*)::integer from storage.objects where bucket_id = 'question-images'), 0,
          'another student cannot');
select is((select count(*)::integer from public.questions), 0, 'and students never read draft questions');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((select count(*)::integer from storage.objects where bucket_id = 'question-images'), 2,
          'a reviewer opens every picture');
select is((select count(*)::integer from public.questions where source = 'past_paper'), 3,
          'and sees the imported drafts');
reset role;

-- Drafts are never served.
select is((select count(*)::integer from public.questions where source = 'past_paper' and status = 'live'), 0,
          'imported questions wait for review before students see them');
select ok(exists(select 1 from pg_indexes where indexname = 'practice_set_items_question_idx'),
          'served questions are indexed for the picture check');
select is((select count(*)::integer from public.questions q where q.past_paper_id is not null
           and (q.past_paper_number is null or q.past_paper_year is null)), 0,
          'every past-paper question has its number and year');
select is((select count(*)::integer from pg_constraint where conname = 'questions_past_paper_number_key'), 1,
          'one question per paper and number');

select * from finish();
rollback;

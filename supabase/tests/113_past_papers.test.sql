-- AD-02 · Upload past papers
-- AC1 Upload takes year, medium (Tamil / Sinhala) and part (MCQ). The original file is stored.
-- AC2 Duplicate year and medium uploads are flagged.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),  -- student
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),  -- reviewer
  ('33333333-3333-3333-3333-333333333333', '+94770000003');  -- admin
update public.profiles set role = 'reviewer' where id = '22222222-2222-2222-2222-222222222222';
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

-- The pipeline has already moved these files out of the inbox (ids are the future row ids).
insert into storage.objects (bucket_id, name) values
  ('past-papers', '2026/a0000000-0000-0000-0000-000000000001.pdf'),
  ('past-papers', '2026/a0000000-0000-0000-0000-000000000002.pdf'),
  ('past-papers', '2026/a0000000-0000-0000-0000-000000000003.pdf'),
  ('past-papers', '2026/a0000000-0000-0000-0000-000000000004.pdf'),
  ('past-papers', '2025/a0000000-0000-0000-0000-000000000005.pdf');

-- Storage: a private bucket that only takes PDFs.
select is((select public from storage.buckets where id = 'past-papers'), false, 'the past-papers bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'past-papers'), array['application/pdf'],
          'it only takes PDFs');
select is((select file_size_limit from storage.buckets where id = 'past-papers'), 52428800::bigint,
          'files up to 50 MB');
select ok((select relrowsecurity from pg_class where oid = 'public.past_papers'::regclass),
          'past_papers has row level security on');

-- Only the pipeline (service role) registers a paper.
select ok(has_function_privilege('service_role',
  'public.pipeline_register_past_paper(uuid, integer, text, text, text, text, text, integer, text)', 'execute'),
  'the pipeline can register a paper');
select ok(not has_function_privilege('authenticated',
  'public.pipeline_register_past_paper(uuid, integer, text, text, text, text, text, integer, text)', 'execute'),
  'signed-in users (even admins) cannot call it directly');
select ok(not has_function_privilege('anon',
  'public.pipeline_register_past_paper(uuid, integer, text, text, text, text, text, integer, text)', 'execute'),
  'anon cannot call it');

-- AC1: a first upload is stored with its year, medium and part.
select is(
  public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000001', 2026, 'ta', 'paper',
    '2026/a0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), '2026_ta_paper1.pdf', 1000, 'sajith'),
  '{"id": "a0000000-0000-0000-0000-000000000001", "duplicate_of": null, "same_file_as": null}'::jsonb,
  'a first Tamil MCQ paper for 2026 is registered, not flagged');
select is(
  (select row(year, locale_code, part, kind, original_name, size_bytes)::text from public.past_papers
   where id = 'a0000000-0000-0000-0000-000000000001'),
  row(2026::smallint, 'ta', 'mcq', 'paper', '2026_ta_paper1.pdf', 1000)::text,
  'year, medium, part (MCQ), kind, original name and size are kept');
select is(
  (select subject_id from public.past_papers where id = 'a0000000-0000-0000-0000-000000000001'),
  (select id from public.subjects where slug = 'physics'), 'it belongs to physics');
select is(
  (select details from public.audit_log where action = 'past_paper.registered'
     and entity_id = 'a0000000-0000-0000-0000-000000000001'),
  '{"year": 2026, "kind": "paper", "medium": "ta", "run_by": "sajith", "duplicate": false}'::jsonb,
  'the upload is in the audit log');

-- The Sinhala paper and the marking scheme (one scheme for both mediums) are not duplicates.
select is(
  public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000002', 2026, 'si', 'paper',
    '2026/a0000000-0000-0000-0000-000000000002.pdf', repeat('b', 64), '2026_si_paper1.pdf', 1000, 'sajith')
    ->> 'duplicate_of', null, 'the same year in the other medium is not a duplicate');
select is(
  public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000003', 2026, null, 'answers',
    '2026/a0000000-0000-0000-0000-000000000003.pdf', repeat('c', 64), '2026_answers.pdf', 1000, 'sajith')
    ->> 'duplicate_of', null, 'a marking scheme needs no medium');

-- AC2: the same year and medium again is stored but flagged, and so is an identical file.
select is(
  public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000004', 2026, 'ta', 'paper',
    '2026/a0000000-0000-0000-0000-000000000004.pdf', repeat('a', 64), '2026_ta_paper1 (1).pdf', 1000, 'sajith'),
  '{"id": "a0000000-0000-0000-0000-000000000004", "duplicate_of": "a0000000-0000-0000-0000-000000000001",
    "same_file_as": "a0000000-0000-0000-0000-000000000001"}'::jsonb,
  'a second 2026 Tamil paper is flagged as a duplicate (and as the same file)');
select is(
  (select duplicate_of from public.past_papers where id = 'a0000000-0000-0000-0000-000000000004'),
  'a0000000-0000-0000-0000-000000000001'::uuid, 'the flag is stored with the upload');
select is((select count(*)::integer from public.past_papers where year = 2026), 4, 'both uploads are kept');
select is(
  (select details ->> 'duplicate' from public.audit_log where entity_id = 'a0000000-0000-0000-0000-000000000004'),
  'true', 'the audit log says it was a duplicate');

-- Bad input is refused with a code, never a SQL error.
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000005', 1980, 'ta',
  'paper', '2025/a0000000-0000-0000-0000-000000000005.pdf', repeat('d', 64), 'x.pdf', 10, 'sajith') $$,
  '22023', 'invalid_year', 'year must be a real exam year');
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000005', 2025, 'en',
  'paper', '2025/a0000000-0000-0000-0000-000000000005.pdf', repeat('d', 64), 'x.pdf', 10, 'sajith') $$,
  '22023', 'invalid_medium', 'medium is Tamil or Sinhala');
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000005', 2025, null,
  'paper', '2025/a0000000-0000-0000-0000-000000000005.pdf', repeat('d', 64), 'x.pdf', 10, 'sajith') $$,
  '22023', 'invalid_medium', 'a question paper needs a medium');
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000005', 2025, 'ta',
  'essay', '2025/a0000000-0000-0000-0000-000000000005.pdf', repeat('d', 64), 'x.pdf', 10, 'sajith') $$,
  '22023', 'invalid_kind', 'kind is paper or answers');
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000005', 2025, 'ta',
  'paper', '2024/a0000000-0000-0000-0000-000000000005.pdf', repeat('d', 64), 'x.pdf', 10, 'sajith') $$,
  '22023', 'invalid_path', 'the file sits under its year, named by its id');
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000005', 2025, 'ta',
  'paper', '2025/a0000000-0000-0000-0000-000000000005.pdf', 'not-a-hash', 'x.pdf', 10, 'sajith') $$,
  '22023', 'invalid_hash', 'the checksum is a sha-256');
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000009', 2025, 'ta',
  'paper', '2025/a0000000-0000-0000-0000-000000000009.pdf', repeat('d', 64), 'x.pdf', 10, 'sajith') $$,
  'P0002', 'file_not_found', 'the file must already be in storage');
select throws_ok($$ select public.pipeline_register_past_paper('a0000000-0000-0000-0000-000000000001', 2026, 'ta',
  'paper', '2026/a0000000-0000-0000-0000-000000000001.pdf', repeat('a', 64), 'x.pdf', 10, 'sajith') $$,
  '23505', 'already_registered', 'a file is registered once');

-- Papers are never edited or deleted, even by the service role.
select throws_ok($$ delete from public.past_papers where id = 'a0000000-0000-0000-0000-000000000004' $$,
  'P0001', 'past_papers_are_permanent', 'an upload cannot be deleted');
select throws_ok($$ update public.past_papers set year = 2025 where id = 'a0000000-0000-0000-0000-000000000004' $$,
  'P0001', 'past_papers_are_permanent', 'an upload cannot be changed');

-- Who can see what.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((select count(*)::integer from public.past_papers), 0, 'a student sees no papers');
select is((select count(*)::integer from storage.objects where bucket_id = 'past-papers'), 0,
          'a student cannot open the files');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((select count(*)::integer from public.past_papers), 4, 'a reviewer sees the uploads (for AD-03)');
select is((select count(*)::integer from storage.objects where bucket_id = 'past-papers'), 5,
          'and can open the files');
select throws_ok($$ insert into public.past_papers (year, kind, storage_path, original_name, sha256, size_bytes, subject_id)
  values (2024, 'answers', '2024/a0000000-0000-0000-0000-000000000008.pdf', 'x.pdf', repeat('e', 64), 1,
          (select id from public.subjects where slug = 'physics')) $$,
  '42501', null, 'nobody signed in writes rows directly');
reset role;

select * from finish();
rollback;

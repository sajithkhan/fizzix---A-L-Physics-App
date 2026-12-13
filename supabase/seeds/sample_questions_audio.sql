-- SAMPLE AUDIO — local, CI and STAGING only. NEVER apply to production.
--
-- Gives every sample question (seeds/sample_questions.sql) explanation audio, so ST-22 can be
-- tried before the content pipeline (AD-06) makes real recordings. The files are three short
-- tones in seeds/audio/ (one per kind of part, so a tester hears the part change), uploaded to
-- the "explanation-audio" bucket by CI and the staging release as samples/<file>.mp3.
-- Re-running is safe: existing rows are kept.

insert into public.explanation_audio (version_id, position, part, part_ref, audio_path, duration_ms)
select p.version_id,
       row_number() over (partition by p.version_id order by p.ord),
       p.part::public.explanation_part, p.ref, p.path, 2064
from (
  select v.id as version_id, 0 as ord, 'theory' as part, null::smallint as ref,
         'samples/theory.mp3' as path
  from public.question_versions v
  join public.question_keys k on k.version_id = v.id
  where (v.stem like '[மாதிரி]%' or v.stem like '[නියැදි]%')
    and (k.explanation ? 'theory' or k.explanation ? 'formula')
  union all
  select v.id, s.n::int, 'step', s.n::smallint, 'samples/step.mp3'
  from public.question_versions v
  join public.question_keys k on k.version_id = v.id
  cross join lateral jsonb_array_elements(coalesce(k.explanation -> 'steps', '[]')) with ordinality s(step, n)
  where v.stem like '[மாதிரி]%' or v.stem like '[නියැදි]%'
  union all
  select v.id, 100 + w.key::int, 'wrong_option', w.key::smallint, 'samples/wrong.mp3'
  from public.question_versions v
  join public.question_keys k on k.version_id = v.id
  cross join lateral jsonb_object_keys(coalesce(k.explanation -> 'wrong_options', '{}')) w(key)
  where (v.stem like '[மாதிரி]%' or v.stem like '[නියැදි]%')
    and w.key in ('1', '2', '3', '4', '5') and w.key::int <> k.correct_option
) p
on conflict (version_id, position) do nothing;

-- Sample questions (supabase/seeds/sample_questions.sql): local, CI and staging only.
-- They let practice be tried before real content exists, so they must be well formed:
-- live, answerable, clearly marked, and spread so every filter path can be tried.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table sample on commit drop as
select q.id, q.unit_id, q.locale_code, q.difficulty, q.status, v.stem, v.options, k.correct_option, k.explanation
from public.questions q
join public.question_versions v on v.id = q.live_version_id
left join public.question_keys k on k.version_id = v.id
where (v.stem like '[மாதிரி]%' or v.stem like '[නියැදි]%')
  -- AD-03's picture samples (seeds/sample_questions_pictures.sql) are checked on their own below.
  and v.diagram_path is null
  and not exists (select 1 from jsonb_array_elements(v.options) o where jsonb_typeof(o) = 'object');

select is((select count(*)::int from sample), 110, '55 questions, each in Tamil and Sinhala');
select is(
  (select count(distinct (unit_id, locale_code))::int from sample s
   join public.units u on u.id = s.unit_id where u.in_syllabus and u.position between 1 and 11),
  22, 'every syllabus unit has sample questions in both mediums'
);
select ok(
  (select bool_and(c = 5) from (select count(*) c from sample group by unit_id, locale_code) x),
  '5 per unit per medium'
);
select is(
  (select array_agg(distinct difficulty order by difficulty) from sample),
  array[1, 2]::smallint[], 'levels 1 and 2 only, so "no level 3 questions yet" can be tried'
);
select ok(
  (select bool_and(status = 'live' and jsonb_array_length(options) = 5) from sample),
  'all live, with 5 options'
);
select ok(
  (select bool_and(correct_option between 1 and 5 and explanation ? 'formula'
                    and jsonb_array_length(explanation -> 'steps') >= 1) from sample),
  'every one has an answer key, a key formula and at least one step (ST-17)'
);
select is(
  (select count(distinct correct_option)::int from sample), 5,
  'the right answer is spread over all five positions'
);

select ok(
  (select bool_and(
     (select count(*) from jsonb_object_keys(s.explanation -> 'wrong_options')) = 4
     and not (s.explanation -> 'wrong_options' ? s.correct_option::text)
     and (select bool_and(k in ('1', '2', '3', '4', '5'))
          from jsonb_object_keys(s.explanation -> 'wrong_options') k))
   from sample s join public.units u on u.id = s.unit_id where u.position = 2),
  'Mechanics samples give a reason for each of the 4 wrong options, never the right one (ST-18)'
);

select ok(
  (select bool_and(
     (select array_agg(k order by k) from jsonb_object_keys(s.explanation -> 'what_if') k)
     = (select array_agg(k order by k) from jsonb_object_keys(s.explanation -> 'wrong_options') k))
   from sample s join public.units u on u.id = s.unit_id where u.position = 2),
  'Mechanics samples say what would make each wrong option right (ST-19)'
);

select ok(
  (select bool_and(
     (select count(*) from public.explanation_audio ea where ea.version_id = v.id)
     = 1 + jsonb_array_length(s.explanation -> 'steps')
       + (select count(*) from jsonb_object_keys(coalesce(s.explanation -> 'wrong_options', '{}')))
     and (select part from public.explanation_audio ea where ea.version_id = v.id and position = 1) = 'theory')
   from sample s join public.question_versions v on v.question_id = s.id),
  'every sample has audio for its theory, each step and each wrong option, theory first (ST-22)'
);

-- AD-03: picture samples, unit 3 level 3, both mediums.
create temp table pictures on commit drop as
select q.locale_code, q.difficulty, q.status, u.position as unit, v.diagram_path, v.options, k.correct_option
from public.questions q
join public.units u on u.id = q.unit_id
join public.question_versions v on v.id = q.live_version_id
join public.question_keys k on k.version_id = v.id
where (v.stem like '[மாதிரி]%' or v.stem like '[නියැදි]%')
  and (v.diagram_path is not null
       or exists (select 1 from jsonb_array_elements(v.options) o where jsonb_typeof(o) = 'object'));
select is((select count(*)::int from pictures), 4, 'two picture samples, each in Tamil and Sinhala');
select ok((select bool_and(status = 'live' and unit = 3 and difficulty = 3) from pictures),
          'live, in Waves and oscillations, at level 3 only');
select is((select count(*)::int from pictures where diagram_path is not null), 2, 'one has a diagram');
select is(
  (select count(*)::int from pictures p, jsonb_array_elements(p.options) o
   where o ->> 'image' like '%/option-_.png'), 10,
  'the other has five picture options');

select * from finish();
rollback;

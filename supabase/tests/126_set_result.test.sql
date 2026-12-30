-- ST-35 · See my set result as a game score (Screen 10)
-- AC1 The result shows score, time, 0 to 3 stars, XP earned and level progress.
-- AC2 XP: 10 per correct answer, plus a speed bonus of up to 20 XP.
-- AC3 Stars: 3 for 9-10 correct, 2 for 7-8, 1 for 5-6.
-- AC4 Wrong answers are listed with what is needed to open their explanations.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
-- Premium, so the free plan's monthly questions never get in the way.
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
select u, 'play', 'monthly', 'active', now() + interval '30 days', 'ref-' || u
from unnest(array['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222']::uuid[]) u;

-- One unit with 10 live Tamil questions; the correct option is always 2.
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001'::uuid, s.id, 91, '{"en":"Test unit"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001'::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 10) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid,
       ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 1, 'Question ' || g,
       '["1","2","3","4","5"]'
from generate_series(1, 10) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 2,
       jsonb_build_object('theory', 'Because ' || g)
from generate_series(1, 10) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table s1 as
select public.get_practice_set('a0000000-0000-0000-0000-000000000001'::uuid, 10) as p;
create temp table items1 as
select (e ->> 'item_id')::uuid as item_id, (e ->> 'position')::int as position
from s1, jsonb_array_elements(p -> 'items') e;

-- Not finished yet ------------------------------------------------------------------------
select public.submit_answer((select item_id from items1 where position = 1), 2::smallint);
select throws_ok(
  $$ select public.finish_practice_set((select (p ->> 'set_id')::uuid from s1)) $$,
  '22023', 'set_not_finished', 'a set with unanswered questions has no result yet'
);

-- 8 right (positions 1-8), 2 wrong (9 picks 1, 10 picks 4).
select public.submit_answer(item_id, case when position <= 8 then 2 when position = 9 then 1 else 4 end::smallint)
from items1 where position > 1 order by position;

-- Times, as the server recorded them: the set was made 2 min 14 s before the last answer.
-- Answers 1-3 came 20 s apart (fast); answer 4 came 70 s after answer 3 (slow); the rest
-- came a second apart (fast). So 7 right answers were fast.
reset role;
update public.practice_sets set created_at = now() - interval '134 seconds'
where id = (select (p ->> 'set_id')::uuid from s1);
update public.attempts a set answered_at = now() - make_interval(secs => t.ago)
from items1 i,
     (values (1, 114), (2, 94), (3, 74), (4, 4), (5, 3), (6, 2), (7, 1), (8, 0), (9, 0), (10, 0)) t(position, ago)
where a.set_item_id = i.item_id and i.position = t.position;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- Someone else's set.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.finish_practice_set((select (p ->> 'set_id')::uuid from s1)) $$,
  '22023', 'unknown_set', 'another student cannot finish my set'
);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- AC1-AC4 --------------------------------------------------------------------------------
create temp table r1 as select public.finish_practice_set((select (p ->> 'set_id')::uuid from s1)) as r;
select is((select (r ->> 'correct')::int from r1), 8, 'score: 8');
select is((select (r ->> 'total')::int from r1), 10, 'out of 10');
select is((select (r ->> 'seconds')::int from r1), 134, 'time: set made to last answer, by the server (2:14)');
select is((select (r ->> 'stars')::int from r1), 2, '8 of 10 is 2 stars');
select is((select (r -> 'xp' ->> 'correct')::int from r1), 80, '10 XP for each right answer');
select is((select (r -> 'xp' ->> 'speed')::int from r1), 14, 'speed bonus: 2 XP for each right answer within 60 s');
select is((select (r -> 'xp' ->> 'total')::int from r1), 94, 'XP earned');
select is(
  (select r -> 'level' from r1),
  '{"level":1,"level_xp":94,"total_xp":94,"xp_per_level":200}'::jsonb,
  'level progress: level 1, 94 of 200 XP'
);
select is((select jsonb_array_length(r -> 'wrong') from r1), 2, 'the two wrong answers are listed');
select is(
  (select (r -> 'wrong' -> 0) - 'item_id' - 'explanation' from r1),
  '{"position":9,"selected_option":1,"correct_option":2}'::jsonb,
  'each with my pick and the right option (answers already recorded)'
);
select ok((select r -> 'wrong' -> 1 -> 'explanation' ->> 'theory' like 'Because %' from r1),
          'and its explanation');
select is(
  (select array_agg(k order by k) from r1, jsonb_object_keys(r) k),
  array['correct', 'level', 'seconds', 'set_id', 'stars', 'total', 'wrong', 'xp'],
  'nothing else is returned'
);

-- Asking again changes nothing and gives no more XP.
select is(public.finish_practice_set((select (p ->> 'set_id')::uuid from s1)), (select r from r1),
          'finishing again returns the same result');
reset role;
select is((select count(*)::int from public.set_results), 1, 'one stored result, XP counted once');
select isnt((select completed_at from public.practice_sets where id = (select (p ->> 'set_id')::uuid from s1)),
            null, 'the set is marked complete');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- AC3 stars and the bonus cap, through a second set -----------------------------------------
-- All answered at once, so every answer is fast.
create temp table s2 as
select public.get_practice_set('a0000000-0000-0000-0000-000000000001'::uuid, 10) as p;
select public.submit_answer((e ->> 'item_id')::uuid, 2::smallint)
from s2, jsonb_array_elements(p -> 'items') e;
create temp table r2 as select public.finish_practice_set((select (p ->> 'set_id')::uuid from s2)) as r;
select is((select (r ->> 'stars')::int from r2), 3, '10 of 10 is 3 stars');
select is((select (r -> 'xp' ->> 'speed')::int from r2), 20, 'the speed bonus stops at 20 XP');
select is((select (r -> 'xp' ->> 'total')::int from r2), 120, '100 + 20 XP');
select is(
  (select r -> 'level' from r2),
  '{"level":2,"level_xp":14,"total_xp":214,"xp_per_level":200}'::jsonb,
  'XP adds up across sets: level 2'
);
select is((select r -> 'wrong' from r2), '[]'::jsonb, 'no wrong answers, nothing listed');

create function pg_temp.stars_for(n int) returns int language plpgsql as $f$
declare v jsonb;
begin
  v := public.get_practice_set('a0000000-0000-0000-0000-000000000001'::uuid, 10);
  perform public.submit_answer((e ->> 'item_id')::uuid, case when (e ->> 'position')::int <= n then 2 else 3 end::smallint)
  from jsonb_array_elements(v -> 'items') e;
  return (public.finish_practice_set((v ->> 'set_id')::uuid) ->> 'stars')::int;
end $f$;
select is(pg_temp.stars_for(9), 3, '9 right: 3 stars');
select is(pg_temp.stars_for(7), 2, '7 right: 2 stars');
select is(pg_temp.stars_for(6), 1, '6 right: 1 star');
select is(pg_temp.stars_for(5), 1, '5 right: 1 star');
select is(pg_temp.stars_for(4), 0, '4 right: no stars');

-- Only my own practice sets -------------------------------------------------------------------
select throws_ok(
  $$ select public.finish_practice_set('00000000-0000-0000-0000-000000000000'::uuid) $$,
  '22023', 'unknown_set', 'an unknown set'
);

-- Privacy ---------------------------------------------------------------------------------
select is((select count(*)::int from public.set_results), 7, 'I read my own results');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((select count(*)::int from public.set_results), 0, 'another student reads none of them');
reset role;
select ok(
  not has_function_privilege('anon', 'public.finish_practice_set(uuid)', 'execute')
  and not has_table_privilege('authenticated', 'public.set_results', 'insert')
  and not has_table_privilege('authenticated', 'public.set_results', 'update')
  and not has_table_privilege('authenticated', 'public.set_results', 'delete'),
  'signed-out callers get nothing; results are written only by finish_practice_set'
);
select ok(
  not has_function_privilege('authenticated', 'private.level_of(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.set_result_json(uuid)', 'execute'),
  'the helpers are not callable from the API'
);

select * from finish();
rollback;

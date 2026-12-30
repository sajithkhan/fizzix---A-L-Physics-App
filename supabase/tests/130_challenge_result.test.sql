-- GU-03 · See the result and get the app (Screen 13, web)
-- AC1 The result shows both scores and the winner (higher score; equal scores: faster time).
-- AC2 Answers and explanations stay locked: the result carries none.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '+94770000001');
update public.profiles set display_name = 'Arjun Kumar' where id = '11111111-1111-1111-1111-111111111111';
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001'::uuid, s.id, 91, '{"en":"Mechanics"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || g)::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001'::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 3) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, ('b0000000-0000-0000-0000-00000000000' || g)::uuid,
       1, 'Question ' || g, '["1","2","3","4","5"]'
from generate_series(1, 3) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, 2, '{"theory":"Secret why"}'
from generate_series(1, 3) g;
insert into public.practice_sets (id, user_id, kind, unit_id)
values ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice',
        'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (set_id, position, question_id, version_id)
select 'd0000000-0000-0000-0000-000000000001', g, ('b0000000-0000-0000-0000-00000000000' || g)::uuid,
       ('c0000000-0000-0000-0000-00000000000' || g)::uuid
from generate_series(1, 3) g;
-- Arjun: 2 / 3 in 60 s.
insert into public.challenges (token, set_id, user_id, unit_id, score, total, seconds, expires_at)
values ('AbCdEfGhIjKlMnOpQr_-12', 'd0000000-0000-0000-0000-000000000001',
        '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', 2, 3, 60,
        now() + interval '7 days');

-- A friend plays, answers with `picks` and finishes `secs` seconds after starting.
create function pg_temp.play(name text, picks int[], secs int) returns jsonb language plpgsql as $$
declare t text; i int;
begin
  t := public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', name) ->> 'play_token';
  for i in 1 .. array_length(picks, 1) loop
    perform public.save_challenge_answer(t, i::smallint, picks[i]::smallint);
  end loop;
  update public.challenge_plays set started_at = now() - make_interval(secs => secs) where play_token = t;
  return public.finish_challenge_play(t);
end $$;

create temp table r as
select 'win' as k, pg_temp.play('Kavi', array[2, 2, 2], 90) as j
union all select 'lose', pg_temp.play('Nila', array[2, 1, 1], 30)
union all select 'faster', pg_temp.play('Ravi', array[2, 2, 1], 45)
union all select 'slower', pg_temp.play('Mala', array[2, 2, 1], 75)
union all select 'draw', pg_temp.play('Sena', array[2, 2, 1], 60);

-- AC1 ----------------------------------------------------------------------------------------
select is((select j from r where k = 'win') - 'seconds',
          '{"nickname":"Kavi","score":3,"total":3,"sender":"Arjun","sender_score":2,"sender_seconds":60,"outcome":"won"}'::jsonb,
          'both scores, the sender''s first name only, and who won');
select is((select j ->> 'outcome' from r where k = 'win'), 'won', 'a higher score wins, even if slower');
select is((select j ->> 'outcome' from r where k = 'lose'), 'lost', 'a lower score loses, even if faster');
select is((select j ->> 'outcome' from r where k = 'faster'), 'won', 'equal scores: the faster time wins');
select is((select j ->> 'outcome' from r where k = 'slower'), 'lost', 'equal scores: the slower time loses');
select is((select j ->> 'outcome' from r where k = 'draw'), 'draw', 'equal score and time is a draw');

-- AC2 ----------------------------------------------------------------------------------------
select ok(not exists (select 1 from r where j::text ~* 'correct|explanation|secret|theory'),
          'no answers or explanations in any result');
select ok(not exists (select 1 from r where j::text ~ 'Kumar|\+94'), 'no surname or phone number');

-- The helper stays private.
select ok(not has_function_privilege('anon', 'private.play_result_json(public.challenge_plays)', 'execute'),
          'anon cannot call the result helper directly');

select * from finish();
rollback;

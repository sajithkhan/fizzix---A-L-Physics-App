-- GU-02 · Play without installing (Screens 12 and 4, web)
-- AC1 Accepting starts the same questions in the same order, with a timer.
-- AC2 Only a nickname is entered: no phone number or sign-in.
-- AC3 Timer and score are worked out on the server, so the page cannot be used to cheat.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '+94770000001');
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001'::uuid, s.id, 91, '{"en":"Mechanics"}'
from public.subjects s where s.slug = 'physics';
-- Three questions; the correct option is always 2.
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || g)::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001'::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 3) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options, diagram_path)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, ('b0000000-0000-0000-0000-00000000000' || g)::uuid,
       1, 'Question ' || g, '["1","2","3","4","5"]',
       case when g = 1 then 'b0000000-0000-0000-0000-000000000001/diagram.png' end
from generate_series(1, 3) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, 2, '{"theory":"Secret why"}'
from generate_series(1, 3) g;

-- The challenger's set: questions 3, 1, 2 in that order.
insert into public.practice_sets (id, user_id, kind, unit_id)
values ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice',
        'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (set_id, position, question_id, version_id) values
  ('d0000000-0000-0000-0000-000000000001', 1, 'b0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003'),
  ('d0000000-0000-0000-0000-000000000001', 2, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000001', 3, 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002');
insert into public.challenges (token, set_id, user_id, unit_id, score, total, seconds, expires_at)
values ('AbCdEfGhIjKlMnOpQr_-12', 'd0000000-0000-0000-0000-000000000001',
        '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', 2, 3, 60,
        now() + interval '7 days');

-- The friend has no account: anon.
set local role anon;

-- AC2 ----------------------------------------------------------------------------------------
select throws_ok($$ select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', '  ') $$,
                 '22023', 'invalid_nickname', 'a nickname is needed');
select throws_ok($$ select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', 'A name that is far too long') $$,
                 '22023', 'invalid_nickname', 'at most 20 characters');
select throws_ok($$ select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', '077 123 4567') $$,
                 '22023', 'invalid_nickname', 'not a phone number');
select throws_ok($$ select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', '<b>x</b>') $$,
                 '22023', 'invalid_nickname', 'no markup or links');
select throws_ok($$ select public.start_challenge_play('ZzZzZzZzZzZzZzZzZzZzZz', 'Kavi') $$,
                 'P0002', 'unknown_challenge', 'an unknown link');

-- AC1 ----------------------------------------------------------------------------------------
create temp table p1 as select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', '  கவி  ') as p;
create temp table tok as select p ->> 'play_token' as t from p1;
select matches((select t from tok), '^[A-Za-z0-9_-]{22}$', 'a random play token for this browser');
select is((select p ->> 'nickname' from p1), 'கவி', 'the nickname, trimmed (Tamil is fine)');
select is(
  (select array_agg(e ->> 'stem' order by (e ->> 'position')::int) from p1, jsonb_array_elements(p -> 'items') e),
  array['Question 3', 'Question 1', 'Question 2'],
  'the same questions in the same order as the challenger'
);
select is(
  (select array_agg(distinct k order by k) from p1, jsonb_array_elements(p -> 'items') e, jsonb_object_keys(e) k),
  array['diagram_path', 'options', 'position', 'stem'],
  'questions only: no answer, explanation or id'
);
-- (Picture paths start with the question's random id, as on shared papers.)
select ok((select p::text !~ '(Secret|correct|c0000000|d0000000|1111)' from p1),
          'no explanation text, version, set or user id anywhere');
select is((select (p ->> 'time_limit_seconds')::int from p1), 360, 'a timer: 2 minutes a question');
select ok((select (p ->> 'seconds_left')::int between 355 and 360 from p1), 'starting at the full time');
select is((select p -> 'answers' from p1), '[]'::jsonb, 'nothing answered yet');
select is((select p ->> 'medium' from p1), 'ta', 'the questions'' medium');

-- Answers: saved, never marked.
select is(
  (select array_agg(k order by k) from jsonb_object_keys(
     public.save_challenge_answer((select t from tok), 1::smallint, 2::smallint)) k),
  array['saved', 'seconds_left'], 'a saved answer says nothing about being right'
);
select public.save_challenge_answer((select t from tok), 2::smallint, 4::smallint);
select lives_ok($$ select public.save_challenge_answer((select t from tok), 2::smallint, 2::smallint) $$,
                'an answer can be changed until the end');
select throws_ok($$ select public.save_challenge_answer((select t from tok), 4::smallint, 2::smallint) $$,
                 '22023', 'invalid_input', 'only the challenge''s questions');
select throws_ok($$ select public.save_challenge_answer((select t from tok), 1::smallint, 6::smallint) $$,
                 '22023', 'invalid_option', 'options are 1 to 5');
select throws_ok($$ select public.save_challenge_answer('ZzZzZzZzZzZzZzZzZzZzZz', 1::smallint, 2::smallint) $$,
                 'P0002', 'unknown_play', 'another token cannot answer');

-- A reload resumes the same play with its saved choices and the same clock.
select is(
  (select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', 'Someone else', (select t from tok)) -> 'answers'),
  '[{"position":1,"selected":2},{"position":2,"selected":2}]'::jsonb,
  'reopening with my token resumes my play'
);

-- AC3: the server's clock and score ---------------------------------------------------------
reset role;
update public.challenge_plays set started_at = now() - interval '95 seconds';
set local role anon;
create temp table r1 as select public.finish_challenge_play((select t from tok)) as r;
select is((select jsonb_build_object('nickname', r -> 'nickname', 'score', r -> 'score', 'total', r -> 'total') from r1),
          '{"nickname":"கவி","score":2,"total":3}'::jsonb, 'my score, counted from the keys');
select is((select (r ->> 'seconds')::int from r1), 95, 'my time, from the server''s clock');
select is(public.finish_challenge_play((select t from tok)), (select r from r1),
          'finishing again returns the same result');
select throws_ok($$ select public.save_challenge_answer((select t from tok), 3::smallint, 2::smallint) $$,
                 '22023', 'play_finished', 'no answers after the end');

-- Out of time: answers stop and the play ends at the limit.
create temp table p2 as select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', 'Late') as p;
reset role;
update public.challenge_plays set started_at = now() - interval '1 hour' where nickname = 'Late';
set local role anon;
select throws_ok($$ select public.save_challenge_answer((select p ->> 'play_token' from p2), 1::smallint, 2::smallint) $$,
                 '22023', 'time_up', 'the server stops answers when time is up');
select is((public.finish_challenge_play((select p ->> 'play_token' from p2)) ->> 'seconds')::int, 360,
          'time counts up to the limit only');
select is((select (p ->> 'finished')::boolean from (select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', 'x',
           (select p ->> 'play_token' from p2)) as p) z), true, 'a resumed play past its time shows as finished');

-- Pictures of a live challenge's questions can be shown.
reset role;
select ok(private.is_shared_question_image('b0000000-0000-0000-0000-000000000001/diagram.png'),
          'a live challenge''s pictures can be signed for the page');
select ok(not private.is_shared_question_image('b0000000-0000-0000-0000-000000000009/diagram.png'),
          'other pictures cannot');

-- Expired challenges cannot be started; plays are capped.
update public.challenges set expires_at = now() - interval '1 minute';
set local role anon;
select throws_ok($$ select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', 'Kavi') $$,
                 'P0002', 'challenge_expired', 'an expired challenge cannot be played');
reset role;
update public.challenges set expires_at = now() + interval '1 day';
update public.app_config set value = '2' where key = 'challenge_max_plays';
set local role anon;
select throws_ok($$ select public.start_challenge_play('AbCdEfGhIjKlMnOpQr_-12', 'Third') $$,
                 'P0429', 'rate_limited', 'a link cannot be used to flood plays');

-- Privacy -------------------------------------------------------------------------------------
reset role;
select ok(
  not has_table_privilege('anon', 'public.challenge_plays', 'select')
  and not has_table_privilege('authenticated', 'public.challenge_plays', 'select')
  and not has_table_privilege('anon', 'public.challenge_play_answers', 'insert')
  and not has_table_privilege('authenticated', 'public.challenge_play_answers', 'select'),
  'plays and answers are reached only through the functions'
);
select ok(
  not has_function_privilege('anon', 'private.finish_play(public.challenge_plays)', 'execute')
  and not has_function_privilege('anon', 'private.challenge_play(text)', 'execute')
  and not has_function_privilege('anon', 'private.play_json(public.challenge_plays)', 'execute'),
  'the helpers are not callable from the API'
);
select is((select count(*)::int from public.challenge_plays), 2, 'two plays stored');

select * from finish();
rollback;

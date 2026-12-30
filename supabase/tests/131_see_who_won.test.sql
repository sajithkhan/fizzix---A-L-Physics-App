-- ST-38 · See who won (Screen 13, app)
-- AC1 Higher score wins. If scores are equal, the faster time wins.
-- AC2 Both scores and times side by side, the winner marked, and the XP my set earned.
-- AC3 I am told when a friend finishes my challenge (new results until I look).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001'::uuid, s.id, 91, '{"en":"Mechanics","ta":"பொறிமுறை"}'
from public.subjects s where s.slug = 'physics';
insert into public.practice_sets (id, user_id, kind, unit_id) values
  ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice',
   'a0000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'practice',
   'a0000000-0000-0000-0000-000000000001');
insert into public.set_results (set_id, user_id, correct, total, seconds, stars, correct_xp, speed_xp)
values ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 7, 10, 200, 2, 70, 8);
-- My challenge: 7 / 10 in 200 s. Someone else's challenge too.
insert into public.challenges (id, token, set_id, user_id, unit_id, score, total, seconds, expires_at) values
  ('e0000000-0000-0000-0000-000000000001', 'AbCdEfGhIjKlMnOpQr_-12', 'd0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', 7, 10, 200, now() + interval '7 days'),
  ('e0000000-0000-0000-0000-000000000002', 'ZyXwVuTsRqPoNmLkJi_-34', 'd0000000-0000-0000-0000-000000000002',
   '22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000001', 5, 10, 100, now() + interval '7 days');
insert into public.challenge_plays (challenge_id, play_token, nickname, started_at, time_limit_seconds, finished_at, score, seconds) values
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaaaaaaaaaaaaaaa1', 'Kavi', now() - interval '1 hour', 1200, now() - interval '50 minutes', 8, 300),
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaaaaaaaaaaaaaaa2', 'Nila', now() - interval '1 hour', 1200, now() - interval '40 minutes', 6, 100),
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaaaaaaaaaaaaaaa3', 'Ravi', now() - interval '1 hour', 1200, now() - interval '30 minutes', 7, 150),
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaaaaaaaaaaaaaaa4', 'Mala', now() - interval '1 hour', 1200, now() - interval '20 minutes', 7, 250),
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaaaaaaaaaaaaaaa5', 'Sena', now() - interval '1 hour', 1200, now() - interval '10 minutes', 7, 200),
  -- Still playing: not a result yet.
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaaaaaaaaaaaaaaa6', 'Busy', now(), 1200, null, null, null),
  ('e0000000-0000-0000-0000-000000000002', 'aaaaaaaaaaaaaaaaaaaaa7', 'Other', now() - interval '1 hour', 1200, now(), 1, 50);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table m1 as select public.get_my_challenges() as j;
create temp table c1 as select j -> 'challenges' -> 0 as c from m1;
create temp table res as
select r ->> 'nickname' as nick, r ->> 'outcome' as outcome, r from c1, jsonb_array_elements(c -> 'results') r;

-- AC1 ----------------------------------------------------------------------------------------
select is((select outcome from res where nick = 'Kavi'), 'lost', 'a friend with a higher score beats me');
select is((select outcome from res where nick = 'Nila'), 'won', 'a lower score loses, even if faster');
select is((select outcome from res where nick = 'Ravi'), 'lost', 'equal scores: the faster friend wins');
select is((select outcome from res where nick = 'Mala'), 'won', 'equal scores: I was faster');
select is((select outcome from res where nick = 'Sena'), 'draw', 'equal score and time is a draw');

-- AC2 ----------------------------------------------------------------------------------------
select is((select jsonb_array_length(j -> 'challenges') from m1), 1, 'only my own challenges');
select is((select c - 'results' - 'id' - 'created_at' - 'expires_at' - 'unit_id' - 'unit_position' from c1),
          '{"unit":{"en":"Mechanics","ta":"பொறிமுறை"},"score":7,"total":10,"seconds":200,"xp":78,"expired":false}'::jsonb,
          'my score, time, unit and the XP my set earned');
select is((select r - 'finished_at' from res where nick = 'Kavi'),
          '{"nickname":"Kavi","score":8,"seconds":300,"outcome":"lost","new":true}'::jsonb,
          'each friend: nickname, score and time');
select is((select array_agg(nick) from res), array['Sena', 'Mala', 'Ravi', 'Nila', 'Kavi'],
          'finished plays only, newest first');
select ok((select c::text from c1) !~ 'play_token|aaaaaaaa|AbCdEf', 'no play or challenge tokens');

-- AC3 ----------------------------------------------------------------------------------------
select is((select (j ->> 'new_results')::int from m1), 5, 'five friends finished since I last looked');
select is(public.mark_challenge_results_seen(), '{"seen":true}'::jsonb, 'I looked');
select is((public.get_my_challenges() ->> 'new_results')::int, 0, 'nothing new after looking');
reset role;
update public.challenge_plays set finished_at = now() + interval '1 second', score = 9, seconds = 120
where nickname = 'Busy';
set local role authenticated;
select is((public.get_my_challenges() ->> 'new_results')::int, 1, 'a friend who finishes later is new');

-- Access -------------------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$ select public.get_my_challenges() $$, '42501', null, 'anon cannot list challenges');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.get_my_challenges() $$, '28000', 'not_authenticated', 'signed in only');

select * from finish();
rollback;

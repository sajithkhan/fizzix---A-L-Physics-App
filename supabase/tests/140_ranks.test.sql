-- ST-63 · Ranks and monthly seasons (Screen 16, ADR-0057).
-- AC1 Ranks Bronze, Silver, Gold, Diamond, Newton. Points from correct answers, harder
--     questions, Fizzle and challenge wins, all counted on the server.
-- AC2 A season is one calendar month. At a new season everyone drops one rank.
-- AC3 My rank badge shows on my profile and on challenge and share cards.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003');
update public.profiles set display_name = 'Kavi Raj' where id = '11111111-1111-1111-1111-111111111111';

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"ta":"சோதனை"}'
from public.subjects s where s.slug = 'physics';
-- A level 3 question, live, today's Fizzle.
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000001', s.id, 'a0000000-0000-0000-0000-000000000001', 'ta', 3, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 'A hard question', '["1","2","3","4","5"]');
insert into public.question_keys (version_id, correct_option, explanation)
values ('c0000000-0000-0000-0000-000000000001', 2, '{}');
update public.questions set status = 'live', live_version_id = 'c0000000-0000-0000-0000-000000000001'
where id = 'b0000000-0000-0000-0000-000000000001';
insert into public.fizzles (day, locale_code, question_id, version_id)
values (private.fizzle_day(), 'ta', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');

-- Who may use it --------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.get_my_rank()', 'execute')
  and has_function_privilege('authenticated', 'public.get_my_rank()', 'execute')
  and not has_function_privilege('authenticated', 'private.award_rank_points(uuid, text, uuid, integer)', 'execute'),
  'only a signed-in student reads their rank; nobody awards points by hand'
);
select ok(
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.rank_tiers'::regclass,
    'public.rank_seasons'::regclass, 'public.rank_points'::regclass)),
  'every rank table has row level security'
);
select is((select array_agg(name order by position) from public.rank_tiers),
  array['Bronze', 'Silver', 'Gold', 'Diamond', 'Newton'], 'five ranks, lowest first');

-- A new student starts at Bronze -----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select set_config('t.r', public.get_my_rank()::text, true);
select is((current_setting('t.r')::jsonb ->> 'points')::int, 0, 'no points yet');
select is(current_setting('t.r')::jsonb #>> '{tier,name}', 'Bronze', 'a new student is Bronze');
select is(current_setting('t.r')::jsonb #>> '{next,name}', 'Silver', 'Silver is next');
select is((current_setting('t.r')::jsonb #>> '{next,min_points}')::int, 300, 'at 300 points');
select ok((current_setting('t.r')::jsonb ->> 'days_left')::int between 1 and 31, 'days left in the season');
select is(current_setting('t.r')::jsonb -> 'rules',
  '{"correct":10,"hard":5,"fizzle":20,"challenge_win":30}'::jsonb, 'how points are earned');
select is(current_setting('t.r')::jsonb ->> 'season',
  to_char(date_trunc('month', now() at time zone 'Asia/Colombo'), 'YYYY-MM-DD'), 'the season is this Colombo month');

-- Points from answers and the Fizzle ------------------------------------------------------------
select public.start_fizzle();
select public.answer_fizzle(2::smallint);
reset role;
select is(
  (select array_agg(source || ':' || points order by source) from public.rank_points
   where user_id = '11111111-1111-1111-1111-111111111111'),
  array['answer:15', 'fizzle:20'],
  'a right level 3 answer gives 10 + 5, a right Fizzle 20 more'
);
set local role authenticated;
select is((public.get_my_rank() ->> 'points')::int, 35, 'my season total');

-- A wrong answer gives nothing.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select public.start_fizzle();
select public.answer_fizzle(1::smallint);
select is((public.get_my_rank() ->> 'points')::int, 0, 'a wrong answer gives no points');
reset role;

-- Challenge wins --------------------------------------------------------------------------------
insert into public.practice_sets (id, user_id) values
  ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111'),
  ('d0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111');
insert into public.challenges (id, token, set_id, user_id, score, total, seconds, expires_at) values
  ('e0000000-0000-0000-0000-000000000001', 'AAAAAAAAAAAAAAAAAAAAA1', 'd0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111', 8, 10, 100, now() + interval '7 days'),
  ('e0000000-0000-0000-0000-000000000002', 'AAAAAAAAAAAAAAAAAAAAA2', 'd0000000-0000-0000-0000-000000000002',
   '11111111-1111-1111-1111-111111111111', 8, 10, 100, now() + interval '7 days');
insert into public.challenge_plays (id, challenge_id, play_token, nickname, time_limit_seconds) values
  ('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'BBBBBBBBBBBBBBBBBBBBB1', 'A', 1200),
  ('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'BBBBBBBBBBBBBBBBBBBBB2', 'B', 1200),
  ('f0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000002', 'BBBBBBBBBBBBBBBBBBBBB3', 'C', 1200);
update public.challenge_plays set finished_at = now(), score = 9, seconds = 90
where id = 'f0000000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.rank_points where source = 'challenge_win'), 0,
  'a friend who beats me gives me nothing');
update public.challenge_plays set finished_at = now(), score = 8, seconds = 120
where id = 'f0000000-0000-0000-0000-000000000001';
update public.challenge_plays set finished_at = now(), score = 2, seconds = 300
where id = 'f0000000-0000-0000-0000-000000000002';
select is(
  (select array_agg(points) from public.rank_points where source = 'challenge_win'),
  array[30], 'a friend behind me is a win: 30 points, once per challenge'
);
update public.app_config set value = '1' where key = 'rank_challenge_wins_per_day';
update public.challenge_plays set finished_at = null where id = 'f0000000-0000-0000-0000-000000000003';
update public.challenge_plays set finished_at = now(), score = 1, seconds = 90
where id = 'f0000000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.rank_points where source = 'challenge_win'), 1,
  'and only a few wins count each day');

-- Seasons: everyone drops one rank ---------------------------------------------------------------
-- Student 3 ended last month on 1,600 points (Diamond).
insert into public.rank_seasons (user_id, season, start_points)
values ('33333333-3333-3333-3333-333333333333', (private.rank_season() - interval '1 month')::date, 1600);
select is(private.season_start_points('33333333-3333-3333-3333-333333333333', private.rank_season()), 800,
  'Diamond last season starts this season at the bottom of Gold');
select is(private.season_start_points('33333333-3333-3333-3333-333333333333', (private.rank_season() + interval '1 month')::date), 300,
  'a season missed drops one more rank');
select is(private.season_start_points('33333333-3333-3333-3333-333333333333', (private.rank_season() + interval '9 months')::date), 0,
  'never below Bronze');
select is(private.rank_badge('33333333-3333-3333-3333-333333333333') ->> 'name', 'Gold',
  'the badge shows this season''s rank before the student comes back');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select is(public.get_my_rank() #>> '{tier,name}', 'Gold', 'and so does my rank screen');
reset role;

-- The rank on challenge and share cards -----------------------------------------------------------
set local role anon;
select is(public.get_challenge('AAAAAAAAAAAAAAAAAAAAA1') -> 'sender_rank',
  '{"slug":"bronze","name":"Bronze","colour":"#C2410C"}'::jsonb, 'the challenge card shows my rank');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select set_config('t.token', regexp_replace(public.share_fizzle() ->> 'url', '^.*/f/', ''), true);
reset role;
set local role anon;
select is(public.get_fizzle_share(current_setting('t.token')) #>> '{sender_rank,name}', 'Bronze',
  'so does my Fizzle share card');
reset role;
select ok(
  not exists (select 1 from information_schema.role_table_grants
              where table_name in ('rank_points', 'rank_seasons') and grantee in ('anon', 'authenticated')),
  'points and seasons are read only through the functions'
);

select * from finish();
rollback;

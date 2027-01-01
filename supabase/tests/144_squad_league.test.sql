-- ST-67 · Weekly squad league (ADR-0061).
-- AC1 A weekly table ranks squads by their best-10 average across practice, Fizzle and
--     battles, filtered by medium.
-- AC2 The top 3 squads get a badge for that week.
-- AC3 Squads have no chat: members can react with fixed cheers only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Squad A (Tamil): 1 captain, 2, 3. Squad B (Tamil): 4. Squad Z (Tamil): 5, no points.
-- Squad S (Sinhala): 7. User 6 is in no squad.
insert into auth.users (id, phone)
select ('0000000' || n || '-0000-0000-0000-000000000000')::uuid, '+9477000000' || n
from generate_series(1, 7) n;
update public.profiles p set username = 'user_' || left(p.id::text, 8), locale_code = 'ta'
where p.id::text like '0000000_-0000-0000-0000-000000000000';
update public.profiles set locale_code = 'si' where id = '00000007-0000-0000-0000-000000000000';
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
select id, 'play', 'monthly', 'active', now() + interval '30 days', 'ref-' || id
from public.profiles where id::text like '0000000_-0000-0000-0000-000000000000';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select set_config('t.a', public.create_squad('Physics Pandas', null) #>> '{squad,code}', true);
select set_config('request.jwt.claims', '{"sub":"00000002-0000-0000-0000-000000000000"}', true);
select public.join_squad(current_setting('t.a'));
select set_config('request.jwt.claims', '{"sub":"00000003-0000-0000-0000-000000000000"}', true);
select public.join_squad(current_setting('t.a'));
select set_config('request.jwt.claims', '{"sub":"00000004-0000-0000-0000-000000000000"}', true);
select public.create_squad('Newton Ninjas', null);
select set_config('request.jwt.claims', '{"sub":"00000005-0000-0000-0000-000000000000"}', true);
select public.create_squad('Zero Zebras', null);
select set_config('request.jwt.claims', '{"sub":"00000007-0000-0000-0000-000000000000"}', true);
select public.create_squad('Sinhala Stars', null);
reset role;

-- Everyone joined a month ago, except that user 2 joined 10 minutes ago.
update public.squad_members set joined_at = now() - interval '30 days';
update public.squad_members set joined_at = now() - interval '10 minutes'
where user_id = '00000002-0000-0000-0000-000000000000';

-- Points at a given moment (rank points are what answers, the Fizzle and challenges award).
create function pg_temp.points(p_user int, p_source text, p_points int, p_at timestamptz)
returns void language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  perform private.award_rank_points(('0000000' || p_user || '-0000-0000-0000-000000000000')::uuid,
                                    p_source, v_id, p_points);
  update public.rank_points set created_at = p_at where source_id = v_id;
end $$;

-- Last week: B 300, A 120 (user 1). This week: A = 100 (1) + 50 (2) + 0 (3); B = 200 (4).
select pg_temp.points(4, 'answer', 300, private.league_week_start(private.league_week(now()) - 7) + interval '1 day');
select pg_temp.points(1, 'answer', 120, private.league_week_start(private.league_week(now()) - 7) + interval '2 days');
select pg_temp.points(1, 'answer', 80, greatest(private.league_week_start(private.league_week(now())), now() - interval '1 minute'));
select pg_temp.points(1, 'fizzle', 20, greatest(private.league_week_start(private.league_week(now())), now() - interval '1 minute'));
select pg_temp.points(2, 'answer', 50, now() - interval '1 minute');
select pg_temp.points(4, 'answer', 200, greatest(private.league_week_start(private.league_week(now())), now() - interval '1 minute'));
select pg_temp.points(7, 'answer', 40, greatest(private.league_week_start(private.league_week(now())), now() - interval '1 minute'));
-- Not counted: user 2's points from before joining, challenge wins, last week's points.
select pg_temp.points(2, 'answer', 500, now() - interval '20 minutes');
select pg_temp.points(3, 'challenge_win', 30, now() - interval '1 minute');
select pg_temp.points(3, 'answer', 700, private.league_week_start(private.league_week(now())) - interval '8 days');

-- Who may use it --------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.get_squad_league(text)', 'execute')
  and not has_function_privilege('anon', 'public.cheer_squad(text)', 'execute')
  and has_function_privilege('authenticated', 'public.get_squad_league(text)', 'execute')
  and has_function_privilege('authenticated', 'public.cheer_squad(text)', 'execute'),
  'the league is for signed-in students only');
select ok(
  not has_table_privilege('authenticated', 'public.squad_cheers', 'select')
  and not has_table_privilege('authenticated', 'public.squad_league_badges', 'select'),
  'cheers and badges are read only through the functions');

-- AC1 the table ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000003-0000-0000-0000-000000000000"}', true);
select set_config('t.l', public.get_squad_league()::text, true);
select is(current_setting('t.l')::jsonb ->> 'locale', 'ta', 'the default medium is my squad''s');
select is(current_setting('t.l')::jsonb ->> 'best_of', '10', 'the best 10 members count');
select is((current_setting('t.l')::jsonb -> 'rows' -> 0) ->> 'name', 'Newton Ninjas', 'first: the best average');
select is((current_setting('t.l')::jsonb -> 'rows' -> 0 ->> 'score')::numeric, 20.0,
  'a squad of one scores its points / 10 (empty places count as 0)');
select is((current_setting('t.l')::jsonb -> 'rows' -> 1 ->> 'score')::numeric, 15.0,
  'answers and the Fizzle count; points from before joining, challenge wins and last week do not');
select is((current_setting('t.l')::jsonb -> 'rows' -> 1 ->> 'is_mine')::boolean, true, 'my squad is marked');
select is(jsonb_array_length(current_setting('t.l')::jsonb -> 'rows'), 2,
  'squads with no points this week and other mediums are left out');
select is(current_setting('t.l')::jsonb #>> '{squad,place}', '2', 'my squad''s place');
select is((current_setting('t.l')::jsonb #>> '{squad,score}')::numeric, 15.0, 'my squad''s score');
select ok((current_setting('t.l')::jsonb ->> 'ends_at')::timestamptz > now()
  and (current_setting('t.l')::jsonb ->> 'ends_at')::timestamptz <= now() + interval '7 days',
  'the week ends within 7 days');
select ok(current_setting('t.l')::jsonb::text not like '%0000000%', 'no ids of squads or students');

select set_config('t.s', public.get_squad_league('si')::text, true);
select is((current_setting('t.s')::jsonb -> 'rows' -> 0) ->> 'name', 'Sinhala Stars', 'the Sinhala table');
select is(current_setting('t.s')::jsonb #>> '{squad,in_this_medium}', 'false',
  'my squad is not in another medium''s table');
select throws_ok($$ select public.get_squad_league('xx') $$, '22023', 'unknown_locale', 'unknown medium');

select set_config('request.jwt.claims', '{"sub":"00000006-0000-0000-0000-000000000000"}', true);
select is(public.get_squad_league() -> 'squad', 'null'::jsonb, 'no squad: the table, without my squad');
reset role;

update public.app_config set value = '1' where key = 'squad_league_best_of';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000003-0000-0000-0000-000000000000"}', true);
select is((public.get_squad_league() #>> '{squad,score}')::numeric, 100.0, 'best_of comes from app_config');
reset role;
update public.app_config set value = '10' where key = 'squad_league_best_of';

-- AC2 badges for last week's top 3 --------------------------------------------------------------
select is((current_setting('t.l')::jsonb -> 'last_week' -> 0) ->> 'name', 'Newton Ninjas', 'last week''s winner');
select is((current_setting('t.l')::jsonb -> 'last_week' -> 1 ->> 'score')::numeric, 12.0, 'last week''s second');
select is(current_setting('t.l')::jsonb #>> '{squad,badges,0,place}', '2', 'my squad keeps its badge');
select is((select count(*)::int from public.squad_league_badges), 2, 'the week is settled once');

-- AC3 cheers, no chat ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000003-0000-0000-0000-000000000000"}', true);
select is(public.cheer_squad('fire'), '{"counts": {"clap": 0, "fire": 1, "trophy": 0}, "mine": ["fire"]}'::jsonb,
  'a cheer counts');
select is(public.cheer_squad('fire') #>> '{counts,fire}', '0', 'a second tap takes it back');
select throws_ok($$ select public.cheer_squad('hello there') $$, '22023', 'invalid_input', 'only the fixed cheers');
select set_config('request.jwt.claims', '{"sub":"00000006-0000-0000-0000-000000000000"}', true);
select throws_ok($$ select public.cheer_squad('clap') $$, 'P0002', 'not_in_squad', 'only members cheer');
reset role;

select * from finish();
rollback;

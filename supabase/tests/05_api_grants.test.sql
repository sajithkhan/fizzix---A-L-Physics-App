-- ADR-0017: API roles get exactly the table privileges written in the migrations, the same
-- on local, CI and hosted projects. Hosted projects grant nothing by default, so anything
-- missing here breaks the app in staging and production.
begin;
create extension if not exists pgtap with schema extensions;
select plan(83);

-- Public reference data: read-only for everyone.
select table_privs_are('public', t, 'anon', array['SELECT'], t || ': anon may only read')
  from unnest(array['brand_config', 'locales', 'subjects', 'units', 'topics', 'app_config',
                    'feature_flags']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT'], t || ': students only read')
  from unnest(array['brand_config', 'locales', 'subjects', 'units', 'topics']) t;
select table_privs_are('public', t, 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
                       t || ': admin-managed through RLS')
  from unnest(array['app_config', 'feature_flags']) t;

-- A student's own rows.
select table_privs_are('public', t, 'authenticated', array['SELECT'], t || ': read own rows')
  from unnest(array['profiles', 'consents', 'subscriptions', 'audit_log', 'practice_sets',
                    'practice_set_items', 'attempts']) t;
select table_privs_are('public', 'paper_answers', 'authenticated', array['SELECT'],
                       'paper_answers: read own, written only by save_paper_answer');
select table_privs_are('public', 'paper_answers', 'anon', array[]::text[],
                       'paper_answers: nothing for anon');
select table_privs_are('public', 'paper_shares', 'authenticated', array['SELECT'],
                       'paper_shares: read own, made only by create_paper_share');
select table_privs_are('public', 'paper_shares', 'anon', array[]::text[],
                       'paper_shares: nothing for anon');
select table_privs_are('public', 'set_results', 'authenticated', array['SELECT'],
                       'set_results: read own, written only by finish_practice_set');
select table_privs_are('public', 'set_results', 'anon', array[]::text[],
                       'set_results: nothing for anon');
select table_privs_are('public', 'challenges', 'authenticated', array['SELECT'],
                       'challenges: read own, made only by create_challenge');
select table_privs_are('public', 'challenges', 'anon', array[]::text[],
                       'challenges: nothing for anon');
select table_privs_are('public', t, r, array[]::text[], t || ': only through the play functions')
  from unnest(array['challenge_plays', 'challenge_play_answers']) t, unnest(array['anon']) r;
select table_privs_are('public', t, 'authenticated', array[]::text[], t || ': nothing for students')
  from unnest(array['challenge_plays', 'challenge_play_answers']) t;
select table_privs_are('public', 'daily_history', 'authenticated', array['SELECT'],
                       'daily_history: read own, written only by the nightly job');
select table_privs_are('public', 'daily_history', 'anon', array[]::text[],
                       'daily_history: nothing for anon');
select table_privs_are('public', 'daily_targets', 'authenticated',
                       array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'daily_targets: own targets');
select table_privs_are('public', 'error_reports', 'authenticated', array['SELECT', 'UPDATE'],
                       'error_reports: read and update through RLS');
select column_privs_are('public', 'profiles', 'username', 'authenticated', array['SELECT', 'UPDATE'],
                        'profiles: students may edit their own username');
select column_privs_are('public', 'profiles', 'role', 'authenticated', array['SELECT'],
                        'profiles: students cannot change their role');

-- Content.
select table_privs_are('public', 'questions', 'authenticated',
                       array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'questions: through RLS');
select table_privs_are('public', t, 'authenticated', array['SELECT', 'INSERT'],
                       t || ': versions are never edited in place')
  from unnest(array['question_versions', 'question_keys', 'explanation_audio']) t;
select table_privs_are('public', 'past_papers', 'authenticated', array['SELECT'],
                       'past_papers: staff read through RLS, the pipeline writes');
select table_privs_are('public', 'past_papers', 'anon', array[]::text[], 'past_papers: nothing for anon');
select table_privs_are('public', 'review_items', 'authenticated', array['SELECT'],
                       'review_items: staff read through RLS, written only by the review functions');
select table_privs_are('public', 'review_items', 'anon', array[]::text[], 'review_items: nothing for anon');
select table_privs_are('public', 'glossary_terms', 'authenticated', array['SELECT'],
                       'glossary_terms: staff read through RLS, admins write through functions');
select table_privs_are('public', 'glossary_terms', 'anon', array[]::text[], 'glossary_terms: nothing for anon');
select table_privs_are('public', 'fizzles', 'authenticated', array[]::text[], 'fizzles: read only through get_fizzle');
select table_privs_are('public', 'fizzles', 'anon', array[]::text[], 'fizzles: nothing for anon');
select table_privs_are('public', 'fizzle_plays', 'authenticated', array[]::text[], 'fizzle_plays: only through the Fizzle functions');
select table_privs_are('public', 'fizzle_plays', 'anon', array[]::text[], 'fizzle_plays: nothing for anon');
select table_privs_are('public', 'question_contexts', 'authenticated', array['SELECT'], 'question_contexts: staff read through RLS');
select table_privs_are('public', 'question_contexts', 'anon', array[]::text[], 'question_contexts: nothing for anon');
select table_privs_are('public', 'blocked_names', 'authenticated', array['SELECT'], 'blocked_names: staff read through RLS, admins write through functions');
select table_privs_are('public', 'blocked_names', 'anon', array[]::text[], 'blocked_names: nothing for anon');
select table_privs_are('public', 'rank_tiers', 'authenticated', array['SELECT'], 'rank_tiers: reference data');
select table_privs_are('public', 'rank_tiers', 'anon', array['SELECT'], 'rank_tiers: reference data for the web cards');
select table_privs_are('public', 'rank_seasons', 'authenticated', array[]::text[], 'rank_seasons: only through get_my_rank');
select table_privs_are('public', 'rank_seasons', 'anon', array[]::text[], 'rank_seasons: nothing for anon');
select table_privs_are('public', 'rank_points', 'authenticated', array[]::text[], 'rank_points: only through get_my_rank');
select table_privs_are('public', 'rank_points', 'anon', array[]::text[], 'rank_points: nothing for anon');
select table_privs_are('public', 'squads', 'authenticated', array[]::text[], 'squads: only through the squad functions');
select table_privs_are('public', 'squads', 'anon', array[]::text[], 'squads: nothing for anon');
select table_privs_are('public', 'squad_members', 'authenticated', array[]::text[], 'squad_members: only through the squad functions');
select table_privs_are('public', 'squad_members', 'anon', array[]::text[], 'squad_members: nothing for anon');
select table_privs_are('public', 'squad_battles', 'authenticated', array[]::text[], 'squad_battles: only through the battle functions');
select table_privs_are('public', 'squad_battles', 'anon', array[]::text[], 'squad_battles: nothing for anon');
select table_privs_are('public', 'squad_battle_items', 'authenticated', array[]::text[], 'squad_battle_items: only through the battle functions');
select table_privs_are('public', 'squad_battle_items', 'anon', array[]::text[], 'squad_battle_items: nothing for anon');
select table_privs_are('public', 'squad_battle_plays', 'authenticated', array[]::text[], 'squad_battle_plays: only through the battle functions');
select table_privs_are('public', 'squad_battle_plays', 'anon', array[]::text[], 'squad_battle_plays: nothing for anon');
select table_privs_are('public', 'squad_league_weeks', 'authenticated', array[]::text[], 'squad_league_weeks: only through the league functions');
select table_privs_are('public', 'squad_league_weeks', 'anon', array[]::text[], 'squad_league_weeks: nothing for anon');
select table_privs_are('public', 'squad_league_badges', 'authenticated', array[]::text[], 'squad_league_badges: only through the league functions');
select table_privs_are('public', 'squad_league_badges', 'anon', array[]::text[], 'squad_league_badges: nothing for anon');
select table_privs_are('public', 'squad_cheers', 'authenticated', array[]::text[], 'squad_cheers: only through the league functions');
select table_privs_are('public', 'squad_cheers', 'anon', array[]::text[], 'squad_cheers: nothing for anon');
select table_privs_are('public', 'mistakes', 'authenticated', array[]::text[], 'mistakes: only through the review functions');
select table_privs_are('public', 'mistakes', 'anon', array[]::text[], 'mistakes: nothing for anon');

-- Nothing that ignores RLS, and nothing for anon beyond reference data.
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated')
      and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')),
  0, 'no TRUNCATE, TRIGGER or REFERENCES for API roles'
);

-- A table created later gets nothing until its migration grants it.
create table public.grants_probe (id int primary key);
select ok(
  not has_table_privilege('authenticated', 'public.grants_probe', 'select')
    and not has_table_privilege('anon', 'public.grants_probe', 'select')
    and has_table_privilege('service_role', 'public.grants_probe', 'select'),
  'new tables are closed to API roles by default, open to service_role'
);

select * from finish();
rollback;

-- ST-66 · Squad vs squad battle (ADR-0060).
-- AC1 The captain enters the other squad's code and picks a unit.
-- AC2 Both squads get the same 10 questions, open for 24 hours.
-- AC3 Each member plays once. Timers and scores are counted on the server.
-- AC4 A squad's score is the average of its best 10 members.
-- AC5 When the battle closes, both squads see the result.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Squad A: captain 1 + members 2, 3. Squad B: captain 4 + member 5. Squad S is Sinhala.
insert into auth.users (id, phone)
select ('0000000' || n || '-0000-0000-0000-000000000000')::uuid, '+9477000000' || n
from generate_series(1, 7) n;
update public.profiles p set username = 'user_' || left(p.id::text, 8), locale_code = 'ta'
where p.id::text like '0000000_-0000-0000-0000-000000000000';
update public.profiles set locale_code = 'si' where id = '00000006-0000-0000-0000-000000000000';
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
select id, 'play', 'monthly', 'active', now() + interval '30 days', 'ref-' || id
from public.profiles where id::text like '0000000_-0000-0000-0000-000000000000';

-- A unit with 12 live Tamil questions (answer: option 2) and one with 3.
insert into public.units (id, subject_id, position, names)
select ('a000000' || u || '-0000-0000-0000-000000000000')::uuid, s.id, 90 + u,
       jsonb_build_object('ta', 'அலகு ' || u, 'si', 'ඒකකය ' || u, 'en', 'Unit ' || u)
from public.subjects s, generate_series(1, 2) u where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid, s.id,
       case when g <= 12 then 'a0000001-0000-0000-0000-000000000000'::uuid
            else 'a0000002-0000-0000-0000-000000000000'::uuid end, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 15) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid,
       ('b00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid, 1,
       'Question ' || g, '["1","2","3","4","5"]'
from generate_series(1, 15) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid, 2,
       jsonb_build_object('theory', 'SECRET')
from generate_series(1, 15) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id and q.id::text like 'b00000%';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select set_config('t.a', public.create_squad('Physics Pandas', null) #>> '{squad,code}', true);
select set_config('request.jwt.claims', '{"sub":"00000002-0000-0000-0000-000000000000"}', true);
select public.join_squad(current_setting('t.a'));
select set_config('request.jwt.claims', '{"sub":"00000003-0000-0000-0000-000000000000"}', true);
select public.join_squad(current_setting('t.a'));
select set_config('request.jwt.claims', '{"sub":"00000004-0000-0000-0000-000000000000"}', true);
select set_config('t.b', public.create_squad('Newton Ninjas', null) #>> '{squad,code}', true);
select set_config('request.jwt.claims', '{"sub":"00000005-0000-0000-0000-000000000000"}', true);
select public.join_squad(current_setting('t.b'));
select set_config('request.jwt.claims', '{"sub":"00000006-0000-0000-0000-000000000000"}', true);
select set_config('t.s', public.create_squad('Sinhala Stars', null) #>> '{squad,code}', true);
reset role;

-- Who may use it --------------------------------------------------------------------------------
select ok(
  (select bool_and(relrowsecurity) from pg_class where oid in
    ('public.squad_battles'::regclass, 'public.squad_battle_items'::regclass, 'public.squad_battle_plays'::regclass)),
  'the battle tables have row level security'
);
select ok(
  not has_table_privilege('authenticated', 'public.squad_battles', 'select')
  and not has_table_privilege('authenticated', 'public.squad_battle_items', 'select')
  and not has_table_privilege('authenticated', 'public.squad_battle_plays', 'select')
  and not has_function_privilege('anon', 'public.create_squad_battle(text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.play_squad_battle(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_squad_battles()', 'execute'),
  'battles only through the functions, for signed-in students'
);
select is((select locale_code from public.squads where code = current_setting('t.s')), 'si',
  'a squad takes its creator''s medium');

-- AC1: the captain challenges by code and unit --------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000002-0000-0000-0000-000000000000"}', true);
select throws_ok(format($$ select public.create_squad_battle(%L, 'a0000001-0000-0000-0000-000000000000') $$, current_setting('t.b')),
  '42501', 'not_captain', 'only the captain starts a battle');
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select throws_ok($$ select public.create_squad_battle('ZZZZZZ', 'a0000001-0000-0000-0000-000000000000') $$,
  'P0002', 'unknown_squad', 'an unknown code is refused');
select throws_ok(format($$ select public.create_squad_battle(%L, 'a0000001-0000-0000-0000-000000000000') $$, current_setting('t.a')),
  '22023', 'own_squad', 'a squad cannot battle itself');
select throws_ok(format($$ select public.create_squad_battle(%L, 'a0000001-0000-0000-0000-000000000000') $$, current_setting('t.s')),
  '22023', 'other_medium', 'both squads must share a medium');
select throws_ok(format($$ select public.create_squad_battle(%L, 'a0000002-0000-0000-0000-000000000000') $$, current_setting('t.b')),
  'P0002', 'no_questions', 'a unit without 10 live questions cannot be used');
reset role;
select ok(not exists (select 1 from public.squad_battles), 'a refused battle leaves nothing behind');
set local role authenticated;

select set_config('t.battle', public.create_squad_battle(lower(current_setting('t.b')), 'a0000001-0000-0000-0000-000000000000')::text, true);
select set_config('t.id', current_setting('t.battle')::jsonb->>'id', true);
select is(current_setting('t.battle')::jsonb->>'total', '10', 'AC2: ten questions');
select is(current_setting('t.battle')::jsonb #>> '{unit,en}', 'Unit 1', 'the unit picked');
select ok(current_setting('t.battle')::jsonb->>'open' = 'true' and current_setting('t.battle')::jsonb->>'final' = 'false',
  'the battle is open');
select ok((current_setting('t.battle')::jsonb->>'closes_at')::timestamptz between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute',
  'AC2: it is open for 24 hours');
select is(current_setting('t.battle')::jsonb #>> '{us,name}', 'Physics Pandas', 'our side');
select is(current_setting('t.battle')::jsonb #>> '{them,name}', 'Newton Ninjas', 'their side');
select throws_ok(format($$ select public.create_squad_battle(%L, 'a0000001-0000-0000-0000-000000000000') $$, current_setting('t.b')),
  '23505', 'battle_open', 'one open battle at a time between two squads');

-- The other squad sees it too.
select set_config('request.jwt.claims', '{"sub":"00000005-0000-0000-0000-000000000000"}', true);
select is(public.get_squad_battles() #>> '{battles,0,id}', current_setting('t.id'), 'AC2: the other squad sees the battle');
select is(public.get_squad_battles() #>> '{battles,0,challenged_by_us}', 'false', 'as the challenged side');
select set_config('request.jwt.claims', '{"sub":"00000007-0000-0000-0000-000000000000"}', true);
select throws_ok(format($$ select public.play_squad_battle(%L) $$, current_setting('t.id')),
  'P0002', 'unknown_battle', 'a student in neither squad cannot play');

-- AC3: each member plays once, on the server's clock --------------------------------------------
-- Member 2 answers 8 right; member 3 answers 5 right; captain 1 answers 10 right.
create temporary table plays (uid uuid, right_answers int);
insert into plays values
  ('00000001-0000-0000-0000-000000000000', 10),
  ('00000002-0000-0000-0000-000000000000', 8),
  ('00000003-0000-0000-0000-000000000000', 5),
  ('00000004-0000-0000-0000-000000000000', 6),
  ('00000005-0000-0000-0000-000000000000', 7);
grant all on plays to authenticated;

select set_config('request.jwt.claims', '{"sub":"00000002-0000-0000-0000-000000000000"}', true);
select set_config('t.set2', public.play_squad_battle(current_setting('t.id')::uuid)->>'set_id', true);
select is(public.play_squad_battle(current_setting('t.id')::uuid)->>'set_id', current_setting('t.set2'),
  'playing again returns the same play (resume), not a second one');
select set_config('t.sit', public.start_model_paper(current_setting('t.set2')::uuid)::text, true);
select is(jsonb_array_length(current_setting('t.sit')::jsonb->'items'), 10, 'the play has the battle''s 10 questions');
select ok(not (current_setting('t.sit')::jsonb::text ~ 'SECRET|correct_option'), 'no answer or explanation while playing');
select is((current_setting('t.sit')::jsonb->>'time_limit_seconds')::int, 1440, 'the server''s clock: 2.4 minutes a question');
select throws_ok(format($$ select public.submit_answer(%L, 2::smallint) $$,
  current_setting('t.sit')::jsonb #>> '{items,0,item_id}'),
  '22023', 'unknown_item', 'a battle question cannot be answered through practice (no early answer)');
-- Save 8 right answers (option 2), the rest wrong.
select public.save_paper_answer((e->>'item_id')::uuid, case when (e->>'position')::int <= 8 then 2 else 1 end::smallint)
from jsonb_array_elements(current_setting('t.sit')::jsonb->'items') e;
select is(public.get_squad_battles() #>> '{battles,0,me,score}', null, 'my score stays hidden while my clock runs');
select is(public.get_squad_battles() #>> '{battles,0,us,played}', '0', 'and a play still running does not count yet');
select is(public.finish_model_paper(current_setting('t.set2')::uuid)->>'score', '8', 'finishing scores 8 of 10');
select is(public.get_squad_battles() #>> '{battles,0,me,score}', '8', 'my score after my play');
select is(public.get_squad_battles() #>> '{battles,0,me,can_play}', 'false', 'I cannot play again');

-- The others play.
reset role;
do $$
declare
  r record;
  v_set uuid;
  v_sit jsonb;
begin
  for r in select * from plays where uid <> '00000002-0000-0000-0000-000000000000' loop
    perform set_config('request.jwt.claims', json_build_object('sub', r.uid)::text, true);
    v_set := (public.play_squad_battle(current_setting('t.id')::uuid)->>'set_id')::uuid;
    v_sit := public.start_model_paper(v_set);
    perform public.save_paper_answer((e->>'item_id')::uuid,
      case when (e->>'position')::int <= r.right_answers then 2 else 1 end::smallint)
    from jsonb_array_elements(v_sit->'items') e;
    perform public.finish_model_paper(v_set);
  end loop;
end $$;
set local role authenticated;

-- AC4: average of the best 10 ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select is(public.get_squad_battles() #>> '{battles,0,us,score}', '7.7', 'our score: (10 + 8 + 5) / 3');
select is(public.get_squad_battles() #>> '{battles,0,us,played}', '3', 'three of us played');
select is(public.get_squad_battles() #>> '{battles,0,them,score}', '6.5', 'their score: (6 + 7) / 2');
select is(public.get_squad_battles() #>> '{battles,0,outcome}', null, 'no winner while the battle is open');
reset role;
update public.app_config set value = '2' where key = 'squad_battle_best_of';
set local role authenticated;
select is(public.get_squad_battles() #>> '{battles,0,us,score}', '9.0', 'only the best N count: (10 + 8) / 2');
reset role;
update public.app_config set value = '10' where key = 'squad_battle_best_of';

-- AC5: the battle closes ------------------------------------------------------------------------
update public.squad_battles set created_at = now() - interval '25 hours', closes_at = now() - interval '1 hour'
where id = current_setting('t.id')::uuid;
set local role authenticated;
select is(public.get_squad_battles() #>> '{battles,0,outcome}', 'won', 'AC5: we won');
select is(public.get_squad_battles() #>> '{battles,0,final}', 'true', 'the result is final');
select set_config('request.jwt.claims', '{"sub":"00000004-0000-0000-0000-000000000000"}', true);
select is(public.get_squad_battles() #>> '{battles,0,outcome}', 'lost', 'AC5: they see that they lost');

-- A late member cannot start once it has closed.
reset role;
insert into auth.users (id, phone) values ('00000008-0000-0000-0000-000000000000', '+94770000008');
update public.profiles set username = 'late_one', locale_code = 'ta' where id = '00000008-0000-0000-0000-000000000000';
insert into public.squad_members (squad_id, user_id)
select id, '00000008-0000-0000-0000-000000000000' from public.squads where code = current_setting('t.b');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000008-0000-0000-0000-000000000000"}', true);
select throws_ok(format($$ select public.play_squad_battle(%L) $$, current_setting('t.id')),
  '22023', 'battle_closed', 'nobody starts a play after the battle closes');
reset role;

select * from finish();
rollback;

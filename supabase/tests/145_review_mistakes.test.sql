-- ST-68 · Review my mistakes, spaced repetition (ADR-0062).
-- AC1 Every question I answer wrong goes into My mistakes, in my exam medium.
-- AC2 It comes back 1 day later; each right review pushes it further (3, then 7 days); a wrong
--     review starts again from 1 day.
-- AC3 After 3 right reviews in a row it is learned and leaves the list.
-- AC4 A review set holds up to 10 due questions, oldest first, with instant feedback.
-- AC5 The My mistakes screen: due today, waiting, learned, the due questions, coming up.
-- AC6 Review answers count like any answer and follow the free limit; due dates are the server's.
-- AC7 An edited question is reviewed in its newest live version; a retired one leaves the list.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- User 1 is Premium, user 2 is free. Both study in Tamil.
insert into auth.users (id, phone)
select ('0000000' || n || '-0000-0000-0000-000000000000')::uuid, '+9477000000' || n
from generate_series(1, 2) n;
update public.profiles p set username = 'user_' || left(p.id::text, 8), locale_code = 'ta'
where p.id::text like '0000000_-0000-0000-0000-000000000000';
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('00000001-0000-0000-0000-000000000000', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-1');

-- One unit with 12 live Tamil questions (answer: option 2) and 2 Sinhala ones.
insert into public.units (id, subject_id, position, names)
select 'a0000001-0000-0000-0000-000000000000', s.id, 91,
       '{"ta": "அலகு 1", "si": "ඒකකය 1", "en": "Unit 1"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid, s.id,
       'a0000001-0000-0000-0000-000000000000', case when g <= 12 then 'ta' else 'si' end, 1, 'ai_variant'
from public.subjects s, generate_series(1, 14) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid,
       ('b00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid, 1,
       'Question ' || g, '["1","2","3","4","5"]'
from generate_series(1, 14) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c00000' || lpad(g::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid, 2,
       jsonb_build_object('theory', 'SECRET')
from generate_series(1, 14) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id and q.id::text like 'b00000%';

-- Answers every item of a set: wrong (option 1) unless the question is in p_right.
create function pg_temp.answer_all(p_set jsonb, p_right int[] default '{}')
returns void language plpgsql as $$
declare r jsonb;
begin
  for r in select * from jsonb_array_elements(p_set -> 'items') loop
    perform public.submit_answer((r ->> 'item_id')::uuid,
      case when substring(r ->> 'stem' from '\d+$')::int = any (p_right) then 2 else 1 end::smallint);
  end loop;
end $$;
grant execute on function pg_temp.answer_all(jsonb, int[]) to authenticated;
create function pg_temp.q(n int) returns uuid language sql as $$
  select ('b00000' || lpad(n::text, 2, '0') || '-0000-0000-0000-000000000000')::uuid $$;
grant execute on function pg_temp.q(int) to authenticated;
create function pg_temp.m(n int) returns public.mistakes language sql as $$
  select * from public.mistakes
  where user_id = '00000001-0000-0000-0000-000000000000' and question_id = pg_temp.q(n) $$;

-- Who may use it --------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.get_my_mistakes()', 'execute')
  and not has_function_privilege('anon', 'public.start_review_set()', 'execute')
  and has_function_privilege('authenticated', 'public.get_my_mistakes()', 'execute')
  and has_function_privilege('authenticated', 'public.start_review_set()', 'execute'),
  'mistakes are for signed-in students only');
select ok(not has_table_privilege('authenticated', 'public.mistakes', 'select'),
  'the mistakes table is read only through the functions');

-- AC1 wrong answers go in ------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select set_config('t.set', public.get_practice_set('a0000001-0000-0000-0000-000000000000', 12)::text, true);
-- Right: 10, 11, 12. Wrong: 1 to 9.
select pg_temp.answer_all(current_setting('t.set')::jsonb, '{10,11,12}');
reset role;

select is((select count(*)::int from public.mistakes where user_id = '00000001-0000-0000-0000-000000000000'), 9,
  'each wrong answer adds the question');
select is((pg_temp.m(1)).due_on, (now() at time zone 'Asia/Colombo')::date + 1, 'due 1 day later, Sri Lanka day');
select is((select count(*)::int from public.mistakes where question_id = pg_temp.q(10)), 0, 'right answers do not');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select set_config('t.my', public.get_my_mistakes()::text, true);
select is((current_setting('t.my')::jsonb ->> 'due')::int, 0, 'nothing due today yet');
select is((current_setting('t.my')::jsonb ->> 'waiting')::int, 9, 'nine waiting');
select is(current_setting('t.my')::jsonb -> 'upcoming',
  jsonb_build_array(jsonb_build_object('day', (now() at time zone 'Asia/Colombo')::date + 1, 'count', 9)),
  'coming up: nine tomorrow');
select throws_ok($$ select public.start_review_set() $$, 'P0002', 'no_due', 'no review set before anything is due');
reset role;

-- A day passes for questions 1 to 3 (question 3 was wrong earliest), and question 4.
update public.mistakes set due_on = (now() at time zone 'Asia/Colombo')::date
where user_id = '00000001-0000-0000-0000-000000000000' and question_id in (pg_temp.q(1), pg_temp.q(2), pg_temp.q(3), pg_temp.q(4));
update public.mistakes set last_wrong_at = last_wrong_at - interval '1 hour'
where user_id = '00000001-0000-0000-0000-000000000000' and question_id = pg_temp.q(3);

-- AC5 the screen -----------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select set_config('t.my', public.get_my_mistakes()::text, true);
select is((current_setting('t.my')::jsonb ->> 'due')::int, 4, 'four due today');
select is((current_setting('t.my')::jsonb ->> 'waiting')::int, 5, 'five waiting');
select is(current_setting('t.my')::jsonb #>> '{items,0,stem}', 'Question 3', 'due questions: oldest first');
select is(current_setting('t.my')::jsonb #>> '{items,0,unit,ta}', 'அலகு 1', 'with their unit');
select is(current_setting('t.my')::jsonb #>> '{items,0,step}', '1', 'review 1 of 3');
select ok(current_setting('t.my')::text !~ 'SECRET|correct_option', 'no answers or explanations');

-- AC4 the review set -------------------------------------------------------------------------------
select set_config('t.rev', public.start_review_set()::text, true);
select is(jsonb_array_length(current_setting('t.rev')::jsonb -> 'items'), 4, 'the due questions, up to 10');
select is(current_setting('t.rev')::jsonb #>> '{items,0,stem}', 'Question 3', 'oldest first');
select is(current_setting('t.rev')::jsonb #>> '{units,0,names,ta}', 'அலகு 1', 'each item with its unit');
select ok(current_setting('t.rev')::text !~ 'SECRET|correct_option', 'served without answers');
select is((select kind::text from public.practice_sets where id = (current_setting('t.rev')::jsonb ->> 'set_id')::uuid),
  'review', 'a review set');
select is(public.submit_answer((current_setting('t.rev')::jsonb #>> '{items,0,item_id}')::uuid, 2::smallint) ->> 'correct_option',
  '2', 'instant feedback, like practice');
-- The rest: question 1 right, questions 2 and 4 wrong.
select public.submit_answer((r ->> 'item_id')::uuid, case when r ->> 'stem' = 'Question 1' then 2 else 1 end::smallint)
from jsonb_array_elements(current_setting('t.rev')::jsonb -> 'items') r
where r ->> 'stem' <> 'Question 3';
reset role;

-- AC2 the schedule ---------------------------------------------------------------------------------
select is(((pg_temp.m(3)).right_streak, (pg_temp.m(3)).due_on),
  (1::smallint, (now() at time zone 'Asia/Colombo')::date + 3), 'a right review: next in 3 days');
select is(((pg_temp.m(2)).right_streak, (pg_temp.m(2)).due_on, (pg_temp.m(2)).wrong_count),
  (0::smallint, (now() at time zone 'Asia/Colombo')::date + 1, 2), 'a wrong review: back to 1 day');
select is((select count(*)::int from public.attempts a join public.practice_set_items i on i.id = a.set_item_id
           where i.set_id = (current_setting('t.rev')::jsonb ->> 'set_id')::uuid), 4,
  'review answers are recorded attempts (daily total, streak)');

-- Second right review of question 3.
update public.mistakes set due_on = (now() at time zone 'Asia/Colombo')::date
where user_id = '00000001-0000-0000-0000-000000000000' and question_id = pg_temp.q(3);
update public.mistakes set due_on = (now() at time zone 'Asia/Colombo')::date + 5
where user_id = '00000001-0000-0000-0000-000000000000' and question_id <> pg_temp.q(3);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select pg_temp.answer_all(public.start_review_set(), '{3}');
reset role;
select is(((pg_temp.m(3)).right_streak, (pg_temp.m(3)).due_on),
  (2::smallint, (now() at time zone 'Asia/Colombo')::date + 7), 'a second right review: next in 7 days');

-- A right answer outside a review set does not move the schedule.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select pg_temp.answer_all(public.get_practice_set('a0000001-0000-0000-0000-000000000000', 12), '{1,2,3,4,5,6,7,8,9,10,11,12}');
reset role;
select is((pg_temp.m(3)).right_streak, 2::smallint, 'practice answers do not count as reviews');

-- AC3 learned after 3 right reviews in a row.
update public.mistakes set due_on = (now() at time zone 'Asia/Colombo')::date
where user_id = '00000001-0000-0000-0000-000000000000' and question_id = pg_temp.q(3);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select pg_temp.answer_all(public.start_review_set(), '{3}');
select set_config('t.my', public.get_my_mistakes()::text, true);
reset role;
select ok((pg_temp.m(3)).learned_at is not null, 'the 3rd right review in a row: learned');
select is((current_setting('t.my')::jsonb ->> 'learned')::int, 1, 'counted as learned');
select is((current_setting('t.my')::jsonb ->> 'due')::int + (current_setting('t.my')::jsonb ->> 'waiting')::int, 8,
  'and off the list');

-- A learned question answered wrong again comes back.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select pg_temp.answer_all(public.get_practice_set('a0000001-0000-0000-0000-000000000000', 12), '{}');
reset role;
select ok((pg_temp.m(3)).learned_at is null and (pg_temp.m(3)).right_streak = 0, 'wrong again: back on the list');

-- AC7 edits and retired questions -------------------------------------------------------------------
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000099-0000-0000-0000-000000000000', pg_temp.q(1), 2, 'Question 1 (edited)', '["1","2","3","4","5"]');
insert into public.question_keys (version_id, correct_option, explanation)
values ('c0000099-0000-0000-0000-000000000000', 2, '{}');
update public.questions set live_version_id = 'c0000099-0000-0000-0000-000000000000' where id = pg_temp.q(1);
update public.questions set status = 'retired' where id = pg_temp.q(2);
update public.mistakes set due_on = (now() at time zone 'Asia/Colombo')::date
where user_id = '00000001-0000-0000-0000-000000000000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select set_config('t.rev', public.start_review_set()::text, true);
select ok(exists (select 1 from jsonb_array_elements(current_setting('t.rev')::jsonb -> 'items') r
                  where r ->> 'stem' = 'Question 1 (edited)'), 'an edited question: its newest live version');
select ok(not exists (select 1 from jsonb_array_elements(current_setting('t.rev')::jsonb -> 'items') r
                      where r ->> 'stem' = 'Question 2'), 'a retired question leaves the list');
select is(jsonb_array_length(current_setting('t.rev')::jsonb -> 'items'), 10, 'at most 10 in a set');
select is((public.get_my_mistakes() ->> 'due')::int, 11, 'the due count leaves the retired one out');
reset role;

-- AC1 my exam medium only.
update public.profiles set locale_code = 'si' where id = '00000001-0000-0000-0000-000000000000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000001-0000-0000-0000-000000000000"}', true);
select is((public.get_my_mistakes() ->> 'due')::int, 0, 'another medium''s mistakes are not shown');
reset role;

-- AC6 the free plan: 5 answers a unit a month.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000002-0000-0000-0000-000000000000"}', true);
select pg_temp.answer_all(public.get_practice_set('a0000001-0000-0000-0000-000000000000', 10), '{}');
reset role;
update public.mistakes set due_on = (now() at time zone 'Asia/Colombo')::date
where user_id = '00000002-0000-0000-0000-000000000000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000002-0000-0000-0000-000000000000"}', true);
select is((public.get_my_mistakes() ->> 'due')::int, 5, 'a free student''s mistakes are listed');
select throws_ok($$ select public.start_review_set() $$, 'P0402', 'free_limit_reached',
  'reviews follow the free limit');
reset role;

select * from finish();
rollback;

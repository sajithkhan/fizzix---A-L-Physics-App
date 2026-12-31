-- ST-60 · Fizzle: one daily question for everyone (ADR-0054).
-- AC1 Every day at 6:00 AM (Asia/Colombo) one live MCQ from the reviewed bank becomes today's
--     Fizzle, the same for every student in my medium.
-- AC2 One try with a 60-second timer run on the server; then right or wrong, my time and the
--     explanation.
-- AC3 Free and Premium students can both play; it does not count toward the free limit.
-- AC4 My Fizzle streak (days in a row).
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- Students 1 and 2 (free plan) and 3 study in Tamil; student 4 in Sinhala.
insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002'),
  ('33333333-3333-3333-3333-333333333333', '+94770000003'),
  ('44444444-4444-4444-4444-444444444444', '+94770000004');
update public.profiles set locale_code = 'si' where id = '44444444-4444-4444-4444-444444444444';

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"ta":"சோதனை","si":"පරීක්ෂණ"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-00000000000' || x.n)::uuid, s.id, 'a0000000-0000-0000-0000-000000000001', x.loc, 1, 'ai_variant'
from public.subjects s, (values (1, 'ta'), (2, 'si'), (3, 'ta')) x(n, loc) where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, ('b0000000-0000-0000-0000-00000000000' || g)::uuid,
       1, 'Fizzle question ' || g, '["1","2","3","4","5"]'
from generate_series(1, 3) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-00000000000' || g)::uuid, 2, '{"theory":"Because."}' from generate_series(1, 3) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id and q.unit_id = 'a0000000-0000-0000-0000-000000000001';
-- Question 3 is a draft again: never a Fizzle.
update public.questions set status = 'draft' where id = 'b0000000-0000-0000-0000-000000000003';

-- Who may use it --------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.get_fizzle()', 'execute')
  and not has_function_privilege('anon', 'public.start_fizzle()', 'execute')
  and not has_function_privilege('anon', 'public.answer_fizzle(smallint)', 'execute')
  and not has_function_privilege('authenticated', 'private.todays_fizzle(text)', 'execute')
  and not has_function_privilege('authenticated', 'private.fizzle_state(uuid, text)', 'execute'),
  'signed-out callers cannot play, and the helpers are private'
);
select ok(
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.fizzles'::regclass, 'public.fizzle_plays'::regclass)),
  'both Fizzle tables have row level security'
);

-- The day starts at 06:00 in Sri Lanka ---------------------------------------------------------
select is(private.fizzle_day('2026-12-31 05:59:00+05:30'), '2026-12-30'::date, 'before 6 AM it is still yesterday''s Fizzle');
select is(private.fizzle_day('2026-12-31 06:00:00+05:30'), '2026-12-31'::date, 'from 6 AM it is today''s');

-- Today's Fizzle is the same for everyone in a medium -----------------------------------------
-- (Other live questions may exist in the test database, so today's Tamil one is set here.)
insert into public.fizzles (day, locale_code, question_id, version_id)
values (private.fizzle_day(), 'ta', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(public.get_fizzle() ->> 'state', 'new', 'a student who has not played sees a new Fizzle');
select ok(public.get_fizzle() -> 'item' = 'null'::jsonb and public.get_fizzle() -> 'result' = 'null'::jsonb,
  'the question is not sent before my clock starts, and no answer');
select is(public.get_fizzle() -> 'unit' ->> 'name', 'சோதனை', 'its unit is named in my medium');
select throws_ok($$ select public.answer_fizzle(2::smallint) $$, '22023', 'not_started', 'no answer before starting');

select set_config('t.start', public.start_fizzle()::text, true);
select is(current_setting('t.start')::jsonb ->> 'state', 'playing', 'starting runs my clock');
select is(current_setting('t.start')::jsonb -> 'item' ->> 'stem', 'Fizzle question 1', 'and shows the question');
select is((current_setting('t.start')::jsonb ->> 'seconds_left')::int, 60, 'with 60 seconds');
select ok(current_setting('t.start')::jsonb -> 'result' = 'null'::jsonb, 'still no answer while playing');
select is(public.start_fizzle() -> 'item' ->> 'item_id', current_setting('t.start')::jsonb -> 'item' ->> 'item_id',
  'starting again resumes the same try');
select throws_ok(format($$ select public.submit_answer(%L, 2::smallint) $$, current_setting('t.start')::jsonb -> 'item' ->> 'item_id'),
  '22023', 'unknown_item', 'a Fizzle cannot be answered around its clock');

select set_config('t.done', public.answer_fizzle(2::smallint)::text, true);
select is(current_setting('t.done')::jsonb ->> 'state', 'done', 'after my answer the Fizzle is done');
select is(current_setting('t.done')::jsonb -> 'result' ->> 'is_correct', 'true', 'I see I was right');
select is((current_setting('t.done')::jsonb -> 'result' ->> 'correct_option')::int, 2, 'the right answer');
select is(current_setting('t.done')::jsonb -> 'result' -> 'explanation' ->> 'theory', 'Because.', 'and the explanation');
select ok((current_setting('t.done')::jsonb -> 'result' ->> 'time_ms')::int between 0 and 60000, 'and my time');
select is((current_setting('t.done')::jsonb -> 'result' ->> 'top_percent')::int, 100, 'top 100 % when I am the only player');
select is((current_setting('t.done')::jsonb ->> 'streak')::int, 1, 'my streak is one day');
select throws_ok($$ select public.answer_fizzle(3::smallint) $$, '23505', 'already_answered', 'one try a day');

-- Student 2 (Tamil, free plan) gets the same question; their answer is late.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is(public.start_fizzle() -> 'item' ->> 'stem', 'Fizzle question 1', 'another Tamil student gets the same question');
reset role;
update public.fizzle_plays set started_at = now() - interval '2 minutes'
where user_id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
select is(public.get_fizzle() -> 'result' ->> 'timed_out', 'true', 'after 60 seconds the try ends by the server''s clock');
select throws_ok($$ select public.answer_fizzle(2::smallint) $$, '23505', 'already_answered', 'a late answer is refused');
select is(public.get_fizzle() -> 'result' ->> 'is_correct', 'false', 'a timeout counts as wrong');

-- A timeout sent by the app too early (by the server's clock) keeps playing.
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
select public.start_fizzle();
select is(public.answer_fizzle(null) ->> 'state', 'playing', 'the app''s own clock cannot end the try early');

-- The Sinhala student gets a Sinhala question, picked from the live bank.
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444"}', true);
select is(public.get_fizzle() ->> 'medium', 'si', 'a Sinhala student gets a Sinhala Fizzle');
reset role;
select ok(
  (select q.status = 'live' and q.locale_code = 'si' and f.version_id = q.live_version_id
   from public.fizzles f join public.questions q on q.id = f.question_id
   where f.locale_code = 'si' and f.day = private.fizzle_day()),
  'it is a live question in that medium, at its live version'
);

-- Free limit and attempts ----------------------------------------------------------------------
select is(private.answered_this_month('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001'), 0,
  'a Fizzle answer does not count toward the free plan''s questions');
select is((select count(*)::int from public.attempts where user_id = '11111111-1111-1111-1111-111111111111'), 1,
  'the answer is recorded as an attempt, at the version I saw');

-- Streak --------------------------------------------------------------------------------------
insert into public.practice_sets (id, user_id, kind) values
  ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'fizzle'),
  ('e0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'fizzle');
insert into public.practice_set_items (id, set_id, position, question_id, version_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
insert into public.fizzles (id, day, locale_code, question_id, version_id) values
  ('90000000-0000-0000-0000-000000000001', private.fizzle_day() - 1, 'ta', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('90000000-0000-0000-0000-000000000003', private.fizzle_day() - 3, 'ta', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
insert into public.fizzle_plays (user_id, fizzle_id, day, set_id, item_id, started_at, finished_at, selected_option, is_correct, time_ms) values
  ('11111111-1111-1111-1111-111111111111', '90000000-0000-0000-0000-000000000001', private.fizzle_day() - 1,
   'e0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', now() - interval '1 day', now() - interval '1 day', 1, false, 9000),
  ('11111111-1111-1111-1111-111111111111', '90000000-0000-0000-0000-000000000003', private.fizzle_day() - 3,
   'e0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', now() - interval '3 days', now() - interval '3 days', 2, true, 9000);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((public.get_fizzle() ->> 'streak')::int, 2, 'the streak counts days in a row and stops at a missed day');
select is(
  (select jsonb_agg(w -> 'correct') from jsonb_array_elements(public.get_fizzle() -> 'week') w),
  '[null, null, null, true, null, false, true]'::jsonb,
  'my week shows right, wrong and missed days, oldest first'
);
reset role;

select * from finish();
rollback;

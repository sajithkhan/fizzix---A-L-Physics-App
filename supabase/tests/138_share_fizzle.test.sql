-- ST-61 · Share my Fizzle result (ADR-0055).
-- AC1 After playing, "Share" makes a card with the day number, right or wrong, my time and my
--     place ("Top 8%"). It never shows the question or the answer.
-- AC2 Its link opens today's Fizzle in the app, or a page on the web for friends without it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
update public.profiles set display_name = 'Kavi Raj' where id = '11111111-1111-1111-1111-111111111111';

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001', s.id, 99, '{"ta":"சோதனை"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000001', s.id, 'a0000000-0000-0000-0000-000000000001', 'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1,
        'Secret Fizzle stem', '["one","two","three","four","five"]');
insert into public.question_keys (version_id, correct_option, explanation)
values ('c0000000-0000-0000-0000-000000000001', 2, '{"theory":"Secret explanation"}');
update public.questions set status = 'live', live_version_id = 'c0000000-0000-0000-0000-000000000001'
where id = 'b0000000-0000-0000-0000-000000000001';
insert into public.fizzles (day, locale_code, question_id, version_id)
values (private.fizzle_day(), 'ta', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');

select ok(
  not has_function_privilege('anon', 'public.share_fizzle()', 'execute')
  and has_function_privilege('anon', 'public.get_fizzle_share(text)', 'execute')
  and not has_function_privilege('authenticated', 'private.fizzle_top_percent(public.fizzle_plays)', 'execute'),
  'only a signed-in student shares; anyone can open a shared link'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok($$ select public.share_fizzle() $$, '22023', 'not_played', 'nothing to share before playing');
select public.start_fizzle();
select throws_ok($$ select public.share_fizzle() $$, '22023', 'not_played', 'nor while the clock runs');
select public.answer_fizzle(2::smallint);

select set_config('t.url', public.share_fizzle() ->> 'url', true);
select matches(current_setting('t.url'), '^https?://[^/]+.*/f/[A-Za-z0-9_-]{22}$', 'the link is the share address with a random token');
select is(public.share_fizzle() ->> 'url', current_setting('t.url'), 'sharing again gives the same link');
select set_config('t.token', regexp_replace(current_setting('t.url'), '^.*/f/', ''), true);

-- Another student finishes slower and right: Kavi stays top.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select public.start_fizzle();
reset role;
update public.fizzle_plays set started_at = now() - interval '30 seconds' where user_id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
select public.answer_fizzle(2::smallint);

-- What the link shows, signed out.
reset role;
set local role anon;
select set_config('t.page', public.get_fizzle_share(current_setting('t.token'))::text, true);
select is(current_setting('t.page')::jsonb ->> 'status', 'open', 'a friend without the app opens the link');
select is(current_setting('t.page')::jsonb ->> 'sender', 'Kavi', 'it shows my first name only');
select is((current_setting('t.page')::jsonb ->> 'day_number')::int, 1, 'the day number');
select is(current_setting('t.page')::jsonb ->> 'is_correct', 'true', 'right or wrong');
select is((current_setting('t.page')::jsonb ->> 'top_percent')::int, 50, 'my place among today''s players');
select is(current_setting('t.page')::jsonb ->> 'today', 'true', 'and that it is today''s Fizzle');
select ok(
  current_setting('t.page') !~ 'Secret' and not (current_setting('t.page')::jsonb ?| array['correct_option', 'explanation', 'stem', 'options', 'selected', 'item_id']),
  'never the question, the options, my pick or the answer'
);
select is(public.get_fizzle_share('AAAAAAAAAAAAAAAAAAAAAA') ->> 'status', 'unknown', 'a wrong link says so');
select is(public.get_fizzle_share('not a token') ->> 'status', 'unknown', 'a malformed link too');
reset role;

select * from finish();
rollback;

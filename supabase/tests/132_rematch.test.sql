-- ST-39 · Rematch or reply (Screen 13, app)
-- AC1 "Rematch" creates a new challenge with new questions from the same unit: the app needs
--     the unit of each challenge, and a new set in that unit serves unseen questions first.
-- AC2 "Tell <friend>" opens WhatsApp with the result (app only; nothing on the server).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '+94770000001');
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('11111111-1111-1111-1111-111111111111', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-1');
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001'::uuid, s.id, 91, '{"en":"Mechanics"}'
from public.subjects s where s.slug = 'physics';
-- 20 live questions in the unit.
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001'::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 20) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid,
       ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 1, 'Question ' || g,
       '["1","2","3","4","5"]'
from generate_series(1, 20) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 2, '{}'::jsonb
from generate_series(1, 20) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- The first set: answer all 10, finish, send the challenge.
create temp table s1 as select public.get_practice_set('a0000000-0000-0000-0000-000000000001'::uuid, 10) as p;
select count(*) from (
  select public.submit_answer((i ->> 'item_id')::uuid, 2::smallint)
  from s1, jsonb_array_elements(p -> 'items') i
) x;
select public.finish_practice_set((select (p ->> 'set_id')::uuid from s1));
select public.create_challenge((select (p ->> 'set_id')::uuid from s1));

-- AC1: the challenge names its unit, so the app can start the rematch there.
create temp table c1 as select public.get_my_challenges() -> 'challenges' -> 0 as c;
select is((select c ->> 'unit_id' from c1), 'a0000000-0000-0000-0000-000000000001', 'the unit to rematch in');
select is((select (c ->> 'unit_position')::int from c1), 91, 'and its position (for the practice screen)');

-- The rematch set: 10 new questions from the same unit.
create temp table s2 as select public.get_practice_set('a0000000-0000-0000-0000-000000000001'::uuid, 10) as p;
create temp table q1 as
select v.question_id from public.practice_set_items i join public.question_versions v on v.id = i.version_id
where i.set_id = (select (p ->> 'set_id')::uuid from s1);
reset role;
select is((select count(*)::int from public.practice_set_items i
           where i.set_id = (select (p ->> 'set_id')::uuid from s2)
             and i.question_id in (select question_id from q1)), 0,
          'the rematch has none of the questions already played');
select is((select count(*)::int from public.practice_set_items i
           join public.questions q on q.id = i.question_id
           where i.set_id = (select (p ->> 'set_id')::uuid from s2)
             and q.unit_id = 'a0000000-0000-0000-0000-000000000001'), 10, 'ten questions from the same unit');

select * from finish();
rollback;

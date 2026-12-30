-- ST-36 · Send a challenge on WhatsApp (Screen 10)
-- AC1 The ready message carries my score, time and a challenge link.
-- AC2 The link holds a challenge ID only: never answers or my phone number.
-- AC3 The challenge uses the same 10 questions in the same order and expires after 7 days.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
-- Premium, so the free plan's monthly questions allow a full set of 10.
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('11111111-1111-1111-1111-111111111111', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-1');

-- One unit with 10 live Tamil questions; the correct option is always 2.
insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001'::uuid, s.id, 91, '{"en":"Test unit"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, s.id,
       'a0000000-0000-0000-0000-000000000001'::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 10) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid,
       ('b0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 1, 'Question ' || g,
       '["1","2","3","4","5"]'
from generate_series(1, 10) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 2, '{}'::jsonb
from generate_series(1, 10) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table s1 as
select public.get_practice_set('a0000000-0000-0000-0000-000000000001'::uuid, 10) as p;
create temp table ids as select (p ->> 'set_id')::uuid as set_id from s1;

-- Only a finished set can be sent -----------------------------------------------------------
select throws_ok(
  $$ select public.create_challenge((select set_id from ids)) $$,
  '22023', 'set_not_finished', 'a set without a result cannot be sent yet'
);

-- 8 right, 2 wrong.
select public.submit_answer((e ->> 'item_id')::uuid,
                            case when (e ->> 'position')::int <= 8 then 2 else 1 end::smallint)
from s1, jsonb_array_elements(p -> 'items') e;
select public.finish_practice_set((select set_id from ids));

-- Someone else's set.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.create_challenge((select set_id from ids)) $$,
  '22023', 'unknown_set', 'another student cannot send my set'
);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok(
  $$ select public.create_challenge('00000000-0000-0000-0000-000000000000'::uuid) $$,
  '22023', 'unknown_set', 'an unknown set'
);

-- AC1 / AC2 ----------------------------------------------------------------------------------
create temp table c1 as select public.create_challenge((select set_id from ids)) as c;
select is(
  (select array_agg(k order by k) from c1, jsonb_object_keys(c) k),
  array['expires_at', 'url'], 'only the link and when it expires'
);
select matches(
  (select c ->> 'url' from c1),
  '^https://fizzix-a-l-physics-app\.vercel\.app/c/[A-Za-z0-9_-]{22}$',
  'the link is the brand''s address and a random challenge ID'
);
select ok(
  (select c ->> 'url' not like '%770000001%' and c ->> 'url' not like '%' || (select set_id from ids)::text || '%'
   from c1),
  'no phone number or set id in the link'
);

reset role;
select is((select count(*)::int from public.challenges), 1, 'one challenge stored');
select is(
  (select row(score, total, seconds >= 0, unit_id)::text from public.challenges),
  row(8, 10, true, 'a0000000-0000-0000-0000-000000000001'::uuid)::text,
  'the score and time to beat come from the stored result'
);
select is((select set_id from public.challenges), (select set_id from ids),
          'it is the set I played: the same questions');

-- AC3 ----------------------------------------------------------------------------------------
select ok(
  (select expires_at between now() + interval '7 days' - interval '1 minute'
                         and now() + interval '7 days' + interval '1 minute'
   from public.challenges),
  'it expires after 7 days'
);
select is(
  (select array_agg(i.id order by i.position) from public.practice_set_items i
   join public.challenges c on c.set_id = i.set_id),
  (select array_agg((e ->> 'item_id')::uuid order by (e ->> 'position')::int)
   from s1, jsonb_array_elements(p -> 'items') e),
  'the challenge holds the questions I was served, in the same order'
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

select is(public.create_challenge((select set_id from ids)), (select c from c1),
          'sending again gives the same link and expiry');
reset role;
select is((select count(*)::int from public.challenges), 1, 'still one challenge');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

-- Privacy -------------------------------------------------------------------------------------
select is((select count(*)::int from public.challenges), 1, 'I read my own challenge');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is((select count(*)::int from public.challenges), 0, 'another student reads none');
reset role;
select ok(
  not has_function_privilege('anon', 'public.create_challenge(uuid)', 'execute')
  and not has_table_privilege('authenticated', 'public.challenges', 'insert')
  and not has_table_privilege('authenticated', 'public.challenges', 'update')
  and not has_table_privilege('authenticated', 'public.challenges', 'delete'),
  'signed-out callers get nothing; challenges are written only by create_challenge'
);

-- A model paper is not a practice set.
insert into public.practice_sets (id, user_id, kind)
values ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'model_paper');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok(
  $$ select public.create_challenge('d0000000-0000-0000-0000-000000000001'::uuid) $$,
  '22023', 'unknown_set', 'model papers are not sent as challenges'
);
select throws_ok(
  $$ select public.create_challenge(null) $$,
  '22023', 'unknown_set', 'no set'
);

select * from finish();
rollback;

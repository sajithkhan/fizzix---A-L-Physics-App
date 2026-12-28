-- ST-33 · Share the paper on WhatsApp
-- AC1 "WhatsApp-இல் பகிர்" opens WhatsApp with a link (create_paper_share gives the link).
-- AC2 The shared paper has questions only, no answers. It carries the app name and download link.
-- AC3 A friend opening the link sees the questions (get_shared_paper, as anon).
-- The free plan's paper is view only: no WhatsApp share.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '+94770000001'),
  ('22222222-2222-2222-2222-222222222222', '+94770000002');
-- Student 1 is on the free plan; student 2 is Premium.
insert into public.subscriptions (user_id, source, plan, status, current_period_end, external_ref)
values ('22222222-2222-2222-2222-222222222222', 'play', 'monthly', 'active', now() + interval '30 days', 'ref-2');

insert into public.units (id, subject_id, position, names)
select ('a0000000-0000-0000-0000-00000000000' || u)::uuid, s.id, 90 + u, jsonb_build_object('ta', 'அலகு ' || u)
from public.subjects s, generate_series(1, 2) u where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, s.id,
       ('a0000000-0000-0000-0000-00000000000' || u)::uuid, 'ta', 1, 'ai_variant'
from public.subjects s, generate_series(1, 2) u, generate_series(1, 3) g where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options, diagram_path)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid,
       ('b0000000-0000-0000-0000-0000000000' || u || g)::uuid, 1, 'Question ' || u || g, '["1","2","3","4","5"]',
       case when u = 1 and g = 1 then 'b0000000-0000-0000-0000-000000000011/diagram.png' end
from generate_series(1, 2) u, generate_series(1, 3) g;
insert into public.question_keys (version_id, correct_option, explanation)
select ('c0000000-0000-0000-0000-0000000000' || u || g)::uuid, 2, jsonb_build_object('theory', 'SECRET ' || u || g)
from generate_series(1, 2) u, generate_series(1, 3) g;
update public.questions q set status = 'live', live_version_id = v.id
from public.question_versions v where v.question_id = q.id;
-- A question that is on no paper, with its own picture.
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000099', s.id, 'a0000000-0000-0000-0000-000000000001', 'ta', 3, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into storage.buckets (id, name, public) values ('question-images', 'question-images', false)
on conflict (id) do nothing;
insert into storage.objects (bucket_id, name) values
  ('question-images', 'b0000000-0000-0000-0000-000000000011/diagram.png'),
  ('question-images', 'b0000000-0000-0000-0000-000000000099/diagram.png');

-- Each student makes a paper (3 questions in each unit).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
create temp table free_paper as
select (public.create_model_paper('[{"unit_id":"a0000000-0000-0000-0000-000000000001","count":5}]'::jsonb) ->> 'set_id')::uuid as set_id;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
create temp table paid_paper as
select (public.create_model_paper('[
  {"unit_id":"a0000000-0000-0000-0000-000000000001","count":5},
  {"unit_id":"a0000000-0000-0000-0000-000000000002","count":5}
]'::jsonb) ->> 'set_id')::uuid as set_id;
grant select on free_paper, paid_paper to anon;

-- The free plan cannot share -------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok(
  $$ select public.create_paper_share((select set_id from free_paper)) $$,
  'P0402', 'premium_required', 'the free plan''s paper is view only: no share link'
);

-- AC1: the link ----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
create temp table link as select public.create_paper_share((select set_id from paid_paper)) as r;
grant select on link to anon;
select matches(
  (select r ->> 'url' from link),
  '^https://fizzix-a-l-physics-app\.vercel\.app/p/[A-Za-z0-9_-]{22}$',
  'Premium gets a link on the brand''s share address with a random token'
);
select is(
  (select array(select jsonb_object_keys(r)) from link), array['url'],
  'the response is only the link'
);
select is(
  public.create_paper_share((select set_id from paid_paper)) ->> 'url', (select r ->> 'url' from link),
  'sharing the same paper again gives the same link'
);
select is((select count(*)::int from public.paper_shares), 1, 'a student sees their own link');
select throws_ok(
  $$ select public.create_paper_share((select set_id from free_paper)) $$,
  'P0002', 'unknown_paper', 'nobody can share someone else''s paper'
);
select throws_ok(
  $$ select public.create_paper_share('00000000-0000-0000-0000-000000000000') $$,
  'P0002', 'unknown_paper', 'an unknown paper cannot be shared'
);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((select count(*)::int from public.paper_shares), 0, 'another student cannot see my link');
select throws_ok(
  $$ insert into public.paper_shares (token, set_id, user_id)
     values ('AAAAAAAAAAAAAAAAAAAAAA', (select set_id from free_paper), '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'students cannot make links by hand'
);

-- AC2 / AC3: what the friend sees (no account) -----------------------------------------------
reset role;
create temp table tok as select split_part((select r ->> 'url' from link), '/p/', 2) as t;
grant select on tok to anon;
set local role anon;
select set_config('request.jwt.claims', '', true);
create temp table seen as select public.get_shared_paper((select t from tok)) as p;

select is((select p ->> 'app_name' from seen), 'Fizzix', 'the page carries the app name');
select is(
  (select p ->> 'download_url' from seen), 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  'and the download link'
);
select is((select (p ->> 'total')::int from seen), 6, 'every question of the paper');
select is((select (p ->> 'minutes')::int from seen), 14, 'with the time (2.4 min per MCQ, rounded)');
select is((select p ->> 'medium' from seen), 'ta', 'in the paper''s medium');
select is(
  (select array_agg(x ->> 'stem' order by x ->> 'stem') from seen, jsonb_array_elements(p -> 'items') x),
  array['Question 11', 'Question 12', 'Question 13', 'Question 21', 'Question 22', 'Question 23'],
  'the paper''s questions'
);
select is(
  (select array_agg((x ->> 'position')::int) from seen, jsonb_array_elements(p -> 'items') x),
  array[1, 2, 3, 4, 5, 6],
  'in paper order'
);
select is(
  (select p -> 'units' from seen),
  '[{"names":{"ta":"அலகு 1"},"count":3},{"names":{"ta":"அலகு 2"},"count":3}]'::jsonb,
  'each unit and its number of questions'
);
select is(
  (select array_agg(distinct k order by k) from seen, jsonb_array_elements(p -> 'items') x, jsonb_object_keys(x) k),
  array['diagram_path', 'options', 'position', 'stem'],
  'each question has only its text, options and picture: no answer, explanation or ids'
);
select ok(
  (select p::text from seen) !~ 'SECRET|correct|explanation|11111111|22222222|set_id',
  'nothing about answers or the student is in the page data'
);
select throws_ok(
  $$ select public.get_shared_paper('AAAAAAAAAAAAAAAAAAAAAA') $$,
  'P0002', 'unknown_paper', 'an unknown link shows nothing'
);
select throws_ok(
  $$ select public.get_shared_paper('x'' or 1=1 --') $$,
  'P0002', 'unknown_paper', 'a malformed link shows nothing'
);
select throws_ok(
  $$ select * from public.paper_shares $$,
  '42501', null, 'anon cannot list links'
);
select throws_ok(
  $$ select public.create_paper_share((select set_id from paid_paper)) $$,
  '42501', null, 'anon cannot make links'
);

-- Pictures of shared questions only.
select is(
  (select array_agg(name order by name) from storage.objects where bucket_id = 'question-images'),
  array['b0000000-0000-0000-0000-000000000011/diagram.png'],
  'anyone sees pictures of questions on a shared paper, and no others'
);
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'execute')),
  array['is_shared_question_image'],
  'anon can run no other function in the private schema'
);
select ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private' and c.relkind in ('r', 'v', 'm')
      and has_table_privilege('anon', c.oid, 'select, insert, update, delete')
  ),
  'and can read or write no private table'
);

-- A link stops working when the paper expires (30 days) -------------------------------------
reset role;
update public.practice_sets set created_at = now() - interval '31 days' where id = (select set_id from paid_paper);
set local role anon;
select throws_ok(
  $$ select public.get_shared_paper((select t from tok)) $$,
  'P0002', 'unknown_paper', 'an expired paper''s link shows nothing'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'question-images'), 0,
  'nor its pictures'
);
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select throws_ok(
  $$ select public.create_paper_share((select set_id from paid_paper)) $$,
  'P0002', 'unknown_paper', 'an expired paper cannot be shared'
);

-- Privileges -------------------------------------------------------------------------------
reset role;
select function_privs_are('public', 'create_paper_share', array['uuid'], 'anon', array[]::text[],
  'anon cannot call create_paper_share');
select function_privs_are('public', 'get_shared_paper', array['text'], 'anon', array['EXECUTE'],
  'anyone with a link can call get_shared_paper');
select is(
  (select relrowsecurity from pg_class where oid = 'public.paper_shares'::regclass), true,
  'paper_shares has row level security'
);

select * from finish();
rollback;

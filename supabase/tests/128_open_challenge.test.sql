-- GU-01 · Open a challenge link (Screen 12)
-- AC1 The link shows the sender's first name, the score and time to beat and the unit.
-- AC2 Anyone with the link can open it (no sign-in), and it reveals nothing else.
-- AC3 An expired or invalid link says so, with the download link.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '+94770000001');
update public.profiles set display_name = 'Arjun Kumar', username = 'arjun_k'
where id = '11111111-1111-1111-1111-111111111111';

insert into public.units (id, subject_id, position, names)
select 'a0000000-0000-0000-0000-000000000001'::uuid, s.id, 91, '{"en":"Mechanics","ta":"பொறிமுறை"}'
from public.subjects s where s.slug = 'physics';
insert into public.questions (id, subject_id, unit_id, locale_code, difficulty, source)
select 'b0000000-0000-0000-0000-000000000001'::uuid, s.id, 'a0000000-0000-0000-0000-000000000001'::uuid,
       'ta', 1, 'ai_variant'
from public.subjects s where s.slug = 'physics';
insert into public.question_versions (id, question_id, version, stem, options)
values ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1,
        'Secret stem', '["1","2","3","4","5"]');
insert into public.question_keys (version_id, correct_option, explanation)
values ('c0000000-0000-0000-0000-000000000001', 2, '{"theory":"Secret why"}');

insert into public.practice_sets (id, user_id, kind, unit_id) values
  ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'practice',
   'a0000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'practice',
   'a0000000-0000-0000-0000-000000000001');
insert into public.practice_set_items (set_id, position, question_id, version_id)
select s, 1, 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'
from unnest(array['d0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002']::uuid[]) s;
insert into public.challenges (token, set_id, user_id, unit_id, score, total, seconds, expires_at) values
  ('AbCdEfGhIjKlMnOpQr_-12', 'd0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', 8, 10, 134,
   now() + interval '7 days'),
  ('ExPiReDeXpIrEdExPiRe_1', 'd0000000-0000-0000-0000-000000000002',
   '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', 6, 10, 200,
   now() - interval '1 minute');

-- AC2: a friend without the app is anon.
set local role anon;
create temp table c as select public.get_challenge('AbCdEfGhIjKlMnOpQr_-12') as c;

-- AC1 ----------------------------------------------------------------------------------------
select is((select c ->> 'status' from c), 'open', 'a live link opens');
select is((select c ->> 'sender' from c), 'Arjun', 'the sender''s first name only');
select is((select (c ->> 'score')::int from c), 8, 'the score to beat');
select is((select (c ->> 'total')::int from c), 10, 'out of 10');
select is((select (c ->> 'seconds')::int from c), 134, 'the time to beat');
select is((select c -> 'unit' from c), '{"en":"Mechanics","ta":"பொறிமுறை"}'::jsonb, 'the unit');
select is((select c ->> 'medium' from c), 'ta', 'the questions'' medium');

-- AC2 ----------------------------------------------------------------------------------------
select is(
  (select array_agg(k order by k) from c, jsonb_object_keys(c) k),
  array['app_name', 'download_url', 'expires_at', 'medium', 'score', 'seconds', 'sender', 'sender_rank', 'status', 'total', 'unit'],
  'nothing else: no ids, questions or answers'
);
select ok(
  (select c::text !~ '(Kumar|arjun_k|770000001|Secret|1111|d0000000)' from c),
  'no surname, username, phone, question text, answer or id anywhere'
);

-- AC3 ----------------------------------------------------------------------------------------
select is(
  public.get_challenge('ExPiReDeXpIrEdExPiRe_1'),
  jsonb_build_object('status', 'expired', 'app_name', 'Fizzix',
                     'download_url', (select download_url from public.brand_config where is_default)),
  'an expired link says so, with only the app and its download link'
);
select is(public.get_challenge('ZzZzZzZzZzZzZzZzZzZzZz') ->> 'status', 'unknown', 'an unknown link');
select is(public.get_challenge('not a token') ->> 'status', 'unknown', 'a malformed link');
select is(public.get_challenge(null) ->> 'status', 'unknown', 'no link');

reset role;
select ok(
  has_function_privilege('anon', 'public.get_challenge(text)', 'execute')
  and not has_table_privilege('anon', 'public.challenges', 'select'),
  'anon opens challenges only through get_challenge, never the table'
);

select * from finish();
rollback;

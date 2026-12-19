-- AD-01 · Set up the syllabus tree
-- AC1 Units and topics have IDs and names in Tamil and Sinhala.
-- AC2 Topics that left the syllabus are marked "out of syllabus" instead of deleted.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- The physics syllabus topics, keyed "unit.topic" (the code printed in the NIE syllabus).
create temporary view syllabus as
select u.position as unit, t.position as pos, u.position || '.' || t.position as code,
       t.id, t.names, t.in_syllabus
from public.topics t
join public.units u on u.id = t.unit_id
join public.subjects s on s.id = u.subject_id
where s.slug = 'physics' and u.position between 1 and 11;

-- AC1: the tree ---------------------------------------------------------------------------
select is((select count(*)::integer from syllabus where in_syllabus), 62,
          '62 syllabus topics under the 11 units');
select is((select array_agg(n order by unit) from (select unit, count(*)::integer n from syllabus group by unit) c),
          array[5, 8, 11, 9, 2, 4, 3, 6, 4, 3, 7],
          'each unit has its syllabus number of topics');
select is((select count(*)::integer from (select unit from syllabus group by unit
                                         having max(pos) <> count(*) or min(pos) <> 1) gaps), 0,
          'topics are numbered 1..n in each unit, with no gaps');
select is((select count(distinct id)::integer from syllabus), 62, 'every topic has its own id');
select is((select count(*)::integer from syllabus
           where coalesce(names->>'en', '') = '' or coalesce(names->>'ta', '') = ''
              or coalesce(names->>'si', '') = ''), 0,
          'every topic is named in English, Tamil and Sinhala');
select is((select count(*)::integer from syllabus where names->>'ta' !~ '[\u0B80-\u0BFF]'), 0,
          'Tamil names are in Tamil script (Unicode, not legacy font codes)');
select is((select count(*)::integer from syllabus where names->>'si' !~ '[\u0D80-\u0DFF]'), 0,
          'Sinhala names are in Sinhala script (Unicode, not legacy font codes)');
select is((select names->>'en' from syllabus where code = '2.3'), 'Newton''s laws of motion and momentum',
          '2.3 is Newton''s laws');
select is((select names->>'ta' from syllabus where code = '3.6'), 'டொப்ளர் விளைவு', '3.6 in Tamil');
select is((select names->>'si' from syllabus where code = '11.7'), 'අංශු භෞතික විද්‍යාව',
          '11.7 in Sinhala');

-- Students and visitors can read the tree, never change it.
set local role anon;
select is((select count(*)::integer from public.topics t join public.units u on u.id = t.unit_id
           where u.position between 1 and 11), 62, 'anon can read the topics');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok(
  $$insert into public.topics (unit_id, position, names)
    select id, 50, '{"en":"x"}' from public.units where position = 1 and subject_id =
      (select id from public.subjects where slug = 'physics')$$,
  '42501', null, 'a student cannot add a topic');
select throws_ok($$update public.topics set names = '{"en":"x"}'$$, '42501', null,
                 'a student cannot rename a topic');
reset role;

-- AC2: out of syllabus, never deleted ------------------------------------------------------
select throws_ok($$delete from public.topics where id = (select id from syllabus where code = '1.3')$$,
                 'P0001', 'mark_out_of_syllabus', 'a topic cannot be deleted, even by the service role');
select throws_ok($$delete from public.units where position = 5 and subject_id =
                     (select id from public.subjects where slug = 'physics')$$,
                 'P0001', 'mark_out_of_syllabus', 'a unit cannot be deleted either');

update public.topics set in_syllabus = false where id = (select id from syllabus where code = '1.3');
select is((select in_syllabus from syllabus where code = '1.3'), false, 'a topic can be marked out of syllabus');
select is((select count(*)::integer from syllabus), 62, 'the marked topic is kept');

-- The browse screen (ST-14) hides it from the unit's topic list.
insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '+94770000001');
update public.profiles set locale_code = 'ta' where id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is((select jsonb_array_length(topics) from public.my_units() where unit_position = 1), 4,
          'out-of-syllabus topics are left out of the unit list');
reset role;

select * from finish();
rollback;

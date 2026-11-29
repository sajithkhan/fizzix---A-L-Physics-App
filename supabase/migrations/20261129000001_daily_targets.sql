-- ST-08 · Add a unit with a daily target (Screen 2, Home).
--
-- 1. The A/L Physics syllabus units (NIE syllabus, 11 units). Names are learning content, so
--    they come in each exam medium; English is kept for admins and a future English medium.
--    Admins correct names later (AD stories); this only seeds what is missing.
-- 2. my_targets(): the student's units with their daily target and today's count.
-- 3. add_daily_target(): adds one unit with a target, with clear error codes.

insert into public.units (subject_id, position, names)
select s.id, u.position, u.names::jsonb
from public.subjects s
cross join (values
  (1,  '{"en":"Measurement","ta":"அளவீடு","si":"මිනුම්"}'),
  (2,  '{"en":"Mechanics","ta":"பொறிமுறை","si":"යාන්ත්‍ර විද්‍යාව"}'),
  (3,  '{"en":"Oscillations and Waves","ta":"அலைவுகளும் அலைகளும்","si":"දෝලන හා තරංග"}'),
  (4,  '{"en":"Thermal Physics","ta":"வெப்பப் பௌதிகவியல்","si":"තාප භෞතිකය"}'),
  (5,  '{"en":"Gravitational Field","ta":"ஈர்ப்புப் புலம்","si":"ගුරුත්වාකර්ෂණ ක්ෂේත්‍රය"}'),
  (6,  '{"en":"Electrostatic Field","ta":"நிலைமின் புலம்","si":"ස්ථිති විද්‍යුත් ක්ෂේත්‍රය"}'),
  (7,  '{"en":"Magnetic Field","ta":"காந்தப் புலம்","si":"චුම්බක ක්ෂේත්‍රය"}'),
  (8,  '{"en":"Current Electricity","ta":"ஓட்ட மின்னியல்","si":"ධාරා විද්‍යුතය"}'),
  (9,  '{"en":"Electronics","ta":"இலத்திரனியல்","si":"ඉලෙක්ට්‍රොනික විද්‍යාව"}'),
  (10, '{"en":"Mechanical Properties of Matter","ta":"சடப்பொருளின் பொறிமுறை இயல்புகள்","si":"පදාර්ථයේ යාන්ත්‍රික ගුණ"}'),
  (11, '{"en":"Matter and Radiation","ta":"சடப்பொருளும் கதிர்ப்பும்","si":"පදාර්ථ හා විකිරණ"}')
) as u(position, names)
where s.slug = 'physics'
on conflict (subject_id, position) do nothing;

-- ---------------------------------------------------------------------------
-- my_targets: own units in the order added, with today's answered count (Asia/Colombo day).
-- Security definer (it needs private.colombo_day_start, and students get no access to the
-- private schema); every row is filtered to the caller by auth.uid().
-- ---------------------------------------------------------------------------
create or replace function public.my_targets()
returns table (unit_id uuid, unit_position smallint, names jsonb, daily_target smallint, done_today integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.unit_id, u.position, u.names, t.daily_target,
         (select count(*)::integer from public.attempts a
           where a.user_id = t.user_id and a.unit_id = t.unit_id
             and a.answered_at >= private.colombo_day_start())
  from public.daily_targets t
  join public.units u on u.id = t.unit_id
  where t.user_id = (select auth.uid())
  order by t.created_at, u.position;
$$;

revoke all on function public.my_targets() from public, anon;
grant execute on function public.my_targets() to authenticated;

-- ---------------------------------------------------------------------------
-- add_daily_target: one unit, a target of 5–200 in steps of 5.
-- Errors: not_authenticated · invalid_target · unknown_unit · target_exists
-- ---------------------------------------------------------------------------
create or replace function public.add_daily_target(p_unit_id uuid, p_target integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_target is null or p_target < 5 or p_target > 200 or p_target % 5 <> 0 then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  if p_unit_id is null
     or not exists (select 1 from public.units u where u.id = p_unit_id and u.in_syllabus) then
    raise exception 'unknown_unit' using errcode = '22023';
  end if;

  begin
    insert into public.daily_targets (user_id, unit_id, daily_target)
    values (v_user, p_unit_id, p_target::smallint);
  exception when unique_violation then
    raise exception 'target_exists' using errcode = '23505';
  end;
end;
$$;

revoke all on function public.add_daily_target(uuid, integer) from public, anon;
grant execute on function public.add_daily_target(uuid, integer) to authenticated;

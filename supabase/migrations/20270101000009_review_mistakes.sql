-- ST-68 · Review my mistakes, spaced repetition (Screen 19). ADR-0062.
--
-- Every wrong answer, from any set (practice, review, model paper, Fizzle, squad battle), puts the
-- question in the student's mistakes, due 1 day later (Sri Lanka day). A right answer in a review
-- set moves it on: due 3 days later, then 7. The 3rd right review in a row marks it learned and it
-- leaves the list. A wrong answer anywhere starts it again from 1 day. Due dates come only from the
-- server clock. A review set serves each question's newest live version; a question that is not
-- live (retired, in review) is left out. Review answers are ordinary attempts, so they count for
-- the daily total, the streak and the free plan.

insert into public.app_config (key, value, is_public) values
  ('review_after_wrong_days', '1', true),
  ('review_step_1_days', '3', true),
  ('review_step_2_days', '7', true),
  ('review_step_3_days', '14', true),
  ('review_learned_after', '3', true),
  ('review_set_size', '10', true),
  ('review_sets_per_hour', '30', false),
  ('review_reads_per_hour', '240', false)
on conflict (key) do nothing;

create table public.mistakes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  right_streak smallint not null default 0 check (right_streak >= 0),
  due_on date not null,
  first_wrong_at timestamptz not null,
  last_wrong_at timestamptz not null,
  wrong_count integer not null default 1 check (wrong_count >= 1),
  last_reviewed_at timestamptz,
  learned_at timestamptz,
  primary key (user_id, question_id)
);
create index mistakes_due_idx on public.mistakes (user_id, due_on) where learned_at is null;

-- Read and changed only through the functions and the attempts trigger.
alter table public.mistakes enable row level security;
revoke all on public.mistakes from anon, authenticated;

-- Today, Sri Lanka time.
create or replace function private.colombo_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Colombo')::date
$$;
revoke all on function private.colombo_today() from public, anon, authenticated;

-- Days until the next review after `p_rights` right reviews in a row (0 = after a wrong answer).
create or replace function private.review_gap_days(p_rights integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_rights <= 0 then private.config_int('review_after_wrong_days', 1)
    when p_rights = 1 then private.config_int('review_step_1_days', 3)
    when p_rights = 2 then private.config_int('review_step_2_days', 7)
    else private.config_int('review_step_3_days', 14)
  end
$$;
revoke all on function private.review_gap_days(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Every recorded answer updates the mistakes.
-- ---------------------------------------------------------------------------
create or replace function private.track_mistake()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.set_kind;
  v_rights integer;
begin
  if not new.is_correct then
    insert into public.mistakes (user_id, question_id, due_on, first_wrong_at, last_wrong_at)
    values (new.user_id, new.question_id,
            private.colombo_today() + private.review_gap_days(0), new.answered_at, new.answered_at)
    on conflict (user_id, question_id) do update
      set right_streak = 0,
          due_on = excluded.due_on,
          last_wrong_at = excluded.last_wrong_at,
          wrong_count = public.mistakes.wrong_count + 1,
          learned_at = null;
    return new;
  end if;

  select s.kind into v_kind
  from public.practice_set_items i join public.practice_sets s on s.id = i.set_id
  where i.id = new.set_item_id;
  if v_kind is distinct from 'review' then
    return new;
  end if;

  update public.mistakes m
     set right_streak = m.right_streak + 1,
         last_reviewed_at = new.answered_at,
         learned_at = case when m.right_streak + 1 >= private.config_int('review_learned_after', 3)
                           then new.answered_at end,
         due_on = private.colombo_today() + private.review_gap_days(m.right_streak + 1)
   where m.user_id = new.user_id and m.question_id = new.question_id and m.learned_at is null;
  return new;
end;
$$;
revoke all on function private.track_mistake() from public, anon, authenticated;

create trigger attempts_track_mistake after insert on public.attempts
  for each row execute function private.track_mistake();

-- Questions already answered wrong (last answer wrong) start as due today.
insert into public.mistakes (user_id, question_id, due_on, first_wrong_at, last_wrong_at, wrong_count)
select a.user_id, a.question_id, private.colombo_today(),
       min(a.answered_at), max(a.answered_at), count(*) filter (where not a.is_correct)::integer
from public.attempts a
group by a.user_id, a.question_id
having (array_agg(a.is_correct order by a.answered_at desc))[1] = false
on conflict do nothing;

-- The mistakes a student can review now: in their exam medium and live.
create or replace function private.open_mistakes(p_user uuid)
returns table (question_id uuid, version_id uuid, unit_id uuid, due_on date,
               right_streak smallint, last_wrong_at timestamptz, wrong_count integer,
               last_reviewed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.question_id, q.live_version_id, q.unit_id, m.due_on, m.right_streak,
         m.last_wrong_at, m.wrong_count, m.last_reviewed_at
  from public.mistakes m
  join public.questions q on q.id = m.question_id
  join public.units u on u.id = q.unit_id
  where m.user_id = p_user
    and m.learned_at is null
    and q.status = 'live'
    and q.live_version_id is not null
    and u.in_syllabus
    and q.locale_code = (select p.locale_code from public.profiles p where p.id = p_user)
$$;
revoke all on function private.open_mistakes(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- get_my_mistakes: counts (due today, waiting, learned), the due questions (oldest first, with
-- unit and step; question text only, never an answer), and what is coming up by day.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_mistakes()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date := private.colombo_today();
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('get_my_mistakes', private.config_int('review_reads_per_hour', 240), 3600);

  return jsonb_build_object(
    'today', v_today,
    'learned_after', private.config_int('review_learned_after', 3),
    'set_size', private.config_int('review_set_size', 10),
    'due', (select count(*)::int from private.open_mistakes(v_user) o where o.due_on <= v_today),
    'waiting', (select count(*)::int from private.open_mistakes(v_user) o where o.due_on > v_today),
    'learned', (select count(*)::int from public.mistakes m
                join public.questions q on q.id = m.question_id
                where m.user_id = v_user and m.learned_at is not null
                  and q.locale_code = (select p.locale_code from public.profiles p where p.id = v_user)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'unit', u.names, 'unit_position', u.position,
               'stem', v.stem, 'step', o.right_streak + 1,
               'wrong_at', o.last_wrong_at, 'wrong_again', o.wrong_count > 1)
             order by o.due_on, o.last_wrong_at)
      from (select * from private.open_mistakes(v_user) o2
            where o2.due_on <= v_today
            order by o2.due_on, o2.last_wrong_at
            limit 20) o
      join public.question_versions v on v.id = o.version_id
      join public.units u on u.id = o.unit_id), '[]'::jsonb),
    'upcoming', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.due_on, 'count', d.n) order by d.due_on)
      from (select o.due_on, count(*)::int as n from private.open_mistakes(v_user) o
            where o.due_on > v_today and o.due_on <= v_today + 14
            group by o.due_on) d), '[]'::jsonb));
end;
$$;
revoke all on function public.get_my_mistakes() from public, anon;
grant execute on function public.get_my_mistakes() to authenticated;

-- ---------------------------------------------------------------------------
-- start_review_set: up to 10 due mistakes, oldest first, as a review set answered on the normal
-- MCQ screen. Free plan: each unit gives at most its questions left this month.
-- ---------------------------------------------------------------------------
create or replace function public.start_review_set()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date := private.colombo_today();
  v_limit integer;
  v_set_id uuid;
  v_items jsonb;
  v_units jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.check_rate_limit('start_review_set', private.config_int('review_sets_per_hour', 30), 3600);

  if not exists (select 1 from private.open_mistakes(v_user) o where o.due_on <= v_today) then
    raise exception 'no_due' using errcode = 'P0002';
  end if;

  v_limit := private.plan_allowance(v_user, 'mcq');

  insert into public.practice_sets (user_id, kind, unit_id)
  values (v_user, 'review', null)
  returning id into v_set_id;

  with due as (
    select o.*, row_number() over (partition by o.unit_id order by o.due_on, o.last_wrong_at) as n_in_unit
    from private.open_mistakes(v_user) o
    where o.due_on <= v_today
  ),
  allowed as (
    select d.* from due d
    where v_limit is null
       or d.n_in_unit <= v_limit - private.answered_this_month(v_user, d.unit_id)
    order by d.due_on, d.last_wrong_at
    limit private.config_int('review_set_size', 10)
  ),
  numbered as (
    select a.question_id, a.version_id,
           row_number() over (order by a.due_on, a.last_wrong_at) as position
    from allowed a
  )
  insert into public.practice_set_items (set_id, position, question_id, version_id)
  select v_set_id, n.position, n.question_id, n.version_id from numbered n;

  select coalesce(jsonb_agg(jsonb_build_object(
           'item_id', i.id,
           'position', i.position,
           'stem', v.stem,
           'options', v.options,
           'diagram_path', v.diagram_path,
           'difficulty', q.difficulty,
           'source', q.source
         ) order by i.position), '[]'::jsonb),
         coalesce(jsonb_agg(jsonb_build_object(
           'item_id', i.id, 'names', u.names, 'position', u.position) order by i.position), '[]'::jsonb)
    into v_items, v_units
  from public.practice_set_items i
  join public.question_versions v on v.id = i.version_id
  join public.questions q on q.id = i.question_id
  join public.units u on u.id = q.unit_id
  where i.set_id = v_set_id;

  -- Everything due is in units whose free questions are used this month. Raising rolls back.
  if v_items = '[]'::jsonb then
    raise exception 'free_limit_reached' using errcode = 'P0402';
  end if;

  return jsonb_build_object('set_id', v_set_id, 'premium', coalesce(private.is_premium(v_user), false),
                            'items', v_items, 'units', v_units);
end;
$$;
revoke all on function public.start_review_set() from public, anon;
grant execute on function public.start_review_set() to authenticated;

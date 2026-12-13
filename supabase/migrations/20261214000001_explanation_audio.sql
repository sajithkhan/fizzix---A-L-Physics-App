-- ST-22 · Listen to the explanation (ADR-0033)
--
-- Each explanation part (theory, each step, each wrong option) has its own audio file, made
-- ahead of time by the content pipeline (AD-06), never by a live AI call. Files live in the
-- private Storage bucket "explanation-audio". A student learns which files exist only through
-- get_explanation_audio(), and only after answering (the same rule as the explanation itself:
-- never before the attempt is recorded). Storage serves a file only to a student who answered
-- that question version, so a known path is useless to anyone else.

create type public.explanation_part as enum ('theory', 'step', 'wrong_option');

create table public.explanation_audio (
  version_id uuid not null references public.question_versions (id) on delete cascade,
  -- Play order inside the explanation, from 1.
  position smallint not null check (position between 1 and 50),
  part public.explanation_part not null,
  -- Step number for 'step', option number for 'wrong_option', none for 'theory'.
  part_ref smallint,
  audio_path text not null
    check (length(audio_path) <= 300 and audio_path ~ '^[a-z0-9][a-z0-9_/.-]*\.(mp3|m4a)$'
           and audio_path !~ '\.\.'),
  duration_ms integer not null check (duration_ms between 1 and 600000),
  created_at timestamptz not null default now(),
  primary key (version_id, position),
  constraint explanation_audio_ref_fits check (
    (part = 'theory' and part_ref is null)
    or (part = 'step' and part_ref between 1 and 30)
    or (part = 'wrong_option' and part_ref between 1 and 5)
  ),
  constraint explanation_audio_one_per_part unique nulls not distinct (version_id, part, part_ref)
);
create index explanation_audio_path_idx on public.explanation_audio (audio_path);

-- Like question_keys: written once by staff or the pipeline, never edited in place
-- (a changed explanation is a new question version with new audio).
alter table public.explanation_audio enable row level security;
create policy "staff read explanation audio" on public.explanation_audio
  for select to authenticated using (private.is_staff());
create policy "staff add explanation audio" on public.explanation_audio
  for insert to authenticated with check (private.is_staff());

revoke all on public.explanation_audio from anon, authenticated;
grant select, insert on public.explanation_audio to authenticated;
grant all on public.explanation_audio to service_role;

insert into public.app_config (key, value, is_public) values
  ('audio_requests_per_hour', '300', false)
on conflict (key) do nothing;

-- The audio for an explanation the student has unlocked by answering. Free and Premium alike:
-- the audio is part of the explanation, which every answered question already shows.
create or replace function public.get_explanation_audio(p_item_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_version uuid;
  v_parts jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_item_id is null then
    raise exception 'unknown_item' using errcode = '22023';
  end if;

  -- One of my own items, already answered. Another student's item looks the same as an
  -- unanswered one, so nothing about it leaks.
  select a.version_id into v_version
  from public.attempts a
  where a.set_item_id = p_item_id and a.user_id = v_user;
  if not found then
    raise exception 'not_answered' using errcode = '22023';
  end if;

  perform private.check_rate_limit(
    'get_explanation_audio', private.config_int('audio_requests_per_hour', 300), 3600
  );

  select coalesce(jsonb_agg(jsonb_build_object(
           'part', ea.part,
           'ref', ea.part_ref,
           'path', ea.audio_path,
           'duration_ms', ea.duration_ms
         ) order by ea.position), '[]'::jsonb)
    into v_parts
  from public.explanation_audio ea
  where ea.version_id = v_version;

  return jsonb_build_object('parts', v_parts);
end;
$$;
revoke all on function public.get_explanation_audio(uuid) from public, anon;
grant execute on function public.get_explanation_audio(uuid) to authenticated;

-- Storage: may this caller download this audio file? Staff always; a student only for a
-- question version they have answered.
create or replace function private.can_hear_audio(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() or exists (
    select 1
    from public.explanation_audio ea
    join public.attempts a on a.version_id = ea.version_id
    where ea.audio_path = p_path and a.user_id = (select auth.uid())
  );
$$;
revoke all on function private.can_hear_audio(text) from public;
grant execute on function private.can_hear_audio(text) to authenticated;

-- The private bucket. Uploads come from the pipeline with the service role, so students get
-- no insert, update or delete policy on it.
insert into storage.buckets (id, name) values ('explanation-audio', 'explanation-audio')
on conflict (id) do nothing;

create policy "students hear explanations they unlocked" on storage.objects
  for select to authenticated
  using (bucket_id = 'explanation-audio' and private.can_hear_audio(name));

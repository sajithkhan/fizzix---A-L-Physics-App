-- AD-02 · Upload past papers
--
-- 1. A private storage bucket, past-papers, that only takes PDFs (up to 50 MB). The admin
--    drops files into its inbox/ folder (Supabase dashboard), named like 2026_ta_paper1.pdf,
--    2026_si_paper1.pdf or 2026_answers.pdf, and runs the "Register past papers" workflow.
--    The pipeline (service role) checks each file, moves it to <year>/<id>.pdf and calls
--    pipeline_register_past_paper (ADR-0035).
-- 2. past_papers: one row per stored file: year, medium (ta/si; none for a marking scheme,
--    which is the same for both mediums), part (MCQ) and kind (question paper or answers).
--    A second upload for the same year, medium and kind is kept but flagged (duplicate_of),
--    and an identical file is flagged too (same_file_as). Rows are never changed or deleted.
-- 3. Reviewers and admins can read the rows and open the files (they digitise them in
--    AD-03). Students and visitors get nothing.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('past-papers', 'past-papers', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy "staff open past papers" on storage.objects
  for select to authenticated
  using (bucket_id = 'past-papers' and private.is_staff());

create table public.past_papers (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id),
  year smallint not null check (year between 1990 and 2100),
  locale_code text references public.locales (code),
  part text not null default 'mcq' check (part = 'mcq'),
  kind text not null check (kind in ('paper', 'answers')),
  storage_path text not null unique check (storage_path ~ '^[0-9]{4}/[0-9a-f-]{36}\.pdf$'),
  original_name text not null check (length(original_name) between 1 and 200),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes integer not null check (size_bytes > 0),
  duplicate_of uuid references public.past_papers (id),
  same_file_as uuid references public.past_papers (id),
  uploaded_at timestamptz not null default now(),
  constraint past_paper_has_medium check (kind <> 'paper' or locale_code is not null)
);
create index past_papers_lookup_idx on public.past_papers (subject_id, year, kind, locale_code);
create index past_papers_sha256_idx on public.past_papers (sha256);

alter table public.past_papers enable row level security;
create policy "staff read past papers" on public.past_papers
  for select to authenticated using (private.is_staff());

revoke all on public.past_papers from anon, authenticated;
grant select on public.past_papers to authenticated;

-- An uploaded paper is a record of what was received: never edited or deleted.
create or replace function private.refuse_past_paper_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'past_papers_are_permanent';
end;
$$;
revoke all on function private.refuse_past_paper_change() from public, anon, authenticated;

create trigger past_papers_permanent
  before update or delete on public.past_papers
  for each row execute function private.refuse_past_paper_change();

-- ---------------------------------------------------------------------------
-- pipeline_register_past_paper: records a file the pipeline has already stored.
-- Service role only. Returns the new id and any duplicate flags.
-- ---------------------------------------------------------------------------
create or replace function public.pipeline_register_past_paper(
  p_id uuid,
  p_year integer,
  p_medium text,
  p_kind text,
  p_path text,
  p_sha256 text,
  p_original_name text,
  p_size_bytes integer,
  p_run_by text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject uuid;
  v_duplicate uuid;
  v_same_file uuid;
begin
  if p_year is null or p_year not between 1990 and extract(year from now() at time zone 'Asia/Colombo')::integer + 1 then
    raise exception 'invalid_year' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('paper', 'answers') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if (p_kind = 'paper' and (p_medium is null or p_medium not in ('ta', 'si')))
     or (p_kind = 'answers' and p_medium is not null and p_medium not in ('ta', 'si')) then
    raise exception 'invalid_medium' using errcode = '22023';
  end if;
  if p_id is null or p_path is distinct from (p_year::text || '/' || p_id::text || '.pdf') then
    raise exception 'invalid_path' using errcode = '22023';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_hash' using errcode = '22023';
  end if;
  if p_original_name is null or length(p_original_name) not between 1 and 200
     or p_size_bytes is null or p_size_bytes <= 0 then
    raise exception 'invalid_file' using errcode = '22023';
  end if;
  if exists (select 1 from public.past_papers where id = p_id or storage_path = p_path) then
    raise exception 'already_registered' using errcode = '23505';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'past-papers' and name = p_path) then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;

  select id into v_subject from public.subjects where slug = 'physics';

  select id into v_duplicate
  from public.past_papers
  where subject_id = v_subject and year = p_year and part = 'mcq' and kind = p_kind
    and locale_code is not distinct from p_medium
  order by uploaded_at, id
  limit 1;

  select id into v_same_file
  from public.past_papers
  where sha256 = p_sha256
  order by uploaded_at, id
  limit 1;

  insert into public.past_papers (id, subject_id, year, locale_code, kind, storage_path,
                                  original_name, sha256, size_bytes, duplicate_of, same_file_as)
  values (p_id, v_subject, p_year, p_medium, p_kind, p_path,
          p_original_name, p_sha256, p_size_bytes, v_duplicate, v_same_file);

  perform private.audit('past_paper.registered', 'past_papers', p_id::text,
    jsonb_build_object('year', p_year, 'medium', p_medium, 'kind', p_kind,
                       'duplicate', v_duplicate is not null or v_same_file is not null,
                       'run_by', left(coalesce(p_run_by, ''), 60)));

  return jsonb_build_object('id', p_id, 'duplicate_of', v_duplicate, 'same_file_as', v_same_file);
end;
$$;
revoke all on function public.pipeline_register_past_paper(uuid, integer, text, text, text, text, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.pipeline_register_past_paper(uuid, integer, text, text, text, text, text, integer, text)
  to service_role;

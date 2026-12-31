-- AD-10 · Manage languages and glossary (ADR-0053).
--
-- A glossary of Sri Lankan exam terms: one row per concept (an English key such as
-- "electromotive force"), with the term the real paper uses in each medium (Tamil, Sinhala).
-- Admins keep it in the admin panel; every content-generation job reads it through
-- pipeline_glossary() and puts it in its prompt, so generated text uses the paper's words.
--
--   * staff read it (RLS); admins change it only through the functions below (audited)
--   * a term is given for every medium students can choose (locales is_active and is_enabled)
--   * questions already live in one medium each (questions.locale_code) and students only get
--     their own medium; a concept in both mediums is the glossary's job, not a question's.

create table public.glossary_terms (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete restrict,
  concept extensions.citext not null check (length(concept) between 2 and 80),
  terms jsonb not null check (jsonb_typeof(terms) = 'object'),
  note text check (note is null or length(note) <= 300),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_id, concept)
);
create trigger glossary_terms_updated_at before update on public.glossary_terms
  for each row execute function private.set_updated_at();

alter table public.glossary_terms enable row level security;
create policy "staff read the glossary" on public.glossary_terms
  for select to authenticated using (private.is_staff());
revoke all on public.glossary_terms from anon, authenticated;
grant select on public.glossary_terms to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: add or change a term, remove one
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_glossary_term(
  p_id uuid,
  p_subject text,
  p_concept text,
  p_terms jsonb,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject uuid;
  v_concept text := regexp_replace(btrim(coalesce(p_concept, '')), '\s+', ' ', 'g');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_terms jsonb := '{}'::jsonb;
  v_code text;
  v_term text;
  v_id uuid;
  v_old public.glossary_terms;
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_save_glossary_term', 300, 3600);

  select s.id into v_subject from public.subjects s where s.slug = p_subject and s.is_active;
  if v_subject is null then
    raise exception 'unknown_subject' using errcode = '22023';
  end if;
  if length(v_concept) not between 2 and 80 then
    raise exception 'invalid_concept' using errcode = '22023';
  end if;
  if v_note is not null and length(v_note) > 300 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  if p_terms is null or jsonb_typeof(p_terms) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_terms) k
                where not exists (select 1 from public.locales l where l.code = k and l.is_active and l.is_enabled)) then
    raise exception 'invalid_terms' using errcode = '22023';
  end if;
  -- One term for every medium students can choose, 1 to 120 characters, trimmed.
  for v_code in select l.code from public.locales l where l.is_active and l.is_enabled order by l.code loop
    v_term := btrim(coalesce(p_terms ->> v_code, ''));
    if jsonb_typeof(p_terms -> v_code) is distinct from 'string' or length(v_term) not between 1 and 120 then
      raise exception 'invalid_terms' using errcode = '22023', hint = v_code;
    end if;
    v_terms := v_terms || jsonb_build_object(v_code, v_term);
  end loop;

  if p_id is null then
    insert into public.glossary_terms (subject_id, concept, terms, note, updated_by)
    values (v_subject, v_concept, v_terms, v_note, (select auth.uid()))
    on conflict (subject_id, concept) do nothing
    returning id into v_id;
    if v_id is null then
      raise exception 'concept_taken' using errcode = '23505';
    end if;
    perform private.audit('glossary.added', 'glossary_terms', v_id::text,
      jsonb_build_object('concept', v_concept, 'terms', v_terms));
  else
    select * into v_old from public.glossary_terms g where g.id = p_id for update;
    if v_old.id is null then
      raise exception 'unknown_term' using errcode = '22023';
    end if;
    begin
      update public.glossary_terms
         set subject_id = v_subject, concept = v_concept, terms = v_terms, note = v_note,
             updated_by = (select auth.uid())
       where id = p_id;
    exception when unique_violation then
      raise exception 'concept_taken' using errcode = '23505';
    end;
    v_id := p_id;
    perform private.audit('glossary.changed', 'glossary_terms', v_id::text,
      jsonb_build_object('concept', v_concept, 'terms', v_terms,
                         'was', jsonb_build_object('concept', v_old.concept::text, 'terms', v_old.terms)));
  end if;
  return v_id;
end;
$$;
revoke all on function public.admin_save_glossary_term(uuid, text, text, jsonb, text) from public, anon;
grant execute on function public.admin_save_glossary_term(uuid, text, text, jsonb, text) to authenticated;

create or replace function public.admin_remove_glossary_term(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.glossary_terms;
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_save_glossary_term', 300, 3600);
  delete from public.glossary_terms g where g.id = p_id returning * into v_old;
  if v_old.id is null then
    raise exception 'unknown_term' using errcode = '22023';
  end if;
  perform private.audit('glossary.removed', 'glossary_terms', p_id::text,
    jsonb_build_object('concept', v_old.concept::text, 'terms', v_old.terms));
end;
$$;
revoke all on function public.admin_remove_glossary_term(uuid) from public, anon;
grant execute on function public.admin_remove_glossary_term(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Pipeline: the glossary a generation prompt needs, for one subject and medium
-- ---------------------------------------------------------------------------
create or replace function public.pipeline_glossary(p_subject text, p_medium text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('concept', g.concept::text, 'term', g.terms ->> p_medium)
                            order by g.concept), '[]'::jsonb)
  from public.glossary_terms g
  join public.subjects s on s.id = g.subject_id and s.slug = p_subject
  where g.terms ? p_medium
$$;
revoke all on function public.pipeline_glossary(text, text) from public, anon, authenticated;
grant execute on function public.pipeline_glossary(text, text) to service_role;

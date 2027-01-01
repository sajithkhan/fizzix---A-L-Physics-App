-- ST-62 · Questions set in Sri Lankan life (ADR-0056).
--
-- Generated questions (AI variants, AD-04) may retell a past-paper question in a Sri Lankan
-- setting (a tuk-tuk braking, the Ella train in a tunnel, a kite at Galle Face) while testing
-- the same concept. This change lays the ground for that, before any generation exists:
--
--   * question_contexts: the settings a question can be told in ("textbook" = no setting).
--     Data, not code, so another subject or country brings its own (white-label).
--   * question_versions.context_tag: every version carries one. A new version without a tag
--     keeps the tag of the version before it, so a reviewer's correction keeps the setting.
--   * blocked_names: real people, brands and schools a question must never name. Admins keep
--     the list (audited). A question that names one cannot go live (trigger), Approve all
--     leaves it in the queue, and the review page shows the names it found.
--   * pipeline_question_settings(): what a generation prompt needs (settings and blocked names).

create table public.question_contexts (
  slug text primary key check (slug ~ '^[a-z][a-z_]{1,29}$'),
  name text not null check (length(name) between 2 and 60),
  guidance text not null check (length(guidance) between 2 and 400),
  position smallint not null,
  is_active boolean not null default true
);
alter table public.question_contexts enable row level security;
create policy "staff read question settings" on public.question_contexts
  for select to authenticated using (private.is_staff());
revoke all on public.question_contexts from anon, authenticated;
grant select on public.question_contexts to authenticated;

insert into public.question_contexts (slug, name, guidance, position) values
  ('textbook', 'Textbook (no setting)', 'Plain physics wording, as in the past paper.', 1),
  ('transport', 'Transport', 'Everyday Sri Lankan travel: a three-wheeler braking, a bus on a hill road, a train entering a tunnel on the hill-country line.', 2),
  ('sport', 'Sport', 'Games students know: a cricket ball bowled at 140 km/h, a volleyball serve, an elle (bat-and-ball) hit.', 3),
  ('nature', 'Nature and weather', 'Monsoon rain, a waterfall, lightning over paddy fields, waves at a southern beach.', 4),
  ('home', 'Home and kitchen', 'A clay pot of water cooling, a kettle, a ceiling fan, a kerosene lamp, a water tank on the roof.', 5),
  ('work', 'Farming and work', 'A tea estate, a fishing boat, a water pump in a paddy field, a crane at a harbour.', 6),
  ('festival', 'Festivals and places', 'A kite at Galle Face, a Vesak lantern, a Thai Pongal pot boiling over, a Poya day procession.', 7);

alter table public.question_versions
  add column context_tag text not null default 'textbook'
    references public.question_contexts (slug) on delete restrict;
alter table public.question_versions alter column context_tag drop default;

-- A new version without a tag keeps the tag of the version before it (else "textbook").
create or replace function private.version_context_tag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.context_tag is null then
    select v.context_tag into new.context_tag from public.question_versions v
    where v.question_id = new.question_id order by v.version desc limit 1;
    new.context_tag := coalesce(new.context_tag, 'textbook');
  end if;
  if not exists (select 1 from public.question_contexts c where c.slug = new.context_tag and c.is_active) then
    raise exception 'unknown_context' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.version_context_tag() from public, anon, authenticated;
create trigger question_versions_context_tag before insert on public.question_versions
  for each row execute function private.version_context_tag();

-- ---------------------------------------------------------------------------
-- Blocked real names (people, brands, schools)
-- ---------------------------------------------------------------------------
create table public.blocked_names (
  id uuid primary key default gen_random_uuid(),
  term extensions.citext not null unique
    check (length(term) between 3 and 80 and term::text !~ '[\\^$*+?()\[\]{}|]'),
  kind text not null check (kind in ('person', 'brand', 'school')),
  note text check (note is null or length(note) <= 200),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.blocked_names enable row level security;
create policy "staff read blocked names" on public.blocked_names
  for select to authenticated using (private.is_staff());
revoke all on public.blocked_names from anon, authenticated;
grant select on public.blocked_names to authenticated;

-- The blocked names a text uses, in any case. An English (ASCII) name must stand as a whole
-- word ("Keells" matches, "Keellsville" does not); a Tamil or Sinhala name matches anywhere.
create or replace function private.blocked_names_in(p_text text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(b.term::text order by b.term::text), '{}')
  from public.blocked_names b
  where case
    when b.term::text ~ '^[ -~]+$' then
      coalesce(p_text, '') ~* ('(^|[^[:alnum:]])' || replace(b.term::text, '.', '\.') || '($|[^[:alnum:]])')
    else strpos(lower(coalesce(p_text, '')), lower(b.term::text)) > 0
  end
$$;
revoke all on function private.blocked_names_in(text) from public, anon, authenticated;

-- A question that names a blocked person, brand or school never goes live, whatever puts it there.
create or replace function private.refuse_blocked_names_live()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_found text[];
begin
  if new.status = 'live' and new.live_version_id is not null
     and (old.status is distinct from 'live' or old.live_version_id is distinct from new.live_version_id) then
    select private.blocked_names_in(v.stem || ' ' || v.options::text) into v_found
    from public.question_versions v where v.id = new.live_version_id;
    if cardinality(v_found) > 0 then
      raise exception 'names_blocked' using errcode = '22023', hint = array_to_string(v_found, ', ');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.refuse_blocked_names_live() from public, anon, authenticated;
create trigger questions_refuse_blocked_names before update of status, live_version_id on public.questions
  for each row execute function private.refuse_blocked_names_live();

create or replace function public.admin_save_blocked_name(p_term text, p_kind text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_term text := regexp_replace(btrim(coalesce(p_term, '')), '\s+', ' ', 'g');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_save_blocked_name', 300, 3600);
  if length(v_term) not between 3 and 80 or v_term ~ '[\\^$*+?()\[\]{}|]' then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('person', 'brand', 'school') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_note is not null and length(v_note) > 200 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  insert into public.blocked_names (term, kind, note, updated_by)
  values (v_term, p_kind, v_note, (select auth.uid()))
  on conflict (term) do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'name_taken' using errcode = '23505';
  end if;
  perform private.audit('blocked_name.added', 'blocked_names', v_id::text,
    jsonb_build_object('term', v_term, 'kind', p_kind));
  return v_id;
end;
$$;
revoke all on function public.admin_save_blocked_name(text, text, text) from public, anon;
grant execute on function public.admin_save_blocked_name(text, text, text) to authenticated;

create or replace function public.admin_remove_blocked_name(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.blocked_names;
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_save_blocked_name', 300, 3600);
  delete from public.blocked_names b where b.id = p_id returning * into v_old;
  if v_old.id is null then
    raise exception 'unknown_name' using errcode = '22023';
  end if;
  perform private.audit('blocked_name.removed', 'blocked_names', p_id::text,
    jsonb_build_object('term', v_old.term::text, 'kind', v_old.kind));
end;
$$;
revoke all on function public.admin_remove_blocked_name(uuid) from public, anon;
grant execute on function public.admin_remove_blocked_name(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Pipeline: what a generation prompt needs (settings to choose from, names to avoid)
-- ---------------------------------------------------------------------------
create or replace function public.pipeline_question_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'contexts', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name,
                                                              'guidance', c.guidance) order by c.position)
                          from public.question_contexts c where c.is_active), '[]'::jsonb),
    'blocked_names', coalesce((select jsonb_agg(b.term::text order by b.term::text)
                               from public.blocked_names b), '[]'::jsonb)
  )
$$;
revoke all on function public.pipeline_question_settings() from public, anon, authenticated;
grant execute on function public.pipeline_question_settings() to service_role;

-- ---------------------------------------------------------------------------
-- Review: the page shows the setting and any blocked names; Approve all skips those
-- ---------------------------------------------------------------------------
create or replace function public.review_detail(p_question_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q public.questions;
  v_v public.question_versions;
  v_key public.question_keys;
  v_paper public.past_papers;
  v_scheme text;
begin
  perform private.require_reviewer();
  select * into v_q from public.questions where id = p_question_id;
  if not found then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  v_v := private.latest_version(p_question_id);
  select * into v_key from public.question_keys where version_id = v_v.id;
  if v_q.past_paper_id is not null then
    select * into v_paper from public.past_papers where id = v_q.past_paper_id;
    select p.storage_path into v_scheme from public.past_papers p
    where p.subject_id = v_paper.subject_id and p.year = v_paper.year and p.kind = 'answers'
      and p.duplicate_of is null
    order by p.uploaded_at
    limit 1;
  end if;

  return jsonb_build_object(
    'question_id', v_q.id,
    'status', v_q.status,
    'source', v_q.source,
    'medium', v_q.locale_code,
    'difficulty', v_q.difficulty,
    'topic_code', (select u.position || '.' || t.position from public.topics t
                   join public.units u on u.id = t.unit_id where t.id = v_q.topic_id),
    'year', v_q.past_paper_year,
    'paper_number', v_q.past_paper_number,
    'live_version_id', v_q.live_version_id,
    'version', jsonb_build_object('id', v_v.id, 'number', v_v.version, 'stem', v_v.stem,
                                  'options', v_v.options, 'diagram_path', v_v.diagram_path,
                                  'model', v_v.model, 'prompt_version', v_v.prompt_version),
    'correct_option', v_key.correct_option,
    'explanation', coalesce(v_key.explanation, '{}'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('reason', i.reason, 'details', i.details,
                                                          'opened_at', i.opened_at) order by i.opened_at)
                       from public.review_items i
                       where i.question_id = v_q.id and i.closed_at is null), '[]'::jsonb),
    -- Who sent a report is never shown, only what they said.
    'reports', coalesce((select jsonb_agg(jsonb_build_object('reason', r.reason, 'note', r.note,
                                                            'version', rv.version,
                                                            'created_at', r.created_at)
                                          order by r.created_at desc)
                         from public.error_reports r
                         join public.question_versions rv on rv.id = r.version_id
                         where r.question_id = v_q.id and r.status = 'open'), '[]'::jsonb),
    -- ST-62: the setting the question is told in, and any blocked real names it uses.
    'context', (select jsonb_build_object('slug', c.slug, 'name', c.name)
                from public.question_contexts c where c.slug = v_v.context_tag),
    'blocked_names', to_jsonb(private.blocked_names_in(v_v.stem || ' ' || v_v.options::text)),
    'scan_path', v_paper.storage_path,
    'scheme_path', v_scheme
  );
end;
$$;
revoke all on function public.review_detail(uuid) from public, anon;
grant execute on function public.review_detail(uuid) to authenticated;

create or replace function public.review_approve_all(
  p_expected integer,
  p_reason public.review_reason default null,
  p_medium text default null,
  p_year integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_id uuid;
  v_q public.questions;
  v_v public.question_versions;
  v_closed integer;
  v_approved integer := 0;
  v_skipped integer := 0;
begin
  perform private.require_reviewer();
  if not private.current_role_is('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.check_rate_limit('review_approve_all', 30, 3600);
  if p_expected is null or p_expected not between 1 and 5000 then
    raise exception 'invalid_count' using errcode = '22023';
  end if;

  -- The same questions review_queue lists for these filters, locked in a fixed order.
  select array_agg(q.id order by q.id) into v_ids
  from (
    select q.id
    from public.questions q
    where exists (select 1 from public.review_items i
                  where i.question_id = q.id and i.closed_at is null
                    and (p_reason is null or i.reason = p_reason))
      and (p_medium is null or q.locale_code = p_medium)
      and (p_year is null or q.past_paper_year = p_year)
    order by q.id
    for update
  ) q;

  if coalesce(cardinality(v_ids), 0) <> p_expected then
    raise exception 'queue_changed' using errcode = '40001';
  end if;

  foreach v_id in array v_ids loop
    select * into v_q from public.questions where id = v_id;
    v_v := private.latest_version(v_id);
    if v_q.status in ('rejected', 'retired') or v_v.id is null
       or not exists (select 1 from public.question_keys where version_id = v_v.id)
       or exists (select 1 from public.error_reports r
                  where r.question_id = v_id and r.status = 'open')
       -- ST-62: a question that names a blocked real person, brand or school stays for a person.
       or cardinality(private.blocked_names_in(v_v.stem || ' ' || v_v.options::text)) > 0 then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    update public.questions set status = 'live', live_version_id = v_v.id where id = v_id;
    v_closed := private.close_review_items(v_id, 'approved');
    perform private.audit('question.approved', 'questions', v_id::text,
      jsonb_build_object('version_id', v_v.id, 'version', v_v.version, 'items_closed', v_closed,
                         'bulk', true));
    v_approved := v_approved + 1;
  end loop;

  perform private.audit('question.approved_all', 'questions', null,
    jsonb_build_object('reason', p_reason, 'medium', p_medium, 'year', p_year,
                       'approved', v_approved, 'skipped', v_skipped));
  return jsonb_build_object('approved', v_approved, 'skipped', v_skipped);
end;
$$;
revoke all on function public.review_approve_all(integer, public.review_reason, text, integer) from public, anon;
grant execute on function public.review_approve_all(integer, public.review_reason, text, integer) to authenticated;

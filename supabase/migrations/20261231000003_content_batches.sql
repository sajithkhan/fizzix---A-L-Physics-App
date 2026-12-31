-- AD-15 · Version and roll back content (ADR-0052).
--
-- Question text, options, pictures and answers are already immutable versions
-- (question_versions + question_keys, ADR-0004) and every attempt records the version the
-- student saw. Two things could not be undone yet:
--   * which version is live (questions.status / live_version_id), changed by approvals,
--     corrections, "Approve all" and report handling;
--   * explanations, which the release writes into question_keys in place (AD-05).
--
-- Every such change is now kept in private.content_changes, grouped into a batch:
--   * a release step names its batch with the request header x-fizzix-batch
--     ("explanations/<run id>"), so a whole release run is one batch;
--   * anything else is one batch per request (one approval, one "Approve all").
-- An admin can roll a whole batch back to the previous live versions and explanations in one
-- action. Items changed again since are left alone and counted. The roll back is a batch too,
-- so it can be undone, and both are in the audit log. Nothing is ever deleted.

create table private.content_batches (
  id uuid primary key default gen_random_uuid(),
  batch_key text not null unique check (length(batch_key) between 3 and 120),
  kind text not null check (kind ~ '^[a-z_]{3,20}$'),
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  rolled_back_at timestamptz,
  rolled_back_by uuid references auth.users (id) on delete set null,
  rollback_batch_id uuid references private.content_batches (id),
  rollback_of uuid references private.content_batches (id)
);
alter table private.content_batches enable row level security;
create index content_batches_created_idx on private.content_batches (created_at desc);

create table private.content_changes (
  id bigint generated always as identity primary key,
  batch_id uuid not null references private.content_batches (id),
  question_id uuid not null references public.questions (id) on delete cascade,
  entity text not null check (entity in ('question', 'explanation')),
  version_id uuid references public.question_versions (id) on delete cascade,
  old_value jsonb not null,
  new_value jsonb not null,
  created_at timestamptz not null default now(),
  check ((entity = 'explanation') = (version_id is not null))
);
alter table private.content_changes enable row level security;
create index content_changes_batch_idx on private.content_changes (batch_id, id);

-- Kept history: changes and batches are never edited or deleted (a batch only gets its
-- roll-back marks, once).
create or replace function private.prevent_change_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'content history is append-only' using errcode = 'P0001';
end;
$$;
revoke all on function private.prevent_change_edit() from public, anon, authenticated;
create trigger content_changes_append_only before update or delete on private.content_changes
  for each row execute function private.prevent_change_edit();

create or replace function private.prevent_batch_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     or old.rolled_back_at is not null
     or new.id <> old.id or new.batch_key <> old.batch_key or new.kind <> old.kind
     or new.actor_id is distinct from old.actor_id or new.created_at <> old.created_at
     or (old.rollback_of is not null and new.rollback_of is distinct from old.rollback_of) then
    raise exception 'content history is append-only' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_batch_edit() from public, anon, authenticated;
create trigger content_batches_append_only before update or delete on private.content_batches
  for each row execute function private.prevent_batch_edit();

-- ---------------------------------------------------------------------------
-- Which batch a change belongs to
-- ---------------------------------------------------------------------------
create or replace function private.current_content_batch()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_set text := nullif(current_setting('fizzix.content_batch', true), '');
  v_claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  v_header text;
  v_key text;
  v_kind text;
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if v_set is not null then
    v_key := v_set;                                   -- a roll back names its own batch
    v_kind := split_part(v_set, '/', 1);
  else
    -- Only the release (service role) may name a batch, e.g. "explanations/12345678".
    if v_claims ->> 'role' = 'service_role' or current_user = 'service_role' then
      begin
        v_header := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-fizzix-batch';
      exception when others then
        v_header := null;
      end;
    end if;
    if v_header ~ '^[a-z_]{3,20}/[A-Za-z0-9._-]{1,60}$' then
      v_key := 'release:' || v_header;
      v_kind := split_part(v_header, '/', 1);
    else
      -- One batch per request: one API call is one statement of one transaction.
      v_key := 'tx:' || txid_current()::text || ':' || extract(epoch from statement_timestamp())::text;
      v_kind := case when v_actor is not null then 'review' else 'release' end;
    end if;
  end if;

  insert into private.content_batches (batch_key, kind, actor_id)
  values (v_key, v_kind, v_actor)
  on conflict (batch_key) do nothing;
  select b.id into v_id from private.content_batches b where b.batch_key = v_key;
  return v_id;
end;
$$;
revoke all on function private.current_content_batch() from public, anon, authenticated;

create or replace function private.record_question_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.content_changes (batch_id, question_id, entity, old_value, new_value)
  values (private.current_content_batch(), new.id, 'question',
          jsonb_build_object('status', old.status, 'live_version_id', old.live_version_id),
          jsonb_build_object('status', new.status, 'live_version_id', new.live_version_id));
  return null;
end;
$$;
revoke all on function private.record_question_change() from public, anon, authenticated;

create trigger questions_record_change
  after update of status, live_version_id on public.questions
  for each row
  when (old.status is distinct from new.status or old.live_version_id is distinct from new.live_version_id)
  execute function private.record_question_change();

create or replace function private.record_explanation_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.content_changes (batch_id, question_id, entity, version_id, old_value, new_value)
  select private.current_content_batch(), v.question_id, 'explanation', new.version_id,
         jsonb_build_object('explanation', old.explanation),
         jsonb_build_object('explanation', new.explanation)
  from public.question_versions v where v.id = new.version_id;
  return null;
end;
$$;
revoke all on function private.record_explanation_change() from public, anon, authenticated;

create trigger question_keys_record_change
  after update of explanation on public.question_keys
  for each row
  when (old.explanation is distinct from new.explanation)
  execute function private.record_explanation_change();

-- ---------------------------------------------------------------------------
-- Admin: recent batches
-- ---------------------------------------------------------------------------
create or replace function public.admin_content_batches(p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_limit is null or p_limit not between 1 and 100 or p_offset is null or p_offset not between 0 and 100000 then
    raise exception 'invalid_page' using errcode = '22023';
  end if;

  return coalesce((
    select jsonb_agg(row order by (row ->> 'created_at')::timestamptz desc, row ->> 'id')
    from (
      select jsonb_build_object(
               'id', b.id,
               'kind', b.kind,
               'run', case when b.batch_key ~ '^release:' then split_part(b.batch_key, '/', 2) end,
               'by', u.email,
               'created_at', b.created_at,
               'changes', s.changes,
               'questions', s.questions,
               'explanations', s.explanations,
               'years', s.years,
               'mediums', s.mediums,
               'rolled_back_at', b.rolled_back_at,
               'rollback_of', b.rollback_of
             ) as row
      from private.content_batches b
      left join auth.users u on u.id = b.actor_id
      cross join lateral (
        select count(*)::integer as changes,
               count(distinct c.question_id)::integer as questions,
               count(*) filter (where c.entity = 'explanation')::integer as explanations,
               coalesce(jsonb_agg(distinct q.past_paper_year) filter (where q.past_paper_year is not null), '[]') as years,
               coalesce(jsonb_agg(distinct q.locale_code), '[]') as mediums
        from private.content_changes c
        join public.questions q on q.id = c.question_id
        where c.batch_id = b.id
      ) s
      where s.changes > 0
      order by b.created_at desc, b.id
      limit p_limit offset p_offset
    ) x
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_content_batches(integer, integer) from public, anon;
grant execute on function public.admin_content_batches(integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: roll a batch back
-- ---------------------------------------------------------------------------
create or replace function public.admin_rollback_batch(p_batch uuid, p_expected integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_batch private.content_batches;
  v_count integer;
  v_change private.content_changes;
  v_rollback uuid;
  v_restored integer := 0;
  v_skipped integer := 0;
  v_hit integer;
begin
  perform private.require_admin();
  perform private.check_rate_limit('admin_rollback_batch', 20, 3600);
  if length(v_reason) not between 5 and 200 then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;

  select * into v_batch from private.content_batches b where b.id = p_batch for update;
  if v_batch.id is null then
    raise exception 'unknown_batch' using errcode = '22023';
  end if;
  if v_batch.rolled_back_at is not null then
    raise exception 'already_rolled_back' using errcode = '22023';
  end if;
  select count(*)::integer into v_count from private.content_changes c where c.batch_id = p_batch;
  if p_expected is null or v_count = 0 or p_expected <> v_count then
    raise exception 'batch_changed' using errcode = '40001';
  end if;

  -- The undo is a batch of its own (so it can be undone too).
  perform set_config('fizzix.content_batch', 'rollback/' || p_batch::text, true);
  v_rollback := private.current_content_batch();
  update private.content_batches set rollback_of = p_batch where id = v_rollback and rollback_of is null;

  -- Newest change first, so several changes to one item unwind in order. An item is put back
  -- only if it still looks the way this batch left it.
  for v_change in
    select * from private.content_changes c where c.batch_id = p_batch order by c.id desc
  loop
    if v_change.entity = 'question' then
      update public.questions q
         set status = (v_change.old_value ->> 'status')::public.question_status,
             live_version_id = nullif(v_change.old_value ->> 'live_version_id', '')::uuid
       where q.id = v_change.question_id
         and q.status = (v_change.new_value ->> 'status')::public.question_status
         and q.live_version_id is not distinct from nullif(v_change.new_value ->> 'live_version_id', '')::uuid;
      get diagnostics v_hit = row_count;
      -- Taken off live and not yet reviewed again: it waits in the review queue.
      if v_hit > 0 and v_change.new_value ->> 'status' = 'live'
         and v_change.old_value ->> 'status' in ('draft', 'auto_checked', 'in_review') then
        insert into public.review_items (question_id, reason, details)
        values (v_change.question_id, 'rolled_back', jsonb_build_object('batch_id', p_batch))
        on conflict (question_id, reason) where closed_at is null do nothing;
      end if;
    else
      update public.question_keys k
         set explanation = v_change.old_value -> 'explanation'
       where k.version_id = v_change.version_id
         and k.explanation = v_change.new_value -> 'explanation';
      get diagnostics v_hit = row_count;
    end if;
    if v_hit > 0 then v_restored := v_restored + 1; else v_skipped := v_skipped + 1; end if;
  end loop;
  perform set_config('fizzix.content_batch', '', true);

  update private.content_batches
     set rolled_back_at = now(), rolled_back_by = (select auth.uid()), rollback_batch_id = v_rollback
   where id = p_batch;

  perform private.audit('content.rolled_back', 'content_batch', p_batch::text,
    jsonb_build_object('kind', v_batch.kind, 'restored', v_restored, 'skipped', v_skipped,
                       'rollback_batch_id', v_rollback, 'reason', v_reason));
  return jsonb_build_object('restored', v_restored, 'skipped', v_skipped);
end;
$$;
revoke all on function public.admin_rollback_batch(uuid, integer, text) from public, anon;
grant execute on function public.admin_rollback_batch(uuid, integer, text) to authenticated;

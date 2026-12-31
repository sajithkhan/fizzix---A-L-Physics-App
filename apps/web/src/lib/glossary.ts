import {
  GlossaryTermList,
  glossaryErrorCode,
  glossarySaveRequest,
  type GlossaryErrorCode,
  type GlossaryTerm,
} from '@fizzix/shared';
import { supabase } from './supabase';

/**
 * AD-10 · the admin panel's glossary of exam terms. Staff read it (RLS); admins add, change
 * and remove terms through the server functions, which check the role, two-step sign-in and
 * every field again, and audit each change.
 */
export type GlossaryError = GlossaryErrorCode | 'unknown' | 'offline';
type Result<T> = { ok: true; data: T } | { ok: false; error: GlossaryError };

export interface Medium {
  code: string;
  name: string;
}
export interface GlossarySetup {
  subject: string;
  mediums: Medium[];
}

function failed(error: { message?: string | null } | null | undefined): {
  ok: false;
  error: GlossaryError;
} {
  const message = error?.message ?? '';
  if (/Failed to fetch|NetworkError|Load failed/i.test(message))
    return { ok: false, error: 'offline' };
  return { ok: false, error: glossaryErrorCode(message) };
}

/** The subject and the exam mediums a term is needed for, from the database (white-label). */
export async function loadSetup(): Promise<Result<GlossarySetup>> {
  const sb = supabase();
  const [subjects, locales] = await Promise.all([
    sb.from('subjects').select('slug').eq('is_active', true).order('created_at').limit(1),
    sb
      .from('locales')
      .select('code, native_name')
      .eq('is_active', true)
      .eq('is_enabled', true)
      .order('sort_order'),
  ]);
  if (subjects.error) return failed(subjects.error);
  if (locales.error) return failed(locales.error);
  const subject = (subjects.data as { slug: string }[] | null)?.[0]?.slug;
  const rows = (locales.data as { code: string; native_name: string }[] | null) ?? [];
  if (!subject || rows.length === 0) return { ok: false, error: 'unknown' };
  return {
    ok: true,
    data: { subject, mediums: rows.map((r) => ({ code: r.code, name: r.native_name })) },
  };
}

export async function loadTerms(): Promise<Result<GlossaryTerm[]>> {
  const { data, error } = await supabase()
    .from('glossary_terms')
    .select('id, concept, terms, note, updated_at')
    .order('concept');
  if (error) return failed(error);
  const parsed = GlossaryTermList.safeParse(data);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'unknown' };
}

export interface TermForm {
  id: string | null;
  concept: string;
  terms: Record<string, string>;
  note: string;
}

export async function saveTerm(setup: GlossarySetup, form: TermForm): Promise<Result<string>> {
  const request = glossarySaveRequest(setup.mediums.map((m) => m.code)).safeParse({
    p_id: form.id,
    p_subject: setup.subject,
    p_concept: form.concept,
    p_terms: form.terms,
    p_note: form.note,
  });
  if (!request.success) {
    const path = request.error.issues[0]?.path[0];
    if (path === 'p_concept') return { ok: false, error: 'invalid_concept' };
    if (path === 'p_note') return { ok: false, error: 'invalid_note' };
    return { ok: false, error: 'invalid_terms' };
  }
  const { data, error } = await supabase().rpc('admin_save_glossary_term', request.data);
  if (error) return failed(error);
  return typeof data === 'string' ? { ok: true, data } : { ok: false, error: 'unknown' };
}

export async function removeTerm(id: string): Promise<Result<null>> {
  const { error } = await supabase().rpc('admin_remove_glossary_term', { p_id: id });
  if (error) return failed(error);
  return { ok: true, data: null };
}

/** Terms whose concept or any medium's term contains the search text (any letter case). */
export function filterTerms(rows: readonly GlossaryTerm[], search: string): GlossaryTerm[] {
  const q = search.trim().toLocaleLowerCase();
  if (!q) return [...rows];
  return rows.filter(
    (r) =>
      r.concept.toLocaleLowerCase().includes(q) ||
      Object.values(r.terms).some((t) => t.toLocaleLowerCase().includes(q)),
  );
}

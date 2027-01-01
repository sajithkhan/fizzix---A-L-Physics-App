import {
  BlockedNameList,
  QuestionContextList,
  blockedNameErrorCode,
  blockedNameSaveRequest,
  type BlockedName,
  type BlockedNameErrorCode,
  type BlockedNameKind,
  type QuestionContext,
} from '@fizzix/shared';
import { supabase } from './supabase';

/**
 * ST-62 · the settings questions may be told in, and the real names (people, brands, schools)
 * no question may use. Staff read both (RLS); admins add and remove names through the server
 * functions, which check the role, two-step sign-in and the name again, and audit each change.
 */
export type BlockedNameError = BlockedNameErrorCode | 'unknown' | 'offline';
type Result<T> = { ok: true; data: T } | { ok: false; error: BlockedNameError };

function failed(error: { message?: string | null } | null | undefined): {
  ok: false;
  error: BlockedNameError;
} {
  const message = error?.message ?? '';
  if (/Failed to fetch|NetworkError|Load failed/i.test(message))
    return { ok: false, error: 'offline' };
  return { ok: false, error: blockedNameErrorCode(message) };
}

export async function loadNames(): Promise<Result<BlockedName[]>> {
  const { data, error } = await supabase()
    .from('blocked_names')
    .select('id, term, kind, note, created_at')
    .order('term');
  if (error) return failed(error);
  const parsed = BlockedNameList.safeParse(data);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'unknown' };
}

export async function loadContexts(): Promise<Result<QuestionContext[]>> {
  const { data, error } = await supabase()
    .from('question_contexts')
    .select('slug, name, guidance')
    .eq('is_active', true)
    .order('position');
  if (error) return failed(error);
  const parsed = QuestionContextList.safeParse(data);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'unknown' };
}

export interface NameForm {
  term: string;
  kind: BlockedNameKind;
  note: string;
}

export async function addName(form: NameForm): Promise<Result<string>> {
  const request = blockedNameSaveRequest.safeParse({
    p_term: form.term,
    p_kind: form.kind,
    p_note: form.note,
  });
  if (!request.success) {
    const path = request.error.issues[0]?.path[0];
    if (path === 'p_kind') return { ok: false, error: 'invalid_kind' };
    if (path === 'p_note') return { ok: false, error: 'invalid_note' };
    return { ok: false, error: 'invalid_name' };
  }
  const { data, error } = await supabase().rpc('admin_save_blocked_name', request.data);
  if (error) return failed(error);
  return typeof data === 'string' ? { ok: true, data } : { ok: false, error: 'unknown' };
}

export async function removeName(id: string): Promise<Result<null>> {
  const { error } = await supabase().rpc('admin_remove_blocked_name', { p_id: id });
  if (error) return failed(error);
  return { ok: true, data: null };
}

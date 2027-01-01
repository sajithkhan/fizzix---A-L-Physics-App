import {
  CreateChallengeResponse,
  GetPracticeSetResponse,
  NOTE_MAX,
  ReportErrorResponse,
  SetResult,
  SubmitAnswerResponse,
  toErrorCode,
  type Difficulty,
  type GetPracticeSetResponse as PracticeSet,
  type SubmitAnswerResponse as AnswerResult,
  type SetResult as FinishedSet,
} from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, toLoadError, type LoadError } from '@/lib/errors';

export const SET_SIZE = 10;

export type StartError =
  | 'no_questions'
  | 'no_due'
  | 'no_similar'
  | 'free_limit_reached'
  | 'rate_limited'
  | 'session_expired'
  | LoadError;

/**
 * ST-14 · starts a practice set from one unit (public.get_practice_set). The server picks the
 * questions, applies the free monthly limit (per unit) and records what was served. Questions come without
 * answers; the response is checked strictly so a leaked answer field fails loudly.
 */
export async function startPractice(
  unitId: string,
  difficulty: Difficulty | null,
): Promise<{ ok: true; set: PracticeSet } | { ok: false; error: StartError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('get_practice_set', {
      p_unit_id: unitId,
      p_size: SET_SIZE,
      ...(difficulty ? { p_difficulty: difficulty } : {}),
    });
    return toStartResult(data, error);
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

/**
 * ST-20 · one more question like an answered one (public.get_similar_question): same unit and
 * topic, same or next level, never seen before. Same rules as a set: free limit on the
 * server, no answer sent.
 */
export async function startSimilar(
  itemId: string,
): Promise<{ ok: true; set: PracticeSet } | { ok: false; error: StartError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('get_similar_question', { p_item_id: itemId });
    return toStartResult(data, error);
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

function toStartResult(
  data: unknown,
  error: unknown,
): { ok: true; set: PracticeSet } | { ok: false; error: StartError } {
  if (error) {
    if (isNetworkError(error)) return { ok: false, error: 'network' };
    const code = toErrorCode(error);
    if (
      code === 'no_questions' ||
      code === 'no_similar' ||
      code === 'free_limit_reached' ||
      code === 'rate_limited'
    ) {
      return { ok: false, error: code };
    }
    if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
    return { ok: false, error: 'internal' };
  }
  const parsed = GetPracticeSetResponse.safeParse(data);
  return parsed.success ? { ok: true, set: parsed.data } : { ok: false, error: 'internal' };
}

/** ST-43 · the free plan's questions a month in each unit (public app_config), for the limit message. */
export async function loadFreeUnitLimit(): Promise<number | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('value')
      .eq('key', 'free_monthly_mcq_per_unit')
      .maybeSingle();
    if (error || !data) return null;
    const value = Number((data as { value: unknown }).value);
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export type AnswerError =
  'already_answered' | 'free_limit_reached' | 'rate_limited' | 'session_expired' | LoadError;

/**
 * ST-15 · sends the student's pick (public.submit_answer). The server records the attempt
 * first and only then returns whether it was right, the correct option and the explanation.
 * A question can be answered once; the server refuses a second try.
 */
export async function submitAnswer(
  itemId: string,
  selected: number,
): Promise<{ ok: true; result: AnswerResult } | { ok: false; error: AnswerError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('submit_answer', {
      p_item_id: itemId,
      p_selected: selected,
    });
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'already_answered' || code === 'rate_limited' || code === 'free_limit_reached') {
        return { ok: false, error: code };
      }
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = SubmitAnswerResponse.safeParse(data);
    return parsed.success ? { ok: true, result: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

export type ReportReason = 'wrong_answer' | 'unclear_explanation' | 'other';
export type ReportError = 'rate_limited' | 'session_expired' | LoadError;

/**
 * ST-21 · reports a wrong answer or explanation for the admin queue (public.report_error),
 * with the question and version the student saw. Reporting again before it is handled
 * returns the open report (alreadyReported).
 */
export async function reportError(
  itemId: string,
  reason: ReportReason,
  note: string,
): Promise<{ ok: true; alreadyReported: boolean } | { ok: false; error: ReportError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  const trimmed = note.trim().slice(0, NOTE_MAX);
  try {
    const { data, error } = await supabase.rpc('report_error', {
      p_item_id: itemId,
      p_reason: reason,
      ...(trimmed ? { p_note: trimmed } : {}),
    });
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'rate_limited') return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = ReportErrorResponse.safeParse(data);
    return parsed.success
      ? { ok: true, alreadyReported: parsed.data.already_reported }
      : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

export type FinishError = 'set_not_finished' | 'rate_limited' | 'session_expired' | LoadError;

/**
 * ST-35 · ends a practice set (public.finish_practice_set). The server works out the score,
 * the time (its own clock), stars, XP and level, and stores the result once; asking again
 * returns the same result. Wrong answers come with their explanations (already recorded).
 */
export async function finishSet(
  setId: string,
): Promise<{ ok: true; result: FinishedSet } | { ok: false; error: FinishError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('finish_practice_set', { p_set_id: setId });
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'set_not_finished' || code === 'rate_limited') return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = SetResult.safeParse(data);
    return parsed.success ? { ok: true, result: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

export type ChallengeError = 'set_not_finished' | 'rate_limited' | 'session_expired' | LoadError;

/**
 * ST-36 · a challenge link for a finished set (public.create_challenge). The link holds a
 * random challenge ID only; the friend gets the same questions in the same order, and the
 * link expires after 7 days. Sending again returns the same link.
 */
export async function createChallenge(
  setId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: ChallengeError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('create_challenge', { p_set_id: setId });
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'set_not_finished' || code === 'rate_limited') return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = CreateChallengeResponse.safeParse(data);
    return parsed.success ? { ok: true, url: parsed.data.url } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

import { MyMistakes, ReviewSet, toErrorCode } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * ST-68 · Review my mistakes (public.get_my_mistakes, start_review_set; ADR-0062). The server
 * keeps every due date (Sri Lanka days) and picks the set; a review set is answered with
 * submit_answer like any practice set, so answers still come only after an attempt.
 */
export type MistakesError =
  'no_due' | 'free_limit_reached' | 'rate_limited' | 'session_expired' | LoadError;

async function call<T>(
  fn: string,
  parse: (data: unknown) => { success: true; data: T } | { success: false },
): Promise<{ ok: true; value: T } | { ok: false; error: MistakesError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc(fn);
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'no_due' || code === 'free_limit_reached' || code === 'rate_limited')
        return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = parse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

/** My mistakes: due today, waiting, learned, the due list and the next 14 days. */
export const loadMistakes = () => call('get_my_mistakes', (d) => MyMistakes.safeParse(d));

/** Start a review set of up to 10 due mistakes, oldest first (no answers sent). */
export const startReview = () => call('start_review_set', (d) => ReviewSet.safeParse(d));

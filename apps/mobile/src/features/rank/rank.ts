import { MyRank, toErrorCode } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * ST-63 · my rank this season (public.get_my_rank). Points are counted on the server from my
 * right answers, level 3 questions, the Fizzle and challenge wins; the app only shows them.
 */
export type RankError = 'session_expired' | LoadError;
export type RankLoad = { ok: true; value: MyRank } | { ok: false; error: RankError };

export async function loadMyRank(): Promise<RankLoad> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('get_my_rank');
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      if (toErrorCode(error) === 'not_authenticated')
        return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = MyRank.safeParse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

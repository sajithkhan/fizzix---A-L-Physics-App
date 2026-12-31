import { FizzleResponse, FizzleShareLink, toErrorCode } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * ST-60 · today's Fizzle (public.get_fizzle, start_fizzle, answer_fizzle). The server picks
 * the question, runs the 60-second clock and keeps the answer until my try is recorded.
 */
export type FizzleError =
  'no_fizzle' | 'already_answered' | 'rate_limited' | 'session_expired' | LoadError;
export type FizzleCall = { ok: true; value: FizzleResponse } | { ok: false; error: FizzleError };

async function call(fn: string, args?: Record<string, unknown>): Promise<FizzleCall> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'no_fizzle' || code === 'already_answered' || code === 'rate_limited')
        return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = FizzleResponse.safeParse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

export const loadFizzle = () => call('get_fizzle');
export const startFizzle = () => call('start_fizzle');
/** `null`: my screen's clock reached 0 (the server decides if the time is really up). */
export const answerFizzle = (selected: number | null) =>
  call('answer_fizzle', { p_selected: selected });

/** ST-61 · the link for today's finished play (public.share_fizzle). */
export type FizzleShareCall =
  | { ok: true; url: string }
  | { ok: false; error: 'not_played' | 'rate_limited' | 'session_expired' | LoadError };

export async function shareFizzleLink(): Promise<FizzleShareCall> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('share_fizzle');
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'not_played' || code === 'rate_limited') return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = FizzleShareLink.safeParse(data);
    return parsed.success ? { ok: true, url: parsed.data.url } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

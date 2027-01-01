import { SquadCheers, SquadLeague, toErrorCode, type CheerKind } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * ST-67 · weekly squad league (public.get_squad_league, cheer_squad). The server counts every
 * score and keeps the badges; the app only shows them. Cheers are three fixed reactions: there
 * is no chat.
 */
export type LeagueError = 'not_in_squad' | 'rate_limited' | 'session_expired' | LoadError;

async function call<T>(
  fn: string,
  args: Record<string, unknown> | undefined,
  parse: (data: unknown) => { success: true; data: T } | { success: false },
): Promise<{ ok: true; value: T } | { ok: false; error: LeagueError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'not_in_squad' || code === 'rate_limited') return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = parse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

/** This week's table for a medium (default: my squad's medium, else my exam medium). */
export const loadLeague = (locale?: string) =>
  call('get_squad_league', locale ? { p_locale: locale } : undefined, (d) =>
    SquadLeague.safeParse(d),
  );

/** Tap a cheer on or off for my squad this week. */
export const cheerSquad = (kind: CheerKind) =>
  call('cheer_squad', { p_kind: kind }, (d) => SquadCheers.safeParse(d));

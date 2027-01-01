import { BattlePlay, SquadBattle, SquadBattles, toErrorCode } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * ST-66 · squad battles (public.get_squad_battles, create_squad_battle, play_squad_battle).
 * The server picks the questions, runs each play's clock and counts every score; the app
 * sits a play like a model paper (start_model_paper and the rest).
 */
export type BattleError =
  | 'not_captain'
  | 'premium_required'
  | 'unknown_squad'
  | 'own_squad'
  | 'other_medium'
  | 'unknown_unit'
  | 'no_questions'
  | 'battle_open'
  | 'unknown_battle'
  | 'battle_closed'
  | 'already_played'
  | 'rate_limited'
  | 'session_expired'
  | LoadError;

const KNOWN = [
  'not_captain',
  'premium_required',
  'unknown_squad',
  'own_squad',
  'other_medium',
  'unknown_unit',
  'no_questions',
  'battle_open',
  'unknown_battle',
  'battle_closed',
  'already_played',
  'rate_limited',
] as const;

async function call<T>(
  fn: string,
  args: Record<string, unknown> | undefined,
  parse: (data: unknown) => { success: true; data: T } | { success: false },
): Promise<{ ok: true; value: T } | { ok: false; error: BattleError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if ((KNOWN as readonly string[]).includes(code))
        return { ok: false, error: code as (typeof KNOWN)[number] };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = parse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

export const loadBattles = () =>
  call('get_squad_battles', undefined, (d) => SquadBattles.safeParse(d));
export const createBattle = (code: string, unitId: string) =>
  call('create_squad_battle', { p_code: code, p_unit_id: unitId }, (d) => SquadBattle.safeParse(d));
export const playBattle = (battleId: string) =>
  call('play_squad_battle', { p_battle_id: battleId }, (d) => BattlePlay.safeParse(d));

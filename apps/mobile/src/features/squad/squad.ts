import { SquadInvite, SquadResponse, toErrorCode } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * ST-64 · my squad (public.get_my_squad, create_squad, remove_squad_member,
 * transfer_squad_captain). Every call returns the squad as it is now, so the screen just shows
 * what comes back. Premium, the one-squad rule and the captain's rights are the server's call.
 */
export type SquadError =
  | 'premium_required'
  | 'invalid_name'
  | 'invalid_school'
  | 'name_not_allowed'
  | 'already_in_squad'
  | 'not_captain'
  | 'unknown_member'
  | 'unknown_squad'
  | 'not_in_squad'
  | 'rate_limited'
  | 'session_expired'
  | LoadError;
export type SquadCall = { ok: true; value: SquadResponse } | { ok: false; error: SquadError };

const KNOWN = [
  'premium_required',
  'invalid_name',
  'invalid_school',
  'name_not_allowed',
  'already_in_squad',
  'not_captain',
  'unknown_member',
  'unknown_squad',
  'not_in_squad',
  'rate_limited',
] as const;

async function call(fn: string, args?: Record<string, unknown>): Promise<SquadCall> {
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
    const parsed = SquadResponse.safeParse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

export const loadMySquad = () => call('get_my_squad');
export const createSquad = (name: string, school: string | null) =>
  call('create_squad', { p_name: name, p_school: school });
export const removeSquadMember = (memberId: string) =>
  call('remove_squad_member', { p_member_id: memberId });
export const makeSquadCaptain = (memberId: string) =>
  call('transfer_squad_captain', { p_member_id: memberId });

/** ST-65 · what an invite link or code shows (public.get_squad_invite). */
export type SquadInviteCall =
  { ok: true; invite: SquadInvite } | { ok: false; error: 'rate_limited' | LoadError };

export async function loadSquadInvite(code: string): Promise<SquadInviteCall> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('get_squad_invite', { p_code: code });
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      return {
        ok: false,
        error: toErrorCode(error) === 'rate_limited' ? 'rate_limited' : 'internal',
      };
    }
    const parsed = SquadInvite.safeParse(data);
    return parsed.success ? { ok: true, invite: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

export const joinSquad = (code: string) => call('join_squad', { p_code: code });
export const leaveSquad = () => call('leave_squad');

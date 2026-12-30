import { ChallengeInvite, challengeToken, type ChallengeInvite as Invite } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * GU-01 · the challenge behind a link (public.get_challenge): the sender's first name, the
 * score and time to beat, the unit. Works signed in or not. A malformed token is sent as null,
 * so the server answers "unknown". The contract is strict: an id or answer fails loudly.
 */
export async function loadChallenge(
  token: string,
): Promise<{ ok: true; invite: Invite } | { ok: false; error: LoadError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const valid = challengeToken.safeParse(token).success;
    const { data, error } = await supabase.rpc('get_challenge', { p_token: valid ? token : null });
    if (error) return { ok: false, error: isNetworkError(error) ? 'network' : 'internal' };
    const parsed = ChallengeInvite.safeParse(data);
    return parsed.success ? { ok: true, invite: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

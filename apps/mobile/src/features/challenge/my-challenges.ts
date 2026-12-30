import { GetMyChallengesResponse, type MyChallenge } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, type LoadError } from '@/lib/errors';

/**
 * ST-38 · my challenges and the friends who finished them (public.get_my_challenges). Who won
 * comes from the server: the higher score wins; with equal scores, the faster time.
 */
export async function loadMyChallenges(): Promise<
  { ok: true; value: GetMyChallengesResponse } | { ok: false; error: LoadError }
> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('get_my_challenges');
    if (error) return { ok: false, error: isNetworkError(error) ? 'network' : 'internal' };
    const parsed = GetMyChallengesResponse.safeParse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: isNetworkError(err) ? 'network' : 'internal' };
  }
}

/** ST-38 · I have looked at my results: Home stops saying a friend finished. */
export async function markChallengeResultsSeen(): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  try {
    const { error } = await supabase.rpc('mark_challenge_results_seen');
    return !error;
  } catch {
    return false;
  }
}

/** The friend who finished most recently among the new results, for Home's notice. */
export function latestNewFriend(challenges: MyChallenge[]): string | null {
  let best: { name: string; at: number } | null = null;
  for (const c of challenges) {
    for (const r of c.results) {
      const at = Date.parse(r.finished_at);
      if (r.new && (!best || at > best.at)) best = { name: r.nickname, at };
    }
  }
  return best?.name ?? null;
}

/** "30 Dec" in Sri Lanka time. */
export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Colombo',
  }).format(new Date(iso));
}

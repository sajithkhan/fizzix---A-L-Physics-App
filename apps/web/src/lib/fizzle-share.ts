import type { SupabaseClient } from '@supabase/supabase-js';
import { FizzleSharePage, fizzleToken } from '@fizzix/shared';

export type FizzleShareLoad = { status: 'ready'; page: FizzleSharePage } | { status: 'error' };

/**
 * ST-61 · a shared Fizzle result: the sender's first name, the day, right or wrong, the time
 * and the place. The contract is strict, so a question, option or answer in the data fails the
 * page instead of showing. A malformed token never reaches the server.
 */
export async function loadFizzleShare(
  client: SupabaseClient,
  token: string,
): Promise<FizzleShareLoad> {
  try {
    const valid = fizzleToken.safeParse(token).success;
    const { data, error } = await client.rpc('get_fizzle_share', { p_token: valid ? token : null });
    if (error) return { status: 'error' };
    const parsed = FizzleSharePage.safeParse(data);
    return parsed.success ? { status: 'ready', page: parsed.data } : { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

/** ST-61 · "Play in the app": an Android intent link that opens the app's Fizzle. */
export function fizzleIntentUrl(token: string, scheme: string | undefined): string | null {
  if (!scheme || !/^[a-z][a-z0-9+.-]*$/.test(scheme)) return null;
  if (!fizzleToken.safeParse(token).success) return null;
  return `intent://f/${token}#Intent;scheme=${scheme};end`;
}

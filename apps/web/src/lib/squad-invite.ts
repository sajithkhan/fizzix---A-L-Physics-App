import type { SupabaseClient } from '@supabase/supabase-js';
import { SquadInvite, parseSquadCode } from '@fizzix/shared';

export type SquadInviteLoad = { status: 'ready'; invite: SquadInvite } | { status: 'error' };

/**
 * ST-65 · a squad invite link (…/s/<code>): the squad's name and school tag, its captain's
 * username and how many members it has. A malformed code never reaches the server.
 */
export async function loadSquadInvite(
  client: SupabaseClient,
  code: string,
): Promise<SquadInviteLoad> {
  try {
    const { data, error } = await client.rpc('get_squad_invite', {
      p_code: parseSquadCode(code),
    });
    if (error) return { status: 'error' };
    const parsed = SquadInvite.safeParse(data);
    return parsed.success ? { status: 'ready', invite: parsed.data } : { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

/** ST-65 · "Join in the app": an Android intent link that opens the app's invite screen. */
export function squadIntentUrl(code: string, scheme: string | undefined): string | null {
  if (!scheme || !/^[a-z][a-z0-9+.-]*$/.test(scheme)) return null;
  const parsed = parseSquadCode(code);
  if (!parsed) return null;
  return `intent://s/${parsed}#Intent;scheme=${scheme};end`;
}

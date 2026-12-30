import type { SupabaseClient } from '@supabase/supabase-js';
import { ChallengeInvite, challengeToken } from '@fizzix/shared';

export type ChallengeLoad = { status: 'ready'; invite: ChallengeInvite } | { status: 'error' };

/**
 * GU-01 · the challenge behind a link: the sender's first name, the score and time to beat,
 * the unit. The contract is strict, so an id, question or answer in the data fails the page
 * instead of showing. A malformed token never reaches the server.
 */
export async function loadChallenge(client: SupabaseClient, token: string): Promise<ChallengeLoad> {
  try {
    // A malformed token is sent as null: the server answers "unknown" with the download link.
    const valid = challengeToken.safeParse(token).success;
    const { data, error } = await client.rpc('get_challenge', { p_token: valid ? token : null });
    if (error) return { status: 'error' };
    const parsed = ChallengeInvite.safeParse(data);
    return parsed.success ? { status: 'ready', invite: parsed.data } : { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

/**
 * GU-01 · "Open in the app": an Android intent link to the app's own scheme for this challenge
 * (the app opens on its challenge screen). Without a configured scheme there is no button; a
 * verified App Link (assetlinks.json) opens the app from the WhatsApp link directly anyway.
 */
export function appIntentUrl(token: string, scheme: string | undefined): string | null {
  if (!scheme || !/^[a-z][a-z0-9+.-]*$/.test(scheme)) return null;
  if (!challengeToken.safeParse(token).success) return null;
  return `intent://c/${token}#Intent;scheme=${scheme};end`;
}

/**
 * GU-01 · Android App Links: the apps (package names) and signing certificates (SHA-256) that
 * may open this site's /c/ links. Both come from the deployment's environment, comma
 * separated; nothing is listed until they are set.
 */
export function assetLinks(packages: string | undefined, fingerprints: string | undefined) {
  const pkgs = (packages ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => /^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(p));
  const certs = (fingerprints ?? '')
    .split(',')
    .map((f) => f.trim().toUpperCase())
    .filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f));
  if (pkgs.length === 0 || certs.length === 0) return [];
  return pkgs.map((pkg) => ({
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: certs },
  }));
}

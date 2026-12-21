'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ACCESS_PATHS, accessState, type AccessState } from './access';
import { supabase } from './supabase';

/** Reads the visitor's session, role and two-factor state. */
export async function loadAccess(): Promise<AccessState> {
  const sb = supabase();
  const { data: userData } = await sb.auth.getUser();
  const user = userData.user;
  if (!user) return 'login';
  const [{ data: profile }, { data: factors }, { data: level }] = await Promise.all([
    sb.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    sb.auth.mfa.listFactors(),
    sb.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  return accessState({
    signedIn: true,
    role: (profile as { role?: string } | null)?.role ?? null,
    verifiedFactors: (factors?.totp ?? []).filter((f) => f.status === 'verified').length,
    currentLevel: level?.currentLevel ?? null,
  });
}

/**
 * Keeps a page for one access state: anyone in another state is sent to their page.
 * Returns true once the visitor belongs here.
 */
export function useAccess(want: AccessState): { ready: boolean; recheck: () => void } {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const recheck = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    loadAccess()
      .then((state) => {
        if (!live) return;
        if (state === want) setReady(true);
        else router.replace(state === 'ok' ? '/admin' : ACCESS_PATHS[state]);
      })
      .catch(() => live && router.replace(ACCESS_PATHS.login));
    return () => {
      live = false;
    };
  }, [want, router, tick]);

  return { ready, recheck };
}

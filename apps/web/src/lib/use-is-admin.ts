'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/**
 * True once the signed-in staff member is an admin. Only decides what the page shows; every
 * admin function checks the role again on the server.
 */
export function useIsAdmin(ready: boolean): boolean {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void (async () => {
      const sb = supabase();
      const { data: userData } = await sb.auth.getUser();
      if (!userData.user) return;
      const { data } = await sb
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle();
      if (live) setIsAdmin((data as { role?: string } | null)?.role === 'admin');
    })();
    return () => {
      live = false;
    };
  }, [ready]);
  return isAdmin;
}

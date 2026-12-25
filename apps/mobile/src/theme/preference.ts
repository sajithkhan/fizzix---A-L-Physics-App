import { createContext, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSupabase } from '@/lib/supabase';

/** ST-47 · Light, dark, or follow the phone. Same values as the profile's `theme` column. */
export type ThemePref = 'light' | 'dark' | 'system';
export const THEME_PREFS: readonly ThemePref[] = ['light', 'dark', 'system'];
export const THEME_STORAGE_KEY = 'fizzix.theme';

function isThemePref(value: unknown): value is ThemePref {
  return typeof value === 'string' && (THEME_PREFS as readonly string[]).includes(value);
}

/** The choice saved on this phone; 'system' (follow the phone) when none or corrupt. */
export async function loadThemePref(): Promise<ThemePref> {
  try {
    const value = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    return isThemePref(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

/**
 * Remembers the choice on this phone (it applies at once, also offline) and, best effort,
 * on the profile so it can follow the student to a new phone later.
 */
export async function saveThemePref(pref: ThemePref): Promise<void> {
  await AsyncStorage.setItem(THEME_STORAGE_KEY, pref).catch(() => undefined);
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    await supabase.from('profiles').update({ theme: pref }).eq('id', userId);
  } catch {
    // The phone keeps the choice; the profile copy is only a convenience.
  }
}

export function schemeFor(pref: ThemePref, phone: string | null | undefined): 'light' | 'dark' {
  if (pref === 'system') return phone === 'dark' ? 'dark' : 'light';
  return pref;
}

export const ThemePrefContext = createContext<{ pref: ThemePref; setPref(pref: ThemePref): void }>({
  pref: 'system',
  setPref: () => undefined,
});

export function useThemePref() {
  return useContext(ThemePrefContext);
}

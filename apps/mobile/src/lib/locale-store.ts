import AsyncStorage from '@react-native-async-storage/async-storage';
import { isLocale, type Locale } from '@fizzix/shared';
import { getSupabase } from './supabase';

export const LOCALE_STORAGE_KEY = 'fizzix.locale';

/** The language chosen on this device, or null on first launch (or if the value is corrupt). */
export async function loadSavedLocale(): Promise<Locale | null> {
  try {
    const value = await AsyncStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Saves the choice on the device, and on the student's profile when signed in. The profile
 * is what the server uses to pick question, explanation and audio language.
 * A failed profile write is retried on the next save; it never blocks the student.
 */
export async function saveLocale(locale: Locale): Promise<void> {
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, locale);

  const supabase = getSupabase();
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    await supabase.from('profiles').update({ locale_code: locale }).eq('id', userId);
  } catch {
    // Offline or server error: the device copy is kept and synced on the next change or sign-in.
  }
}

/**
 * Copies this device's medium onto the student's profile. The medium is usually chosen on
 * the first screen, before there is an account, so saveLocale could not store it on the
 * profile then; without this the server kept the default (Tamil) and served Tamil questions
 * to a Sinhala-medium student. Runs after sign-up and on every app start with a session.
 * Never throws: offline, it tries again on the next start.
 */
export async function syncLocaleToProfile(): Promise<void> {
  const locale = await loadSavedLocale();
  if (!locale) return;
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    await supabase.from('profiles').update({ locale_code: locale }).eq('id', userId);
  } catch {
    // Kept on the device; the next start tries again.
  }
}

/**
 * ST-48 · change the medium from Settings. The profile is written first, because the server
 * picks questions by it; the device copy changes only when that worked, so the screens never
 * show one medium while the server serves another.
 */
export async function changeLocale(locale: Locale): Promise<{ ok: true } | { ok: false }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false };
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return { ok: false };
    const { error } = await supabase
      .from('profiles')
      .update({ locale_code: locale })
      .eq('id', userId);
    if (error) return { ok: false };
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, locale);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

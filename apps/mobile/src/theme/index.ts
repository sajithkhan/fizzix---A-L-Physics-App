import { useColorScheme } from 'react-native';
import { palettes, type Palette } from './tokens';
import { schemeFor, useThemePref } from './preference';

/**
 * The colours for the current theme: the student's choice in Settings (ST-47), or the phone's
 * light/dark setting when they chose "Phone setting" (the default).
 */
export function useTheme(): { scheme: 'light' | 'dark'; colors: Palette } {
  const phone = useColorScheme();
  const { pref } = useThemePref();
  const scheme = schemeFor(pref, phone);
  return { scheme, colors: palettes[scheme] };
}

export { palettes, radius, space } from './tokens';
export type { Palette } from './tokens';
export { THEME_PREFS, ThemePrefContext, useThemePref, type ThemePref } from './preference';

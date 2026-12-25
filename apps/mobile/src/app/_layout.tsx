import { useEffect, useMemo, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Locale } from '@fizzix/shared';
import { createI18n } from '@/i18n';
import { loadSavedLocale } from '@/lib/locale-store';
import { LocaleContext } from '@/features/language/locale-context';
import { ScreenSkeleton } from '@/components/skeleton';
import { OfflineBanner } from '@/components/offline-banner';
import { SessionGuard } from '@/features/session/session-guard';
import { palettes } from '@/theme';
import { useColorScheme } from 'react-native';
import {
  loadThemePref,
  saveThemePref,
  schemeFor,
  ThemePrefContext,
  type ThemePref,
} from '@/theme/preference';

export default function RootLayout() {
  const [i18n] = useState(() => createI18n());
  const [saved, setSaved] = useState<Locale | null>(null);
  const [ready, setReady] = useState(false);
  const [pref, setPrefState] = useState<ThemePref>('system');
  const scheme = schemeFor(pref, useColorScheme());
  const colors = palettes[scheme];

  useEffect(() => {
    let active = true;
    // The saved value is the exam medium (content language); the UI is always English.
    void Promise.all([loadSavedLocale(), loadThemePref()]).then(([locale, theme]) => {
      if (!active) return;
      setSaved(locale);
      setPrefState(theme);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const localeState = useMemo(() => ({ saved, setSaved }), [saved]);
  // ST-47: every screen reads the theme from here, so a change applies everywhere at once.
  const themeState = useMemo(
    () => ({
      pref,
      setPref: (next: ThemePref) => {
        setPrefState(next);
        void saveThemePref(next);
      },
    }),
    [pref],
  );

  return (
    <SafeAreaProvider>
      <ThemePrefContext.Provider value={themeState}>
        <I18nextProvider i18n={i18n}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          {ready ? (
            <LocaleContext.Provider value={localeState}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.background },
                }}
              >
                {/* Tabs (ST-14) swap in place without a slide. */}
                <Stack.Screen name="home" options={{ animation: 'none' }} />
                <Stack.Screen name="units" options={{ animation: 'none' }} />
                <Stack.Screen name="settings" options={{ animation: 'none' }} />
                {/* ST-43: Premium rises over the screen it opened from. */}
                <Stack.Screen name="premium" options={{ animation: 'slide_from_bottom' }} />
              </Stack>
              <SessionGuard />
              <OfflineBanner />
            </LocaleContext.Provider>
          ) : (
            <ScreenSkeleton />
          )}
        </I18nextProvider>
      </ThemePrefContext.Provider>
    </SafeAreaProvider>
  );
}

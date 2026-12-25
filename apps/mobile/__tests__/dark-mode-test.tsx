/**
 * ST-47 · Switch to dark mode (Screen 9)
 *
 * AC1 Settings › "Appearance" has Light, Dark and Phone setting.
 * AC2 The change applies to every screen at once and is remembered.
 * AC3 Text contrast meets 4.5:1 in both themes (theme-contrast in palette tests), and ✓ / ✗
 *     marks stay on right and wrong answers (answer-mcq-test).
 */
import * as ReactNative from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { analytics } from '@/lib/analytics';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { palettes } from '@/theme/tokens';
import { THEME_STORAGE_KEY } from '@/theme/preference';
import en from '@/i18n/en.json';
import { fakeBackend } from '../test-utils/fake-backend';

function backgroundOf(testId: string): unknown {
  const style = ReactNative.StyleSheet.flatten(screen.getByTestId(testId).props.style);
  return style?.backgroundColor;
}

async function openApp(phone: 'light' | 'dark' = 'light', saved?: string) {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(phone);
  const backend = fakeBackend({ completed: true });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  if (saved) await AsyncStorage.setItem(THEME_STORAGE_KEY, saved);
  const router = await renderRouter('src/app', { initialUrl: '/' });
  await screen.findByTestId('home-screen');
  return { router, ...backend };
}

async function openSettings() {
  await fireEvent.press(screen.getByTestId('nav-settings'));
  await screen.findByTestId('settings-screen');
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});
afterEach(() => jest.restoreAllMocks());

describe('ST-47 AC1: Settings › Appearance', () => {
  it('offers Light, Dark and Phone setting, with Phone setting chosen at first', async () => {
    await openApp();
    await openSettings();
    expect(screen.getByText(en.settings.appearance)).toBeOnTheScreen();
    expect(screen.getByTestId('settings-theme-light')).toHaveTextContent(en.settings.themes.light);
    expect(screen.getByTestId('settings-theme-dark')).toHaveTextContent(en.settings.themes.dark);
    expect(screen.getByTestId('settings-theme-system')).toHaveTextContent(
      en.settings.themes.system,
    );
    expect(screen.getByTestId('settings-theme-system')).toBeSelected();
  });
});

describe('ST-47 AC2: applies at once, everywhere, and is remembered', () => {
  it('Dark turns this screen and the next ones dark, on a light phone', async () => {
    await openApp('light');
    await openSettings();
    expect(backgroundOf('settings-screen')).toBe(palettes.light.background);
    await fireEvent.press(screen.getByTestId('settings-theme-dark'));
    await waitFor(() => expect(backgroundOf('settings-screen')).toBe(palettes.dark.background));
    await fireEvent.press(screen.getByTestId('nav-home'));
    await screen.findByTestId('home-screen');
    expect(backgroundOf('home-screen')).toBe(palettes.dark.background);
  });

  it('is saved on the phone and, best effort, on the profile', async () => {
    const { calls } = await openApp('light');
    await openSettings();
    await fireEvent.press(screen.getByTestId('settings-theme-dark'));
    await waitFor(async () => expect(await AsyncStorage.getItem(THEME_STORAGE_KEY)).toBe('dark'));
    await waitFor(() =>
      expect(calls.updates).toContainEqual(['profiles', { theme: 'dark' }, 'u1']),
    );
    expect(analytics.events()).toContainEqual({ name: 'theme_changed', props: { theme: 'dark' } });
  });

  it('a saved Dark is used when the app opens again', async () => {
    await openApp('light', 'dark');
    expect(backgroundOf('home-screen')).toBe(palettes.dark.background);
  });

  it('Light stays light on a dark phone', async () => {
    await openApp('dark', 'light');
    expect(backgroundOf('home-screen')).toBe(palettes.light.background);
  });

  it('Phone setting follows the phone', async () => {
    await openApp('dark', 'system');
    expect(backgroundOf('home-screen')).toBe(palettes.dark.background);
  });
});

describe('ST-47 AC3: text contrast is at least 4.5:1 in both themes', () => {
  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  }
  function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  }
  const pairs: Array<[string, string]> = [
    ['text', 'background'],
    ['text', 'surface'],
    ['textMuted', 'background'],
    ['textMuted', 'surface'],
    ['danger', 'surface'],
    ['correctText', 'correctBg'],
    ['wrongText', 'wrongBg'],
  ];
  for (const scheme of ['light', 'dark'] as const) {
    for (const [fg, bg] of pairs) {
      it(`${scheme}: ${fg} on ${bg}`, () => {
        const p = palettes[scheme] as unknown as Record<string, string>;
        expect(contrast(p[fg]!, p[bg]!)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

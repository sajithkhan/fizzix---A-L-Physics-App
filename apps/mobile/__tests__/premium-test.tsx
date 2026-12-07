/**
 * ST-43 · Free plan and the Premium screen (Screen 7)
 *
 * Free, per day: 10 MCQs answered (any units), 1 model paper (view only, no download or
 * share), 1 Photo AI question. Nothing else. Premium: LKR 1,999 a month.
 *
 * AC1 When I reach a limit, a Premium screen opens explaining what I get.
 * AC2 I can close it and come back tomorrow.
 *
 * The server decides every limit and the price (supabase/tests/105_free_plan.test.sql);
 * here: what opens, what it says, and the ways out.
 */
import * as ReactNative from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { palettes } from '@/theme/tokens';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;
const LIMIT = { message: 'daily_limit_reached', code: 'P0402' };

async function render(initialUrl: string, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 10, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl });
  return { router, ...backend };
}

/** Opens Units and taps a unit when the free day is used up. */
async function hitLimit(opts: FakeBackendOptions = {}) {
  const app = await render('/units', { practiceError: LIMIT, ...opts });
  await fireEvent.press(await screen.findByTestId('unit-row-1'));
  await screen.findByTestId('premium-screen');
  return app;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  jest.restoreAllMocks();
});

describe('ST-43 AC1: reaching a limit opens Premium, explaining what I get', () => {
  it('starting a set with no free questions left opens Premium, saying why', async () => {
    const { router, calls } = await hitLimit();
    expect(router.getPathname()).toBe('/premium');
    expect(screen.getByRole('header', { name: en.premium.title })).toBeOnTheScreen();
    expect(await screen.findByTestId('premium-reason')).toHaveTextContent(
      "You've answered today's 10 free questions.",
      { exact: false },
    );
    expect(screen.getByTestId('premium-reset')).toHaveTextContent(
      /Free ones come back at midnight \(Sri Lanka time\), in about \d+h\./,
    );
    expect(calls.rpc.filter(([n]) => n === 'my_plan')).toHaveLength(1);
  });

  it('compares Free with Premium: questions, model papers, photos, parent report', async () => {
    await hitLimit();
    await screen.findByTestId('premium-compare');
    expect(screen.getByTestId('premium-row-mcq')).toHaveAccessibleName(
      'Questions a day: 10 / Unlimited',
    );
    expect(screen.getByTestId('premium-row-paper')).toHaveAccessibleName(
      'Model papers: 1 a day, view only / Unlimited, download and share',
    );
    expect(screen.getByTestId('premium-row-photo')).toHaveAccessibleName(
      'Photo questions: 1 a day / 5 a day',
    );
    expect(screen.getByTestId('premium-row-report')).toHaveAccessibleName(
      'Weekly parent report: Not included / Included',
    );
  });

  it('shows the monthly price, LKR 1,999; Subscribe waits for payments (ST-44)', async () => {
    await hitLimit();
    expect(await screen.findByTestId('premium-price')).toHaveTextContent('LKR 1,999 / month');
    expect(screen.getByTestId('premium-subscribe')).toBeDisabled();
    expect(screen.getByTestId('premium-soon')).toHaveTextContent(en.premium.soon);
  });

  it('the price comes from the server, not the app', async () => {
    await hitLimit({ priceLkr: 2499 });
    expect(await screen.findByTestId('premium-price')).toHaveTextContent('LKR 2,499 / month');
  });

  it('an answer refused for the limit opens Premium too', async () => {
    await render(`/practice?unit=${U1.id}&position=1&name=${encodeURIComponent(U1.names.ta!)}`, {
      answerError: LIMIT,
    });
    await fireEvent.press(await screen.findByTestId('practice-option-1'));
    expect(await screen.findByTestId('premium-reason')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'limit_reached',
      props: { feature: 'mcq' },
    });
    expect(analytics.events()).toContainEqual({
      name: 'premium_viewed',
      props: { reason: 'mcq' },
    });
  });

  it('a similar question past the limit opens Premium', async () => {
    await render(`/practice?similar=20000000-0000-4000-8000-000000000001`, {
      similarError: LIMIT,
    });
    expect(await screen.findByTestId('premium-reason')).toBeOnTheScreen();
  });
});

describe('ST-43 AC2: I can close it and come back tomorrow', () => {
  it('✕ closes Premium; the practice screen says when questions come back', async () => {
    const { router } = await hitLimit();
    expect(screen.getByTestId('premium-close')).toHaveAccessibleName(en.premium.close);
    await fireEvent.press(screen.getByTestId('premium-close'));
    expect(await screen.findByTestId('practice-limit')).toHaveTextContent(/midnight/);
    expect(router.getPathname()).toBe('/practice');
  });

  it('"Come back tomorrow" closes it too', async () => {
    await hitLimit();
    expect(screen.getByTestId('premium-later')).toHaveTextContent(en.premium.tomorrow);
    await fireEvent.press(screen.getByTestId('premium-later'));
    expect(await screen.findByTestId('practice-limit')).toBeOnTheScreen();
  });

  it('"Get Premium" on the limit message opens it again', async () => {
    await hitLimit();
    await fireEvent.press(screen.getByTestId('premium-close'));
    await fireEvent.press(await screen.findByTestId('practice-limit-upgrade'));
    expect(await screen.findByTestId('premium-reason')).toBeOnTheScreen();
  });

  it('opened on its own, it closes to Home', async () => {
    const { router } = await render('/premium');
    await screen.findByTestId('premium-compare');
    await fireEvent.press(screen.getByTestId('premium-close'));
    await waitFor(() => expect(router.getPathname()).toBe('/home'));
  });
});

describe('ST-43 Premium from Settings', () => {
  it('Settings has "Premium plans"; it opens without a limit message', async () => {
    const { router } = await render('/settings');
    await fireEvent.press(await screen.findByTestId('settings-premium'));
    expect(await screen.findByTestId('premium-compare')).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/premium');
    expect(screen.queryByTestId('premium-reason')).toBeNull();
    expect(screen.getByText(en.premium.intro)).toBeOnTheScreen();
    expect(screen.getByTestId('premium-later')).toHaveTextContent(en.premium.notNow);
    expect(analytics.events()).toContainEqual({
      name: 'premium_viewed',
      props: { reason: 'menu' },
    });
  });

  it('an unknown reason in the link is ignored', async () => {
    await render('/premium?reason=voice');
    await screen.findByTestId('premium-compare');
    expect(screen.queryByTestId('premium-reason')).toBeNull();
  });

  it('a Premium student sees that everything is unlocked, with no price', async () => {
    await render('/premium', { premium: true });
    expect(await screen.findByTestId('premium-active')).toHaveTextContent(en.premium.active);
    expect(screen.queryByTestId('premium-price')).toBeNull();
    expect(screen.queryByTestId('premium-subscribe')).toBeNull();
  });
});

describe('ST-43 states', () => {
  it('loading, then the plans', async () => {
    const backend = fakeBackend({ completed: true });
    const rpc = backend.client.rpc.bind(backend.client);
    let release: () => void = () => undefined;
    jest.spyOn(backend.client, 'rpc').mockImplementation(((
      name: string,
      args?: Record<string, unknown>,
    ) =>
      name === 'my_plan'
        ? new Promise((resolve) => {
            release = () => resolve(rpc(name, args));
          })
        : rpc(name, args)) as typeof backend.client.rpc);
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
    await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
    await renderRouter('src/app', { initialUrl: '/premium' });
    expect(await screen.findByTestId('premium-loading')).toBeOnTheScreen();
    release();
    expect(await screen.findByTestId('premium-compare')).toBeOnTheScreen();
  });

  it('offline: says so; Try again loads it', async () => {
    const { calls } = await render('/premium', {
      planError: { message: 'Network request failed', status: 0 },
    });
    expect(await screen.findByTestId('premium-error')).toHaveTextContent(en.premium.errors.network);
    fakeBackend({ completed: true });
    await fireEvent.press(screen.getByTestId('premium-error-action'));
    expect(await screen.findByTestId('premium-compare')).toBeOnTheScreen();
    expect(calls.rpc.filter(([n]) => n === 'my_plan').length).toBeGreaterThanOrEqual(1);
  });

  it('server error: a plain message, never a code', async () => {
    await render('/premium', { planError: { message: 'boom', code: 'XX000' } });
    const error = await screen.findByTestId('premium-error');
    expect(error).toHaveTextContent(en.premium.errors.internal);
    expect(error).not.toHaveTextContent(/XX000|boom/);
  });

  it('a malformed reply is treated as an error', async () => {
    await render('/premium', { priceLkr: 0 });
    expect(await screen.findByTestId('premium-error')).toHaveTextContent(
      en.premium.errors.internal,
    );
  });

  it('uses the dark palette in dark mode', async () => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark');
    await render('/premium');
    await screen.findByTestId('premium-compare');
    const root = screen.getByTestId('premium-screen');
    expect(ReactNative.StyleSheet.flatten(root.props.style).backgroundColor).toBe(
      palettes.dark.background,
    );
  });
});

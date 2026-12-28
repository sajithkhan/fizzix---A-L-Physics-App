/**
 * ST-33 · Share the paper on WhatsApp (Screen 8)
 *
 * AC1 "Share on WhatsApp" opens WhatsApp with a link and a short message.
 * AC2 The shared paper has questions only, no answers; it carries the app name and download
 *     link (server: supabase/tests/124_share_model_paper.test.sql; page: apps/web).
 * AC3 A friend opening the link sees the questions and is told answers are in the app (web).
 * The free plan's paper is view only: the server refuses the link and we point to Premium.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const [U1] = UNITS as [(typeof UNITS)[0]];
const LINK = 'https://share.example.test/p/AbCdEfGhIjKlMnOpQr_-12';

/** Home › My model paper › tick unit 1 › Make the paper: the preview. */
async function openPreview(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 40, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: '/paper' });
  await screen.findByTestId('paper-list');
  await fireEvent.press(screen.getByTestId('paper-unit-1'));
  await fireEvent.press(screen.getByTestId('paper-generate'));
  await screen.findByTestId('paper-preview');
  return backend;
}

let openURL: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => openURL.mockRestore());

describe('ST-33 AC1: Share on WhatsApp', () => {
  it('opens WhatsApp with a short message and the link', async () => {
    const { calls } = await openPreview({ premium: true });
    await fireEvent.press(screen.getByTestId('paper-share'));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    expect(calls.rpc.filter(([n]) => n === 'create_paper_share').map(([, a]) => a)).toEqual([
      { p_set_id: '30000000-0000-4000-8000-000000000009' },
    ]);
    const url = new URL(openURL.mock.calls[0][0] as string);
    expect(url.origin).toBe('https://wa.me');
    const text = url.searchParams.get('text')!;
    expect(text).toContain('Fizzix');
    expect(text).toContain('5 MCQs');
    expect(text).toContain('Answers and explanations are in the app');
    expect(text.endsWith(LINK)).toBe(true);
    expect(analytics.events()).toContainEqual({ name: 'paper_shared', props: { total: 5 } });
  });

  it('says the shared paper has no answers', async () => {
    await openPreview();
    expect(screen.getByTestId('paper-share-note')).toHaveTextContent(en.paper.share.note);
  });
});

describe('ST-33: the free plan is view only', () => {
  it('the server refuses the link, and Premium is one tap away', async () => {
    await openPreview({ paperShareError: { message: 'premium_required', code: 'P0402' } });
    await fireEvent.press(screen.getByTestId('paper-share'));
    expect(await screen.findByTestId('paper-share-locked')).toHaveTextContent(
      en.paper.share.locked,
      { exact: false },
    );
    expect(openURL).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('paper-share-premium'));
    expect(await screen.findByTestId('premium-screen')).toBeOnTheScreen();
  });
});

describe('ST-33: offline and error states', () => {
  it('offline says so and opens nothing', async () => {
    await openPreview({ paperShareError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(screen.getByTestId('paper-share'));
    expect(await screen.findByTestId('paper-share-error')).toHaveTextContent(
      en.paper.share.errors.network,
    );
    expect(openURL).not.toHaveBeenCalled();
  });

  it('when WhatsApp cannot open, says so', async () => {
    openURL.mockRejectedValue(new Error('no app'));
    await openPreview({ premium: true });
    await fireEvent.press(screen.getByTestId('paper-share'));
    expect(await screen.findByTestId('paper-share-error')).toHaveTextContent(
      en.paper.share.errors.no_whatsapp,
    );
  });

  it('a server failure never shows a code', async () => {
    await openPreview({ paperShareError: { message: 'permission denied', code: '42501' } });
    await fireEvent.press(screen.getByTestId('paper-share'));
    expect(await screen.findByTestId('paper-share-error')).toHaveTextContent(
      en.paper.share.errors.internal,
    );
    expect(screen.queryByText(/42501|permission/)).toBeNull();
  });
});

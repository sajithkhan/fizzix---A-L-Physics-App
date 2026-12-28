/**
 * ST-34 · Print or save as PDF (Screen 8)
 *
 * AC1 "Print / PDF" creates an A4 PDF in exam style, in my language, with no answers.
 * AC2 An answer key is a separate page, available only inside the app (sit-paper-test).
 * The free plan's paper is view only: the server refuses and we point to Premium.
 * The page itself: print-html-test. The server: supabase/tests/125_print_model_paper.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const [U1] = UNITS as [(typeof UNITS)[0]];
const printAsync = Print.printAsync as jest.Mock;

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

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  printAsync.mockReset();
  printAsync.mockResolvedValue(undefined);
});

describe('ST-34 AC1: Print / PDF', () => {
  it('opens printing with my paper as an A4 exam page, questions only', async () => {
    const { calls } = await openPreview({ premium: true });
    await fireEvent.press(screen.getByTestId('paper-print'));
    await waitFor(() => expect(printAsync).toHaveBeenCalledTimes(1));
    expect(calls.rpc.filter(([n]) => n === 'get_model_paper_print').map(([, a]) => a)).toEqual([
      { p_set_id: '30000000-0000-4000-8000-000000000009' },
    ]);
    // Printing does not start the timer.
    expect(calls.rpc.some(([n]) => n === 'start_model_paper')).toBe(false);
    const { html } = printAsync.mock.calls[0][0] as { html: string };
    expect(html).toContain('size: A4');
    expect(html).toContain('<html lang="ta">');
    expect(html).toContain('Fizzix · Model paper #1');
    expect(html).toContain('Time: 7 min · 3 MCQs');
    expect(html).toContain(`${U1.names.ta} (3)`);
    expect(html).toContain('வினா 3');
    expect(html).not.toMatch(/correct|answer key/i);
    expect(analytics.events()).toContainEqual({ name: 'paper_printed', props: { total: 3 } });
  });

  it('says printed papers have no answers', async () => {
    await openPreview();
    expect(screen.getByTestId('paper-share-note')).toHaveTextContent(en.paper.share.note);
  });
});

describe('ST-34: the free plan is view only', () => {
  it('the server refuses, and Premium is one tap away', async () => {
    await openPreview({ paperPrintError: { message: 'premium_required', code: 'P0402' } });
    await fireEvent.press(screen.getByTestId('paper-print'));
    expect(await screen.findByTestId('paper-print-locked')).toHaveTextContent(
      en.paper.print.locked,
      { exact: false },
    );
    expect(printAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('paper-print-premium'));
    expect(await screen.findByTestId('premium-screen')).toBeOnTheScreen();
  });
});

describe('ST-34: offline and error states', () => {
  it('offline says so and prints nothing', async () => {
    await openPreview({ paperPrintError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(screen.getByTestId('paper-print'));
    expect(await screen.findByTestId('paper-print-error')).toHaveTextContent(
      en.paper.print.errors.network,
    );
    expect(printAsync).not.toHaveBeenCalled();
  });

  it('when printing cannot open, says so', async () => {
    printAsync.mockRejectedValue(new Error('no print service'));
    await openPreview({ premium: true });
    await fireEvent.press(screen.getByTestId('paper-print'));
    expect(await screen.findByTestId('paper-print-error')).toHaveTextContent(
      en.paper.print.errors.print_failed,
    );
  });

  it('a server failure never shows a code', async () => {
    await openPreview({ paperPrintError: { message: 'permission denied', code: '42501' } });
    await fireEvent.press(screen.getByTestId('paper-print'));
    expect(await screen.findByTestId('paper-print-error')).toHaveTextContent(
      en.paper.print.errors.internal,
    );
    expect(screen.queryByText(/42501|permission/)).toBeNull();
  });
});

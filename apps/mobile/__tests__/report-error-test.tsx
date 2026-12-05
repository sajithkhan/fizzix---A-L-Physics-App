/**
 * ST-21 · Report an error (Screen 5)
 *
 * AC1 "Found a mistake? Report it" opens a short form: wrong answer / unclear explanation /
 *     other, plus an optional note.
 * AC2 The report goes to the admin queue (AD-09) with the question ID. The server saves the
 *     question and version from the served item (supabase/tests/103_report_error.test.sql);
 *     here: what the student picks and sends, and what they are told.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;
const ITEM = '20000000-0000-4000-8000-000000000001';

async function openReport(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 10, done: 0 } },
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', {
    initialUrl: `/practice?unit=${U1.id}&position=1&name=${encodeURIComponent(U1.names.ta!)}`,
  });
  await fireEvent.press(await screen.findByTestId('practice-option-1'));
  await fireEvent.press(await screen.findByTestId('practice-explain'));
  await fireEvent.press(await screen.findByTestId('explanation-report'));
  await screen.findByTestId('report-form');
  return backend;
}

const reports = (calls: { rpc: Array<[string, unknown]> }) =>
  calls.rpc.filter(([n]) => n === 'report_error').map(([, a]) => a);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-21 AC1: a short form', () => {
  it('"Found a mistake? Report it" opens three reasons and an optional note', async () => {
    await openReport();
    expect(screen.getByRole('header', { name: en.report.title })).toBeOnTheScreen();
    expect(within(screen.getByTestId('report-form')).getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByTestId('report-reason-wrong_answer')).toHaveAccessibleName(
      en.report.reasons.wrong_answer,
    );
    expect(screen.getByTestId('report-reason-unclear_explanation')).toBeOnTheScreen();
    expect(screen.getByTestId('report-reason-other')).toBeOnTheScreen();
    expect(screen.getByTestId('report-note')).toBeOnTheScreen();
  });

  it('Send waits until a reason is chosen', async () => {
    const { calls } = await openReport();
    expect(screen.getByTestId('report-send')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(reports(calls)).toEqual([]);
    await fireEvent.press(screen.getByTestId('report-reason-other'));
    expect(screen.getByTestId('report-reason-other')).toBeChecked();
    expect(screen.getByTestId('report-send')).toBeEnabled();
  });

  it('the note counts up to 500 characters', async () => {
    await openReport();
    await fireEvent.changeText(screen.getByTestId('report-note'), 'abc');
    expect(screen.getByTestId('report-count')).toHaveTextContent('3 / 500');
    expect(screen.getByTestId('report-note').props.maxLength).toBe(500);
  });

  it('"Back to explanation" leaves without sending', async () => {
    const { calls } = await openReport();
    await fireEvent.press(screen.getByTestId('report-cancel'));
    expect(await screen.findByTestId('explanation-report')).toBeOnTheScreen();
    expect(reports(calls)).toEqual([]);
  });
});

describe('ST-21 AC2: the report goes to the admin queue', () => {
  it('sends the question item, the reason and the note, then thanks me', async () => {
    const { calls } = await openReport();
    await fireEvent.press(screen.getByTestId('report-reason-wrong_answer'));
    await fireEvent.changeText(screen.getByTestId('report-note'), '  I think it is (3)  ');
    await fireEvent.press(screen.getByTestId('report-send'));

    expect(await screen.findByTestId('report-sent')).toHaveTextContent(en.report.sentTitle, {
      exact: false,
    });
    expect(reports(calls)).toEqual([
      { p_item_id: ITEM, p_reason: 'wrong_answer', p_note: 'I think it is (3)' },
    ]);
    expect(analytics.events()).toContainEqual({
      name: 'error_reported',
      props: {
        reason: 'wrong_answer',
        has_note: true,
        already_reported: false,
        unit_position: 1,
      },
    });
    await fireEvent.press(screen.getByTestId('report-done'));
    expect(await screen.findByTestId('explanation-report')).toBeOnTheScreen();
  });

  it('no note: none is sent', async () => {
    const { calls } = await openReport();
    await fireEvent.press(screen.getByTestId('report-reason-unclear_explanation'));
    await fireEvent.press(screen.getByTestId('report-send'));
    await screen.findByTestId('report-sent');
    expect(reports(calls)).toEqual([{ p_item_id: ITEM, p_reason: 'unclear_explanation' }]);
  });

  it('already reported: says so instead of thanking twice', async () => {
    await openReport({ alreadyReported: true });
    await fireEvent.press(screen.getByTestId('report-reason-other'));
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(await screen.findByTestId('report-sent')).toHaveTextContent(en.report.alreadyTitle, {
      exact: false,
    });
  });

  it('offline: says so and keeps what I wrote; Send again works', async () => {
    await openReport({ reportError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(screen.getByTestId('report-reason-other'));
    await fireEvent.changeText(screen.getByTestId('report-note'), 'typo');
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(await screen.findByTestId('report-error')).toHaveTextContent(en.report.errors.network);
    expect(screen.getByTestId('report-note').props.value).toBe('typo');
    expect(screen.getByTestId('report-reason-other')).toBeChecked();

    fakeBackend({ completed: true, progress: { [U1.id]: { questions: 10, done: 0 } } });
    await fireEvent.press(screen.getByTestId('report-send'));
    await waitFor(() => expect(screen.getByTestId('report-sent')).toBeOnTheScreen());
  });

  it('a server failure never shows a code', async () => {
    await openReport({ reportError: { message: 'unknown_item', code: '22023' } });
    await fireEvent.press(screen.getByTestId('report-reason-other'));
    await fireEvent.press(screen.getByTestId('report-send'));
    expect(await screen.findByTestId('report-error')).toHaveTextContent(en.report.errors.internal);
    expect(screen.queryByText(/22023|unknown_item/)).toBeNull();
  });
});

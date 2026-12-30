/**
 * ST-36 · Send a challenge on WhatsApp (Screen 10)
 *
 * AC1 "Send challenge on WhatsApp" opens WhatsApp with a ready message: my score, time and a
 *     challenge link.
 * AC2 The link holds a challenge ID only. It never contains answers or my phone number.
 * AC3 The challenge uses the same 10 questions in the same order and expires after 7 days
 *     (made and enforced by the server, tested in pgTAP 127).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, UNITS, type FakeBackendOptions } from '../test-utils/fake-backend';

const U1 = UNITS[0]!;
const SET_ID = '30000000-0000-4000-8000-000000000001';

/** Plays a 10-question set (8 right: option 3 is right) to its result. */
async function finishSet(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    completed: true,
    progress: { [U1.id]: { questions: 10, done: 0 } },
    setResultSeconds: 134,
    ...opts,
  });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', {
    initialUrl: `/practice?unit=${U1.id}&position=1&name=${encodeURIComponent(U1.names.ta!)}`,
  });
  await screen.findByTestId('practice-question');
  for (const pick of [3, 3, 3, 1, 3, 3, 3, 3, 5, 3]) {
    await fireEvent.press(screen.getByTestId(`practice-option-${pick}`));
    await screen.findByTestId('practice-result');
    await fireEvent.press(screen.getByTestId('practice-next'));
  }
  await screen.findByTestId('challenge-card');
  return backend;
}

let openURL: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => openURL.mockRestore());

describe('ST-36 AC1: WhatsApp opens with a ready message', () => {
  it('the result screen offers the challenge', async () => {
    await finishSet();
    expect(screen.getByRole('header', { name: en.challenge.title })).toBeOnTheScreen();
    expect(screen.getByTestId('challenge-card')).toHaveTextContent(
      /Same 10 questions, same order\. Can they beat 8 \/ 10\?/,
    );
    expect(screen.getByTestId('challenge-note')).toHaveTextContent(en.challenge.note);
  });

  it('sends my score, time and the link', async () => {
    const { calls } = await finishSet();
    await fireEvent.press(screen.getByRole('button', { name: en.challenge.button }));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    expect(calls.rpc).toContainEqual(['create_challenge', { p_set_id: SET_ID }]);
    const url = new URL(openURL.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://wa.me/');
    expect(url.searchParams.get('text')).toBe(
      `I got 8/10 in ${U1.names.ta} MCQs (2 min 14 s). Can you beat me? Same 10 questions. ` +
        'https://share.example.test/c/AbCdEfGhIjKlMnOpQr_-12',
    );
    expect(analytics.events()).toContainEqual({
      name: 'challenge_sent',
      props: { unit_position: 1, correct: 8, size: 10 },
    });
  });
});

describe('ST-36 AC2: the link holds a challenge ID only', () => {
  it('no phone number, set id or answers in the message', async () => {
    await finishSet();
    await fireEvent.press(screen.getByTestId('challenge-send'));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    const text = new URL(openURL.mock.calls[0][0] as string).searchParams.get('text')!;
    expect(text).not.toMatch(/077|\+94/);
    expect(text).not.toContain(SET_ID);
    expect(text).not.toMatch(/Answer|காரணம்/);
  });

  it('a link that is not a challenge ID is never sent', async () => {
    const backend = await finishSet();
    const real = backend.client.rpc.bind(backend.client);
    jest.spyOn(backend.client, 'rpc').mockImplementation(((
      name: string,
      args?: Record<string, unknown>,
    ) =>
      name === 'create_challenge'
        ? Promise.resolve({
            data: {
              url: 'https://share.example.test/c/AbCdEfGhIjKlMnOpQr_-12?phone=0770000001',
              expires_at: '2027-01-06T09:24:00+00:00',
            },
            error: null,
          })
        : real(name, args)) as never);
    await fireEvent.press(screen.getByTestId('challenge-send'));
    expect(await screen.findByTestId('challenge-error')).toHaveTextContent(
      en.challenge.errors.internal,
    );
    expect(openURL).not.toHaveBeenCalled();
  });
});

describe('ST-36 errors', () => {
  it('offline: says so, WhatsApp stays closed, and it can be tried again', async () => {
    await finishSet({ challengeError: { message: 'Network request failed', status: 0 } });
    await fireEvent.press(screen.getByTestId('challenge-send'));
    expect(await screen.findByTestId('challenge-error')).toHaveTextContent(
      en.challenge.errors.network,
    );
    expect(openURL).not.toHaveBeenCalled();
    expect(screen.getByTestId('challenge-send')).toBeEnabled();
    expect(analytics.events()).toContainEqual({
      name: 'challenge_send_failed',
      props: { reason: 'network' },
    });
  });

  it('too many challenges', async () => {
    await finishSet({ challengeError: { message: 'rate_limited', code: 'P0429' } });
    await fireEvent.press(screen.getByTestId('challenge-send'));
    expect(await screen.findByTestId('challenge-error')).toHaveTextContent(
      en.challenge.errors.rate_limited,
    );
  });

  it('WhatsApp missing: says so', async () => {
    await finishSet();
    openURL.mockRejectedValueOnce(new Error('no app'));
    await fireEvent.press(screen.getByTestId('challenge-send'));
    expect(await screen.findByTestId('challenge-error')).toHaveTextContent(
      en.challenge.errors.no_whatsapp,
    );
  });
});

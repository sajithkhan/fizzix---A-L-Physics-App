/**
 * GU-01 · Open a challenge link (Screen 12, in the app)
 *
 * AC1 The link opens the app if installed (route /c/<token>, from an App Link or "Open in the
 *     app"); otherwise the web page (apps/web, tested with Playwright).
 * AC2 It shows the sender's first name, "VS", the score and time to beat, the unit and 3 rules.
 * AC3 An expired or invalid link shows a friendly message.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

// A made-up link id with the right shape (22 base64url characters).
const TOKEN = 'a'.repeat(11) + 'B'.repeat(11);

async function open(path: string, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend(opts);
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await renderRouter('src/app', { initialUrl: path });
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('GU-01 AC1/AC2: the challenge opens in the app', () => {
  it('shows who, VS, the score and time to beat, the unit and the rules', async () => {
    const { calls } = await open(`/c/${TOKEN}`);
    expect(await screen.findByTestId('invite')).toBeOnTheScreen();
    expect(calls.rpc).toContainEqual(['get_challenge', { p_token: TOKEN }]);
    expect(screen.getByRole('header', { name: 'Arjun challenged you!' })).toBeOnTheScreen();
    expect(screen.getByText('VS')).toBeOnTheScreen();
    expect(screen.getByTestId('invite-score')).toHaveTextContent('8 / 10');
    expect(screen.getByLabelText('Score to beat: 8 out of 10')).toBeOnTheScreen();
    expect(screen.getByTestId('invite-time')).toHaveTextContent('in 2:14');
    // The unit is learning content, in the challenge's medium.
    expect(screen.getByTestId('invite-unit')).toHaveTextContent('பொறிமுறை');
    expect(screen.getByTestId('invite-rule-1')).toHaveTextContent(
      '1. The same 10 questions, in the same order.',
    );
    expect(screen.getByTestId('invite-rule-3')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'challenge_opened',
      props: { status: 'open', size: 10 },
    });
  });

  it('without a first name: "A friend"', async () => {
    await open(`/c/${TOKEN}`, {
      invite: {
        status: 'open',
        app_name: 'Fizzix',
        download_url: null,
        sender: null,
        score: 5,
        total: 10,
        seconds: 45,
        unit: null,
        medium: 'si',
        expires_at: '2027-01-06T09:24:00+00:00',
      },
    });
    expect(await screen.findByTestId('invite-title')).toHaveTextContent(en.invite.titleNoName);
    expect(screen.getByTestId('invite-time')).toHaveTextContent('in 0:45');
  });

  it('a malformed link is never sent to the server as it is', async () => {
    const { calls } = await open('/c/not-a-token', {
      invite: { status: 'unknown', app_name: 'Fizzix', download_url: null },
    });
    await screen.findByTestId('invite-gone');
    expect(calls.rpc).toContainEqual(['get_challenge', { p_token: null }]);
  });

  it('refuses data with anything extra (ids, answers)', async () => {
    await open(`/c/${TOKEN}`, {
      invite: {
        status: 'open',
        app_name: 'Fizzix',
        download_url: null,
        sender: 'Arjun',
        score: 8,
        total: 10,
        seconds: 134,
        unit: null,
        medium: 'ta',
        expires_at: '2027-01-06T09:24:00+00:00',
        set_id: '00000000-0000-0000-0000-000000000000',
      },
    });
    expect(await screen.findByTestId('invite-error')).toHaveTextContent(en.invite.errors.internal);
  });
});

describe('GU-01 AC3: expired or invalid', () => {
  it('expired: says so kindly, and Home', async () => {
    await open(`/c/${TOKEN}`, {
      invite: { status: 'expired', app_name: 'Fizzix', download_url: null },
    });
    expect(await screen.findByRole('header', { name: en.invite.goneTitle })).toBeOnTheScreen();
    expect(screen.getByTestId('invite-gone-body')).toHaveTextContent(en.invite.expired);
    expect(screen.getByTestId('invite-home')).toBeOnTheScreen();
  });

  it('unknown link', async () => {
    await open(`/c/${TOKEN}`, {
      invite: { status: 'unknown', app_name: 'Fizzix', download_url: null },
    });
    expect(await screen.findByTestId('invite-gone-body')).toHaveTextContent(en.invite.unknown);
  });
});

describe('GU-01 states', () => {
  it('offline: says so and tries again', async () => {
    const { calls } = await open(`/c/${TOKEN}`, {
      inviteError: { message: 'Network request failed', status: 0 },
    });
    expect(await screen.findByTestId('invite-error')).toHaveTextContent(en.invite.errors.network);
    await fireEvent.press(screen.getByTestId('invite-error-action'));
    expect(calls.rpc.filter(([n]) => n === 'get_challenge')).toHaveLength(2);
  });
});

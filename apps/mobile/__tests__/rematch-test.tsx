/**
 * ST-39 · Rematch or reply (Screen 13, app)
 *
 * AC1 "Rematch" creates a new challenge with 10 new questions from the same unit: it starts a
 *     new set in that unit (the server serves unseen questions first); its result sends the
 *     new challenge (ST-36).
 * AC2 "Tell <friend>" opens WhatsApp with the result message.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

const UNIT_ID = '33333333-3333-4333-8333-333333333333';
const friend = (nickname: string, score: number, seconds: number, outcome: string) => ({
  nickname,
  score,
  seconds,
  outcome,
  finished_at: '2026-12-30T11:00:00+00:00',
  new: false,
});
const challenge = (over: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  created_at: '2026-12-30T08:00:00+00:00',
  expires_at: '2027-01-06T08:00:00+00:00',
  expired: false,
  unit: { en: 'Mechanics', ta: 'பொறிமுறை', si: 'යාන්ත්‍ර විද්‍යාව' },
  unit_id: UNIT_ID,
  unit_position: 2,
  score: 7,
  total: 10,
  seconds: 200,
  xp: 78,
  results: [
    friend('Kavi', 8, 300, 'lost'),
    friend('Nila', 6, 100, 'won'),
    friend('Sena', 7, 200, 'draw'),
  ],
  ...over,
});

let openURL: jest.SpyInstance;

async function open(opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  const router = await renderRouter('src/app', { initialUrl: '/challenges' });
  await screen.findByTestId('challenge-0');
  return { router, ...backend };
}

const sentText = (n = 0) =>
  new URL(openURL.mock.calls[n][0] as string).searchParams.get('text') ?? '';

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => openURL.mockRestore());

describe('ST-39 AC1: rematch', () => {
  it('starts a new set of new questions in the same unit', async () => {
    const { router, calls } = await open({
      myChallenges: { new_results: 0, challenges: [challenge()] },
    });
    await fireEvent.press(screen.getByTestId('challenge-0-friend-0-rematch'));
    await screen.findByTestId('practice-screen');
    expect(router.getPathname()).toBe('/practice');
    expect(router.getSearchParams()).toMatchObject({
      unit: UNIT_ID,
      position: '2',
      name: 'பொறிமுறை',
    });
    await waitFor(() =>
      expect(
        calls.rpc.some(
          ([n, a]) =>
            n === 'get_practice_set' && (a as { p_unit_id?: string })?.p_unit_id === UNIT_ID,
        ),
      ).toBe(true),
    );
    expect(analytics.events()).toContainEqual({
      name: 'challenge_rematch',
      props: { unit_position: 2 },
    });
  });

  it('no rematch when the unit is gone', async () => {
    await open({
      myChallenges: {
        new_results: 0,
        challenges: [challenge({ unit: null, unit_id: null, unit_position: null })],
      },
    });
    expect(screen.queryByTestId('challenge-0-friend-0-rematch')).toBeNull();
    expect(screen.getByTestId('challenge-0-friend-0-tell')).toBeOnTheScreen();
  });
});

describe('ST-39 AC2: tell my friend', () => {
  it('they won: WhatsApp opens with both results', async () => {
    await open({ myChallenges: { new_results: 0, challenges: [challenge()] } });
    expect(screen.getByTestId('challenge-0-friend-0-tell')).toHaveTextContent('Tell Kavi');
    await fireEvent.press(screen.getByTestId('challenge-0-friend-0-tell'));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    expect(String(openURL.mock.calls[0][0])).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(sentText()).toBe(
      'Hi Kavi! You got 8/10 in 5:00 and I got 7/10 in 3:20. You won this time. Rematch?',
    );
    expect(analytics.events()).toContainEqual({
      name: 'challenge_result_told',
      props: { outcome: 'lost' },
    });
  });

  it('I won, or a draw', async () => {
    await open({ myChallenges: { new_results: 0, challenges: [challenge()] } });
    await fireEvent.press(screen.getByTestId('challenge-0-friend-1-tell'));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    expect(sentText()).toBe(
      'Hi Nila! I got 7/10 in 3:20 and you got 6/10 in 1:40. I won this time. Rematch?',
    );
    await fireEvent.press(screen.getByTestId('challenge-0-friend-2-tell'));
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(2));
    expect(sentText(1)).toBe("Hi Sena! We both got 7/10 in 3:20. It's a draw. Rematch?");
  });

  it('WhatsApp missing: says so', async () => {
    openURL.mockRejectedValue(new Error('no app'));
    await open({ myChallenges: { new_results: 0, challenges: [challenge()] } });
    await fireEvent.press(screen.getByTestId('challenge-0-friend-0-tell'));
    expect(await screen.findByTestId('challenge-0-friend-0-no-whatsapp')).toHaveTextContent(
      "WhatsApp didn't open. Is it installed?",
    );
  });
});

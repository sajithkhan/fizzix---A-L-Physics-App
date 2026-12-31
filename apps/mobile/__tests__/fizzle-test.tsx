/**
 * ST-60 · Fizzle: one daily question for everyone (Screen 15)
 *
 * AC1 One live MCQ a day, the same for every student in my medium (picked by the server).
 * AC2 One try with a 60-second timer run on the server; then right or wrong, my time and the
 *     explanation.
 * AC3 Free and Premium students can both play (no free-limit check in the app).
 * AC4 My Fizzle streak shows on Home.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { fakeBackend, type FakeBackendOptions } from '../test-utils/fake-backend';

const week = (last: boolean | null = null) =>
  Array.from({ length: 7 }, (_, i) => ({
    day: `2026-12-2${i + 5}`,
    correct: i === 6 ? last : i === 5 ? true : null,
  }));
const base = {
  day: '2026-12-31',
  day_number: 47,
  medium: 'ta',
  seconds: 60,
  unit: { id: '33333333-3333-4333-8333-333333333333', position: 2, name: 'இயக்கவியல்' },
};
const item = {
  item_id: '44444444-4444-4444-8444-444444444444',
  position: 1,
  stem: 'ஒரு முச்சக்கர வண்டி 2 s இல் நிறுத்தப்படுகிறது.',
  options: ['2 m s⁻²', '5 m s⁻²', '10 m s⁻²', '18 m s⁻²', '72 m s⁻²'],
  diagram_path: null,
  difficulty: 1,
  source: 'past_paper',
};
const NEW = {
  ...base,
  state: 'new',
  streak: 3,
  week: week(),
  seconds_left: null,
  item: null,
  result: null,
};
const PLAYING = { ...NEW, state: 'playing', seconds_left: 60, item };
const done = (selected: number | null, correct: boolean) => ({
  ...PLAYING,
  state: 'done',
  streak: 4,
  week: week(correct),
  seconds_left: null,
  result: {
    is_correct: correct,
    timed_out: selected === null,
    selected,
    time_ms: selected === null ? 60000 : 12400,
    top_percent: correct ? 8 : null,
    correct_option: 2,
    explanation: { theory: 'v = u + at' },
  },
});

type Reply = { data: unknown; error: { message: string } | null };
function server(replies: Record<string, Reply | Reply[]>): FakeBackendOptions['fizzle'] {
  return (name) => {
    const r = replies[name];
    if (Array.isArray(r)) return (r.length > 1 ? r.shift() : r[0])!;
    return r ?? { data: null, error: { message: 'internal' } };
  };
}

async function open(path: string, opts: FakeBackendOptions = {}) {
  const backend = fakeBackend({ completed: true, ...opts });
  await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'ta');
  await AsyncStorage.setItem(ACCOUNT_COMPLETE_KEY, '1');
  await renderRouter('src/app', { initialUrl: path });
  return backend;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
});

describe('ST-60 AC1/AC2: one try, timed by the server', () => {
  it('shows nothing of the question until I start, then the question and the clock', async () => {
    const { calls } = await open('/fizzle', {
      fizzle: server({
        get_fizzle: { data: NEW, error: null },
        start_fizzle: { data: PLAYING, error: null },
        answer_fizzle: { data: done(2, true), error: null },
      }),
    });
    await screen.findByTestId('fizzle-start');
    expect(screen.getByTestId('fizzle-day')).toHaveTextContent(
      'Day 47 · the same question for everyone',
    );
    expect(screen.getByTestId('fizzle-unit')).toHaveTextContent('இயக்கவியல்');
    expect(
      screen.getByText(
        'You get 60 seconds, timed by the server. Come back every day to keep your streak.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('practice-stem')).toBeNull();

    await fireEvent.press(screen.getByTestId('fizzle-start'));
    expect(await screen.findByTestId('practice-stem')).toHaveTextContent(item.stem);
    expect(screen.getByTestId('fizzle-timer')).toHaveTextContent('0:00 / 1:00');
    expect(calls.rpc).toContainEqual(['start_fizzle', undefined]);
    expect(analytics.events()).toContainEqual({ name: 'fizzle_started', props: { streak: 3 } });
    await fireEvent.press(screen.getByTestId('practice-option-2'));
    expect(await screen.findByTestId('fizzle-result')).toBeOnTheScreen();
  });

  it('my pick goes to answer_fizzle; then right or wrong, my time, my place and the explanation', async () => {
    const { calls } = await open('/fizzle', {
      fizzle: server({
        get_fizzle: { data: PLAYING, error: null },
        answer_fizzle: { data: done(2, true), error: null },
      }),
    });
    await fireEvent.press(await screen.findByTestId('practice-option-2'));
    expect(await screen.findByTestId('fizzle-result-title')).toHaveTextContent('Right! 12 s');
    expect(calls.rpc).toContainEqual(['answer_fizzle', { p_selected: 2 }]);
    expect(calls.rpc.map(([n]) => n)).not.toContain('submit_answer');
    expect(screen.getByTestId('fizzle-top')).toHaveTextContent(
      "Top 8% of today's players in your medium",
    );
    expect(screen.getByTestId('practice-option-2-mark')).toBeOnTheScreen();
    expect(screen.getByTestId('fizzle-streak')).toHaveTextContent('4 days');
    expect(screen.getByTestId('practice-explain')).toBeOnTheScreen();
    expect(analytics.events()).toContainEqual({
      name: 'fizzle_answered',
      props: { correct: true, timed_out: false, seconds: 12, streak: 4 },
    });
  });

  it('when my clock reaches 0 the server decides, and a timeout shows the answer', async () => {
    const { calls } = await open('/fizzle', {
      fizzle: server({
        get_fizzle: { data: { ...PLAYING, seconds_left: 1 }, error: null },
        answer_fizzle: { data: done(null, false), error: null },
      }),
    });
    await screen.findByTestId('practice-stem');
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });
    expect(await screen.findByTestId('fizzle-result-title')).toHaveTextContent("Time's up");
    expect(calls.rpc).toContainEqual(['answer_fizzle', { p_selected: null }]);
    expect(screen.getByTestId('practice-option-2-mark')).toBeOnTheScreen();
    expect(screen.queryByTestId('fizzle-top')).toBeNull();
  });

  it('coming back after playing shows my result, not a second try', async () => {
    await open('/fizzle', {
      fizzle: server({ get_fizzle: { data: done(1, false), error: null } }),
    });
    expect(await screen.findByTestId('fizzle-result-title')).toHaveTextContent(
      'Not this time. 12 s',
    );
    expect(screen.queryByTestId('fizzle-start')).toBeNull();
    expect(screen.getByTestId('practice-option-1')).toBeDisabled();
    expect(screen.getByTestId('fizzle-week')).toHaveProp(
      'accessibilityLabel',
      'This week: 1 right, 1 wrong',
    );
  });
});

describe('ST-60 states', () => {
  it('no questions in my medium yet', async () => {
    await open('/fizzle');
    expect(await screen.findByTestId('fizzle-none')).toBeOnTheScreen();
  });

  it('offline: a message and Try again', async () => {
    await open('/fizzle', {
      fizzle: server({
        get_fizzle: [
          { data: null, error: { message: 'TypeError: Network request failed' } },
          { data: NEW, error: null },
        ],
      }),
    });
    expect(await screen.findByTestId('fizzle-error')).toHaveTextContent(
      'No internet connection. Check it and try again.',
    );
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByTestId('fizzle-start')).toBeOnTheScreen();
  });
});

describe('ST-60 AC4: my streak on Home', () => {
  it('shows the Fizzle tile with my streak, and opens the Fizzle', async () => {
    await open('/', { fizzle: server({ get_fizzle: { data: NEW, error: null } }) });
    expect(await screen.findByTestId('home-fizzle-streak')).toHaveTextContent('3 day streak');
    expect(screen.getByTestId('home-fizzle-hint')).toHaveTextContent(
      'One question for everyone. 60 seconds.',
    );
    await fireEvent.press(screen.getByTestId('home-fizzle'));
    expect(await screen.findByTestId('fizzle-screen')).toBeOnTheScreen();
  });

  it('after playing, Home says when the next one comes', async () => {
    await open('/', { fizzle: server({ get_fizzle: { data: done(2, true), error: null } }) });
    expect(await screen.findByTestId('home-fizzle-hint')).toHaveTextContent(
      'Done for today. Next one at 6:00 AM.',
    );
  });
});

/**
 * ST-61 · Share my Fizzle result
 * AC1 After playing, "Share" makes a card with the day number, ✅ or ❌, my time and my place.
 *     It never shows the question or the answer.
 * AC2 The card opens WhatsApp or Status (the share sheet); its link opens today's Fizzle.
 */
describe('ST-61 sharing my result', () => {
  const URL = 'https://share.example.test/f/AbCdEfGhIjKlMnOpQr_-12';

  it('Share opens the share sheet with day, ✅, time and place, and no question or answer', async () => {
    const { Share } = jest.requireActual<typeof import('react-native')>('react-native');
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await open('/fizzle', {
      fizzle: server({
        get_fizzle: { data: done(2, true), error: null },
        share_fizzle: { data: { url: URL }, error: null },
      }),
    });
    await fireEvent.press(await screen.findByTestId('fizzle-share'));
    expect(share).toHaveBeenCalledTimes(1);
    const message = share.mock.calls[0]![0].message!;
    expect(message).toBe(
      `Fizzix Fizzle · Day 47\n✅ 12 s · Top 8%\nCan you beat me? Try today's question:\n${URL}`,
    );
    for (const secret of [item.stem, ...item.options, 'v = u + at']) {
      expect(message).not.toContain(secret);
    }
    expect(analytics.events()).toContainEqual({ name: 'fizzle_shared', props: { correct: true } });
    share.mockRestore();
  });

  it('a wrong answer shares ❌ without a place', async () => {
    const { Share } = jest.requireActual<typeof import('react-native')>('react-native');
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
    await open('/fizzle', {
      fizzle: server({
        get_fizzle: { data: done(1, false), error: null },
        share_fizzle: { data: { url: URL }, error: null },
      }),
    });
    await fireEvent.press(await screen.findByTestId('fizzle-share'));
    expect(share.mock.calls[0]![0].message).toContain('❌ 12 s\n');
    expect(share.mock.calls[0]![0].message).not.toContain('Top');
    share.mockRestore();
  });

  it('offline: says so and keeps the button', async () => {
    await open('/fizzle', {
      fizzle: server({
        get_fizzle: { data: done(2, true), error: null },
        share_fizzle: { data: null, error: { message: 'TypeError: Network request failed' } },
      }),
    });
    await fireEvent.press(await screen.findByTestId('fizzle-share'));
    expect(await screen.findByTestId('fizzle-share-error')).toHaveTextContent(
      'No internet connection. Check it and try again.',
    );
    expect(screen.getByTestId('fizzle-share')).toBeEnabled();
  });

  it('there is no Share before I have played', async () => {
    await open('/fizzle', { fizzle: server({ get_fizzle: { data: NEW, error: null } }) });
    expect(await screen.findByTestId('fizzle-start')).toBeVisible();
    expect(screen.queryByTestId('fizzle-share')).toBeNull();
  });

  it("a shared link opened in the app goes to today's Fizzle", async () => {
    await open('/f/AbCdEfGhIjKlMnOpQr_-12', {
      fizzle: server({ get_fizzle: { data: NEW, error: null } }),
    });
    expect(await screen.findByTestId('fizzle-start')).toBeVisible();
  });
});

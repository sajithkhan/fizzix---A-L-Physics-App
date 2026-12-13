/**
 * ST-22 · Listen to the explanation (Screen 5)
 *
 * AC1 The ▶ button plays the explanation audio in my language. ❚❚ pauses it.
 * AC2 While it plays, the part being read (theory, step 1, 2, 3, wrong options) is highlighted.
 * AC3 The bar shows which part is playing and the progress.
 *
 * The audio comes from the server only after the answer is recorded, with links Storage signs
 * only for a student who answered (supabase/tests/111_explanation_audio.test.sql). The question
 * is in Tamil here, so its recordings are Tamil: the server keeps one set per question version,
 * in the question's medium.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import {
  AUDIO_PARTS,
  fakeBackend,
  UNITS,
  type FakeBackendOptions,
} from '../test-utils/fake-backend';
import { audio, finishPart, progress, resetAudio } from '../test-utils/audio-mock';

const U1 = UNITS[0]!;

async function openExplanation(opts: FakeBackendOptions = {}) {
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
  await screen.findByTestId('practice-question');
  await fireEvent.press(screen.getByTestId('practice-option-1'));
  await screen.findByTestId('practice-result');
  await fireEvent.press(screen.getByTestId('practice-explain'));
  await screen.findByTestId('explanation');
  return backend;
}

const play = () => fireEvent.press(screen.getByTestId('explanation-play'));
const status = () => screen.getByTestId('explanation-audio-status');
const percent = () => screen.getByTestId('explanation-audio-progress').props.accessibilityValue.now;
const selected = (id: string) => screen.getByTestId(id).props.accessibilityState?.selected === true;
const link = (path: string) => `https://storage.test/explanation-audio/${path}?token=t`;

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  resetAudio();
});

describe('ST-22 AC1: ▶ plays the explanation audio, ❚❚ pauses it', () => {
  it('shows "Listen" with ▶, and fetches nothing until ▶ is pressed', async () => {
    const backend = await openExplanation();
    expect(screen.getByTestId('explanation-listen')).toHaveTextContent(/Listen/);
    expect(status()).toHaveTextContent(en.listen.hint);
    expect(screen.getByTestId('explanation-play')).toHaveAccessibleName(en.listen.play);
    expect(backend.calls.rpc.map(([n]) => n)).not.toContain('get_explanation_audio');
    expect(audio.players).toHaveLength(0);
  });

  it('▶ asks the server for this answered item, signs the files and plays from the theory', async () => {
    const backend = await openExplanation();
    const itemId = backend.calls.rpc.find(([n]) => n === 'submit_answer')![1] as {
      p_item_id: string;
    };
    await play();
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    expect(backend.calls.rpc).toContainEqual([
      'get_explanation_audio',
      { p_item_id: itemId.p_item_id },
    ]);
    expect(backend.calls.signedUrls).toEqual([
      ['explanation-audio', AUDIO_PARTS.map((p) => p.path), 3600],
    ]);
    expect(audio.current!.source).toBe(link('v1/q/theory.mp3'));
    expect(screen.getByTestId('explanation-play')).toHaveAccessibleName(en.listen.pause);
    expect(analytics.events()).toContainEqual({
      name: 'explanation_audio_played',
      props: { parts: 7 },
    });
  });

  it('❚❚ pauses; ▶ carries on from there without asking the server again', async () => {
    const backend = await openExplanation();
    await play();
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    await act(async () => progress(2));
    await play();
    expect(audio.current!.playing).toBe(false);
    expect(status()).toHaveTextContent('Paused: Theory');
    expect(screen.getByTestId('explanation-play')).toHaveAccessibleName(en.listen.play);

    await play();
    expect(audio.current!.playing).toBe(true);
    expect(audio.current!.loads).toEqual([link('v1/q/theory.mp3')]);
    expect(backend.calls.rpc.filter(([n]) => n === 'get_explanation_audio')).toHaveLength(1);
    expect(audio.players).toHaveLength(1);
  });
});

describe('ST-22 AC2: the part being read is highlighted', () => {
  it('moves from the theory through each step to each wrong option', async () => {
    await openExplanation();
    expect(selected('explanation-theory')).toBe(false);
    await play();
    await waitFor(() => expect(selected('explanation-theory')).toBe(true));
    expect(selected('explanation-step-1')).toBe(false);

    await act(async () => finishPart());
    expect(audio.current!.source).toBe(link('v1/q/step-1.mp3'));
    expect(audio.current!.playing).toBe(true);
    expect(selected('explanation-theory')).toBe(false);
    expect(selected('explanation-step-1')).toBe(true);

    await act(async () => finishPart());
    expect(selected('explanation-step-1')).toBe(false);
    expect(selected('explanation-step-2')).toBe(true);

    await act(async () => finishPart());
    expect(selected('explanation-step-2')).toBe(false);
    expect(selected('explanation-wrong-1')).toBe(true);
    expect(selected('explanation-wrong-2')).toBe(false);

    await act(async () => finishPart());
    expect(selected('explanation-wrong-1')).toBe(false);
    expect(selected('explanation-wrong-2')).toBe(true);
  });

  it('after the last part it stops, clears the highlight and ▶ plays it again from the start', async () => {
    await openExplanation();
    await play();
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    for (let i = 0; i < AUDIO_PARTS.length; i += 1) await act(async () => finishPart());

    expect(audio.current!.playing).toBe(false);
    expect(status()).toHaveTextContent(en.listen.hint);
    expect(percent()).toBe(0);
    expect(selected('explanation-wrong-5')).toBe(false);
    expect(analytics.events()).toContainEqual({
      name: 'explanation_audio_finished',
      props: { parts: 7 },
    });

    await play();
    expect(audio.current!.source).toBe(link('v1/q/theory.mp3'));
    expect(audio.current!.playing).toBe(true);
    expect(selected('explanation-theory')).toBe(true);
  });
});

describe('ST-22 AC3: the bar shows which part is playing and the progress', () => {
  it('names the part and fills by time through the whole explanation', async () => {
    await openExplanation();
    expect(percent()).toBe(0);
    await play();
    await waitFor(() => expect(status()).toHaveTextContent('Now: Theory'));
    // 26 s in all: theory 6 s, steps 4 s each, wrong options 3 s each.
    expect(screen.getByTestId('explanation-audio-length')).toHaveTextContent('≈ 0:26');

    await act(async () => progress(3));
    expect(percent()).toBe(12); // 3 of 26 s

    await act(async () => finishPart());
    await act(async () => progress(2));
    expect(status()).toHaveTextContent('Now: Step 1');
    expect(percent()).toBe(31); // (6 + 2) of 26 s

    await act(async () => finishPart());
    await act(async () => finishPart());
    expect(status()).toHaveTextContent('Now: Why (1) is wrong');
    expect(percent()).toBe(54); // (6 + 4 + 4) of 26 s
  });
});

describe('ST-22 states', () => {
  it('no recording yet: says so, and ▶ is disabled', async () => {
    await openExplanation({ audioParts: [] });
    await play();
    await waitFor(() => expect(status()).toHaveTextContent(en.listen.none));
    expect(screen.getByTestId('explanation-play')).toBeDisabled();
    expect(audio.players).toHaveLength(0);
  });

  it('offline: says so, and ▶ tries again', async () => {
    const backend = await openExplanation({
      audioError: { message: 'Network request failed', status: 0 },
    });
    await play();
    await waitFor(() => expect(status()).toHaveTextContent(en.listen.offline));
    expect(analytics.events()).toContainEqual({
      name: 'explanation_audio_failed',
      props: { reason: 'network' },
    });
    await play();
    await waitFor(() =>
      expect(backend.calls.rpc.filter(([n]) => n === 'get_explanation_audio')).toHaveLength(2),
    );
  });

  it.each([
    ['too many requests', { audioError: { message: 'rate_limited' } }, en.listen.busy],
    ['an ended session', { audioError: { message: 'not_authenticated' } }, en.listen.signIn],
    [
      'a link Storage will not sign',
      { signError: { message: 'Object not found' } },
      en.listen.failed,
    ],
  ] as Array<[string, FakeBackendOptions, string]>)('%s says so plainly', async (_, opts, text) => {
    await openExplanation(opts);
    await play();
    await waitFor(() => expect(status()).toHaveTextContent(text));
    expect(audio.players).toHaveLength(0);
  });

  it('a reply with an answer field in it is refused, not played', async () => {
    await openExplanation({
      audioParts: [
        { ...AUDIO_PARTS[0]!, correct_option: 3 } as unknown as (typeof AUDIO_PARTS)[number],
      ],
    });
    await play();
    await waitFor(() => expect(status()).toHaveTextContent(en.listen.failed));
    expect(audio.players).toHaveLength(0);
  });

  it('closing the explanation stops the audio and frees the player', async () => {
    await openExplanation();
    await play();
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    const player = audio.current!;
    await fireEvent.press(screen.getByTestId('explanation-back'));
    await waitFor(() => expect(player.removed).toBe(true));
    expect(player.playing).toBe(false);
  });

  it('going to the background pauses it', async () => {
    const listeners: Array<(s: AppStateStatus) => void> = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, l) => {
      listeners.push(l as (s: AppStateStatus) => void);
      return { remove: () => undefined };
    });
    try {
      await openExplanation();
      await play();
      await waitFor(() => expect(audio.current?.playing).toBe(true));
      await act(async () => listeners.forEach((l) => l('background')));
      expect(audio.current!.playing).toBe(false);
      expect(status()).toHaveTextContent('Paused: Theory');
    } finally {
      spy.mockRestore();
    }
  });
});

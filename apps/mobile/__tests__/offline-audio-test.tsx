/**
 * ST-24 · Download audio for offline use (Screen 5)
 *
 * AC1 "Offline" downloads the audio for the current set. Downloaded items play with no internet.
 * AC2 Storage used is shown in Settings — that screen is ST-50; this story keeps the files
 *     in one private folder so ST-50 can measure and clear them.
 *
 * Only answered questions have audio to give (ADR-0033), so "Offline" saves the set's answered
 * questions; after answering more, it saves those too. Log out removes everything saved.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY, signOut } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import en from '@/i18n/en.json';
import { OFFLINE_INDEX_KEY } from '@/features/practice/offline-audio';
import {
  AUDIO_PARTS,
  fakeBackend,
  UNITS,
  type FakeBackendOptions,
} from '../test-utils/fake-backend';
import { audio, resetAudio } from '../test-utils/audio-mock';
import { fs, resetFileSystem } from '../test-utils/file-system-mock';

const U1 = UNITS[0]!;
const DOCS = 'file:///data/fizzix/files/explanation-audio';

async function openPractice(opts: FakeBackendOptions = {}) {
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
  return backend;
}

async function answerAndExplain() {
  await fireEvent.press(screen.getByTestId('practice-option-1'));
  await screen.findByTestId('practice-result');
  await fireEvent.press(screen.getByTestId('practice-explain'));
  await screen.findByTestId('explanation');
}

const offlineLabel = () => screen.getByTestId('explanation-offline-label');
const answeredIds = (backend: ReturnType<typeof fakeBackend>) =>
  backend.calls.rpc
    .filter(([n]) => n === 'submit_answer')
    .map(([, args]) => (args as { p_item_id: string }).p_item_id);

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  resetAudio();
  resetFileSystem();
});

describe('ST-24 AC1: "Offline" downloads the audio for the current set', () => {
  it('saves every part of the answered question into the app folder', async () => {
    const backend = await openPractice();
    await answerAndExplain();
    expect(offlineLabel()).toHaveTextContent(en.listen.offlineSave);

    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));

    const [itemId] = answeredIds(backend);
    expect(backend.calls.rpc).toContainEqual(['get_explanation_audio', { p_item_id: itemId }]);
    expect(fs.downloads).toEqual(
      AUDIO_PARTS.map((p) => `https://storage.test/explanation-audio/${p.path}?token=t`),
    );
    for (const p of AUDIO_PARTS) {
      expect(fs.files.has(`${DOCS}/${p.path.replace(/\//g, '__')}`)).toBe(true);
    }
    expect(screen.getByTestId('explanation-offline')).toBeDisabled();
    expect(analytics.events()).toContainEqual({
      name: 'audio_saved_offline',
      props: { items: 1, files: 7 },
    });
  });

  it('saves all the answered questions of the set, and only those', async () => {
    const backend = await openPractice();
    await fireEvent.press(screen.getByTestId('practice-option-1'));
    await screen.findByTestId('practice-result');
    await fireEvent.press(screen.getByTestId('practice-next'));
    await screen.findByTestId('practice-option-1');
    await answerAndExplain();

    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));

    const answered = answeredIds(backend);
    expect(answered).toHaveLength(2);
    const asked = backend.calls.rpc
      .filter(([n]) => n === 'get_explanation_audio')
      .map(([, a]) => (a as { p_item_id: string }).p_item_id);
    expect(asked.sort()).toEqual([...answered].sort());
    // Both questions use the same recordings here: each file is downloaded once.
    expect(fs.downloads).toHaveLength(AUDIO_PARTS.length);
    const index = JSON.parse((await AsyncStorage.getItem(OFFLINE_INDEX_KEY))!);
    expect(Object.keys(index).sort()).toEqual([...answered].sort());
  });

  it('shows progress while saving', async () => {
    await openPractice();
    await answerAndExplain();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { File } = jest.requireMock(
      'expo-file-system',
    ) as typeof import('../test-utils/file-system-mock');
    File.downloadFileAsync.mockImplementationOnce(async (url: string, target: { uri: string }) => {
      await gate;
      fs.downloads.push(url);
      fs.files.set(target.uri, url);
      return target as never;
    });
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent('Saving 0 of 1…'));
    expect(screen.getByTestId('explanation-offline')).toBeDisabled();
    await act(async () => release());
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
  });
});

describe('ST-24 AC1: downloaded items play with no internet', () => {
  it('plays the saved files from the phone without asking the server', async () => {
    const backend = await openPractice();
    await answerAndExplain();
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
    const asked = backend.calls.rpc.filter(([n]) => n === 'get_explanation_audio').length;
    const signed = backend.calls.signedUrls.length;

    await fireEvent.press(screen.getByTestId('explanation-play'));
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    expect(audio.current!.source).toBe(`${DOCS}/v1__q__theory.mp3`);
    expect(backend.calls.rpc.filter(([n]) => n === 'get_explanation_audio')).toHaveLength(asked);
    expect(backend.calls.signedUrls).toHaveLength(signed);
  });

  it('with no internet at all, a saved question still plays', async () => {
    // Saved earlier on this phone (the item id the fake backend serves first).
    const backend = await openPractice({
      audioError: { message: 'Network request failed', status: 0 },
    });
    await answerAndExplain();
    const [itemId] = answeredIds(backend);
    fs.dirs.add(DOCS);
    for (const p of AUDIO_PARTS) fs.files.set(`${DOCS}/${p.path.replace(/\//g, '__')}`, 'x');
    await AsyncStorage.setItem(
      OFFLINE_INDEX_KEY,
      JSON.stringify({
        [itemId!]: AUDIO_PARTS.map((p) => ({
          part: p.part,
          ref: p.ref,
          file: p.path.replace(/\//g, '__'),
          durationMs: p.duration_ms,
        })),
      }),
    );

    await fireEvent.press(screen.getByTestId('explanation-play'));
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    expect(audio.current!.source).toBe(`${DOCS}/v1__q__theory.mp3`);
    expect(screen.getByTestId('explanation-audio-status')).toHaveTextContent('Now: Theory');
  });

  it('a saved file that has gone missing is fetched online again', async () => {
    const backend = await openPractice();
    await answerAndExplain();
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
    fs.files.delete(`${DOCS}/v1__q__step-1.mp3`);

    await fireEvent.press(screen.getByTestId('explanation-play'));
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    expect(audio.current!.source).toBe(
      'https://storage.test/explanation-audio/v1/q/theory.mp3?token=t',
    );
    expect(backend.calls.rpc.filter(([n]) => n === 'get_explanation_audio')).toHaveLength(2);
  });
});

describe('ST-24 states', () => {
  it('no internet while saving: says so, and "Try again" carries on', async () => {
    await openPractice();
    await answerAndExplain();
    fs.failDownloads = true;
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineRetry));
    expect(screen.getByTestId('explanation-offline-error')).toHaveTextContent(
      en.listen.offlineNoInternet,
    );
    expect(analytics.events()).toContainEqual({
      name: 'audio_save_failed',
      props: { reason: 'network', saved: 0 },
    });

    fs.failDownloads = false;
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
    expect(screen.queryByTestId('explanation-offline-error')).toBeNull();
  });

  it('the server refusing says the save failed', async () => {
    await openPractice({ audioError: { message: 'internal error' } });
    await answerAndExplain();
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() =>
      expect(screen.getByTestId('explanation-offline-error')).toHaveTextContent(
        en.listen.offlineFailed,
      ),
    );
    expect(fs.downloads).toHaveLength(0);
  });

  it('a question with no audio yet counts as saved, and says so offline', async () => {
    await openPractice({ audioParts: [] });
    await answerAndExplain();
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
    await fireEvent.press(screen.getByTestId('explanation-play'));
    await waitFor(() =>
      expect(screen.getByTestId('explanation-audio-status')).toHaveTextContent(en.listen.none),
    );
  });

  it('opening an explanation that is already saved shows "Saved offline"', async () => {
    await openPractice();
    await answerAndExplain();
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
    await fireEvent.press(screen.getByTestId('explanation-back'));
    await fireEvent.press(screen.getByTestId('practice-explain'));
    await screen.findByTestId('explanation');
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
  });
});

describe('ST-24 privacy: log out removes the saved audio', () => {
  it('deletes the folder and the list of saved items', async () => {
    await openPractice();
    await answerAndExplain();
    await fireEvent.press(screen.getByTestId('explanation-offline'));
    await waitFor(() => expect(offlineLabel()).toHaveTextContent(en.listen.offlineSaved));
    expect(fs.files.size).toBe(AUDIO_PARTS.length);

    await act(async () => {
      await signOut();
    });
    expect(fs.files.size).toBe(0);
    expect(fs.dirs.has(DOCS)).toBe(false);
    expect(await AsyncStorage.getItem(OFFLINE_INDEX_KEY)).toBeNull();
  });
});

/**
 * ST-23 · Change audio speed (Screen 5)
 *
 * AC1 The speed button cycles 1x, 1.25x and 1.5x. The highlight stays in sync.
 *
 * The speed is kept on this phone for the next explanation. The highlight follows the part the
 * player is on, and each part ends when the player says so, so any speed keeps them in step.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { LOCALE_STORAGE_KEY } from '@/lib/locale-store';
import { ACCOUNT_COMPLETE_KEY } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { SPEED_STORAGE_KEY } from '@/features/practice/audio-speed';
import { fakeBackend, UNITS } from '../test-utils/fake-backend';
import { audio, finishPart, progress, resetAudio } from '../test-utils/audio-mock';

const U1 = UNITS[0]!;

async function openExplanation() {
  fakeBackend({ completed: true, progress: { [U1.id]: { questions: 10, done: 0 } } });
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
}

const speedButton = () => screen.getByTestId('explanation-speed');
const play = () => fireEvent.press(screen.getByTestId('explanation-play'));
const selected = (id: string) => screen.getByTestId(id).props.accessibilityState?.selected === true;

beforeEach(async () => {
  await AsyncStorage.clear();
  analytics.reset();
  resetAudio();
});

describe('ST-23 AC1: the speed button cycles 1x, 1.25x and 1.5x', () => {
  it('starts at 1x and cycles 1.25x, 1.5x, back to 1x', async () => {
    await openExplanation();
    expect(speedButton()).toHaveTextContent('Speed 1x');
    expect(speedButton()).toHaveAccessibleName('Speed 1x. Tap to change');
    await fireEvent.press(speedButton());
    expect(speedButton()).toHaveTextContent('Speed 1.25x');
    await fireEvent.press(speedButton());
    expect(speedButton()).toHaveTextContent('Speed 1.5x');
    await fireEvent.press(speedButton());
    expect(speedButton()).toHaveTextContent('Speed 1x');
    expect(analytics.events()).toContainEqual({
      name: 'explanation_audio_speed',
      props: { speed: 1.5 },
    });
  });

  it('changes the speed of what is playing, without restarting it', async () => {
    await openExplanation();
    await play();
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    expect(audio.current!.rate).toBe(1);
    await act(async () => progress(2));

    await fireEvent.press(speedButton());
    expect(audio.current!.rate).toBe(1.25);
    expect(audio.current!.playing).toBe(true);
    expect(audio.current!.loads).toHaveLength(1);
    expect(screen.getByTestId('explanation-audio-status')).toHaveTextContent('Now: Theory');
  });

  it('a speed chosen before ▶ is used from the first word', async () => {
    await openExplanation();
    await fireEvent.press(speedButton());
    await fireEvent.press(speedButton());
    await play();
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    expect(audio.current!.rate).toBe(1.5);
  });

  it('the highlight stays in sync: every next part plays at the chosen speed and is highlighted', async () => {
    await openExplanation();
    await play();
    await waitFor(() => expect(audio.current?.playing).toBe(true));
    await fireEvent.press(speedButton()); // 1.25x

    await act(async () => finishPart());
    expect(selected('explanation-theory')).toBe(false);
    expect(selected('explanation-step-1')).toBe(true);
    expect(audio.current!.rate).toBe(1.25);

    await fireEvent.press(speedButton()); // 1.5x
    await act(async () => finishPart());
    expect(selected('explanation-step-1')).toBe(false);
    expect(selected('explanation-step-2')).toBe(true);
    expect(audio.current!.rate).toBe(1.5);
  });

  it('the length shown is the listening time at that speed', async () => {
    await openExplanation();
    await play();
    await waitFor(() =>
      expect(screen.getByTestId('explanation-audio-length')).toHaveTextContent('≈ 0:26'),
    );
    await fireEvent.press(speedButton());
    expect(screen.getByTestId('explanation-audio-length')).toHaveTextContent('≈ 0:21'); // 26 / 1.25
    await fireEvent.press(speedButton());
    expect(screen.getByTestId('explanation-audio-length')).toHaveTextContent('≈ 0:17'); // 26 / 1.5
  });

  it('remembers the speed on this phone for the next explanation', async () => {
    await openExplanation();
    await fireEvent.press(speedButton());
    await act(async () => undefined);
    expect(await AsyncStorage.getItem(SPEED_STORAGE_KEY)).toBe('1.25');
  });

  it('opens at the remembered speed', async () => {
    await AsyncStorage.setItem(SPEED_STORAGE_KEY, '1.5');
    await openExplanation();
    await waitFor(() => expect(speedButton()).toHaveTextContent('Speed 1.5x'));
  });

  it('falls back to 1x for an unknown stored value', async () => {
    await AsyncStorage.setItem(SPEED_STORAGE_KEY, '3');
    await openExplanation();
    expect(speedButton()).toHaveTextContent('Speed 1x');
  });
});

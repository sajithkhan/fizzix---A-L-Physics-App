import { createAudioPlayer, type AudioPlayer, type AudioStatus } from 'expo-audio';

/**
 * ST-22 · the only file that imports expo-audio (ADR-0033). One player plays an explanation's
 * parts one after another; the rest of the app sees this small interface, so tests can drive it
 * and the library can change without touching screens.
 */
export interface PlayerStatus {
  playing: boolean;
  /** Position in the current part. */
  positionMs: number;
  /** The current part has just played to its end. */
  finished: boolean;
}

export interface Player {
  /** Loads a part (replacing the one before) without playing it. */
  load(uri: string): void;
  play(): void;
  /** ST-23: 1 = normal speed; the pitch stays natural. Kept for every part loaded after. */
  setRate(rate: number): void;
  pause(): void;
  onStatus(listener: (status: PlayerStatus) => void): () => void;
  /** Frees the native player. The object must not be used afterwards. */
  release(): void;
}

export function createPlayer(): Player {
  const player: AudioPlayer = createAudioPlayer(null, { updateInterval: 250 });
  let rate = 1;
  return {
    load: (uri) => {
      player.replace({ uri });
      // A new source may start at normal speed: set the chosen one again.
      player.setPlaybackRate(rate);
    },
    setRate: (next) => {
      rate = next;
      player.setPlaybackRate(next);
    },
    play: () => player.play(),
    pause: () => player.pause(),
    onStatus: (listener) => {
      const sub = player.addListener('playbackStatusUpdate', (s: AudioStatus) =>
        listener({
          playing: s.playing,
          positionMs: Math.max(0, Math.round(s.currentTime * 1000)),
          finished: s.didJustFinish,
        }),
      );
      return () => sub.remove();
    },
    release: () => player.remove(),
  };
}

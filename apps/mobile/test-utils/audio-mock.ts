/**
 * ST-22 · a stand-in for expo-audio (no native module in Jest). Tests drive playback through
 * `audio`: what each player loaded and whether it is playing, and `finishPart()` / `progress()`
 * to make the current part end or move on, as the native player would report.
 */
type Listener = (status: { playing: boolean; currentTime: number; didJustFinish: boolean }) => void;

export class FakeAudioPlayer {
  source: string | null = null;
  playing = false;
  removed = false;
  listeners = new Set<Listener>();
  loads: string[] = [];
  /** ST-23: playback rate (1 = normal). */
  rate = 1;

  replace(source: { uri?: string } | string | null) {
    this.source = typeof source === 'string' ? source : (source?.uri ?? null);
    if (this.source) this.loads.push(this.source);
  }
  play() {
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
  setPlaybackRate(rate: number) {
    this.rate = rate;
  }
  remove() {
    this.removed = true;
    this.playing = false;
    this.listeners.clear();
  }
  addListener(event: string, listener: Listener) {
    if (event === 'playbackStatusUpdate') this.listeners.add(listener);
    return { remove: () => this.listeners.delete(listener) };
  }
  emit(currentTime: number, didJustFinish: boolean) {
    for (const l of [...this.listeners]) l({ playing: this.playing, currentTime, didJustFinish });
  }
}

export const audio = {
  players: [] as FakeAudioPlayer[],
  /** The most recently created player that is still alive. */
  get current(): FakeAudioPlayer | undefined {
    return [...this.players].reverse().find((p) => !p.removed);
  },
};

export function resetAudio() {
  audio.players.length = 0;
}

/** The current part reaches the given second. */
export function progress(seconds: number) {
  audio.current?.emit(seconds, false);
}

/** The current part plays to its end. */
export function finishPart() {
  const p = audio.current;
  if (!p) return;
  p.playing = false;
  p.emit(0, true);
}

export const createAudioPlayer = jest.fn(() => {
  const player = new FakeAudioPlayer();
  audio.players.push(player);
  return player;
});
export const setAudioModeAsync = jest.fn(async () => undefined);

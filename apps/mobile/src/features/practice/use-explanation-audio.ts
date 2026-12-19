import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { analytics } from '@/lib/analytics';
import { createPlayer, type Player } from './audio-player';
import { loadSpeed, nextSpeed, saveSpeed, type Speed } from './audio-speed';
import type { AudioLoadError, AudioPart } from './explanation-audio';
import { loadExplanationAudio } from './offline-audio';

export type ExplanationAudio =
  /** Nothing asked yet: ▶ loads and plays. */
  | { kind: 'idle' }
  | { kind: 'loading' }
  /** No recording exists for this explanation yet. */
  | { kind: 'none' }
  | { kind: 'error'; error: AudioLoadError }
  | {
      kind: 'ready';
      parts: AudioPart[];
      /** Part being read (or paused in); highlighted only once playback has started. */
      index: number;
      positionMs: number;
      playing: boolean;
      started: boolean;
    };

/** Which part of the explanation is being read, for the highlight; null when nothing is. */
export function activePart(audio: ExplanationAudio): Pick<AudioPart, 'part' | 'ref'> | null {
  if (audio.kind !== 'ready' || !audio.started) return null;
  const p = audio.parts[audio.index];
  return p ? { part: p.part, ref: p.ref } : null;
}

/**
 * ST-22 · plays an explanation's audio, part after part, for one answered question. The audio
 * is fetched on the first ▶ (not when the explanation opens), so students who only read it
 * cost nothing. Stops and frees the player when the explanation closes or the item changes;
 * pauses when the app goes to the background.
 *
 * ST-23: the speed button cycles 1x, 1.25x and 1.5x, changes what is playing at once and is
 * remembered on this phone. Parts still change when the player ends one, so the highlight
 * stays in step at any speed.
 */
export function useExplanationAudio(itemId: string, open: boolean) {
  const [state, setState] = useState<ExplanationAudio>({ kind: 'idle' });
  const [speed, setSpeed] = useState<Speed>(1);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const stateRef = useRef(state);
  stateRef.current = state;
  const playerRef = useRef<{ player: Player; unsubscribe(): void } | null>(null);
  const requestRef = useRef(0);

  const release = useCallback(() => {
    const current = playerRef.current;
    playerRef.current = null;
    if (current) {
      current.unsubscribe();
      current.player.release();
    }
  }, []);

  // A different question or a closed explanation starts again from nothing.
  useEffect(() => {
    if (open) return undefined;
    requestRef.current += 1;
    release();
    setState({ kind: 'idle' });
    return undefined;
  }, [open, release]);
  useEffect(() => {
    requestRef.current += 1;
    release();
    setState({ kind: 'idle' });
    return () => {
      requestRef.current += 1;
      release();
    };
  }, [itemId, release]);

  const ensurePlayer = useCallback((): Player => {
    if (playerRef.current) return playerRef.current.player;
    const player = createPlayer();
    player.setRate(speedRef.current);
    const unsubscribe = player.onStatus((status) => {
      const s = stateRef.current;
      if (s.kind !== 'ready' || !s.started) return;
      if (status.finished) {
        const next = s.index + 1;
        if (next < s.parts.length) {
          player.load(s.parts[next]!.uri);
          player.play();
          setState({ ...s, index: next, positionMs: 0, playing: true });
        } else {
          analytics.track('explanation_audio_finished', { parts: s.parts.length });
          player.pause();
          setState({ ...s, index: 0, positionMs: 0, playing: false, started: false });
        }
        return;
      }
      if (status.positionMs !== s.positionMs) setState({ ...s, positionMs: status.positionMs });
    });
    playerRef.current = { player, unsubscribe };
    return player;
  }, []);

  const pause = useCallback(() => {
    const s = stateRef.current;
    if (s.kind !== 'ready' || !s.playing) return;
    playerRef.current?.player.pause();
    setState({ ...s, playing: false });
  }, []);

  const toggle = useCallback(async () => {
    const s = stateRef.current;
    if (s.kind === 'loading' || s.kind === 'none') return;
    if (s.kind === 'ready') {
      if (s.playing) {
        pause();
        return;
      }
      const player = ensurePlayer();
      if (!s.started) player.load(s.parts[s.index]!.uri);
      player.play();
      setState({ ...s, playing: true, started: true });
      return;
    }
    // idle or error: fetch the parts, then play from the start.
    const request = ++requestRef.current;
    setState({ kind: 'loading' });
    const result = await loadExplanationAudio(itemId);
    if (request !== requestRef.current) return; // closed or moved on meanwhile
    if (!result.ok) {
      analytics.track('explanation_audio_failed', { reason: result.error });
      setState({ kind: 'error', error: result.error });
      return;
    }
    if (result.parts.length === 0) {
      setState({ kind: 'none' });
      return;
    }
    analytics.track('explanation_audio_played', { parts: result.parts.length });
    const player = ensurePlayer();
    player.load(result.parts[0]!.uri);
    player.play();
    setState({
      kind: 'ready',
      parts: result.parts,
      index: 0,
      positionMs: 0,
      playing: true,
      started: true,
    });
  }, [ensurePlayer, itemId, pause]);

  useEffect(() => {
    let live = true;
    void loadSpeed().then((saved) => {
      if (live) setSpeed(saved);
    });
    return () => {
      live = false;
    };
  }, []);

  const cycleSpeed = useCallback(() => {
    const next = nextSpeed(speedRef.current);
    speedRef.current = next;
    setSpeed(next);
    playerRef.current?.player.setRate(next);
    void saveSpeed(next);
    analytics.track('explanation_audio_speed', { speed: next });
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') pause();
    });
    return () => sub.remove();
  }, [pause]);

  return { audio: state, toggle, speed, cycleSpeed };
}

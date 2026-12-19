import { useCallback, useEffect, useRef, useState } from 'react';
import { analytics } from '@/lib/analytics';
import type { AudioLoadError } from './explanation-audio';
import { saveOffline, savedItems } from './offline-audio';

export type OfflineAudio =
  | { kind: 'idle' }
  | { kind: 'saving'; done: number; total: number }
  /** Every answered question of this set is on the phone. */
  | { kind: 'saved' }
  | { kind: 'error'; error: AudioLoadError };

/**
 * ST-24 · "Offline" saves the audio of the set's answered questions. Questions not answered
 * yet have no audio to give (ADR-0033); after answering more, "Offline" saves those too.
 */
export function useOfflineAudio(itemIds: string[], open: boolean) {
  const [state, setState] = useState<OfflineAudio>({ kind: 'idle' });
  const key = itemIds.join(',');
  const idsRef = useRef(itemIds);
  idsRef.current = itemIds;
  const runRef = useRef(0);

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    const ids = idsRef.current;
    void savedItems(ids).then((saved) => {
      if (!live) return;
      setState((s) =>
        s.kind === 'saving'
          ? s
          : ids.length > 0 && saved.size === ids.length
            ? { kind: 'saved' }
            : { kind: 'idle' },
      );
    });
    return () => {
      live = false;
    };
  }, [key, open]);

  const save = useCallback(async () => {
    const ids = idsRef.current;
    if (ids.length === 0) return;
    const run = ++runRef.current;
    setState({ kind: 'saving', done: 0, total: ids.length });
    const result = await saveOffline(ids, (done, total) => {
      if (run === runRef.current) setState({ kind: 'saving', done, total });
    });
    if (run !== runRef.current) return;
    if (result.ok) {
      analytics.track('audio_saved_offline', { items: result.items, files: result.files });
      setState({ kind: 'saved' });
    } else {
      analytics.track('audio_save_failed', { reason: result.error, saved: result.saved });
      setState({ kind: 'error', error: result.error });
    }
  }, []);

  return { offline: state, saveOffline: save };
}

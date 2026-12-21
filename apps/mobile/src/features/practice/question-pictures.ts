import { useCallback, useEffect, useMemo, useState } from 'react';
import { QUESTION_IMAGES_BUCKET, questionImagePaths, type ServedItem } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { analytics } from '@/lib/analytics';
import { isNetworkError, toLoadError, type LoadError } from '@/lib/errors';

/** How long a signed link to a question picture works. A question is on screen for minutes. */
export const PICTURE_LINK_SECONDS = 60 * 60;

/**
 * AD-03 · short-lived links for a question's pictures (its diagram and picture options),
 * from the private question-images bucket. Storage signs them only for a question that was
 * served to this student (ADR-0036). One request for all of a question's pictures.
 */
export async function signQuestionPictures(
  paths: string[],
): Promise<{ ok: true; urls: Record<string, string> } | { ok: false; error: LoadError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.storage
      .from(QUESTION_IMAGES_BUCKET)
      .createSignedUrls(paths, PICTURE_LINK_SECONDS);
    if (error) return { ok: false, error: isNetworkError(error) ? 'network' : 'internal' };
    const urls: Record<string, string> = {};
    for (const row of data ?? []) {
      if (row.path && row.signedUrl && !row.error) urls[row.path] = row.signedUrl;
    }
    // A missing link means a broken upload: show the error, never half a question.
    if (paths.some((p) => !urls[p])) return { ok: false, error: 'internal' };
    return { ok: true, urls };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

export type PicturesState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; urls: Record<string, string> }
  | { status: 'error'; error: LoadError };

/** Signs a question's pictures when it appears; `retry` asks again after a failure. */
export function useQuestionPictures(item: Pick<ServedItem, 'diagram_path' | 'options'>) {
  const paths = useMemo(() => questionImagePaths(item), [item]);
  const key = paths.join('|');
  const [state, setState] = useState<PicturesState>(
    paths.length ? { status: 'loading' } : { status: 'none' },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key) {
      setState({ status: 'none' });
      return;
    }
    let live = true;
    setState({ status: 'loading' });
    void signQuestionPictures(key.split('|')).then((res) => {
      if (!live) return;
      if (res.ok) {
        setState({ status: 'ready', urls: res.urls });
      } else {
        setState({ status: 'error', error: res.error });
        analytics.track('question_pictures_failed', { reason: res.error });
      }
    });
    return () => {
      live = false;
    };
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { state, retry };
}

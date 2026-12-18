import {
  EXPLANATION_AUDIO_BUCKET,
  GetExplanationAudioResponse,
  toErrorCode,
  type ExplanationPart,
} from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, toLoadError, type LoadError } from '@/lib/errors';

/** How long a signed link to an audio file works. One explanation is a few minutes at most. */
export const AUDIO_LINK_SECONDS = 60 * 60;

/** One part of the explanation, ready to play. */
export interface AudioPart {
  part: ExplanationPart;
  /** Step number for 'step', option number for 'wrong_option', null for 'theory'. */
  ref: number | null;
  /** Where to play it from: a short-lived signed link, or a file on the phone (ST-24). */
  uri: string;
  /** The Storage path (online) or the saved file's name (offline): one per recording. */
  path: string;
  durationMs: number;
}

export type AudioLoadError = 'rate_limited' | 'session_expired' | LoadError;

/**
 * ST-22 · the audio for an answered question (public.get_explanation_audio), in play order,
 * with short-lived links. The server answers only after the attempt is recorded, and Storage
 * signs a link only for a student who answered that question (ADR-0033). An empty list means
 * no recording exists yet. (ST-24: offline-audio.ts tries the phone first.)
 */
export async function fetchExplanationAudio(
  itemId: string,
): Promise<{ ok: true; parts: AudioPart[] } | { ok: false; error: AudioLoadError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('get_explanation_audio', { p_item_id: itemId });
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'rate_limited') return { ok: false, error: code };
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = GetExplanationAudioResponse.safeParse(data);
    if (!parsed.success) return { ok: false, error: 'internal' };
    const parts = parsed.data.parts;
    if (parts.length === 0) return { ok: true, parts: [] };

    const paths = [...new Set(parts.map((p) => p.path))];
    const signed = await supabase.storage
      .from(EXPLANATION_AUDIO_BUCKET)
      .createSignedUrls(paths, AUDIO_LINK_SECONDS);
    if (signed.error) {
      return { ok: false, error: isNetworkError(signed.error) ? 'network' : 'internal' };
    }
    const links = new Map<string, string>();
    for (const row of signed.data ?? []) {
      if (row.path && row.signedUrl && !row.error) links.set(row.path, row.signedUrl);
    }
    // Every part must be playable; a missing link means a broken upload, not a partial play.
    if (paths.some((p) => !links.has(p))) return { ok: false, error: 'internal' };
    return {
      ok: true,
      parts: parts.map((p) => ({
        part: p.part,
        ref: p.ref,
        uri: links.get(p.path)!,
        path: p.path,
        durationMs: p.duration_ms,
      })),
    };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

/** Total length of the explanation, from the durations the server sent. */
export function totalMs(parts: AudioPart[]): number {
  return parts.reduce((sum, p) => sum + p.durationMs, 0);
}

/**
 * How far through the whole explanation we are, 0–100: every part before the current one, plus
 * the position inside it (never past that part's own length).
 */
export function progressPercent(parts: AudioPart[], index: number, positionMs: number): number {
  const total = totalMs(parts);
  if (total <= 0 || index < 0) return 0;
  const before = parts.slice(0, index).reduce((sum, p) => sum + p.durationMs, 0);
  const inPart = Math.min(Math.max(positionMs, 0), parts[index]?.durationMs ?? 0);
  return Math.min(100, Math.round(((before + inPart) / total) * 100));
}

/** "1:10" from milliseconds, rounded to the nearest second. */
export function clock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

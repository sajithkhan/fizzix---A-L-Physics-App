import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ChallengePlay,
  ChallengePlayResult,
  QUESTION_IMAGES_BUCKET,
  SaveChallengeAnswerResponse,
  challengeToken,
  questionImagePaths,
  toErrorCode,
} from '@fizzix/shared';

/** GU-02 · what can go wrong, as the page tells it (never a server message). */
export type PlayError =
  | 'invalid_nickname'
  | 'challenge_expired'
  | 'unknown_challenge'
  | 'unknown_play'
  | 'play_finished'
  | 'time_up'
  | 'rate_limited'
  | 'network'
  | 'internal';

const KNOWN: PlayError[] = [
  'invalid_nickname',
  'challenge_expired',
  'unknown_challenge',
  'unknown_play',
  'play_finished',
  'time_up',
  'rate_limited',
];

export function toPlayError(error: unknown): PlayError {
  const e = error as { message?: unknown; name?: unknown; status?: unknown } | null;
  const message = typeof e?.message === 'string' ? e.message : '';
  if (e?.name === 'TypeError' || e?.status === 0 || /failed to fetch|network/i.test(message))
    return 'network';
  const code = toErrorCode(e);
  return (KNOWN as string[]).includes(code) ? (code as PlayError) : 'internal';
}

type Result<T> = { ok: true; value: T } | { ok: false; error: PlayError };

/** The key this browser keeps its play token under, per challenge (reload resumes the play). */
export function playStorageKey(token: string): string {
  return `challenge-play:${token}`;
}

/**
 * GU-02 · accept a challenge with a nickname, or resume this browser's play after a reload
 * (`playToken`). The server sends the questions without answers, my saved choices and the time
 * left by its clock.
 */
export async function startPlay(
  client: SupabaseClient,
  token: string,
  name: string,
  playToken: string | null,
): Promise<Result<ChallengePlay>> {
  if (!challengeToken.safeParse(token).success) return { ok: false, error: 'unknown_challenge' };
  try {
    const { data, error } = await client.rpc('start_challenge_play', {
      p_token: token,
      p_nickname: name,
      p_play_token: playToken && challengeToken.safeParse(playToken).success ? playToken : null,
    });
    if (error) return { ok: false, error: toPlayError(error) };
    const parsed = ChallengePlay.safeParse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toPlayError(err) };
  }
}

/** GU-02 · save one choice (changeable until the end). Returns the server's time left. */
export async function saveAnswer(
  client: SupabaseClient,
  playToken: string,
  position: number,
  selected: number,
): Promise<Result<number>> {
  try {
    const { data, error } = await client.rpc('save_challenge_answer', {
      p_play_token: playToken,
      p_position: position,
      p_selected: selected,
    });
    if (error) return { ok: false, error: toPlayError(error) };
    const parsed = SaveChallengeAnswerResponse.safeParse(data);
    return parsed.success
      ? { ok: true, value: parsed.data.seconds_left }
      : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toPlayError(err) };
  }
}

/** GU-02 · end the play: my score and time, worked out by the server. */
export async function finishPlay(
  client: SupabaseClient,
  playToken: string,
): Promise<Result<ChallengePlayResult>> {
  try {
    const { data, error } = await client.rpc('finish_challenge_play', { p_play_token: playToken });
    if (error) return { ok: false, error: toPlayError(error) };
    const parsed = ChallengePlayResult.safeParse(data);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toPlayError(err) };
  }
}

/** Short-lived links to the questions' pictures (the challenge's own pictures only). */
export async function signPictures(
  client: SupabaseClient,
  play: ChallengePlay,
): Promise<Record<string, string>> {
  const paths = play.items.flatMap((item) => questionImagePaths(item));
  if (paths.length === 0) return {};
  try {
    const signed = await client.storage
      .from(QUESTION_IMAGES_BUCKET)
      .createSignedUrls(paths, 60 * 60);
    const out: Record<string, string> = {};
    for (const row of signed.data ?? []) {
      if (row.path && row.signedUrl && !row.error) out[row.path] = row.signedUrl;
    }
    return out;
  } catch {
    return {};
  }
}

/** GU-03 · a WhatsApp share link with the text filled in (the friend picks who to send it to). */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

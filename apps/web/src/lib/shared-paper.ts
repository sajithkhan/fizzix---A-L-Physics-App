import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  QUESTION_IMAGES_BUCKET,
  SharedPaper,
  questionImagePaths,
  shareToken,
  toErrorCode,
} from '@fizzix/shared';

/** Picture links on the shared page last an hour: long enough to work through the paper. */
export const SHARED_PICTURE_SECONDS = 60 * 60;

export type SharedPaperLoad =
  | { status: 'ready'; paper: SharedPaper; pictures: Record<string, string> }
  | { status: 'gone' }
  | { status: 'error' };

/** A server-side client with only the public URL and anon key: RLS decides everything. */
export function anonClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase URL and anon key are not configured');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * ST-33 · the paper behind a share link: questions only (the contract is strict, so an
 * answer or id in the data fails the page instead of showing), plus signed picture links.
 */
export async function loadSharedPaper(
  client: SupabaseClient,
  token: string,
): Promise<SharedPaperLoad> {
  if (!shareToken.safeParse(token).success) return { status: 'gone' };
  try {
    const { data, error } = await client.rpc('get_shared_paper', { p_token: token });
    if (error)
      return toErrorCode(error) === 'unknown_paper' ? { status: 'gone' } : { status: 'error' };
    const parsed = SharedPaper.safeParse(data);
    if (!parsed.success) return { status: 'error' };
    const paths = parsed.data.items.flatMap((item) => questionImagePaths(item));
    const pictures: Record<string, string> = {};
    if (paths.length > 0) {
      const signed = await client.storage
        .from(QUESTION_IMAGES_BUCKET)
        .createSignedUrls(paths, SHARED_PICTURE_SECONDS);
      for (const row of signed.data ?? []) {
        if (row.path && row.signedUrl && !row.error) pictures[row.path] = row.signedUrl;
      }
    }
    return { status: 'ready', paper: parsed.data, pictures };
  } catch {
    return { status: 'error' };
  }
}

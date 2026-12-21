'use client';

import { QUESTION_IMAGES_BUCKET } from '@fizzix/shared';
import { supabase } from './supabase';

export const PAST_PAPERS_BUCKET = 'past-papers';
/** Signed links last 15 minutes: long enough to review one question. */
const SIGNED_SECONDS = 900;

export async function signedUrl(bucket: string, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase().storage.from(bucket).createSignedUrl(path, SIGNED_SECONDS);
  return data?.signedUrl ?? null;
}

export async function signedImages(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await supabase()
    .storage.from(QUESTION_IMAGES_BUCKET)
    .createSignedUrls(paths, SIGNED_SECONDS);
  const out: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  }
  return out;
}

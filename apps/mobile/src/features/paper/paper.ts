import {
  ModelPaperPreview,
  toErrorCode,
  toModelPaperRequest,
  type PaperPick,
} from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, toLoadError, type LoadError } from '@/lib/errors';

export type GenerateError =
  'no_questions' | 'free_limit_reached' | 'rate_limited' | 'session_expired' | LoadError;

/**
 * ST-31 · makes the paper on the server (public.create_model_paper): questions from the
 * verified bank for each unit's count and difficulty, avoiding my last 7 days where it can.
 * The server checks the 50 limit and the free plan's papers a month again. The preview comes
 * back without answers; it is parsed strictly so a leaked field fails loudly.
 */
export async function createModelPaper(
  picks: readonly PaperPick[],
): Promise<{ ok: true; paper: ModelPaperPreview } | { ok: false; error: GenerateError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('create_model_paper', {
      p_units: toModelPaperRequest(picks),
    });
    if (error) {
      if (isNetworkError(error)) return { ok: false, error: 'network' };
      const code = toErrorCode(error);
      if (code === 'no_questions' || code === 'free_limit_reached' || code === 'rate_limited') {
        return { ok: false, error: code };
      }
      if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
      return { ok: false, error: 'internal' };
    }
    const parsed = ModelPaperPreview.safeParse(data);
    return parsed.success ? { ok: true, paper: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

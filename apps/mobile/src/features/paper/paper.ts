import {
  ModelPaperPrint,
  CreatePaperShareResponse,
  FinishModelPaperResponse,
  SavePaperAnswerResponse,
  StartModelPaperResponse,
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

// ST-32 · sitting the paper -----------------------------------------------------------------

export type SitError = 'unknown_paper' | 'session_expired' | LoadError;
export type SaveError =
  'time_up' | 'paper_finished' | 'rate_limited' | 'session_expired' | LoadError;

function sitCode<T extends string>(
  error: unknown,
  known: readonly T[],
): T | 'session_expired' | LoadError {
  if (isNetworkError(error)) return 'network';
  const code = toErrorCode(error as { message?: unknown });
  if ((known as readonly string[]).includes(code)) return code as T;
  if (code === 'not_authenticated') return 'session_expired';
  return 'internal';
}

/** "Write now": starts the server's clock (or resumes it) and returns the questions. */
export async function startPaper(
  setId: string,
): Promise<
  { ok: true; paper: StartModelPaperResponse } | { ok: false; error: SitError | 'paper_finished' }
> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('start_model_paper', { p_set_id: setId });
    if (error)
      return { ok: false, error: sitCode(error, ['unknown_paper', 'paper_finished'] as const) };
    const parsed = StartModelPaperResponse.safeParse(data);
    return parsed.success ? { ok: true, paper: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

/** Saves one choice. The server says nothing about whether it is right. */
export async function savePaperAnswer(
  itemId: string,
  selected: number,
): Promise<{ ok: true; secondsLeft: number } | { ok: false; error: SaveError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('save_paper_answer', {
      p_item_id: itemId,
      p_selected: selected,
    });
    if (error) {
      return {
        ok: false,
        error: sitCode(error, ['time_up', 'paper_finished', 'rate_limited'] as const),
      };
    }
    const parsed = SavePaperAnswerResponse.safeParse(data);
    return parsed.success
      ? { ok: true, secondsLeft: parsed.data.seconds_left }
      : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

/** Ends the paper (or shows the result of one already ended): score, time, answers. */
export async function finishPaper(
  setId: string,
): Promise<{ ok: true; result: FinishModelPaperResponse } | { ok: false; error: SitError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('finish_model_paper', { p_set_id: setId });
    if (error) return { ok: false, error: sitCode(error, ['unknown_paper'] as const) };
    const parsed = FinishModelPaperResponse.safeParse(data);
    return parsed.success ? { ok: true, result: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

// ST-33 · share the paper ---------------------------------------------------------------------

export type ShareError =
  'premium_required' | 'unknown_paper' | 'rate_limited' | 'session_expired' | LoadError;

/** The paper's share link (the same link each time). Premium only: the server decides. */
export async function createPaperShare(
  setId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: ShareError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('create_paper_share', { p_set_id: setId });
    if (error) {
      return {
        ok: false,
        error: sitCode(error, ['premium_required', 'unknown_paper', 'rate_limited'] as const),
      };
    }
    const parsed = CreatePaperShareResponse.safeParse(data);
    return parsed.success ? { ok: true, url: parsed.data.url } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

// ST-34 · print or save as PDF -----------------------------------------------------------------

/** My paper's questions for printing (no answers; does not start the timer). Premium only. */
export async function loadPaperPrint(
  setId: string,
): Promise<{ ok: true; paper: ModelPaperPrint } | { ok: false; error: ShareError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('get_model_paper_print', { p_set_id: setId });
    if (error) {
      return {
        ok: false,
        error: sitCode(error, ['premium_required', 'unknown_paper', 'rate_limited'] as const),
      };
    }
    const parsed = ModelPaperPrint.safeParse(data);
    return parsed.success ? { ok: true, paper: parsed.data } : { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

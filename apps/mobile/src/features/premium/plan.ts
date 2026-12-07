import { MyPlan, toErrorCode } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { toLoadError, type LoadError } from '@/lib/errors';

export type PlanError = 'session_expired' | LoadError;

/**
 * ST-43 · what the student's plan allows today (public.my_plan). The server decides every
 * limit and the price; this only reads them for the Premium screen.
 */
export async function loadPlan(): Promise<
  { ok: true; plan: MyPlan } | { ok: false; error: PlanError }
> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('my_plan');
    if (error) {
      return {
        ok: false,
        error: toErrorCode(error) === 'not_authenticated' ? 'session_expired' : toLoadError(error),
      };
    }
    const parsed = MyPlan.safeParse(data);
    return parsed.success ? { ok: true, plan: parsed.data } : { ok: false, error: 'internal' };
  } catch (e) {
    return { ok: false, error: toLoadError(e) };
  }
}

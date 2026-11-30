import { parseMyUnits, type Difficulty, type MyUnit } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { toLoadError, type LoadError } from '@/lib/errors';

/**
 * ST-14 · every syllabus unit with my progress (public.my_units). With a difficulty, the
 * question count and my progress cover that level only.
 */
export async function loadMyUnits(
  difficulty: Difficulty | null,
): Promise<{ ok: true; units: MyUnit[] } | { ok: false; error: LoadError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc(
      'my_units',
      difficulty ? { p_difficulty: difficulty } : {},
    );
    if (error) return { ok: false, error: toLoadError(error) };
    return { ok: true, units: parseMyUnits(data) };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

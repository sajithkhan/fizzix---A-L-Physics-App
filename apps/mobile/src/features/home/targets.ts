import { parseMyTargets, parseStreak, toErrorCode, UnitNames, type MyTarget } from '@fizzix/shared';
import { getSupabase } from '@/lib/supabase';
import { isNetworkError, toLoadError, type LoadError } from '@/lib/errors';

/** A syllabus unit the student can add (learning content: names per exam medium). */
export interface Unit {
  id: string;
  position: number;
  names: UnitNames;
}

export type AddTargetError =
  'target_exists' | 'invalid_target' | 'unknown_unit' | 'session_expired' | LoadError;

/** ST-08 · the student's units with targets and today's counts (public.my_targets). */
export async function loadMyTargets(): Promise<
  { ok: true; targets: MyTarget[] } | { ok: false; error: LoadError }
> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('my_targets');
    if (error) return { ok: false, error: toLoadError(error) };
    return { ok: true, targets: parseMyTargets(data) };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

/** All syllabus units, in syllabus order (public reference data). */
export async function loadUnits(): Promise<
  { ok: true; units: Unit[] } | { ok: false; error: LoadError }
> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase
      .from('units')
      .select('id, position, names')
      .eq('in_syllabus', true)
      .order('position');
    if (error) return { ok: false, error: toLoadError(error) };
    const rows = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    const units = rows.flatMap((row) => {
      const names = UnitNames.safeParse(row.names);
      return typeof row.id === 'string' && typeof row.position === 'number' && names.success
        ? [{ id: row.id, position: row.position, names: names.data }]
        : [];
    });
    return { ok: true, units };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

/** Adds one unit with a daily target (public.add_daily_target). */
export async function addTarget(
  unitId: string,
  target: number,
): Promise<{ ok: true } | { ok: false; error: AddTargetError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { error } = await supabase.rpc('add_daily_target', {
      p_unit_id: unitId,
      p_target: target,
    });
    if (!error) return { ok: true };
    if (isNetworkError(error)) return { ok: false, error: 'network' };
    const code = toErrorCode(error);
    if (code === 'target_exists' || code === 'invalid_target' || code === 'unknown_unit') {
      return { ok: false, error: code };
    }
    if (code === 'not_authenticated') return { ok: false, error: 'session_expired' };
    return { ok: false, error: 'internal' };
  } catch (err) {
    return { ok: false, error: toLoadError(err) };
  }
}

export type EditTargetError = 'target_not_found' | 'invalid_target' | 'session_expired' | LoadError;

function toEditError(error: unknown): EditTargetError {
  if (isNetworkError(error)) return 'network';
  const code = toErrorCode(error as { message?: unknown });
  if (code === 'target_not_found' || code === 'invalid_target') return code;
  if (code === 'not_authenticated') return 'session_expired';
  return 'internal';
}

/** ST-11 · change a unit's daily target (public.set_daily_target). */
export async function setTarget(
  unitId: string,
  target: number,
): Promise<{ ok: true } | { ok: false; error: EditTargetError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { error } = await supabase.rpc('set_daily_target', {
      p_unit_id: unitId,
      p_target: target,
    });
    return error ? { ok: false, error: toEditError(error) } : { ok: true };
  } catch (err) {
    return { ok: false, error: toEditError(err) };
  }
}

/** ST-11 · take a unit off my list; past progress stays (public.remove_daily_target). */
export async function removeTarget(
  unitId: string,
): Promise<{ ok: true } | { ok: false; error: EditTargetError }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { error } = await supabase.rpc('remove_daily_target', { p_unit_id: unitId });
    return error ? { ok: false, error: toEditError(error) } : { ok: true };
  } catch (err) {
    return { ok: false, error: toEditError(err) };
  }
}

/** ST-12 · days in a row with 5+ MCQs (public.my_streak); null when it cannot be loaded. */
export async function loadStreak(): Promise<number | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('my_streak');
    return error ? null : parseStreak(data);
  } catch {
    return null;
  }
}

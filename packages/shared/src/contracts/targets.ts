import { z } from 'zod';

/**
 * ST-08 · daily targets. Mirrors the check on `public.daily_targets.daily_target` and
 * `public.my_targets()` (supabase/migrations/20261129000001_daily_targets.sql).
 */
export const TARGET_MIN = 5;
export const TARGET_MAX = 200;
export const TARGET_STEP = 5;
export const TARGET_DEFAULT = 10;

export function isValidTarget(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= TARGET_MIN &&
    value <= TARGET_MAX &&
    value % TARGET_STEP === 0
  );
}

/** One − / + press: a step of 5, kept within 5–200. */
export function stepTarget(value: number, direction: 1 | -1): number {
  return Math.min(TARGET_MAX, Math.max(TARGET_MIN, value + direction * TARGET_STEP));
}

/** Unit names are learning content, one per exam medium (plus English for admins). */
export const UnitNames = z.record(z.string(), z.string());
export type UnitNames = z.infer<typeof UnitNames>;

/** A unit's name in the student's medium, else English, else "Unit <n>". */
export function unitName(names: UnitNames, medium: string, position?: number): string {
  return names[medium] ?? names.en ?? (position ? `Unit ${position}` : '');
}

const MyTargetRow = z.object({
  unit_id: z.string().uuid(),
  unit_position: z.number().int().positive(),
  names: UnitNames,
  daily_target: z.number().int(),
  done_today: z.number().int().nonnegative(),
});

export interface MyTarget {
  unitId: string;
  position: number;
  names: UnitNames;
  target: number;
  done: number;
}

/** Rows from `my_targets()`; malformed rows are dropped, never shown. */
export function parseMyTargets(value: unknown): MyTarget[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const row = MyTargetRow.safeParse(raw);
    return row.success
      ? [
          {
            unitId: row.data.unit_id,
            position: row.data.unit_position,
            names: row.data.names,
            target: row.data.daily_target,
            done: row.data.done_today,
          },
        ]
      : [];
  });
}

/**
 * ST-09 · today's total across all the student's units: MCQs answered today, the sum of the
 * daily targets, and progress toward it (0–100, capped; extra answers still count in `done`).
 */
export function todayTotals(targets: readonly Pick<MyTarget, 'done' | 'target'>[]): {
  done: number;
  total: number;
  percent: number;
} {
  const done = targets.reduce((sum, t) => sum + t.done, 0);
  const total = targets.reduce((sum, t) => sum + t.target, 0);
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return { done, total, percent };
}

/** ST-12 · a day counts toward the streak with this many MCQs answered (public.my_streak). */
export const STREAK_MIN_PER_DAY = 5;

/** The streak from `my_streak()`; anything unexpected reads as no streak. */
export function parseStreak(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

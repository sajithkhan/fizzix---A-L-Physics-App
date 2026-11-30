import { z } from 'zod';
import { UnitNames } from './targets.ts';

/**
 * ST-14 · browse units. Rows from `public.my_units(difficulty)`
 * (supabase/migrations/20261201000001_browse_units.sql).
 */
export type Difficulty = 1 | 2 | 3;
export const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3];

const MyUnitRow = z.object({
  unit_id: z.string().uuid(),
  unit_position: z.number().int().positive(),
  names: UnitNames,
  topics: z.array(UnitNames),
  questions: z.number().int().nonnegative(),
  done: z.number().int().nonnegative(),
});

export interface MyUnit {
  unitId: string;
  position: number;
  names: UnitNames;
  /** Topic names, for search. */
  topics: UnitNames[];
  /** Live questions in the student's medium (at the chosen difficulty). */
  questions: number;
  /** How many of them the student has answered at least once. */
  done: number;
}

/** Rows from `my_units()`; malformed rows are dropped, never shown. */
export function parseMyUnits(value: unknown): MyUnit[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const row = MyUnitRow.safeParse(raw);
    return row.success
      ? [
          {
            unitId: row.data.unit_id,
            position: row.data.unit_position,
            names: row.data.names,
            topics: row.data.topics,
            questions: row.data.questions,
            done: row.data.done,
          },
        ]
      : [];
  });
}

/** Completion %: questions answered at least once out of all, 0–100, rounded down. */
export function completionPercent(unit: Pick<MyUnit, 'questions' | 'done'>): number {
  if (unit.questions <= 0) return 0;
  return Math.min(100, Math.floor((unit.done / unit.questions) * 100));
}

/** Lower case and extra spaces removed, so "  ohm " finds "Ohm's law". */
function fold(text: string): string {
  return text.normalize('NFC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * ST-14 · search by unit or topic name. Matches the name in the student's exam medium and the
 * English name (students often type English terms), anywhere in the name. An empty query
 * matches everything.
 */
export function matchesUnitSearch(
  unit: Pick<MyUnit, 'names' | 'topics'>,
  query: string,
  medium: string,
): boolean {
  const q = fold(query);
  if (!q) return true;
  const names = [unit.names, ...unit.topics].flatMap((n) =>
    [n[medium], n.en].filter((x): x is string => typeof x === 'string'),
  );
  return names.some((name) => fold(name).includes(q));
}

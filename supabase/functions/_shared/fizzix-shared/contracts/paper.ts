import type { Difficulty } from './units.ts';

/**
 * ST-29 · build my model paper (Screen 8). The student ticks units and gives each a question
 * count and a difficulty. This is the choice only: the paper itself is drawn on the server
 * from the verified bank (ST-31), and the 50-question limit arrives with ST-30.
 */
export type PaperLevel = Difficulty | 'mixed';
export const PAPER_LEVELS: readonly PaperLevel[] = [1, 2, 3, 'mixed'];
export const PAPER_COUNT_STEP = 5;
export const PAPER_COUNT_MIN = 5;
export const PAPER_LEVEL_DEFAULT: PaperLevel = 1;

/** One ticked unit. Units that are not ticked are simply not in the list. */
export interface PaperPick {
  unitId: string;
  count: number;
  level: PaperLevel;
}

/** Tick a unit (5 questions, level 1) or untick it (it leaves the paper). */
export function togglePaperUnit(picks: readonly PaperPick[], unitId: string): PaperPick[] {
  return picks.some((p) => p.unitId === unitId)
    ? picks.filter((p) => p.unitId !== unitId)
    : [...picks, { unitId, count: PAPER_COUNT_MIN, level: PAPER_LEVEL_DEFAULT }];
}

function update(
  picks: readonly PaperPick[],
  unitId: string,
  change: (pick: PaperPick) => PaperPick,
): readonly PaperPick[] {
  if (!picks.some((p) => p.unitId === unitId)) return picks;
  return picks.map((p) => (p.unitId === unitId ? change(p) : p));
}

/** One − / + press on a ticked unit: a step of 5, never below 5. */
export function stepPaperCount(
  picks: readonly PaperPick[],
  unitId: string,
  direction: 1 | -1,
): readonly PaperPick[] {
  return update(picks, unitId, (p) => ({
    ...p,
    count: Math.max(PAPER_COUNT_MIN, p.count + direction * PAPER_COUNT_STEP),
  }));
}

/** The difficulty of a ticked unit's questions. */
export function setPaperLevel(
  picks: readonly PaperPick[],
  unitId: string,
  level: PaperLevel,
): readonly PaperPick[] {
  return update(picks, unitId, (p) => ({ ...p, level }));
}

/** Questions on the paper: the ticked units' counts added up. */
export function paperTotal(picks: readonly PaperPick[]): number {
  return picks.reduce((sum, p) => sum + p.count, 0);
}

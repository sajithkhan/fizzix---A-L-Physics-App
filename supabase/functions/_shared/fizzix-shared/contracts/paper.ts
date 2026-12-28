import { z } from 'zod';
import type { Difficulty } from './units.ts';
import { QuestionOption, OPTION_COUNT, difficulty, questionImagePath, uuid } from './practice.ts';

/**
 * ST-29 · build my model paper (Screen 8). The student ticks units and gives each a question
 * count and a difficulty. This is the choice only: the paper itself is drawn on the server
 * from the verified bank (ST-31), which checks the same limits again on the server.
 */
export type PaperLevel = Difficulty | 'mixed';
export const PAPER_LEVELS: readonly PaperLevel[] = [1, 2, 3, 'mixed'];
export const PAPER_COUNT_STEP = 5;
export const PAPER_COUNT_MIN = 5;
export const PAPER_LEVEL_DEFAULT: PaperLevel = 1;
/** ST-30 · like the real exam: at most 50 MCQs, and 50 MCQs take 2 hours. */
export const PAPER_MAX = 50;
export const PAPER_MINUTES_FULL = 120;

/** One ticked unit. Units that are not ticked are simply not in the list. */
export interface PaperPick {
  unitId: string;
  count: number;
  level: PaperLevel;
}

/** Is there room for 5 more questions (one + press or one new tick)? */
export function canAddToPaper(picks: readonly PaperPick[]): boolean {
  return paperTotal(picks) + PAPER_COUNT_STEP <= PAPER_MAX;
}

/**
 * Tick a unit (5 questions, level 1) or untick it (it leaves the paper). A new tick that
 * would go over 50 does nothing.
 */
export function togglePaperUnit(picks: readonly PaperPick[], unitId: string): readonly PaperPick[] {
  if (picks.some((p) => p.unitId === unitId)) return picks.filter((p) => p.unitId !== unitId);
  if (!canAddToPaper(picks)) return picks;
  return [...picks, { unitId, count: PAPER_COUNT_MIN, level: PAPER_LEVEL_DEFAULT }];
}

function update(
  picks: readonly PaperPick[],
  unitId: string,
  change: (pick: PaperPick) => PaperPick,
): readonly PaperPick[] {
  if (!picks.some((p) => p.unitId === unitId)) return picks;
  return picks.map((p) => (p.unitId === unitId ? change(p) : p));
}

/** One − / + press on a ticked unit: a step of 5, never below 5, never over 50 in all. */
export function stepPaperCount(
  picks: readonly PaperPick[],
  unitId: string,
  direction: 1 | -1,
): readonly PaperPick[] {
  if (direction === 1 && !canAddToPaper(picks)) return picks;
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

/** Estimated time in minutes: 50 MCQs = 2 hours, scaled to the paper's size. */
export function paperMinutes(total: number): number {
  return Math.round((total * PAPER_MINUTES_FULL) / PAPER_MAX);
}

// create_model_paper (ST-31) ---------------------------------------------------------------

/** What the app sends: each ticked unit, its count and its difficulty (null = mixed). */
export interface ModelPaperRequestUnit {
  unit_id: string;
  count: number;
  difficulty: Difficulty | null;
}

export function toModelPaperRequest(picks: readonly PaperPick[]): ModelPaperRequestUnit[] {
  return picks.map((p) => ({
    unit_id: p.unitId,
    count: p.count,
    difficulty: p.level === 'mixed' ? null : p.level,
  }));
}

/**
 * The preview: paper number, time, total, a per-unit summary and the first question. Strict,
 * so a leaked answer, explanation or item id fails loudly. A unit may get fewer questions
 * than asked when the bank is small (served < requested).
 */
export const ModelPaperPreview = z
  .object({
    set_id: uuid,
    number: z.number().int().positive(),
    total: z.number().int().positive(),
    minutes: z.number().int().nonnegative(),
    premium: z.boolean(),
    units: z.array(
      z
        .object({
          unit_id: uuid,
          requested: z.number().int().positive(),
          served: z.number().int().nonnegative(),
          difficulty: difficulty.nullable(),
        })
        .strict(),
    ),
    first: z
      .object({
        stem: z.string().min(1),
        options: z.array(QuestionOption).length(OPTION_COUNT),
        diagram_path: questionImagePath.nullable(),
      })
      .strict(),
  })
  .strict();
export type ModelPaperPreview = z.infer<typeof ModelPaperPreview>;

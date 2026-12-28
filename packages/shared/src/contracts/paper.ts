import { z } from 'zod';
import type { Difficulty } from './units.ts';
import { UnitNames } from './targets.ts';
import { LOCALES } from '../locale.ts';
import {
  Explanation,
  MAX_SET_SIZE,
  OPTION_COUNT,
  QuestionOption,
  ServedItem,
  difficulty,
  optionNumber,
  questionImagePath,
  uuid,
} from './practice.ts';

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

// Sitting the paper (ST-32) ----------------------------------------------------------------

/** A paper question as served: like a practice question (no answer), plus its unit. */
export const PaperItem = ServedItem.extend({ unit_id: uuid }).strict();
export type PaperItem = z.infer<typeof PaperItem>;

/**
 * start_model_paper: the questions, my saved choices and the time, by the server's clock.
 * The app counts down from seconds_left but the server decides when time is up.
 */
export const StartModelPaperResponse = z
  .object({
    set_id: uuid,
    time_limit_seconds: z.number().int().positive(),
    seconds_left: z.number().int().nonnegative(),
    items: z.array(PaperItem).min(1).max(MAX_SET_SIZE),
    answers: z.array(z.object({ item_id: uuid, selected: optionNumber }).strict()),
  })
  .strict();
export type StartModelPaperResponse = z.infer<typeof StartModelPaperResponse>;

/** save_paper_answer: saved, nothing about right or wrong. */
export const SavePaperAnswerResponse = z
  .object({ saved: z.literal(true), seconds_left: z.number().int().nonnegative() })
  .strict();

/** finish_model_paper: the result, sent only once the paper is over. */
export const PaperResultItem = z
  .object({
    item_id: uuid,
    position: z.number().int().min(1).max(MAX_SET_SIZE),
    unit_id: uuid,
    selected: optionNumber.nullable(),
    is_correct: z.boolean(),
    correct_option: optionNumber,
    explanation: Explanation,
  })
  .strict();
export type PaperResultItem = z.infer<typeof PaperResultItem>;

export const FinishModelPaperResponse = z
  .object({
    set_id: uuid,
    total: z.number().int().positive(),
    answered: z.number().int().nonnegative(),
    score: z.number().int().nonnegative(),
    time_taken_seconds: z.number().int().nonnegative(),
    time_limit_seconds: z.number().int().positive(),
    units: z.array(
      z
        .object({
          unit_id: uuid,
          total: z.number().int().positive(),
          correct: z.number().int().nonnegative(),
        })
        .strict(),
    ),
    items: z.array(PaperResultItem),
  })
  .strict();
export type FinishModelPaperResponse = z.infer<typeof FinishModelPaperResponse>;

/** "12:05" or "1:02:05" for a countdown. */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// ST-33 · share the paper on WhatsApp ------------------------------------------------------------

/** The random part of a share link: /p/<token>. */
export const shareToken = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

/** create_paper_share: only the link. */
export const CreatePaperShareResponse = z
  .object({ url: z.string().url().startsWith('https://') })
  .strict();
export type CreatePaperShareResponse = z.infer<typeof CreatePaperShareResponse>;

/**
 * get_shared_paper: what a friend sees on the shared page. Questions only: `.strict()` makes
 * parsing fail if an answer, explanation or id ever reaches the page.
 */
export const SharedPaperItem = z
  .object({
    position: z.number().int().min(1).max(MAX_SET_SIZE),
    stem: z.string().min(1),
    options: z.array(QuestionOption).length(OPTION_COUNT),
    diagram_path: questionImagePath.nullable(),
  })
  .strict();
export type SharedPaperItem = z.infer<typeof SharedPaperItem>;

export const SharedPaper = z
  .object({
    app_name: z.string().min(1),
    download_url: z.string().url().startsWith('https://').nullable(),
    medium: z.enum(LOCALES),
    total: z.number().int().min(1).max(PAPER_MAX),
    minutes: z.number().int().nonnegative(),
    units: z.array(z.object({ names: UnitNames, count: z.number().int().min(1) }).strict()),
    items: z.array(SharedPaperItem).min(1).max(PAPER_MAX),
  })
  .strict();
export type SharedPaper = z.infer<typeof SharedPaper>;

/**
 * The WhatsApp link that opens a chat picker with `text` filled in. wa.me works with or
 * without the app (it opens WhatsApp when installed, else WhatsApp Web).
 */
export function whatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// ST-34 · print or save as PDF -------------------------------------------------------------------

/**
 * get_model_paper_print: my paper's questions for an A4 print, without starting the timer.
 * Questions only: `.strict()` makes parsing fail if an answer or explanation ever arrives.
 */
export const ModelPaperPrint = z
  .object({
    number: z.number().int().min(1),
    total: z.number().int().min(1).max(PAPER_MAX),
    minutes: z.number().int().nonnegative(),
    medium: z.enum(LOCALES),
    units: z.array(z.object({ unit_id: uuid, count: z.number().int().min(1) }).strict()),
    items: z.array(SharedPaperItem).min(1).max(PAPER_MAX),
  })
  .strict();
export type ModelPaperPrint = z.infer<typeof ModelPaperPrint>;

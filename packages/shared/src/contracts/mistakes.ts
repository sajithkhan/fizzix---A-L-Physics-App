import { z } from 'zod';
import { MAX_SET_SIZE, ServedItem, uuid } from './practice.ts';

/**
 * ST-68 · Review my mistakes (spaced repetition, ADR-0062). The server keeps every due date;
 * these are what get_my_mistakes and start_review_set send.
 */

const unitNames = z.record(z.string(), z.string());
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const MistakeItem = z
  .object({
    unit: unitNames,
    unit_position: z.number().int().positive(),
    stem: z.string().min(1),
    /** Which review this is: 1 of learned_after, 2 of …. */
    step: z.number().int().positive(),
    wrong_at: z.string(),
    wrong_again: z.boolean(),
  })
  .strict();
export type MistakeItem = z.infer<typeof MistakeItem>;

export const MyMistakes = z
  .object({
    today: day,
    learned_after: z.number().int().positive(),
    set_size: z.number().int().positive(),
    due: z.number().int().min(0),
    waiting: z.number().int().min(0),
    learned: z.number().int().min(0),
    items: z.array(MistakeItem),
    upcoming: z.array(z.object({ day, count: z.number().int().positive() }).strict()),
  })
  .strict();
export type MyMistakes = z.infer<typeof MyMistakes>;

/** A review set: served like a practice set (no answers), each item with its unit. */
export const ReviewSet = z
  .object({
    set_id: uuid,
    premium: z.boolean(),
    items: z.array(ServedItem).max(MAX_SET_SIZE),
    units: z.array(
      z.object({ item_id: uuid, names: unitNames, position: z.number().int().positive() }).strict(),
    ),
  })
  .strict();
export type ReviewSet = z.infer<typeof ReviewSet>;

/** Whole days from `today` to `day` (both YYYY-MM-DD, Sri Lanka days from the server). */
export function daysFrom(today: string, target: string): number {
  const ms = Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

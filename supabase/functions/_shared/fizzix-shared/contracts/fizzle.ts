import { z } from 'zod';
import { Explanation, ServedItem, optionNumber, uuid } from './practice.ts';

/**
 * ST-60 · Fizzle: one daily question for everyone (get_fizzle, start_fizzle, answer_fizzle;
 * supabase/migrations/20261231000006_fizzle.sql, ADR-0054). The day starts at 06:00 Sri Lanka
 * time. The question comes only once my clock runs, the answer only after my try is recorded.
 */
export const fizzleState = z.enum(['none', 'new', 'playing', 'done']);
export type FizzleState = z.infer<typeof fizzleState>;

export const FizzleDay = z
  .object({
    day: z.string(),
    /** true right, false wrong or out of time, null not played. */
    correct: z.boolean().nullable(),
  })
  .strict();
export type FizzleDay = z.infer<typeof FizzleDay>;

export const FizzleResult = z
  .object({
    is_correct: z.boolean(),
    timed_out: z.boolean(),
    selected: optionNumber.nullable(),
    time_ms: z.number().int().min(0),
    /** Top N % of today's players in my medium; null when I was wrong. */
    top_percent: z.number().int().min(1).max(100).nullable(),
    correct_option: optionNumber,
    explanation: Explanation,
  })
  .strict();
export type FizzleResult = z.infer<typeof FizzleResult>;

const common = {
  day: z.string(),
  seconds: z.number().int().positive(),
  streak: z.number().int().min(0),
  week: z.array(FizzleDay).length(7),
};

export const FizzleResponse = z.discriminatedUnion('state', [
  z.object({ state: z.literal('none'), ...common }).strict(),
  z
    .object({
      state: z.enum(['new', 'playing', 'done']),
      ...common,
      day_number: z.number().int().positive(),
      medium: z.string(),
      seconds_left: z.number().int().min(0).nullable(),
      unit: z.object({ id: uuid, position: z.number().int(), name: z.string() }).strict(),
      item: ServedItem.nullable(),
      result: FizzleResult.nullable(),
    })
    .strict(),
]);
export type FizzleResponse = z.infer<typeof FizzleResponse>;

/** A Fizzle time in whole seconds, for the result. */
export function fizzleSeconds(timeMs: number): number {
  return Math.max(0, Math.round(timeMs / 1000));
}

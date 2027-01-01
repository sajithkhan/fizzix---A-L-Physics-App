import { z } from 'zod';
import { LOCALES } from '../locale.ts';
import { Explanation, ServedItem, optionNumber, uuid } from './practice.ts';
import { shareToken } from './paper.ts';
import { RankBadge } from './rank.ts';

/** ST-61: the random token in a shared Fizzle link (/f/<token>). */
export const fizzleToken = shareToken;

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

// ST-61 · share my Fizzle result ------------------------------------------------------------

/** share_fizzle's reply: the link for today's finished play. */
export const FizzleShareLink = z.object({ url: z.string().url().startsWith('https://') }).strict();
export type FizzleShareLink = z.infer<typeof FizzleShareLink>;

const shareBrand = {
  app_name: z.string().min(1),
  download_url: z.string().url().startsWith('https://').nullable(),
};

/** What a shared Fizzle link shows (get_fizzle_share): never the question or the answer. */
export const FizzleSharePage = z.union([
  z
    .object({
      status: z.literal('open'),
      ...shareBrand,
      sender: z.string().min(1).max(60).nullable(),
      /** ST-63: the sender's rank this season. */
      sender_rank: RankBadge.nullable().default(null),
      day_number: z.number().int().positive(),
      medium: z.enum(LOCALES),
      is_correct: z.boolean(),
      timed_out: z.boolean(),
      seconds: z.number().int().min(0),
      top_percent: z.number().int().min(1).max(100).nullable(),
      /** The shared play is today's Fizzle (a friend can still play the same question). */
      today: z.boolean(),
    })
    .strict(),
  z.object({ status: z.literal('unknown'), ...shareBrand }).strict(),
]);
export type FizzleSharePage = z.infer<typeof FizzleSharePage>;

/**
 * The text that goes with the link: day, ✅ or ❌, time and place. No question, no answer.
 * `labels` keeps the words in the app's (or page's) translation file.
 */
export function fizzleShareText(
  r: {
    day_number: number;
    is_correct: boolean;
    timed_out: boolean;
    seconds: number;
    top_percent: number | null;
  },
  url: string,
  labels: {
    title(day: number): string;
    late: string;
    top(percent: number): string;
    beatMe: string;
  },
): string {
  const result = r.timed_out ? `❌ ${labels.late}` : `${r.is_correct ? '✅' : '❌'} ${r.seconds} s`;
  const top = r.is_correct && r.top_percent !== null ? ` · ${labels.top(r.top_percent)}` : '';
  return `${labels.title(r.day_number)}\n${result}${top}\n${labels.beatMe}\n${url}`;
}

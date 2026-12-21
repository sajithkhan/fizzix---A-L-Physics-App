/**
 * AD-03 · What the model must reply. Replies are checked, never trusted: a reply that does
 * not fit is reported for that page, and nothing from it is imported.
 */
import { z } from 'zod';

const fraction = z.number().min(0).max(1);
export const Box = z
  .object({ x0: fraction, y0: fraction, x1: fraction, y1: fraction })
  .refine((b) => b.x1 > b.x0 && b.y1 > b.y0, 'empty box');
export type Box = z.infer<typeof Box>;

const answer = z.union([
  z.number().int().min(1).max(5),
  z.array(z.number().int().min(1).max(5)).min(1).max(5),
  z.string().regex(/^all$/i),
]);
export type KeyEntry = z.infer<typeof answer>;

export const AnswerKeyReply = z.object({
  found: z.boolean(),
  answers: z.record(z.string().regex(/^\d{1,2}$/), answer),
});

export const ReadOption = z.union([
  z.object({ text: z.string().trim().min(1) }),
  z.object({ figure: Box }),
]);
export type ReadOption = z.infer<typeof ReadOption>;

export const ReadQuestion = z.object({
  number: z.number().int().min(1).max(60),
  stem: z.string(),
  options: z.array(ReadOption).max(5),
  diagram: Box.nullable().optional(),
  continues: z.boolean().optional(),
});
export type ReadQuestion = z.infer<typeof ReadQuestion>;

export const PageReply = z.object({
  page: z.enum(['cover', 'mcq', 'other']),
  questions: z.array(ReadQuestion).default([]),
});

export const TagReply = z.object({
  tags: z.array(
    z.object({
      number: z.number().int().min(1).max(60),
      topic: z.string().regex(/^\d{1,2}\.\d{1,2}$/),
      difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    }),
  ),
});

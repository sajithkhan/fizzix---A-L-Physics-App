import { z } from 'zod';

/**
 * AD-10 · the glossary of exam terms (supabase/migrations/20261231000004_glossary.sql,
 * ADR-0053). Each concept has the term the real paper uses in every exam medium. Staff read
 * it; admins change it after two-step sign-in; generation prompts include it.
 */
export const GLOSSARY_CONCEPT_MAX = 80;
export const GLOSSARY_TERM_MAX = 120;
export const GLOSSARY_NOTE_MAX = 300;

const term = z.string().trim().min(1).max(GLOSSARY_TERM_MAX);

export const GlossaryTerm = z.object({
  id: z.string().uuid(),
  concept: z.string(),
  /** Exam medium code → the term printed in that medium's paper. */
  terms: z.record(z.string(), z.string()),
  note: z.string().nullable(),
  updated_at: z.string(),
});
export type GlossaryTerm = z.infer<typeof GlossaryTerm>;
export const GlossaryTermList = z.array(GlossaryTerm);

/** Collapses runs of spaces, as the server does, so the form can show what will be saved. */
export function normaliseConcept(concept: string): string {
  return concept.trim().replace(/\s+/g, ' ');
}

/** A save request. `mediums` are the exam mediums that need a term (from locales). */
export function glossarySaveRequest(mediums: readonly string[]) {
  return z
    .object({
      p_id: z.string().uuid().nullable(),
      p_subject: z.string().regex(/^[a-z0-9-]{2,40}$/),
      p_concept: z
        .string()
        .transform(normaliseConcept)
        .pipe(z.string().min(2).max(GLOSSARY_CONCEPT_MAX)),
      p_terms: z.record(z.string(), term),
      p_note: z
        .string()
        .trim()
        .max(GLOSSARY_NOTE_MAX)
        .transform((n) => (n === '' ? null : n))
        .nullable(),
    })
    .superRefine((r, ctx) => {
      const keys = Object.keys(r.p_terms);
      if (mediums.some((m) => !keys.includes(m)) || keys.some((k) => !mediums.includes(k)))
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['p_terms'], message: 'invalid_terms' });
    });
}
export type GlossarySaveRequest = z.infer<ReturnType<typeof glossarySaveRequest>>;

/** One concept and its term in the medium a generation job writes in. */
export const PromptGlossaryEntry = z.object({ concept: z.string(), term: z.string() });
export type PromptGlossaryEntry = z.infer<typeof PromptGlossaryEntry>;
export const PromptGlossary = z.array(PromptGlossaryEntry);

export const GLOSSARY_ERROR_CODES = [
  'not_authenticated',
  'signed_in_elsewhere',
  'forbidden',
  'mfa_required',
  'rate_limited',
  'unknown_subject',
  'invalid_concept',
  'invalid_terms',
  'invalid_note',
  'concept_taken',
  'unknown_term',
] as const;
export type GlossaryErrorCode = (typeof GLOSSARY_ERROR_CODES)[number];

export function glossaryErrorCode(
  message: string | null | undefined,
): GlossaryErrorCode | 'unknown' {
  const text = (message ?? '').trim();
  return (GLOSSARY_ERROR_CODES as readonly string[]).includes(text)
    ? (text as GlossaryErrorCode)
    : 'unknown';
}

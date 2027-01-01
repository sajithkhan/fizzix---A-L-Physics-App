import { z } from 'zod';

/**
 * ST-62 · questions set in Sri Lankan life (supabase/migrations/20270101000001_question_settings.sql,
 * ADR-0056). A question version carries the setting it is told in (a context tag such as
 * "transport"; "textbook" = no setting). Questions never name real people, brands or schools:
 * admins keep a list of blocked names, and a question that uses one cannot go live.
 */
/** 'word': a rude word (ST-64). It blocks squad names, and questions, like a name does. */
export const BLOCKED_NAME_KINDS = ['person', 'brand', 'school', 'word'] as const;
export type BlockedNameKind = (typeof BLOCKED_NAME_KINDS)[number];
export const BLOCKED_NAME_MAX = 80;
export const BLOCKED_NAME_NOTE_MAX = 200;
/** Characters a blocked name may not hold (the server matches names as plain text). */
const SPECIAL = /[\\^$*+?()[\]{}|]/;

export const BlockedName = z.object({
  id: z.string().uuid(),
  term: z.string(),
  kind: z.enum(BLOCKED_NAME_KINDS),
  note: z.string().nullable(),
  created_at: z.string(),
});
export type BlockedName = z.infer<typeof BlockedName>;
export const BlockedNameList = z.array(BlockedName);

export const blockedNameSaveRequest = z.object({
  p_term: z
    .string()
    .transform((t) => t.trim().replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(3)
        .max(BLOCKED_NAME_MAX)
        .refine((t) => !SPECIAL.test(t)),
    ),
  p_kind: z.enum(BLOCKED_NAME_KINDS),
  p_note: z
    .string()
    .trim()
    .max(BLOCKED_NAME_NOTE_MAX)
    .transform((n) => (n === '' ? null : n))
    .nullable(),
});
export type BlockedNameSaveRequest = z.infer<typeof blockedNameSaveRequest>;

export const QuestionContext = z.object({
  slug: z.string().regex(/^[a-z][a-z_]{1,29}$/),
  name: z.string().min(1),
  guidance: z.string().min(1),
});
export type QuestionContext = z.infer<typeof QuestionContext>;
export const QuestionContextList = z.array(QuestionContext);

/** What a generation prompt needs (pipeline_question_settings). */
export const PromptSettings = z.object({
  contexts: z.array(QuestionContext),
  blocked_names: z.array(z.string().min(1)),
});
export type PromptSettings = z.infer<typeof PromptSettings>;

const ASCII = /^[ -~]+$/;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');

/**
 * The blocked names a text uses, in any letter case: the same rule as the server's
 * private.blocked_names_in. An English (ASCII) name must stand as a whole word; a Tamil or
 * Sinhala name matches anywhere.
 */
export function findBlockedNames(text: string, names: readonly string[]): string[] {
  const lower = text.toLocaleLowerCase();
  return names
    .filter((name) =>
      ASCII.test(name)
        ? new RegExp(`(^|[^\\p{L}\\p{N}])${escape(name)}($|[^\\p{L}\\p{N}])`, 'iu').test(text)
        : lower.includes(name.toLocaleLowerCase()),
    )
    .sort();
}

export const BLOCKED_NAME_ERROR_CODES = [
  'not_authenticated',
  'signed_in_elsewhere',
  'forbidden',
  'mfa_required',
  'rate_limited',
  'invalid_name',
  'invalid_kind',
  'invalid_note',
  'name_taken',
  'unknown_name',
] as const;
export type BlockedNameErrorCode = (typeof BLOCKED_NAME_ERROR_CODES)[number];

export function blockedNameErrorCode(
  message: string | null | undefined,
): BlockedNameErrorCode | 'unknown' {
  const text = (message ?? '').trim();
  return (BLOCKED_NAME_ERROR_CODES as readonly string[]).includes(text)
    ? (text as BlockedNameErrorCode)
    : 'unknown';
}

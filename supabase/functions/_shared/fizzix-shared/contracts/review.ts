import { z } from 'zod';
import {
  ErrorReason,
  Explanation,
  OPTION_COUNT,
  QuestionOption,
  difficulty,
  optionNumber,
  questionImagePath,
  questionSource,
  uuid,
} from './practice.ts';

/**
 * AD-08 · Review queue. Contracts for the admin panel's review screens and the database
 * functions they call (review_queue, review_detail, review_approve, review_save_and_approve,
 * review_reject, review_approve_all) and AD-09's student reports. Reviewers act only with a two-factor (aal2) session.
 */

/** Why a question is in the queue. */
export const reviewReason = z.enum([
  'new_import',
  'answer_mismatch',
  'doubtful',
  'spot_check',
  'student_reports',
  'new_diagram',
  'rolled_back',
]);
export type ReviewReason = z.infer<typeof reviewReason>;

export const questionStatus = z.enum([
  'draft',
  'auto_checked',
  'in_review',
  'live',
  'rejected',
  'retired',
]);
export type QuestionStatus = z.infer<typeof questionStatus>;

export const examMedium = z.enum(['ta', 'si']);
/** A syllabus code such as 8.4 (unit 8, topic 4). */
export const topicCode = z.string().regex(/^[0-9]{1,2}\.[0-9]{1,2}$/);

export const REVIEW_PAGE_SIZE = 50;
export const MAX_REJECT_NOTE = 500;
export const MAX_STEM = 4000;
export const MAX_OPTION_TEXT = 1000;

// review_queue --------------------------------------------------------------------

export const ReviewQueueRequest = z
  .object({
    p_reason: reviewReason.optional(),
    p_medium: examMedium.optional(),
    p_year: z.number().int().min(1990).max(2100).optional(),
    p_limit: z.number().int().min(1).max(200).default(REVIEW_PAGE_SIZE),
    p_offset: z.number().int().min(0).default(0),
  })
  .strict();
export type ReviewQueueRequest = z.input<typeof ReviewQueueRequest>;

export const ReviewQueueRow = z.object({
  question_id: uuid,
  reasons: z.array(reviewReason).min(1),
  opened_at: z.string(),
  medium: z.string(),
  year: z.number().int().nullable(),
  paper_number: z.number().int().nullable(),
  topic_code: topicCode.nullable(),
  difficulty,
  status: questionStatus,
  source: questionSource,
  stem: z.string(),
  /** Open student reports on this question (AD-09). */
  reports: z.number().int().nonnegative().default(0),
  total: z.number().int().nonnegative(),
});
export type ReviewQueueRow = z.infer<typeof ReviewQueueRow>;

/** Parses the queue; a malformed row is dropped rather than breaking the page. */
export function parseReviewQueue(rows: unknown): ReviewQueueRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    const parsed = ReviewQueueRow.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

// review_detail -------------------------------------------------------------------

export const ReviewItemFlag = z.object({
  reason: reviewReason,
  details: z.record(z.string(), z.unknown()),
  opened_at: z.string(),
});

/** One open student report (AD-09). Who sent it is never sent to the panel. */
export const StudentReport = z.object({
  reason: ErrorReason,
  note: z.string().nullable(),
  /** The question version the student saw. */
  version: z.number().int().min(1),
  created_at: z.string(),
});
export type StudentReport = z.infer<typeof StudentReport>;

/** Open reports at which a live question is taken out of new sets (app_config.reports_hide_at). */
export const REPORTS_HIDE_AT = 3;

export const ReviewDetail = z.object({
  question_id: uuid,
  status: questionStatus,
  source: questionSource,
  medium: z.string(),
  difficulty,
  topic_code: topicCode.nullable(),
  year: z.number().int().nullable(),
  paper_number: z.number().int().nullable(),
  live_version_id: uuid.nullable(),
  version: z.object({
    id: uuid,
    number: z.number().int().min(1),
    stem: z.string(),
    options: z.array(QuestionOption).length(OPTION_COUNT),
    diagram_path: questionImagePath.nullable(),
    model: z.string().nullable(),
    prompt_version: z.string().nullable(),
  }),
  correct_option: optionNumber.nullable(),
  explanation: Explanation,
  items: z.array(ReviewItemFlag),
  reports: z.array(StudentReport).default([]),
  /** ST-62: the setting the question is told in ("textbook" = none). */
  context: z.object({ slug: z.string(), name: z.string() }).nullable().default(null),
  /** ST-62: blocked real names (people, brands, schools) the question uses; none may go live. */
  blocked_names: z.array(z.string()).default([]),
  /** The scan the question came from and that year's marking scheme (past-papers bucket). */
  scan_path: z.string().nullable(),
  scheme_path: z.string().nullable(),
});
export type ReviewDetail = z.infer<typeof ReviewDetail>;

// actions -------------------------------------------------------------------------

export const ReviewApproveRequest = z.object({ p_question_id: uuid, p_version_id: uuid }).strict();

export const ReviewSaveRequest = z
  .object({
    p_question_id: uuid,
    p_base_version_id: uuid,
    p_stem: z.string().trim().min(5).max(MAX_STEM),
    p_options: z
      .array(
        z.union([
          z.string().trim().min(1).max(MAX_OPTION_TEXT),
          z.object({ image: questionImagePath }).strict(),
        ]),
      )
      .length(OPTION_COUNT),
    p_correct_option: optionNumber,
    p_topic_code: topicCode,
    p_difficulty: difficulty,
  })
  .strict()
  .superRefine((value, ctx) => {
    const folder = `${value.p_question_id}/`;
    value.p_options.forEach((option, i) => {
      if (typeof option !== 'string' && !option.image.startsWith(folder)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['p_options', i],
          message: 'foreign_picture',
        });
      }
    });
  });
export type ReviewSaveRequest = z.infer<typeof ReviewSaveRequest>;

export const ReviewRejectRequest = z
  .object({
    p_question_id: uuid,
    p_version_id: uuid,
    p_note: z.string().trim().min(3).max(MAX_REJECT_NOTE),
  })
  .strict();

export const ReviewActionResponse = z.object({
  question_id: uuid,
  status: z.enum(['live', 'rejected']),
  version_id: uuid.optional(),
  changed: z.array(z.string()).optional(),
});

// review_approve_all (admins only, ADR-0040) -----------------------------------------

export const MAX_APPROVE_ALL = 5000;

/** Approves every question the queue lists for these filters; p_expected is the count shown. */
export const ReviewApproveAllRequest = z
  .object({
    p_expected: z.number().int().min(1).max(MAX_APPROVE_ALL),
    p_reason: reviewReason.optional(),
    p_medium: examMedium.optional(),
    p_year: z.number().int().min(1990).max(2100).optional(),
  })
  .strict();
export type ReviewApproveAllRequest = z.infer<typeof ReviewApproveAllRequest>;

export const ReviewApproveAllResponse = z.object({
  approved: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
});
export type ReviewApproveAllResponse = z.infer<typeof ReviewApproveAllResponse>;

/** Error codes the review functions raise; the panel maps each to a plain message. */
export const REVIEW_ERROR_CODES = [
  'not_authenticated',
  'forbidden',
  'mfa_required',
  'question_not_found',
  'version_changed',
  'nothing_changed',
  'invalid_stem',
  'invalid_options',
  'invalid_answer',
  'invalid_topic',
  'invalid_difficulty',
  'invalid_note',
  'invalid_page',
  'no_answer',
  'names_blocked',
  'rate_limited',
  'invalid_count',
  'queue_changed',
] as const;
export type ReviewErrorCode = (typeof REVIEW_ERROR_CODES)[number];

/** The code inside a database error message, or 'unknown'. */
export function reviewErrorCode(message: string | null | undefined): ReviewErrorCode | 'unknown' {
  const text = (message ?? '').trim();
  return (REVIEW_ERROR_CODES as readonly string[]).includes(text)
    ? (text as ReviewErrorCode)
    : 'unknown';
}

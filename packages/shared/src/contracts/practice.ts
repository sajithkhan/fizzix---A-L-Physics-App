import { z } from 'zod';

/** Matches the database limit on set size (`app_config.max_set_size`, checked again on the server). */
export const MAX_SET_SIZE = 50;
export const OPTION_COUNT = 5;

export const uuid = z.string().uuid();
export const optionNumber = z.number().int().min(1).max(OPTION_COUNT);
export const difficulty = z.union([z.literal(1), z.literal(2), z.literal(3)]);
/** Where a question comes from (ST-15 tags): past paper based, AI variant or Photo AI. */
export const questionSource = z.enum(['past_paper', 'ai_variant', 'photo_ai']);
export type QuestionSource = z.infer<typeof questionSource>;

// get_practice_set ---------------------------------------------------------------

export const GetPracticeSetRequest = z
  .object({
    unit_id: uuid,
    size: z.number().int().min(1).max(MAX_SET_SIZE).default(10),
    /** ST-14: the difficulty filter the student chose on the units screen; none = all. */
    difficulty: difficulty.optional(),
  })
  .strict();

/**
 * AD-03 · a cropped picture of a question, in the private question-images bucket:
 * <question id>/diagram.png or <question id>/option-<n>.png. The app signs it to show it.
 */
export const questionImagePath = z
  .string()
  .regex(/^[0-9a-f-]{36}\/[a-z0-9-]{1,40}\.(png|jpg|webp)$/);

/** AD-03 · the private bucket for question pictures (ADR-0036). */
export const QUESTION_IMAGES_BUCKET = 'question-images';

/** An option is text, or a picture (graphs, circuits) taken from the paper. */
export const QuestionOption = z.union([
  z.string().min(1),
  z.object({ image: questionImagePath }).strict(),
]);
export type QuestionOption = z.infer<typeof QuestionOption>;

/** The option's words, or null for a picture option (say "option (n)" instead). */
export function optionText(option: QuestionOption): string | null {
  return typeof option === 'string' ? option : null;
}

/**
 * A question as served to a student. Deliberately has no answer or explanation:
 * `.strict()` makes parsing fail if the server ever leaks extra fields.
 */
export const ServedItem = z
  .object({
    item_id: uuid,
    position: z.number().int().min(1).max(MAX_SET_SIZE),
    stem: z.string().min(1),
    options: z.array(QuestionOption).length(OPTION_COUNT),
    diagram_path: questionImagePath.nullable(),
    difficulty,
    source: questionSource,
  })
  .strict();

/** Option n's words for a message ("The answer is (2) …"), or `pictureWord` for a picture. */
export function answerText(
  item: Pick<ServedItem, 'options'>,
  n: number,
  pictureWord: string,
): string {
  const option = item.options[n - 1];
  if (option === undefined) return '';
  return optionText(option) ?? pictureWord;
}

/** Every picture a question shows (diagram first, then option pictures in order), to sign at once. */
export function questionImagePaths(item: Pick<ServedItem, 'diagram_path' | 'options'>): string[] {
  const options = item.options.flatMap((o) => (typeof o === 'string' ? [] : [o.image]));
  return item.diagram_path ? [item.diagram_path, ...options] : options;
}

export const GetPracticeSetResponse = z
  .object({
    set_id: uuid,
    premium: z.boolean(),
    items: z.array(ServedItem).max(MAX_SET_SIZE),
  })
  .strict();

// submit_answer ------------------------------------------------------------------

export const SubmitAnswerRequest = z
  .object({
    item_id: uuid,
    selected: optionNumber,
  })
  .strict();

/**
 * A stored, already-checked explanation (ST-17), in the question's medium. No live AI call.
 * theory: the idea in words; formula: the key formula; steps: the working, in order;
 * wrong_options: why each wrong option is wrong (ST-18); what_if: what would make it right.
 */
export const Explanation = z
  .object({
    steps: z.array(z.string()).optional(),
    theory: z.string().optional(),
    formula: z.string().optional(),
    wrong_options: z.record(z.string(), z.string()).optional(),
    /** ST-19: per wrong option number, the change to the question that would make it right. */
    what_if: z.record(z.string(), z.string()).optional(),
  })
  .passthrough();

export const SubmitAnswerResponse = z
  .object({
    is_correct: z.boolean(),
    correct_option: optionNumber,
    explanation: Explanation,
  })
  .strict();

// get_explanation_audio ----------------------------------------------------------

/** ST-22: one audio file per explanation part, made ahead by the content pipeline (AD-06). */
export const explanationPart = z.enum(['theory', 'step', 'wrong_option']);
export type ExplanationPart = z.infer<typeof explanationPart>;
export const MAX_AUDIO_PARTS = 50;

export const ExplanationAudioPart = z
  .object({
    part: explanationPart,
    /** Step number for 'step', option number for 'wrong_option', null for 'theory'. */
    ref: z.number().int().min(1).max(30).nullable(),
    /** Path inside the private "explanation-audio" bucket; Storage checks the attempt. */
    path: z.string().min(1).max(300),
    duration_ms: z.number().int().min(1).max(600_000),
  })
  .strict();
export type ExplanationAudioPart = z.infer<typeof ExplanationAudioPart>;

/** Sent only after the answer is recorded, in play order. Empty when no audio exists yet. */
export const GetExplanationAudioResponse = z
  .object({ parts: z.array(ExplanationAudioPart).max(MAX_AUDIO_PARTS) })
  .strict();
export type GetExplanationAudioResponse = z.infer<typeof GetExplanationAudioResponse>;
export const EXPLANATION_AUDIO_BUCKET = 'explanation-audio';

// report_error -------------------------------------------------------------------

export const ErrorReason = z.enum(['wrong_answer', 'unclear_explanation', 'other']);

export const ReportErrorRequest = z
  .object({
    item_id: uuid,
    reason: ErrorReason,
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export type GetPracticeSetRequest = z.input<typeof GetPracticeSetRequest>;
export type GetPracticeSetResponse = z.infer<typeof GetPracticeSetResponse>;
export type ServedItem = z.infer<typeof ServedItem>;
export type SubmitAnswerRequest = z.infer<typeof SubmitAnswerRequest>;
export type SubmitAnswerResponse = z.infer<typeof SubmitAnswerResponse>;
export type ReportErrorRequest = z.infer<typeof ReportErrorRequest>;

/** ST-21 · report_error's reply: the report, and whether it was already open. */
export const ReportErrorResponse = z
  .object({
    report_id: uuid,
    already_reported: z.boolean(),
  })
  .strict();
export type ReportErrorResponse = z.infer<typeof ReportErrorResponse>;
export const NOTE_MAX = 500;

// finish_practice_set (ST-35) -----------------------------------------------------

/** ST-35: the level a student's XP gives. level_xp is the XP inside the current level. */
export const PlayerLevel = z
  .object({
    level: z.number().int().min(1),
    level_xp: z.number().int().min(0),
    total_xp: z.number().int().min(0),
    xp_per_level: z.number().int().min(1),
  })
  .strict();
export type PlayerLevel = z.infer<typeof PlayerLevel>;

/** ST-35: a wrong answer of a finished set, with what opens its explanation. */
export const WrongAnswer = z
  .object({
    item_id: uuid,
    position: z.number().int().min(1).max(MAX_SET_SIZE),
    selected_option: optionNumber,
    correct_option: optionNumber,
    explanation: Explanation,
  })
  .strict();
export type WrongAnswer = z.infer<typeof WrongAnswer>;

/**
 * ST-35: a finished set's result, worked out and stored by the server (score, server time,
 * stars, XP and level). Asking again returns the same result and no more XP.
 */
export const SetResult = z
  .object({
    set_id: uuid,
    correct: z.number().int().min(0),
    total: z.number().int().min(1).max(MAX_SET_SIZE),
    seconds: z.number().int().min(0),
    stars: z.number().int().min(0).max(3),
    xp: z
      .object({
        correct: z.number().int().min(0),
        speed: z.number().int().min(0),
        total: z.number().int().min(0),
      })
      .strict(),
    level: PlayerLevel,
    wrong: z.array(WrongAnswer).max(MAX_SET_SIZE),
  })
  .strict()
  .refine((r) => r.correct <= r.total, { message: 'correct cannot exceed total' });
export type SetResult = z.infer<typeof SetResult>;

/** ST-35: XP needed to reach the next level. */
export function xpToNextLevel(level: PlayerLevel): number {
  return Math.max(level.xp_per_level - level.level_xp, 0);
}

// create_challenge (ST-36) ---------------------------------------------------------

/** ST-36: a challenge link (a random ID only, never answers or a phone number) and its expiry. */
export const CreateChallengeResponse = z
  .object({
    url: z
      .string()
      .url()
      .regex(/^https:\/\/[^/]+\/c\/[A-Za-z0-9_-]{22}$/),
    expires_at: z.string().datetime({ offset: true }),
  })
  .strict();
export type CreateChallengeResponse = z.infer<typeof CreateChallengeResponse>;

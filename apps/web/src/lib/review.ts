import {
  OPTION_COUNT,
  ReviewSaveRequest,
  reviewErrorCode,
  type QuestionOption,
  type ReviewDetail,
  type ReviewErrorCode,
} from '@fizzix/shared';

/** The editable copy of a question in the review form. */
export type ReviewDraft = {
  stem: string;
  options: QuestionOption[];
  correctOption: number | null;
  topicCode: string;
  difficulty: 1 | 2 | 3;
};

export function draftFrom(detail: ReviewDetail): ReviewDraft {
  return {
    stem: detail.version.stem,
    options: [...detail.version.options],
    correctOption: detail.correct_option,
    topicCode: detail.topic_code ?? '',
    difficulty: detail.difficulty,
  };
}

/** True when the reviewer changed anything in the form. */
export function isEdited(detail: ReviewDetail, draft: ReviewDraft): boolean {
  const base = draftFrom(detail);
  return (
    draft.stem.trim() !== base.stem.trim() ||
    JSON.stringify(normaliseOptions(draft.options)) !== JSON.stringify(base.options) ||
    draft.correctOption !== base.correctOption ||
    draft.topicCode !== base.topicCode ||
    draft.difficulty !== base.difficulty
  );
}

function normaliseOptions(options: QuestionOption[]): QuestionOption[] {
  return options.map((o) => (typeof o === 'string' ? o.trim() : o));
}

export type SaveResult =
  { ok: true; request: ReviewSaveRequest } | { ok: false; error: ReviewErrorCode };

/** Checks the form the same way the server will, and builds review_save_and_approve's input. */
export function buildSaveRequest(detail: ReviewDetail, draft: ReviewDraft): SaveResult {
  const parsed = ReviewSaveRequest.safeParse({
    p_question_id: detail.question_id,
    p_base_version_id: detail.version.id,
    p_stem: draft.stem,
    p_options: normaliseOptions(draft.options),
    p_correct_option: draft.correctOption,
    p_topic_code: draft.topicCode,
    p_difficulty: draft.difficulty,
  });
  if (parsed.success) return { ok: true, request: parsed.data };
  const field = String(parsed.error.issues[0]?.path[0] ?? '');
  const byField: Record<string, ReviewErrorCode> = {
    p_stem: 'invalid_stem',
    p_options: 'invalid_options',
    p_correct_option: 'invalid_answer',
    p_topic_code: 'invalid_topic',
    p_difficulty: 'invalid_difficulty',
  };
  return { ok: false, error: byField[field] ?? 'invalid_options' };
}

/** Maps a Supabase/PostgREST error to a review error code the panel can explain. */
export function errorCodeOf(
  error: { message?: string | null } | null | undefined,
): ReviewErrorCode | 'unknown' {
  return reviewErrorCode(error?.message);
}

export function setOption(
  options: QuestionOption[],
  index: number,
  text: string,
): QuestionOption[] {
  if (index < 0 || index >= OPTION_COUNT) return options;
  return options.map((o, i) => (i === index ? text : o));
}

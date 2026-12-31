/**
 * Error codes the backend may return. Clients map these to translated messages
 * (`errors.<code>` in the app's en.json). Never show raw server text to users.
 */
export const ERROR_CODES = [
  'not_authenticated',
  'invalid_input',
  'invalid_size',
  'invalid_option',
  'unknown_unit',
  'locale_not_available',
  'phone_not_supported',
  'already_registered',
  'otp_rate_limited',
  'otp_resend_wait',
  'otp_invalid',
  'sms_unavailable',
  'invalid_name',
  'invalid_username',
  'invalid_exam_year',
  'invalid_school',
  'username_taken',
  'weak_password',
  'details_missing',
  'password_not_set',
  'account_already_completed',
  'notice_outdated',
  'invalid_age_band',
  'consent_missing',
  'invalid_credentials',
  'login_locked',
  'not_registered',
  'reset_not_allowed',
  'signed_in_elsewhere',
  'password_unchanged',
  'unknown_item',
  'already_answered',
  'free_limit_reached',
  'rate_limited',
  'premium_required',
  'answer_key_missing',
  'invalid_target',
  'target_exists',
  'target_not_found',
  'invalid_difficulty',
  'no_questions',
  'not_answered',
  'no_similar',
  'invalid_reason',
  'invalid_purchase',
  'purchase_pending',
  'purchase_in_use',
  'purchase_other_account',
  'billing_not_configured',
  'unknown_paper',
  'paper_not_started',
  'paper_finished',
  'time_up',
  'unknown_set',
  'set_not_finished',
  'unknown_challenge',
  'challenge_expired',
  'invalid_nickname',
  'unknown_play',
  'play_finished',
  'internal',
  // ST-60 Fizzle
  'no_fizzle',
  'not_started',
  // ST-61
  'not_played',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** HTTP status each code maps to when returned by an Edge Function. */
export const ERROR_STATUS: Record<ErrorCode, number> = {
  not_authenticated: 401,
  invalid_input: 400,
  invalid_size: 400,
  invalid_option: 400,
  unknown_unit: 404,
  locale_not_available: 400,
  phone_not_supported: 400,
  already_registered: 409,
  otp_rate_limited: 429,
  otp_resend_wait: 429,
  otp_invalid: 400,
  sms_unavailable: 503,
  invalid_name: 400,
  invalid_username: 400,
  invalid_exam_year: 400,
  invalid_school: 400,
  username_taken: 409,
  weak_password: 400,
  details_missing: 400,
  password_not_set: 400,
  account_already_completed: 409,
  notice_outdated: 409,
  invalid_age_band: 400,
  consent_missing: 400,
  invalid_credentials: 401,
  login_locked: 429,
  not_registered: 404,
  reset_not_allowed: 403,
  signed_in_elsewhere: 401,
  password_unchanged: 400,
  unknown_item: 404,
  already_answered: 409,
  free_limit_reached: 402,
  rate_limited: 429,
  premium_required: 402,
  answer_key_missing: 500,
  invalid_target: 400,
  target_exists: 409,
  target_not_found: 404,
  invalid_difficulty: 400,
  no_questions: 404,
  not_answered: 400,
  no_similar: 404,
  invalid_reason: 400,
  invalid_purchase: 422,
  purchase_pending: 409,
  purchase_in_use: 409,
  purchase_other_account: 409,
  billing_not_configured: 503,
  unknown_paper: 404,
  paper_not_started: 409,
  paper_finished: 409,
  time_up: 409,
  unknown_set: 404,
  set_not_finished: 409,
  unknown_challenge: 404,
  challenge_expired: 410,
  invalid_nickname: 400,
  unknown_play: 404,
  play_finished: 409,
  no_fizzle: 404,
  not_started: 409,
  not_played: 409,
  internal: 500,
};

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value);
}

/**
 * Maps a Postgres/PostgREST error to a safe error code. SQL functions raise the code
 * itself as the message, so anything else (constraint text, stack traces) becomes `internal`.
 */
export function toErrorCode(error: { message?: unknown } | null | undefined): ErrorCode {
  const message = error?.message;
  return isErrorCode(message) ? message : 'internal';
}

export interface ApiError {
  error: { code: ErrorCode };
}

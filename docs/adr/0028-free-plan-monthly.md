# ADR-0028: The free plan is monthly, per unit for questions

- Status: Accepted (supersedes the limits and periods in ADR-0027)
- Date: 2026-12-07
- Story: ST-43 (follow-up)

## Context

ADR-0027 gave free students a daily allowance: 10 MCQs, 1 model paper and 1 Photo AI
question a day. The product owner found this too generous: a free student could collect 30
model papers in a month and never need Premium. Separate rolling 30-day windows per student
or per feature were considered and rejected as confusing and conflict-prone.

## Decision

- **Free, per calendar month.** Everything renews on the 1st at 00:00 Sri Lanka time, for
  every student, whenever they joined:
  - **5 MCQs answered in each unit** (`free_monthly_mcq_per_unit`). Each unit has its own 5;
    using a unit's 5 leaves the others untouched. Only answers count (ADR-0026).
  - **1 model paper** (`free_monthly_model_paper`), view only in the app. Download and share
    are Premium only and are refused on the server by the model paper story.
  - **1 Photo AI question** (`free_monthly_photo`).
  - Nothing else.
- **Premium** (LKR 1,999): runs from the purchase date to the same date next month, as
  Google Play renews it (ST-44). Unlimited MCQs and model papers with download and share;
  5 photos a day (`premium_daily_photo`).
- **Model papers** stay in the app for 30 days from when they are made, then disappear, for
  free and Premium students. A free paper made late in a month can still be open when the
  next month's paper is allowed; that is accepted as simple and fair.
- Server: `private.colombo_month_start()` / `colombo_next_month_start()` (computed in local
  time), `private.answered_this_month(user, unit)`, `private.plan_allowance(user, feature)`,
  `private.plan_period_start(user, feature)` and `private.mcq_limit_reached(user, unit)`.
  `get_practice_set`, `get_similar_question` and `submit_answer` enforce the per-unit limit.
  The old `free_daily_*` keys and `private.answered_today` are removed.
- The error is now `free_limit_reached` (P0402); it is no longer daily.
- `my_plan(p_unit_id?)` returns the limits, the price, `resets_at` (the 1st of next month)
  and, for a unit, how many questions are used and left. The Premium screen and the limit
  message show "comes back on 1 Jan" and that other units still have theirs.

## Consequences

- A student exploring several units gets up to 5 questions in each per month, enough to try
  every unit, while daily practice needs Premium.
- Changing any number is one admin edit in `app_config`, no release.
- Model paper and Photo AI stories enforce their allowance with `plan_allowance` and
  `plan_period_start`, counting their own rows.

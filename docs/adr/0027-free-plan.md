# ADR-0027: The free plan, defined once on the server

- Status: Accepted; limits and periods superseded by ADR-0028 (monthly free plan)
- Date: 2026-12-06
- Story: ST-43

## Context

The product owner set the free plan: per day, **10 MCQs** answered in any units, **1 model
paper** generated (view only in the app: no download, no WhatsApp share) and **1 Photo AI**
sample question. Nothing else is free. Premium is **LKR 1,999 a month** (was 1,399).

Only the MCQ limit existed (ADR-0026). Model papers and Photo AI are built in later stories,
and each must not invent its own rule. ST-43 also asks for a Premium screen when a limit is
reached, which the student can close and come back tomorrow.

## Decision

- Every value is in `app_config` (public, admin-only to change, AD-11):
  `free_daily_mcq` 10, `free_daily_model_paper` 1 (new), `free_daily_photo` 1,
  `premium_daily_photo` 5, `premium_monthly_lkr` 1999 (new).
- `private.plan_allowance(user, feature)` is the one place a feature asks "how many today?"
  for `mcq`, `model_paper` or `photo`. `null` means unlimited. An unknown feature is refused
  (`invalid_input`), never treated as unlimited. Not callable by students.
- Downloading and sharing a model paper is Premium only (`model_paper_save` in `my_plan`).
  The model paper story must enforce this on the server (no file or share link is created
  for a free student), not just hide the buttons.
- Daily allowances reset at 00:00 Sri Lanka time, like the MCQ limit.
- `public.my_plan()` (students only) returns whether the student is Premium, today's limits,
  MCQs used, the free and Premium values and the price, for the app to show. It decides
  nothing.
- App: a `/premium` screen (Screen 7). A `daily_limit_reached` from starting a set,
  answering, or a similar question opens it with the reason ("You've answered today's 10
  free questions", back at midnight). Closing it (✕ or "Come back tomorrow") returns to the
  practice screen, which still shows the limit message with "Get Premium". Settings has a
  "Premium plans" row. Every number on the screen comes from `my_plan`.
- Subscribe is shown but disabled ("Subscriptions open soon") until ST-44 verifies Google
  Play purchases on the server.

## Consequences

- Changing a limit or the price is one admin edit, no release.
- The model paper and Photo AI stories enforce their limit with `plan_allowance` and count
  their own usage; `my_plan` gains `*_used` for them then.
- The price is shown in LKR; for white-label builds the currency becomes a `brand_config`
  value when a second market is added.

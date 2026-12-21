# ADR-0037: Review queue and admin panel

- Status: Accepted
- Date: 2026-12-22
- Story: AD-08 (also closes AD-03's "correct beside the scan")

## Context

Questions reach students only after a person approves them. AD-03 imports past-paper
questions as drafts; AD-07 (later) flags AI answers it disagrees with; AD-09 groups student
reports. Reviewers need one queue, one screen per question with the scan beside it, and
actions that cannot silently overwrite each other or skip the audit log.

## Decision

- **`review_items`** records why a question needs a person (`new_import`, `answer_mismatch`,
  `doubtful`, `spot_check`, `student_reports`). One open item per question and reason;
  items are closed with an outcome, never deleted. Every past-paper draft opens a
  `new_import` item (trigger; existing drafts backfilled). A question that becomes
  `auto_checked` is sampled for a spot check at `app_config.review_spot_check_rate`
  (default 0.05).
- Reviewers act **only through functions**: `review_queue`, `review_detail`,
  `review_approve`, `review_save_and_approve`, `review_reject`. Each requires a reviewer or
  admin **with a two-factor session (`aal2`)**, is rate limited, and writes `audit_log`.
- Each action names the **version the reviewer looked at**; if a newer version exists the
  action fails with `version_changed`, so two reviewers cannot overwrite each other.
- A correction to stem, options or answer is a **new version** (ADR-0004); topic and level
  are question tags and change in place. If the answer changes, the old explanation is not
  carried over (it would explain the wrong answer); AD-05 writes a new one.
- Approving makes the question **live at once**. A question without an explanation still
  works: the app shows the answer and says a full explanation is coming (ADR-0024).
- **Admin panel** (`apps/web`, Next.js, shadcn/ui, TanStack Table, `@supabase/ssr`): staff
  sign in with email and password plus an authenticator app (TOTP). It uses only the anon
  key and the signed-in user's session; RLS and the functions above decide everything.
  The scan and marking scheme open as short-lived signed URLs beside the editable question.

## Consequences

- Students' practice sets already pick only `live` questions, so nothing else changes in
  the app.
- AD-07 and AD-09 open items with their own reasons via `private.open_review_item`.
- A reviewer account is made by setting `profiles.role` to `reviewer` or `admin` in SQL
  (until an admin users screen exists); the first sign-in asks them to set up two-factor.

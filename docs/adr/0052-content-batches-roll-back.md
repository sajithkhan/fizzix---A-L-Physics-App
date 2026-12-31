# ADR-0052: Content changes are kept in batches that an admin can roll back

- Status: Accepted
- Date: 2026-12-31
- Story: AD-15 (version and roll back content)

## Context

Question text, options, pictures and answers are immutable versions (ADR-0004), students get
the live version, and every attempt records the version it served. Two kinds of change could
not be undone:

- which version is live (`questions.status`, `live_version_id`), changed by approvals,
  corrections, "Approve all" (ADR-0040) and report handling (ADR-0041);
- explanations, which the release writes into `question_keys` in place (ADR-0042).

AD-15 asks that a whole batch can be rolled back to its previous versions in one action,
logged in the audit log.

## Decision

- Triggers on `questions` (status, live version) and `question_keys` (explanation) record
  every change, old and new values, in `private.content_changes`. They catch every path,
  including ones added later, without changing those functions.
- **Batches** (`private.content_batches`):
  - A release step names its run with the request header `x-fizzix-batch: <kind>/<run id>`
    (`explanations/<GITHUB_RUN_ID>`), so one release run is one batch. The header is
    honoured only from the service role.
  - Any other change is one batch per request: one approval, one "Approve all".
  - A roll back is a batch of its own (`rollback/<batch>`), so a roll back can be undone.
- `admin_rollback_batch(batch, expected, reason)`: admins with two-step sign-in. It walks the
  batch newest first and puts an item back only if it still looks the way the batch left it.
  Anything changed again since is left alone and counted as skipped. The count the admin saw
  must still match (like Approve all). A question taken off live goes back to the review queue
  under a new reason, `rolled_back`. The batch is marked once, and `audit_log` gets
  `content.rolled_back` with the reason and counts.
- History is append-only: changes can never be edited or deleted, and a batch only gets its
  roll-back marks, once. Both tables are in `private`, with RLS on and no API grants.
- Admin panel "Content changes" (`/admin/changes`) lists batches newest first, with who or
  which run, how many questions and explanations, years and mediums, and a Roll back button.
  The button asks for a reason and a confirmation.

## Consequences

- New versions that were only drafts are not batch changes (students never saw them). A
  later story that puts AI questions straight live (AD-04) should name its batch with the
  same header.
- Rolling back a batch that wrote explanations for a question whose answer was corrected
  since leaves that explanation alone, because it no longer matches.
- The history grows by one row per change; at this scale that is small.

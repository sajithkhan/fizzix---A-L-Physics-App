# ADR-0040: Approve all in the review queue

- Status: Accepted
- Date: 2026-12-25
- Story: AD-08 follow-up

## Context

The review queue (ADR-0037) holds about 1,000 past-paper drafts: 2022 to 2026 read by the
Claude API (ADR-0036) and 2016 to 2021 read by hand (ADR-0039), plus redrawn diagrams
(ADR-0038). Approving them one by one takes days. The product owner decided on 2026-12-25 to
approve them in bulk and accept that a reading mistake can reach students until a student
reports it (AD-09) or a reviewer finds it.

## Decision

- `review_approve_all(p_expected, p_reason, p_medium, p_year)` approves every question the
  queue lists for those filters, the same way `review_approve` does one at a time: the latest
  version goes live and the open items close. One transaction.
- **Admins only**, with a two-factor (aal2) session. Reviewers keep approving one by one.
- **p_expected** is the count the admin saw. If the queue changed since (a new import, a
  second reviewer), nothing is approved (`queue_changed`), so no question is approved unseen.
- A question without an answer, or one that was rejected or retired, is skipped and stays in
  the queue.
- Each approved question writes its own `question.approved` audit row (`bulk: true`), and the
  run writes one `question.approved_all` row with its filters and counts.
- Rate limit: 30 runs an hour.
- The panel shows "Approve all N" on the queue page to admins only, and asks once before it
  runs.

## Consequences

- Questions no human looked at can go live. Student reports (AD-09) and the spot checks stay
  the safety net; the audit log shows which questions were approved in bulk, so they can be
  checked again later.

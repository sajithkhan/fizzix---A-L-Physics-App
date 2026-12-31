# ADR-0051: Admins see payment history and grant Premium by hand

- Status: Accepted
- Date: 2026-12-31
- Story: AD-14 (keep subscriptions in sync from every source)

## Context

AD-14 asks for one subscription record per student whatever way they paid, Google Play kept
in step, every purchase acknowledged, and the server deciding Premium. Most of it already
exists:

- `public.subscriptions` holds source (`play`, `payhere`, `agent`, `manual`), plan, status
  (`active`, `grace`, `on_hold`, `cancelled`, `expired`) and paid-until (platform migration).
- Play purchases are checked and acknowledged on the server (ST-44, ADR-0029), and real-time
  notifications update renewals, grace, holds, expiries and refunds (ST-52, ADR-0032).
- The app asks `my_plan()`; `private.is_premium()` decides (ST-43, ST-46).

What was missing is the last criterion: an admin can view a student's payment history and
grant Premium by hand for support cases.

## Decision

- Four functions, admins only after two-step sign-in (`private.require_admin()` =
  `require_reviewer()` + admin role):
  - `admin_find_students(query)`: the start of a username, or a whole Sri Lankan mobile
    number in any common form. At most 20 students; staff are never listed.
  - `admin_student_payments(user)`: the student, whether they are Premium now, and every
    subscription record with its source, plan, status, dates and, for grants, the reason.
  - `admin_grant_premium(user, days 1-366, reason 5-200)`: inserts a `manual` record
    (`external_ref` `admin-<id>`). The days start after any Premium the student already has,
    so a grant never cuts a paid period short.
  - `admin_end_premium_grant(subscription, reason)`: ends a grant made here, at once. Play,
    PayHere and agent records, and the test-Premium rows for staging test accounts, cannot be ended
    here: they follow their provider.
- Every grant and end writes `audit_log` with the admin, the student, the days or the old
  end date, and the reason. Grants and ends are rate limited (30 an hour per admin).
- Privacy: phone numbers are shown with only the last 3 digits (`+94 77 ••• •123`), and
  purchase references (token hashes) never leave the server.
- Admin panel: "Students and payments" (link on the queue page for admins), a search page
  and a student page with the history table and a "Give Premium by hand" card with a
  confirmation step.

## Consequences

- PayHere and agent payments (ST-45, PA-03) write to the same table, so they show in the
  history without changes here.
- A wrong grant is undone by ending it; nothing is deleted, and the audit log keeps both.
- Searching by part of a phone number is not offered, so the panel cannot be used to browse
  numbers.

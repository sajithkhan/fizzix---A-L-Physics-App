# ADR-0030: Cancelling in Google Play, and a renewal reminder on the phone

- Status: Accepted
- Date: 2026-12-08
- Story: ST-46

## Context

ST-46: Settings shows the plan and renewal date; Cancel opens Google Play's subscriptions
page; after cancelling, Premium stays until the paid period ends; a reminder 3 days before
each renewal. Google Play does not let an app cancel a subscription for the student, and
renewals/cancels reach our server by real-time notifications only from ST-52.

## Decision

- **Plan in Settings:** `my_plan` also returns `subscription` (status, source, paid-until,
  renews) for the subscription that gives Premium now. Settings › "Your plan" shows Free with
  "Get Premium", or Premium with "Renews on 8 Jan for LKR 1,999", "Cancelled. You keep Premium
  until 8 Jan…", or a failed-payment note. Premium given by the team (not Play) shows only
  its end date.
- **Cancel:** "Manage or cancel" opens Google Play's page for the product (`expo-iap`
  `deepLinkToSubscriptions`, falling back to the Play web page). When the student comes back
  to the app from there, the app sends any purchase Play still holds to `verify-purchase`,
  which asks Google and records the new state, then reloads the plan. Until ST-52 this is how
  a cancel reaches the server quickly.
- **Premium after cancelling:** `private.is_premium` already counts `cancelled` until
  `current_period_end`; nothing changes on the server.
- **Reminder:** a local notification (`expo-notifications`, approved 2026-12-08) scheduled 3
  days before the renewal date, with one fixed id so every sync replaces it. It is removed
  when the plan is cancelled or not renewing. Permission is asked once, right after a
  purchase; Settings never asks. No push server or Firebase is needed, and nothing leaves the
  phone. ST-49's daily reminder can reuse the same package.

## Consequences

- A reminder needs the app opened after each renewal (Settings or Premium screen) to
  schedule the next one. Real-time notifications (ST-52) can later update the date on the
  server without the app.
- If the student turns notifications off, there is no reminder; Google Play's own emails
  still apply.

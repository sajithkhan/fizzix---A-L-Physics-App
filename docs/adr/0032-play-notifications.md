# ADR-0032: Google Play real-time notifications, and keeping Premium through renewals

- Status: Accepted
- Date: 2026-12-10
- Story: ST-52 (and AD-14: notifications update renewals, cancellations, refunds and holds)

## Context

Until now the server learned about a Play subscription only when the app sent its purchase
token (ST-44, ST-46, ST-51). Renewals, failed renewals, holds, expiries and refunds happen
in Google Play with the app closed. ST-52 asks for reminders before renewal, Premium kept
during Google's grace period, and a clean drop to the free plan if payment still fails.

## Decision

- **Real-time developer notifications.** Play Console publishes to a Cloud Pub/Sub topic; a
  push subscription calls the `play-notifications` Edge Function. It is public
  (`verify_jwt = false`) but checks the caller first: the push carries a Google-signed OIDC
  token, verified with WebCrypto against Google's published keys (cached), for our audience
  (`PUBSUB_PUSH_AUDIENCE`) and our push service account (`PUBSUB_PUSH_SERVICE_ACCOUNT`,
  email verified). Without those secrets every call is refused. `createPublicHandler` gained
  an optional `verifyCaller` step, run before the body is read.
- **The message is only a nudge.** For a subscription event the function asks Google for the
  purchase (`subscriptionsv2`) and records Google's state and paid-until date with
  `edge_record_play_subscription`. It finds the student by the token's hash, else by the token
  it replaced (`linkedPurchaseToken`), else by the obfuscated account id
  (`edge_play_owner`). A purchase the app never confirmed is acknowledged here, so Google does
  not refund it.
- **Refunds and chargebacks** (voided purchases) end Premium from that purchase at once
  (`edge_void_play_subscription`).
- **Answers:** 200 with `updated`, `voided`, `test` or `ignored` (another package or product,
  malformed, unknown to Google, not linked to a student). Errors talking to Google or the
  database answer 5xx so Pub/Sub retries. Tokens are hashed; none reach the logs.
- **States:** grace keeps Premium (`is_premium`), on hold or expired ends it. Nothing about
  the student's progress, streak or history changes. `my_plan` also shows a subscription on
  hold, so the app can say why the student is on the free plan.
- **App:** reminders 3 days and 1 day before renewal (local notifications, ADR-0030), only for
  an active renewing Play subscription. Home shows a banner only when a renewal payment failed:
  "Reload to keep Premium" (grace) or "Premium is paused" (on hold, progress kept), with "Fix
  payment in Google Play"; coming back re-checks with Google. Settings says the same.

## Consequences

- Setting it up needs the Play Console account: a Pub/Sub topic and push subscription with
  OIDC authentication, the service account given the Pub/Sub publisher role for Google Play,
  and the endpoint set in Monetization setup. Steps are in the Play Console setup list.
- `edge_play_owner`'s account-id fallback scans profiles; fine at this scale and only for
  purchases the app never confirmed. Revisit with a stored account id if that grows.

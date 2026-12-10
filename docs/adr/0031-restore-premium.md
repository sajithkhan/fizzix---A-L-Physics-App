# ADR-0031: Restoring Premium on a new phone

- Status: Accepted
- Date: 2026-12-10
- Story: ST-51

## Context

A student who changes phones should get Premium back after signing in, without paying twice.
ADR-0029 already ties each Google Play purchase to the Fizzix account (obfuscated account id
= sha-256 of the user id) and records it on the server.

## Decision

- **Premium follows the account.** It is read from the server (`my_plan`, `is_premium`), so
  signing in on any phone shows Premium at once. The app does not ask Google Play on sign-in:
  that would open a Play connection on every launch for no gain.
- **"Restore purchase"** on the Premium screen and, for a free plan, in Settings › Your plan.
  It asks Google Play which subscriptions the phone's Google account holds and sends each to
  `verify-purchase`, which checks it with Google and records it for the signed-in account.
  This repairs the rare case where a purchase never reached the server (e.g. the old phone
  was lost before confirming).
- **Another Fizzix account's purchase** now gets its own code, `purchase_other_account`
  (409), instead of the generic `invalid_purchase`, so the student is told to log in with the
  account that bought it. A purchase with no account id stays `invalid_purchase`.
- Results are said plainly: restored, nothing found (use the Google account you bought it
  with), pending, another account, no Google Play, offline, or try again. Every one keeps
  the free plan unless the server confirms Premium.
- ST-46's re-check after returning from Google Play uses the same `restorePurchases()`.

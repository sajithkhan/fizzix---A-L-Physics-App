# ADR-0029: Premium through Google Play, confirmed on the server

- Status: Accepted
- Date: 2026-12-08
- Story: ST-44 (and the Google part of AD-14)

## Context

Premium is one monthly plan, LKR 1,999, sold through Google Play so students can pay by card
or mobile billing (a normal reload). CLAUDE.md: every purchase is verified with Google on the
server before Premium opens; entitlement is decided on the server only. The yearly plan was
dropped for now (product owner, 2026-12-08).

## Decision

- **Package:** `expo-iap` (MIT, Expo module from the OpenIAP project, Play Billing Library
  underneath). Chosen over `react-native-iap` (same maintainers) because it is an Expo module
  and needs no extra Nitro runtime. Only `features/premium/billing.ts` imports it.
- **Play Console:** subscription product `premium`, one base plan `monthly`, auto-renewing,
  LKR 1,999. Product and base plan ids are public `app_config` (`play_product_id`,
  `play_base_plan_id`).
- **Account binding:** the app passes `obfuscatedAccountId` = sha-256 of the student id
  (from `play_purchase_context()`). The server refuses a purchase whose id does not match
  the signed-in student, so a token cannot be replayed on another account.
- **Confirming:** the app sends the purchase token to the `verify-purchase` Edge Function
  (handler pipeline, 20 calls an hour). It signs in to the Google Play Developer API as a
  service account (RS256 JWT with WebCrypto, no extra package), reads
  `purchases.subscriptionsv2`, checks product, base plan and account id, maps the state
  (active, grace, cancelled-but-paid, on hold, expired; pending payment opens nothing), then
  records it with `edge_record_play_subscription` (service role only) and acknowledges the
  purchase with Google (else Google refunds it after 3 days).
- **Storage:** only the sha-256 of the purchase token is stored (`subscriptions.external_ref`,
  unique per source). A token recorded for one student is refused for another
  (`purchase_in_use`). Raw tokens never reach the database, logs or analytics.
- **App:** Subscribe opens Play's sheet; Premium shows only after the server says so, by
  reloading `my_plan` (no restart). Pending payments, cancelled sheets, no Play on the phone,
  no internet after paying (the same token is confirmed on Try again or the next time the
  screen opens) each get a plain message. A purchase Play still holds is confirmed when the
  Premium screen opens.
- **Secrets:** `GOOGLE_PLAY_SERVICE_ACCOUNT` (JSON key) and `PLAY_PACKAGE_NAME`, set with
  `supabase secrets set` (staging: from the GitHub secret of the same name when present).
  Without them `verify-purchase` answers `billing_not_configured` and records nothing.

## Consequences

- Real purchases can only be tested with a build installed from Google Play (internal or
  closed testing) with a license tester account; the CI emulator has no Play, so Maestro
  only checks the screen. Jest and Deno tests cover the flows with fakes.
- Renewals, cancellations and refunds after the first purchase reach the server through
  Play's real-time developer notifications (Pub/Sub): ST-52 / AD-14. Until then a renewal is
  picked up when the student opens the Premium screen and Play still holds the purchase.
- Restore on a new phone is ST-51 (ADR-0031).

## Amendment (ST-45, 2026-12-08): paying from mobile balance

- The Premium screen says the plan can be paid from mobile balance or phone bill and offers a
  3-step "How do I pay with a reload?" help: reload the SIM in this phone, choose the
  network's billing in Google Play (Add payment method the first time), Google checks the SIM
  by itself. Notes: the paying SIM need not be the registered number; on a dual-SIM phone it
  must be in slot 1; a parent-managed Google account may need a parent's approval (the
  purchase then shows as pending).
- The networks named are public config, `app_config.payment_carriers` (Dialog, Airtel), so a
  build for another market lists its own. The amount is the server price.
- Failed payments map to plain reasons and keep the free plan: declined (check balance or
  card), no connection to Google Play, a purchase already in progress; "already owned"
  confirms the existing purchase instead of buying again.

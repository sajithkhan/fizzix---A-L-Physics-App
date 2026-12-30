# ADR-0045: Challenge links

- Status: Accepted
- Date: 2026-12-30
- Story: ST-36

## Context

ST-36 lets a student dare a friend on WhatsApp to beat their set score. The link must hold a
challenge ID only (no answers, no phone number), use the same questions in the same order,
and expire after 7 days. GU-01 to GU-03 (opening and playing the link) and ST-38/ST-39
(who won, rematch) build on it.

## Decision

- `create_challenge(set_id)` (authenticated, rate limited by `challenges_per_hour`) works only
  for my own practice set that has a stored result (ST-35). It stores one row per set in
  `challenges`: a random 128-bit token (22 base64url characters, like ADR-0043), the set, the
  unit, and the score, total and server time to beat copied from `set_results`.
- The questions are the set's own `practice_set_items` (versions, by position), so the friend
  gets exactly what I answered, in the same order, even if a question is edited later.
- `expires_at` = now + `challenge_expiry_days` (7, public config). Sending again returns the
  same link and expiry.
- The link is `brand_config.share_base_url` + `/c/<token>` (white-label). The page for it is
  GU-01; until that ships the link is made and stored but opens nothing.
- Challenges are open to the free plan too: they bring new students in.
- `challenges` is read-own for students, nothing for anon; GU stories will add anon access
  through functions that return only what a friend may see.

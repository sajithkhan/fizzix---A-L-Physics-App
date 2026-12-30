# ADR-0048: The challenge result in the browser (GU-03)

- Status: accepted
- Date: 2026-12-30
- Story: GU-03

## Context

After playing a challenge in the browser (ADR-0047), the friend should see both scores and who
won, find the answers and explanations locked behind the app, and be able to share on WhatsApp.

## Decision

- `finish_challenge_play` (via `private.play_result_json`) also returns the sender's first
  name, score and time, and `outcome` (`won`, `lost`, `draw`) from the friend's side. The
  server decides: the higher score wins; equal scores, the faster time wins; equal both is a
  draw. A reload of a finished play shows the same result.
- No answer or explanation is added to any browser response. The page shows a locked card
  with "Download the app to unlock" (the store link from `brand_config.download_url`).
- Sharing uses a plain `https://wa.me/?text=` link (no SDK): "Share my result" and
  "Challenge another friend". Both carry the same challenge link, so whoever opens it plays the
  same questions. A friend without an account cannot create a new challenge of their own; a
  true counter-challenge back to the sender needs an account (GU-04, ST-36 in the app).
- Share text names the app from `brand_config`, never the subject.

## Consequences

- The result is computed once more on every read; it is cheap (one row join).
- Showing which questions were right or wrong is left to the app, keeping the web page simple.

# ADR-0043: Shared model paper links

- Status: Accepted
- Date: 2026-12-28
- Story: ST-33

## Context

ST-33 lets a student send their model paper to friends on WhatsApp. The friend may not have
the app, so the link must open a web page with the questions only (no answers or
explanations), the app name and where to download it. The free plan's paper is view only:
no WhatsApp share (ST-43 free plan rules). Model papers are kept for 30 days.

## Decision

- `create_paper_share(set_id)` (authenticated, rate limited) makes one link per paper: a
  random 128-bit token (22 base64url characters) in `paper_shares`. Premium only; the free
  plan gets `premium_required`. Sharing again returns the same link. The link's address comes
  from `brand_config.share_base_url`, and the page's download link from
  `brand_config.download_url` (white-label).
- `get_shared_paper(token)` is callable by `anon`. It returns the app name, download link,
  medium, total, time, units and each question's stem, options and picture path. It never
  returns answers, explanations, item, set or user ids, or anything about the student. The
  shared contract (`SharedPaper`) is strict, so the page fails rather than shows a leak.
- A link stops working when its paper is older than `model_paper_keep_days` (30).
- The page is `apps/web` `/p/<token>`: server-rendered with the anon key only, not cached,
  `noindex`, English page text and content in the paper's medium, light and dark.
- Pictures: a storage policy lets anyone sign a link to a picture of a question that is on a
  live shared paper. The policy needs anon to use the `private` schema, so that change also
  takes the default PUBLIC execute away from the older private helpers; a pgTAP test checks
  that anon can run only `private.is_shared_question_image` there and read no private table.

## Consequences

- Anyone holding a link can read that paper's questions for 30 days. That is the point of
  sharing; the token cannot be guessed, and nothing personal is on the page.
- A question's pictures are reachable by path while it is on any live shared paper. Paths
  start with the question's random id, and the question text is already public on that page.
- Anonymous reads are not rate limited in the database (there is no user to count); the
  token space makes guessing useless, and the hosting platform limits request floods.
- The staging `share_base_url` is the admin panel's Vercel address. Production needs its own
  value in `brand_config` before launch.

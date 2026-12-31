# ADR-0055: Share my Fizzle result

- Status: accepted
- Date: 2026-12-31
- Story: ST-61 · Share my Fizzle result

## Context

After playing the Fizzle, a student shares a card (day number, ✅ or ❌, time, place) to
WhatsApp or Status. It must never show the question or the answer. Its link opens today's
Fizzle in the app, or a page on the web for friends without the app, as GU-01 does.

## Decision

- **A token per play.** `fizzle_plays.share_token` (22 random base64url characters, unique) is
  made the first time `share_fizzle` is called for a finished play, and the same link is
  returned after that. Nothing to share before the play is finished (`not_played`). The link is
  `brand_config.share_base_url` + `/f/<token>`.
- **What the link shows.** `get_fizzle_share` (anon) returns the sender's first name, the day
  number, the medium, right or wrong, timed out, whole seconds, the Top % (right answers only;
  the same rule as `get_fizzle`) and whether it is today's Fizzle. No ids, no question, no
  options, no pick, no answer. The web contract is strict, so extra fields fail the page.
- **The card is text, sent with the phone's own share sheet** (`Share.share` from React
  Native): WhatsApp, Status and other apps appear without a new dependency. The words come
  from `en.json`; `fizzleShareText` in `@fizzix/shared` puts them together.
- **Opening the link.** With the app installed, Android App Links (`/f/` added beside `/c/`)
  open the app, which goes straight to today's Fizzle so the friend plays it themselves. On
  the web, `/f/<token>` shows the result and "Play in the app" / "Get the app". Playing the
  Fizzle in the browser is not part of this story: it needs an account for the streak and the
  one-try rule.

## Consequences

- The same share token also works for an old play; the page then says that Fizzle is over.
- A share link names the student's first name only, like a challenge link.

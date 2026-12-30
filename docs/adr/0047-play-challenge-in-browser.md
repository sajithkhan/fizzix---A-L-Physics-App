# ADR-0047: Play a challenge in the browser (GU-02)

- Status: accepted
- Date: 2026-12-30
- Story: GU-02

## Context

A friend who gets a challenge link (GU-01) should be able to play the same questions straight
away in the browser, with only a nickname: no phone number, no sign-in. The timer and score
must come from the server, so the page cannot be used to cheat, and the questions' answers
must never reach the browser.

## Decision

- Three anon-callable RPCs: `start_challenge_play(token, nickname, play_token)`,
  `save_challenge_answer(play_token, position, selected)` and `finish_challenge_play(play_token)`.
  They are SECURITY DEFINER; the tables `challenge_plays` and `challenge_play_answers` have
  RLS on, no policies and no grants for `anon` / `authenticated`.
- A play is identified by a random 22-character play token that only the browser holds
  (localStorage, keyed by the challenge token). A reload resumes the same play and clock.
- The questions are the sender's practice set items, in the same order, served without
  answers or ids. The score is counted from `question_keys` only when the play finishes.
- Time limit: `challenge_seconds_per_question` (120 s, app_config) × number of questions,
  counted from the server's `started_at`. An answer after the limit is refused with `time_up`
  and the play is finished; the time recorded is never more than the limit.
- Abuse: instead of an IP rate limit (anon callers have no uid), each challenge accepts at
  most `challenge_max_plays` (200) plays. Nicknames are 1–20 characters, with no link or
  markup characters and no phone-number-like digit runs.
- Pictures: `private.is_shared_question_image` also allows pictures of questions in a live
  (unexpired) challenge, so the browser can sign them.
- The result page shows only the friend's own score and time. Who won and the locked
  answers are GU-03.

## Consequences

- Anyone with the link can play, up to the cap; the cap also bounds storage per challenge.
- Clearing browser storage starts a new play (a new nickname row); this is acceptable for a
  friendly challenge and counts against the cap.

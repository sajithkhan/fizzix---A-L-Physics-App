# ADR-0044: Set result, XP and levels

- Status: Accepted
- Date: 2026-12-30
- Story: ST-35

## Context

ST-35 turns the end of a practice set into a game score: score, time, 0 to 3 stars, XP
earned and level progress, with each wrong answer linking to its explanation. XP must not be
something a phone can fake, and later stories (ST-38 challenge results, ST-40 weekly league,
ST-41 badges) will build on the same XP. The stories give the XP rule (10 per right answer
plus a speed bonus of up to 20) and the stars, but not how the speed bonus is earned or how
levels work.

## Decision

- `finish_practice_set(set_id)` (authenticated, rate limited, own practice sets only) works
  out the result once every question is answered and stores it in `set_results` (read own,
  no client writes). Asking again returns the stored result and gives no more XP.
- Time is the server's: from the set being made to the last recorded answer. Each answer's
  time is the gap between two recorded answers (the first from the set being made), so a
  phone's clock changes nothing.
- XP: `xp_per_correct` (10) per right answer, plus `speed_bonus_per_answer` (2) for each right
  answer given within `speed_bonus_seconds` (60), at most `speed_bonus_max` (20) a set. The
  bonus is per answer, not per set, so many small sets (or similar questions) earn no more
  than one full set.
- Stars by share of right answers: 90 % or more 3, 70 % 2, 50 % 1 (for 10 questions: 9-10, 7-8,
  5-6, as in the story).
- Level: `1 + total XP / xp_per_level` (200). All numbers are in `app_config` (public), so
  they can change without an app release.
- Wrong answers come back with the option picked, the right option and the explanation. Their
  attempts are already recorded, so this keeps the rule that answers come only after an
  attempt.
- A single similar question (ST-20) keeps the short score card and does not call
  `finish_practice_set`.

## Consequences

- Total XP is the sum of `set_results`; ST-38/ST-42 can add their own XP rows later and the
  level helper (`private.level_of`) sums them in one place.
- Changing `xp_per_level` moves everyone's level at once (XP itself is kept).

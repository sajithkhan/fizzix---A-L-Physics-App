# ADR-0054: Fizzle, one daily question for everyone

- Status: accepted
- Date: 2026-12-31
- Story: ST-60 · Fizzle: one daily question for everyone

## Context

Every student in a medium should get the same question each day from 06:00 Asia/Colombo, with
one try on a 60-second clock run by the server, the result and explanation afterwards, no
effect on the free plan's monthly questions, and a streak on Home.

## Decision

- **Picking without a scheduler.** `fizzles` holds one row per medium and Fizzle day
  (unique). The first call of the day in a medium picks a random live question (live version,
  answer key, unit in the syllabus) that was not a Fizzle in the last 365 days, and every later
  call reads it. No cron job, nothing picked for a medium nobody opens. The Fizzle day is the
  Colombo date shifted by `fizzle_start_hour` (6), so before 06:00 it is still yesterday's.
- **The play is a one-question practice set of kind `fizzle`.** The answer is a normal
  `attempts` row at the version shown, so explanation audio, offline audio and error reports
  work unchanged. `fizzle_plays` (unique per student and day) keeps the clock and the result.
- **The clock is the server's.** `start_fizzle` starts it once (a second call resumes it);
  `answer_fizzle` records the answer; anything later than `fizzle_seconds` + a 5-second grace
  is a timeout (wrong, no attempt). The app's own countdown only asks the server; a timeout
  sent early is refused. The question is sent only after the start, the answer and
  explanation only after the try is recorded.
- **Free plan.** `submit_answer` refuses `fizzle` items and `answered_this_month` leaves them
  out, so the Fizzle never uses or is blocked by the monthly free questions.
- **Streak and week.** Days in a row with a play, up to today (or yesterday while today is
  open); the last 7 days as right, wrong or not played. "Top N %" ranks today's players in the
  medium: right answers first, then faster.
- Both tables have RLS on and no grants: everything goes through the three functions.

## Consequences

- Changing a medium after playing shows the day's play (one try per day, not per medium).
- Sharing the result (ST-61) and points for ranks build on `fizzle_plays`.

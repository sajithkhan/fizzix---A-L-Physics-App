# ADR-0062: Review my mistakes (spaced repetition)

- Status: accepted
- Date: 2027-01-01
- Story: ST-68 · Review my mistakes (spaced repetition)

## Context

Students forget what they got wrong. The story asks for every wrong question to come back after
1 day, then 3, 7 and 14 days while it keeps being answered right, to restart from 1 day on a
wrong review, and to count as learned after 3 right reviews in a row. Due dates must come from
the server, and review answers must follow the same rules as practice (daily total, streak,
free limit, answers only after an attempt).

## Decision

- **One row per student and question** in `public.mistakes` (RLS on, no table grants: students
  read it only through `get_my_mistakes`). It holds the right streak, the due day (a Sri Lanka
  date), the wrong count and when it was learned.
- **A trigger on `attempts` keeps it.** A wrong answer anywhere (practice, model papers, battles,
  review) adds or resets the question: streak 0, due tomorrow. A right answer moves it on only
  in a review set (`practice_sets.kind = 'review'`, a new enum value in its own migration):
  streak + 1, then learned at `review_learned_after` (3), else due after the step's gap. A right
  answer to the same question in ordinary practice does not skip a review. Existing attempts are
  backfilled: a question whose last attempt was wrong is due today.
- **Review sets are practice sets.** `start_review_set` picks up to `review_set_size` (10) due
  questions, oldest first, serves their live versions without answers and records a practice
  set of kind `review`. Answers go through the unchanged `submit_answer`, so the daily total,
  the streak, the answer rules and `free_limit_reached` all apply as they do in practice. The
  start also leaves out units whose free questions this month are used up, and refuses with
  `free_limit_reached` when none are left.
- **Only live questions in my medium.** `private.open_mistakes` keeps questions that are still
  live, in a unit of the syllabus and in the student's exam medium; an edited question is
  served in its newest live version, a retired one drops out of the list.
- **No game result.** A review set has no XP or stars (`finish_practice_set` and challenges stay
  practice-only); the app shows the short score card and goes back to My mistakes.
- **Every number is in `app_config`:** the first gap (`review_after_wrong_days`, 1), the gaps
  after each right review (`review_step_1_days` 3, `review_step_2_days` 7, `review_step_3_days`
  14), `review_learned_after` (3), `review_set_size` (10), `review_sets_per_hour` (30) and
  `review_reads_per_hour` (240).

## Consequences

- With the story's numbers the 14-day gap is never reached: wrong → 1 day, right → 3 days,
  right → 7 days, the third right review makes it learned. Raising `review_learned_after` to 4
  uses it; no code change is needed.
- Home reads `get_my_mistakes` on every visit to show the due count; it is one small query
  with its own rate limit (240 an hour, enough for Home and the screen on every visit).
- The Maestro flows do not cover review yet: it needs a wrong answer a day earlier on the
  server. The server schedule is covered by pgTAP (145) and the screens by component tests.

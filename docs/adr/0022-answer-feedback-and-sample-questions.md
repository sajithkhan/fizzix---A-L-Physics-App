# ADR-0022: Answer feedback and staging sample questions

- Status: Accepted
- Date: 2026-12-05
- Story: ST-15

## Context

ST-15 shows right or wrong straight after a tap, locks the question, and tags it with unit,
difficulty and source. The answer must never reach the phone before the attempt is recorded.
Staging had no questions, so nothing could be tried on a phone before the content work
(AD-01/03) is done.

## Decision

- **Feedback comes from `submit_answer` only.** It records the attempt, then returns
  `is_correct`, `correct_option` and the explanation. A question can be answered once
  (`already_answered`); the phone also ignores taps while an answer is on its way.
- **If the answer doesn't arrive** (offline, server error), nothing is marked and the options
  stay open, so the student taps again. If the server already has an answer (a reply was
  lost), the question locks with a plain message and reveals nothing.
- **Never colour alone:** the right option shows "✓ Correct", a wrong pick "✗ Your answer",
  each read out by screen readers, plus a sentence with the right answer.
- **Options are numbered (1)–(5)**, as on the A/L paper.
- **Served questions carry `source`** (past paper based / AI variant / Photo AI) for the tags.
- **Sample questions** live in `supabase/seeds/sample_questions.sql`: 55 short questions,
  5 per unit (three at level 1, two at level 2), each in Tamil and Sinhala, marked
  `[மாதிரி]` / `[නියැදි]`. They load locally, in CI and on staging
  (`db push --include-seed`), and **never in production**: a production release must not pass
  `--include-seed`. Fixed ids and `on conflict do nothing` make re-running safe. A pgTAP test
  checks they are well formed.

## Consequences

- Practice can be tried end to end on staging and in Maestro.
- Before production, real content replaces the samples; the production release must leave
  seeds out (pre-production checklist).

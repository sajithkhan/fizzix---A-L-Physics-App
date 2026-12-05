# ADR-0024: Step-by-step explanations

- Status: Accepted
- Date: 2026-12-05
- Story: ST-17

## Context

ST-17 opens an explanation after answering: the correct answer, the theory with its key
formula, and numbered steps, from stored and checked content with no live AI call. Answers
and explanations must never reach the phone before the attempt is recorded.

## Decision

- The explanation comes in `submit_answer`'s reply, after the attempt is saved. Opening it
  makes **no further call**, so it opens instantly and works offline.
- The stored shape gains an optional **`formula`** beside `theory` (words) and `steps`
  (the working, in order). All are optional. With none stored, the screen still gives the
  correct answer and says a full explanation is coming.
- It opens as a full-screen sheet over the question (Android Back closes it), so the
  question, its result and "Next question" are exactly as they were.
- Explanation text is learning content in the student's medium. Labels are English
  (ADR-0018).
- Sample questions carry a key formula and at least one step; their seed refreshes
  explanations on re-run.

## Consequences

- ST-18 (why each wrong option is wrong), ST-19 (what if) and the voice stories (ST-22–24)
  add sections to the same sheet.

# ADR-0023: Moving through a practice set

- Status: Accepted
- Date: 2026-12-05
- Story: ST-16

## Context

ST-16 shows "7 / 10" with a progress bar and a "Next question" button. After the last
question, the result screen should open, but the game-style result screen is ST-35, a later
story.

## Decision

- The bar shows the question I'm on (position / total), not how many are right, so it never
  gives away answers early.
- **"Next question" appears only after the question is answered.** No skipping: every served
  question in a set gets an attempt, which keeps scores and daily counts honest. A question
  the server already had an answer for (a lost reply) can be moved past.
- On the last question the button says **Finish** and opens a short **"Set finished"** card:
  "You got X of N right", "Practise again" (a new set from the same unit and level) and
  "Back to units". The score adds up the server's own right/wrong replies. ST-35 replaces
  this card with the game-style result.
- The screen scrolls back to the top on each new question.

## Consequences

- Sets can be practised end to end now. ST-35 only has to swap the finish card.

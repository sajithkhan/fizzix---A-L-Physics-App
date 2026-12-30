# ADR-0050: Rematch or reply (ST-39)

- Status: accepted
- Date: 2026-12-30
- Story: ST-39

## Context

On the challenge results (ST-38) a student wants a rematch with new questions, or to tell the
friend the result.

## Decision

- "Rematch" opens a new practice set in the challenge's unit. `get_practice_set` already serves
  questions the student has not seen first, so the set has new questions; its result offers the
  WhatsApp challenge (ST-36), which makes the new challenge. No new server function: a
  challenge is only made from a finished set, so its score and time are real.
  `get_my_challenges` now also returns `unit_id` and `unit_position`; when the unit is gone,
  there is no Rematch button.
- "Tell <friend>" opens `wa.me` with the result (both scores and times, who won, "Rematch?").
  Friends play by nickname without an account, so the student picks the chat in WhatsApp.

## Consequences

- A rematch costs the student's practice allowance like any set (free plan limits apply on
  the server).

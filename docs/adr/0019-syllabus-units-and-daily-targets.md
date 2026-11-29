# ADR-0019 · Syllabus units and daily targets

Status: accepted · 2026-11-29

## Context

ST-08 lets a student add a unit with a daily MCQ target. No units existed in the database
yet, and the home screen needs each unit's target and today's count.

## Decision

- **Units are seeded by migration** (`20261129000001_daily_targets.sql`): the 11 units of
  the NIE A/L Physics syllabus, in syllabus order, each named in Tamil, Sinhala and English.
  Unit names are learning content, so the app shows them in the student's exam medium
  (English only as a fallback). The seed adds only what is missing, so admin edits (AD
  stories) are never overwritten. **The Tamil and Sinhala names need a teacher's check
  before launch.**
- **`add_daily_target(unit, target)`** validates 5–200 in steps of 5 and the unit, and
  answers with codes (`invalid_target`, `unknown_unit`, `target_exists`). It runs as the
  student, so RLS and the existing grants still apply.
- **`my_targets()`** returns the student's units in the order added, with today's answered
  count since midnight Asia/Colombo. It is security definer only to use the private
  day-start helper; every row is filtered to `auth.uid()`. Students get no access to the
  `private` schema.
- The same rules live in `@fizzix/shared` (`TARGET_MIN/MAX/STEP/DEFAULT`, `stepTarget`) so
  the app's − / + can never offer a value the server refuses.

## Consequences

ST-09–ST-13 build on `my_targets()` (dashboard totals, per-unit view, edit/remove, streak,
daily reset). Test fixtures that create their own units use positions above 11.

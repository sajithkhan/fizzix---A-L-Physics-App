# ADR-0021: Browse units, completion %, difficulty filter and the tab bar

- Status: Accepted
- Date: 2026-12-01
- Story: ST-14 (and a streak explanation on Home)

## Context

ST-14 asks for every syllabus unit with the student's completion %, search by unit or topic
name, a difficulty filter (All, 1, 2, 3), and tapping a unit to start a practice set. Students
must never read questions directly (content protection), and the design puts Units in a tab
bar that no earlier story built.

## Decision

- **`public.my_units(difficulty)`** (security definer, `search_path=''`) returns, per syllabus
  unit: names, topic names, the number of live questions in the student's exam medium, and how
  many of those the student has answered at least once. Counts only, never question text. A
  difficulty narrows both numbers to that level.
- **Completion %** = different questions answered at least once ÷ live questions, rounded
  down. Answering a question again does not raise it. "Answered" (not "answered correctly")
  so the number means coverage; accuracy belongs to reports.
- **Search** runs on the phone over the unit and topic names in the student's medium and in
  English (students often type English terms). Topic names come with `my_units`; topics are
  added with the content work, so today search finds units by name.
- **Difficulty** filters the list's counts and is passed to `get_practice_set`, which gains
  an optional `p_difficulty` and now refuses with `no_questions` (P0002) instead of saving an
  empty set. A unit with no questions says so on the list and does not call the server.
- **Tab bar** (Home, Units) is a small component, not a navigation library (no new
  dependency). Tabs replace the screen in place; Android Back on Units goes to Home. Photo AI
  and Account join it with their stories.
- **Daily limit** shows when the free questions come back. The Premium button appears with
  the paywall story, so it is hidden until then.
- **Streak chip** opens a short explanation (5 MCQs a day; missing a day starts again).

## Consequences

- One round trip lists every unit with progress; changing the level is one more.
- The practice screen shows the first served question; answering is ST-15.

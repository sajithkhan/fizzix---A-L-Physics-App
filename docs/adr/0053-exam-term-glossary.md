# ADR-0053: Exam-term glossary for generation prompts

- Status: accepted
- Date: 2026-12-31
- Story: AD-10 · Manage languages and glossary

## Context

AI-written questions and explanations must use the words of the real Sri Lankan A/L paper in
each medium (for example மின்னியக்க விசை / විද්‍යුත් ගාමක බලය for electromotive force), not a
model's own translation. Languages already live in `locales` (white-label), and each question
version has one `locale_code`; students are served only their profile's medium.

## Decision

- `public.glossary_terms`: one row per concept (English key, `citext`, unique per subject) with
  `terms` = medium code → exam term, and an optional note. RLS: staff read; no one writes the
  table directly.
- `admin_save_glossary_term` / `admin_remove_glossary_term`: admins with two-step sign-in only,
  rate limited, every field checked again, a term required for every medium students can pick
  (`locales.is_active and is_enabled`, so a new medium needs its terms), audited
  (`glossary.added`, `glossary.changed`, `glossary.removed`, with the old terms).
- `pipeline_glossary(subject, medium)`: service role only; the concept → term list for one
  medium.
- `pipeline/glossary`: `generationPrompt(task, glossary, mediumName)` takes the glossary as a
  required argument and puts it in front of the task; terms are cleaned so they cannot rewrite
  the prompt; `loadGlossary` stops the job if the glossary cannot be read. Every generation job
  (AD-04, AD-06, AD-07 and later) must build its prompt with it. Reading past papers (digitise)
  copies the printed words and does not use it.
- AC2 (a question in one or both mediums, students see only their own) already holds: a
  question exists per medium (`questions.locale_code`), and every student read filters by the
  profile's medium (tests 96, 102 and the app's medium tests). No change.

## Consequences

- Admins keep the glossary in the panel (`/admin/glossary`); reviewers can read it.
- Generation jobs cannot run without reading it; an empty glossary leaves prompts unchanged.
- Prompts carry at most 400 terms; a longer glossary would need per-topic selection.

# ADR-0018 · English app text, learning content in the exam medium

Status: accepted · 2026-11-29

## Context

The first real student who tried the staging build asked why the whole app was in Tamil.
Students today read short English UI faster than full Tamil or Sinhala sentences, and find
the translated UI slow and dull. What must stay in their language is the physics: they sit
the A/L exam in Tamil or Sinhala medium, so questions, answers, explanations and audio have
to match the exam. The owner decided: English UI only for now, the privacy notice included.

## Decision

- **App text is English** for everyone: buttons, instructions, errors, settings,
  notifications, the privacy summary and consent. One file, `src/i18n/en.json`; i18n stays
  in place so another UI language can be added later without code changes.
- **The first screen picks the exam medium**, not the app language ("Choose your exam
  medium": Tamil / Sinhala, English medium coming soon). A sample question in the picked
  medium shows straight away. The choice is stored as before (`profiles.locale_code`) and
  the server already filters content by it (`50_locales` tests).
- **Learning content stays per medium**: questions, answers, explanations, past papers,
  AI-generated MCQs from photos, voice. Medium names keep their own script (தமிழ், සිංහල).
- The Tamil and Sinhala UI files are removed (they remain in git history). Tests check the
  UI text is English, short (≤160 characters) and free of codes and jargon.

## Consequences

- Each story writes English UI text only: less work per story than two translations.
- Content work (pipeline, prompts, reviews) still covers both mediums.
- The user stories, design and tech stack docs still describe Tamil/Sinhala UI in places;
  where they differ, this ADR wins until they are updated.
- If rural students or parents need a Tamil or Sinhala UI later, add `ta.json` / `si.json`
  and a Settings option; nothing else changes.

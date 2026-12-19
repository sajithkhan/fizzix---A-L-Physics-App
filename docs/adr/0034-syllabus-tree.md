# ADR-0034: Syllabus tree

- Status: Accepted
- Date: 2026-12-20
- Story: AD-01

## Context

Every question must be tagged the same way so that browsing, search, similar questions and
the content pipeline (AD-03/04) agree on what a question is about. The `units` and `topics`
tables have existed since the foundation migration, and ST-08 seeded the 11 units, but no
topics were filled in yet.

## Decision

- **Source: the NIE A/L Physics syllabus (2017), which is still used for the 2026 exam.** It
  has 11 competencies (our units) and 62 competency levels (our topics). The Tamil and Sinhala
  books use legacy fonts (Bamini, FM Abhaya). Their text was converted to Unicode, and the
  names were checked by the product owner in a review sheet before this migration.
- **A topic's code is `unit.position`.`topic.position`** (for example "2.3"), the same number
  printed in the syllabus books. It comes from the positions, so we don't store a separate
  code column. Where the Sinhala book misprints a number (8.6 printed as "8.8", 11.7 as a
  second "11.6"), we follow the Tamil book and the order of the levels.
- **Names are `{"en", "ta", "si"}`.** Tamil and Sinhala are learning content (ADR-0018).
  English is for admins and the pipeline.
- **Never delete, mark out of syllabus.** Questions and attempts reference topics, and old
  questions should keep their tag. A `before delete` trigger on `units` and `topics` raises
  `mark_out_of_syllabus` for everyone, including the service role. To retire a topic, set
  `in_syllabus = false`. `my_units()` (ST-14) already leaves such topics out.
- **The seed only inserts what is missing** (`on conflict do nothing`), so it never overwrites
  corrections an admin has made.
- **Students and visitors can only read** the tree (RLS select policy and grants from the
  foundation migration, checked in `05_api_grants`).

## Consequences

- AD-03 tags each past-paper MCQ with a topic id; the pipeline can use the code ("2.3") to
  look it up.
- A syllabus revision means new topics plus `in_syllabus = false` on retired ones. It never
  means renumbering existing topics.
- The local pgTAP cluster now uses UTF-8, like Supabase and CI. Before this change, a test
  could pass or fail differently on non-ASCII text.

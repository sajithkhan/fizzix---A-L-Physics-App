# ADR-0039: Past papers read by hand

- Status: Accepted
- Date: 2026-12-24
- Story: AD-03 follow-up (digitise past papers without API credits)

## Context

AD-03 (ADR-0036) reads each past paper with the Claude API. It ran for 2022 to 2026, then
the API credits ran out, leaving 2021 and earlier. The diagrams were already redrawn by hand
in chat for 2022 to 2026 (ADR-0038) at no API cost. The remaining papers can be read the same
way: Claude reads each page in chat, writes the questions down, and redraws their pictures.

## Decision

- **Source**: `content/papers/<year>.json` holds every Paper I question of that year: the
  stem and five options in Tamil and Sinhala, the answer from the official marking scheme,
  the syllabus topic and a difficulty of 1 to 3. `read_by` names who read it. Pictures are
  SVG in `content/diagrams/<year>/` as in ADR-0038; an option written as `null` is a picture
  option and must have its drawing. The file format is in `content/papers/README.md`.
- **Checks in the pull request**: the tests read every year file and refuse a wrong one
  (number, answer, topic code, difficulty, five options, the stem in the medium's script, a
  picture option without a drawing, words and a drawing for one option).
- **Import**: the staging release runs `pnpm --filter @fizzix/diagrams import-papers` before
  the redraw step. For each question whose paper is registered (AD-02) and that is not
  imported yet, it renders and uploads its pictures and calls
  `pipeline_import_past_question`, the same function digitise uses. The question is a
  **draft** and waits in the review queue; nothing reaches students before review.
  `prompt_version` is `hand.v1`.
- **Picture names**: the import stores pictures under the hashed names of ADR-0038, which
  `pipeline_import_past_question` now accepts as well as the scan crops' names. The redraw
  step then finds the same pictures and makes no second version.
- Re-running is safe: questions already imported, by hand or by digitise, are skipped
  before anything is uploaded.

## Consequences

- Digitising a year costs no API credit: it is a pull request of a JSON file and SVGs,
  reviewed like any other content, and every question still passes a reviewer.
- Reading by hand is slower than the pipeline (about 100 questions a year in two mediums)
  and can have typing mistakes; the review queue is where they are caught, side by side
  with the scan.
- Topic codes are checked against the syllabus only at import: a wrong one is reported in
  the release summary as `invalid_topic` and that question is left out until fixed.

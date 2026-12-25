# ADR-0042: Hand-written explanations

- Status: Proposed (pilot: 2021 Q1–10)
- Date: 2026-12-25
- Story: AD-05

## Context

AD-05 asks for every question to have an explanation: the theory and key formula, numbered
steps, one reason per wrong option and a "what if" for each wrong option, in the question's
medium. The plan was to generate them with the Claude API, but the API credits ran out, and
the product owner asked on 2026-12-25 for the explanations to be written by hand in chat
instead, as the past papers were (ADR-0039).

## Decision

- Explanations live in `content/explanations/<year>.json`, one entry per question with a
  `ta` and a `si` part. `written_by` records who wrote them.
- The tests check every file: each part is present, every wrong option has a reason and a
  "what if", the right answer has neither, each medium is in its own script, and the answer
  is the marking scheme's answer in `content/papers/<year>.json`.
- The staging release step "Store hand-written explanations" calls
  `pipeline_set_explanation` (service role only). It finds the past-paper question by year,
  medium and number and writes the explanation to every version that has the answer it was
  written for. If a reviewer has changed the answer, nothing is written and the step lists
  the question. The same text again changes nothing; each write is audited.
- Explanations still reach students only from `submit_answer`, after the attempt is saved.

## Consequences

- No API cost. Writing takes time in chat, so the pilot is 10 questions for the product owner
  to check before the rest of 2021 and other years.
- Filling in an empty explanation does not create a new question version: the question text,
  options and answer are unchanged. A changed explanation is in the repository history and in
  `audit_log`.
- Years 2022–2026 were read by the Claude API and their text is only in the database, so their
  explanations will need that text exported first.

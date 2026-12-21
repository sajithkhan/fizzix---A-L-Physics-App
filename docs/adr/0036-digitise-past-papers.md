# ADR-0036: Digitising past papers

- Status: Accepted
- Date: 2026-12-21
- Story: AD-03

## Context

AD-02 stores the Paper I PDFs (Tamil, Sinhala) and marking schemes for 2016–2026: about
550 MCQs a medium. They are scans, often with Paper II and the structured-question schemes in
the same file. Many questions have a diagram, and some options are drawings (graphs,
circuits). The app did not show pictures yet. The admin web panel, where a reviewer corrects
a question beside its scan, comes with AD-08.

A trial on the 2026 paper (Claude reading the scans, compared with the official scheme)
answered 50 of 50 correctly and also spotted the two questions the scheme marks as flawed.

## Decision

- **Reading.** A GitHub Actions workflow, **Digitise past papers**, reads each year with
  the Claude API (`pipeline/digitise`, Deno). The API key is the `ANTHROPIC_API_KEY`
  repository secret. The model is an input, with `claude-opus-5-5` as the default.
  - The marking scheme is read page by page until the 50 Paper I answers are found.
  - Each medium's paper is read page by page (150 dpi images) until Paper II starts. The
    model returns each question's text, five options, and the boxes of its diagram and of
    any drawn options.
  - One call tags every number with a syllabus topic (AD-01) and difficulty 1–3. The same
    tag is used for both mediums.
  - Prompts are versioned in `prompts.ts`. The prompt version and model are stored on each
    question version.
- **Nothing is guessed.** A question is left out and listed in the job summary when:
  - the scheme accepts several answers (for example "ALL", or "1, 5"),
  - fewer than five options were read,
  - the text is not in the paper's script (legacy font codes),
  - no topic was chosen,
  - or the page could not be read.

  An API failure after retries stops the run.

- **Pictures.** Each box is cut from the PDF at 200 dpi with a small margin (poppler) and
  stored in the private `question-images` bucket as `<question id>/diagram.png` or
  `<question id>/option-<n>.png`. An option is text, or `{"image": "<path>"}`. Staff open
  every picture. A student's link is signed only for a question that was served to them.
  The app asks for short-lived links (one request per question), shows the diagram under
  the question and pictures inside options, and offers "Try again" if they fail to load.
- **Drafts only.** `pipeline_import_past_question` (service role only) writes the question,
  version 1 and answer key with `status = 'draft'`, `source = 'past_paper'`, the year, and
  a link to the paper and number. It checks every field and every picture path, and logs to
  `audit_log`. Explanations stay empty until AD-05. Students see nothing until AD-07 checks
  and AD-08 review.
- **Safe to re-run.** One question per paper and number. Questions already imported are
  skipped before any picture is cut. A failed import removes the pictures it uploaded.
- **Sample pictures.** Two sample questions with pictures (unit 3, level 3, both mediums)
  let the feature be tried in CI and staging (`seeds/sample_questions_pictures.sql`).

## Consequences

- The boxes are the model's estimate. A crop may be a little loose or tight, so reviewers
  check pictures in AD-08 like any other text.
- Cost is reported as model tokens in the job summary, so the cost per question can be
  worked out after the first years.
- Production needs its own target before launch, like the other pipeline workflows.

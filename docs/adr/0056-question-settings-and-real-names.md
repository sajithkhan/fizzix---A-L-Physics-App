# ADR-0056: Questions set in Sri Lankan life (settings and real names)

- Status: accepted
- Date: 2027-01-01
- Story: ST-62 · Questions set in Sri Lankan life

## Context

Generated variants (AD-04) may retell a past-paper question in a Sri Lankan setting (a
tuk-tuk braking, the Ella train in a tunnel, a kite at Galle Face) while testing the same
concept. Each question needs a context tag that reviewers check, and no question may name a
real person, brand or school. Generation needs the Claude API and is not built yet, so this
change lays the ground that generation must use.

## Decision

- **Settings are data.** `question_contexts` (slug, name, prompt guidance, order) holds the
  settings, seeded with textbook (no setting), transport, sport, nature, home, work and
  festival. Another subject or country brings its own rows (white-label). Staff read it.
- **The tag is on the version.** `question_versions.context_tag` (not null, references a
  setting). Past-paper versions are `textbook`. A new version without a tag keeps the tag of
  the version before it (trigger), so a reviewer's correction keeps the setting. Reviewers do
  not change the tag: a setting that bends the physics is corrected or rejected.
- **Reviewers see the setting.** `review_detail` returns the setting and the review page asks
  the reviewer to check that it does not change the physics or make the question harder to
  read.
- **Blocked real names.** `blocked_names` (person, brand or school) is kept by admins in the
  panel (audited). A trigger on `questions` refuses to make a version live that uses one
  (`names_blocked`), whatever the path (approve, save and approve, roll back). Approve all
  skips such questions and the review page shows the names it found. English names match as
  whole words in any case; Tamil and Sinhala names match anywhere. The same rule is in
  `findBlockedNames` (`@fizzix/shared`) for the pipeline.
- **Generation must use it.** `pipeline/settings`: `loadQuestionSettings` (service role only),
  `settingBlock` (same concept and outcome, the setting must not change the physics, never a
  real name) and `checkGenerated`. AD-04 jobs store the setting's slug as `context_tag`.

## Consequences

- A name added later does not take live questions off; it stops them going live again.
- Names are plain text (no regex characters), 3 to 80 characters.

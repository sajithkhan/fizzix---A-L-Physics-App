# ADR-0041: Student error reports in the review queue

- Status: Accepted
- Date: 2026-12-25
- Story: AD-09

## Context

Students report a wrong answer, an unclear explanation or another problem from the question
screen (ST-21, `report_error`). The reports were saved in `error_reports` but nothing showed
them to a reviewer. AD-09 asks for them grouped by question with the most reported first, for
a question with 3 or more open reports to leave new sets until reviewed, and for fixing a
question to close all its reports. About 1,000 past-paper questions were approved in bulk
(ADR-0040), so student reports are the main way a reading mistake will be found.

## Decision

- Reports use the existing review queue (ADR-0037) instead of a second screen. Each report
  opens the question's `student_reports` review item (one open item per question). The queue
  returns each question's open report count and, filtered to student reports, sorts by it.
- Hiding uses the question status that already exists for this: a live question with
  `app_config.reports_hide_at` (default 3) open reports becomes `in_review`. Every set picker
  already takes only `live` questions, so no picker changed. Students who already have the
  question in a set can still answer it. The question row is locked while counting, so two
  reports at the same moment cannot both miss the threshold.
- Every review decision closes the question's open reports, in `close_review_items`, so
  approve, save and approve, reject, approve all and the redrawn-diagram approval all behave
  the same. A report is `fixed` when the question was rejected or its live version is no
  longer the one reported, and `dismissed` when it was approved unchanged. `closed_at` and
  `closed_by` are recorded and the closing writes `reports.closed` to `audit_log`.
- Approve all skips questions with open student reports: a person must read them.
- The panel sees each report's reason, note, date and question version, never the student.

## Consequences

- A question taken out of sets by reports is back in sets as soon as a reviewer acts on it.
- The threshold can be changed in `app_config` without a release.
- Telling the student their report was handled is not part of this story.

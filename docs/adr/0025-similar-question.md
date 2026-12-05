# ADR-0025: Similar questions

- Status: Accepted
- Date: 2026-12-05
- Story: ST-20

## Context

After the explanation, a student can ask for "another question like this one": same unit
and topic, same or next difficulty, not seen before.

## Decision

- **`get_similar_question(item)`** (security definer) picks it on the server. It works
  only from the student's own, already answered item. It uses the same unit; the same topic
  when the question has one (otherwise any in the unit); the same level first, then one level
  up (never two); the student's medium; and only questions they have not answered and that are not later
  in the same set (was "never served" until 2026-12-06, see ADR-0026).
  Otherwise it raises `no_similar`.
- It follows every set rule: rate limit, the free daily limit decided on the server, the
  question served without its answer, and recorded as a one-question set, so it is answered
  through `submit_answer` like any other.
- The app opens it on the practice screen (`/practice?similar=<item>`) as a one-question set.
  After Finish or "no similar question left", "Back to my set" returns to the set, which is
  exactly as it was.

## Consequences

- Sample questions have no topics, so on staging "similar" means the same unit. Real content
  (AD-03) adds topics.

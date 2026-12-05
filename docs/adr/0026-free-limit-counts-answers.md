# ADR-0026: The free daily limit counts answers

- Status: Accepted (supersedes the "served" count in the practice migration)
- Date: 2026-12-06
- Found: staging test on a phone

## Context

"Free plan: 10 MCQs a day" was enforced by counting questions **served** today. A set
serves up to 10 questions at once, so opening a set or two used up the day even when only
one question was answered. On staging, one answer led to "You've used today's free
questions" in every unit.

## Decision

- The limit counts questions **answered** today (Sri Lanka day):
  `private.answered_today(user)`, internal only.
- `get_practice_set` and `get_similar_question` let a free student start while answers
  remain, and a set holds at most what remains. Opening or leaving a set costs nothing.
- `submit_answer` also refuses an answer past the limit (`daily_limit_reached`, P0402)
  without recording it or revealing the answer, so questions served earlier cannot be
  answered beyond the limit.
- Same root cause in `get_similar_question`: "not seen" counted served questions, so leaving
  a set used up every similar question. "Not seen" now means not answered and not later in
  the same set.
- Answers and explanations stay behind the limit. Question text alone was never secret, and
  the hourly rate limit on sets still applies. Premium has no limit.

## Consequences

- A free student can look at more questions than they answer in a day, but cannot get more
  than the limit's worth of answers or explanations.
- If an answer is refused mid-set, the phone says so and shows nothing about the answer.

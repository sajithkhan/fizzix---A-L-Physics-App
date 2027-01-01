# ADR-0057: Ranks and monthly seasons

- Status: accepted
- Date: 2027-01-01
- Story: ST-63 · Ranks and monthly seasons (Screen 16)

## Context

Students get a rank (Bronze, Silver, Gold, Diamond, Newton) from points for right answers,
harder questions, the Fizzle and challenge wins, counted on the server. A season is a calendar
month; at a new season everyone drops one rank. The rank shows on the profile and on challenge
and share cards.

## Decision

- **Tiers are data.** `rank_tiers` (name, starting points, colour) follows the design: 0, 300,
  800, 1,500, 2,500. Points per event are in `app_config` (10, +5 for level 3, 20, 30).
- **Points come from what the server already records**, by triggers:
  a right `attempts` row (practice, papers, Fizzle), a right finished `fizzle_plays` row, and a
  friend's finished `challenge_plays` row that is behind the sender (lower score, or the same
  score slower). Each award is one `rank_points` row, unique per source, so nothing counts
  twice. Challenge wins count once per challenge and at most 3 a day, so one challenge shared
  widely cannot be farmed. Squad battle wins come with the squad stories.
- **Seasons without a scheduler.** The season is the Colombo month. A student's
  `rank_seasons` row is made at their first point or first look at their rank. It starts at the
  lowest points of the rank one below where their last season ended, one more rank lower for
  each month they missed (never below Bronze).
- **Reading.** `get_my_rank` (signed in) for the rank screen; `rank_badge` (name and colour)
  in `get_challenge` and `get_fizzle_share` for the web cards. The tables have no grants.
- Points before this change are not counted backwards: everyone starts this season at Bronze.

## Consequences

- The app shows a rank tile on Home, a badge on the Settings profile and Screen 16.
- Changing a threshold or a point value is a data change, not a release.

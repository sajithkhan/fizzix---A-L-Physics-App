# ADR-0061: Weekly squad league

- Status: accepted
- Date: 2027-01-01
- Story: ST-67 · Weekly squad league

## Context

Squads (ST-64 to ST-66) need a reason to keep playing together between battles. The story asks
for a weekly table of squads by their best-10 average across practice, Fizzle and battles, per
medium; a badge for the top 3 each week; and no chat, only emoji reactions, to keep younger
students safe.

## Decision

- **Points come from ranks.** A member's weekly score is the rank points (ST-63, ADR-0057)
  they earned that week from answers (practice, model papers, squad battle plays) and the
  Fizzle. Challenge wins are left out: the story names practice, Fizzle and battles. Reusing
  rank points keeps one scoring rule and its server-side guards.
- **Only points earned as a member count.** Points count from `greatest(week start,
joined_at)`, so a student cannot carry a week's points from one squad to another.
- **Best-10 average, empty places as 0.** A squad's score is the sum of its best 10 member
  scores divided by 10 (`squad_league_best_of`). A squad of 40 does not win by size, and a
  squad of two strong players does not beat ten active ones. Squads with no points that week
  are not listed.
- **The week** runs Monday 00:00 to Monday 00:00, Asia/Colombo. The table is per medium
  (`squads.locale_code`, ADR-0060); the app opens on the squad's medium and can switch.
- **Badges are settled lazily.** The first `get_squad_league` call after a week ends stores
  that week's top 3 per medium in `squad_league_badges` (a `squad_league_weeks` row makes it
  happen once). Ties go to the earlier-created squad, so places are unique. The app shows last
  week's top 3 and my squad's last 12 badges.
- **Cheers, no chat.** `cheer_squad(kind)` toggles one of three fixed cheers (fire, clap,
  trophy) for my own squad this week. No free text exists anywhere in squads.
- All three tables have RLS on and no grants; everything goes through the two functions.
  Reads and cheers are rate limited.

## Consequences

- The table is computed on each call. That is fine at launch scale; if squads grow large, a
  weekly materialised score per squad can replace it without changing the contract.
- Badges are settled from the members at settle time; a member who left before the first call
  of the new week no longer counts for last week's badge.
- A week nobody opens the league for (in a medium) is never settled and gets no badges.

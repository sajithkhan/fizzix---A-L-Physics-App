# ADR-0060: Squad vs squad battles

- Status: accepted
- Date: 2027-01-01
- Story: ST-66 · Squad battle

## Context

A captain challenges another squad. Both squads answer the same questions within 24 hours, and
the squad with the better score wins. Each member plays once. Timers and scores must be decided
on the server, a big squad must not win just by size, and no answer may reach a client before
the play is recorded.

## Decision

- **A battle is a fixed set of questions.** `create_squad_battle(code, unit)` (captain, Premium,
  3 a day per squad, one open battle per pair of squads) picks `squad_battle_questions` (10)
  live questions of the unit in the squads' medium and stores them in `squad_battle_items`
  (question and version). Both squads see the same versions.
- **Squads have a medium.** A squad takes its creator's exam medium (`squads.locale_code`).
  Both squads of a battle must share it (`other_medium`), because the questions are learning
  content in that medium.
- **A play is sat like a model paper.** `play_squad_battle(battle)` makes a `practice_sets` row
  of kind `squad_battle` with the battle's items, or returns the member's existing one (one
  play per member, `already_played` once finished). The app sits it with the model paper
  screen: the server starts the clock, saves answers without feedback and records attempts,
  with answers and explanations, only at the end. `submit_answer` refuses these sets. A play
  cannot start after the battle closes (trigger on `started_at`).
- **Score = average of the best 10.** A member's score counts right answers saved before the
  deadline, and only once the play is over (finished, or past time plus grace). A squad's score
  is the average of its best `squad_battle_best_of` (10) member scores, to one decimal. A squad
  of 30 and a squad of 8 are compared fairly; a small squad is not punished for members who did
  not play, beyond having fewer scores to choose from.
- **Result.** `get_squad_battles()` lists the caller's squad's battles of the last 30 days.
  The outcome (won, lost, draw) is shown only once the battle is final: closed, and every play
  that started has run out its time. Until then the card says the last plays are being
  counted. The app shares a result card (squad names and scores) on WhatsApp.

## Consequences

- A finished play records attempts the same way a model paper does. Battles need Premium, so
  they never touch a free student's monthly model paper.
- Questions in a battle are served again later in practice; a battle does not reserve them.
- Push notifications for "you were challenged" and "the battle ended" wait for FCM (later).

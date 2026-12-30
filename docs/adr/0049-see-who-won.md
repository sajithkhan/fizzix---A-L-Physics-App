# ADR-0049: See who won a challenge (ST-38)

- Status: accepted
- Date: 2026-12-30
- Story: ST-38

## Context

A student who sent a challenge (ST-36) wants to see each friend's score next to their own,
who won, the XP their set earned, and to be told when a friend finishes.

## Decision

- `get_my_challenges()` (authenticated, SECURITY DEFINER) returns my last 20 challenges, each
  with up to 50 finished plays: nickname, score, time and `outcome` from my side. The server
  decides the winner with the same rule as GU-03: higher score; equal scores, faster time;
  equal both is a draw. It also returns `new_results`, the finished plays since I last looked.
- `challenges.results_seen_at` records when I last looked; `mark_challenge_results_seen()`
  sets it when the results screen opens with something new.
- The app adds a "My challenges" tile on Home and the screen `/challenges`. Home shows an
  in-app notice ("Kavi finished your challenge. See who won") while there are new results.
- Phone push notifications are not part of this change: the app has no push server yet, and
  remote push needs Firebase (FCM) credentials in EAS. They come in a later change.
- No badges exist yet, so "any new badge" shows nothing until badges are built.

## Consequences

- The notice appears when the app is opened or Home is revisited, not while the app is closed.
- Tokens are never returned: neither the challenge token nor any play token.

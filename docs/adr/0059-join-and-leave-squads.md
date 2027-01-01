# ADR-0059: Joining and leaving a squad

- Status: accepted
- Date: 2027-01-01
- Story: ST-65 · Join a squad

## Context

ST-64 gives each squad an invite code and a link (`share_base_url/s/<code>`). A friend opens
the link, or types the code, sees what they are joining, and joins. Joining needs Premium. Any
member can leave at any time.

## Decision

- **One lookup for the app and the web.** `get_squad_invite(code)` is open to signed-out
  callers (the web page) and signed-in ones (the app). It returns the squad's name, school tag,
  the captain's username and the member count. It never returns other members, ids, phone
  numbers or real names. For a signed-in caller, `me` says whether they are already in this
  squad or another one, and whether their plan can join. Codes are read loosely (`pnd-a27`,
  `PND A27`). A malformed code is not sent by the clients.
- **Guessing codes.** Signed-in lookups are rate limited (120 an hour) and joins are too (20
  an hour). There are about a billion codes, and a lookup shows only what the invite would
  show anyway.
- **Join.** `join_squad(code)` checks Premium on the server (`premium_required`) and keeps one
  squad at a time (`already_in_squad`). Joining my own squad again changes nothing.
- **Leave.** `leave_squad()` needs no Premium. ST-64's trigger hands the captain role to the
  member who joined first, and closes the squad when the last member leaves. The app says
  which of these will happen before the student confirms.
- **The link opens the app.** Android App Links now include `/s/`, and the app route
  `/s/[code]` shows the invite. Without the app, the web page shows the same details, the
  code, "Join in the app" (an intent link) and the download link.

## Consequences

- To switch squads, a student leaves the current one first. The invite screen says so.
- A squad that closes leaves its link pointing nowhere. The page and the app say the squad
  is not available.

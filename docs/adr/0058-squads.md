# ADR-0058: Squads (create, captain, invite code)

- Status: accepted
- Date: 2027-01-01
- Story: ST-64 · Create a squad

## Context

Students want to compete as a team. ST-64 lets a Premium student create a squad, become its
captain and invite friends with a link and a code. ST-65 (join and leave), ST-66 (squad
battles) and ST-67 (weekly league) build on it. Squad names are public to other students, so
they must be checked for rude words, and a squad list must not expose phone numbers, real
names or user ids.

## Decision

- **Two tables, no direct access.** `squads` (name, optional school tag, invite code) and
  `squad_members` (one row per student: `user_id` is unique, so a student is in one squad at
  a time; a partial unique index keeps one captain per squad). RLS is on with no policies and
  no grants: everything goes through `get_my_squad`, `create_squad`, `remove_squad_member` and
  `transfer_squad_captain`, which return usernames and roles only, and a member id (the
  membership row, not the user id) for the captain's actions.
- **Premium is checked on the server** in `create_squad`; `get_my_squad` also says whether my
  plan may create one so the app can point the free plan to Premium first. Staying in a squad
  does not need Premium.
- **Invite code = link.** The code is 6 characters from an alphabet without look-alikes
  (no I, O, 0 or 1), shown as `ABC-123`; about a billion codes. The link is
  `share_base_url/s/<code>` (per brand, white-label). A separate secret link token would add
  nothing, because anyone with the code can join anyway. The link's landing page and joining
  come with ST-65.
- **Rude words are kept with blocked names.** `blocked_names` gains the kind `word`, so admins
  keep rude words on the same Names page (audited) and Tamil and Sinhala words can be added
  there. A starting list of common English words ships in the migration. A squad name or school
  tag that uses one is refused with `name_not_allowed`. English words match whole words only
  (so ordinary words that contain one pass); Tamil and Sinhala words match anywhere. A question
  with such a word cannot go live either; the generation prompt still lists only real names.
  Names and tags also refuse links, markup and handles.
- **A squad always has a captain.** When the captain's row goes (account deleted; leaving in
  ST-65) the member who joined first becomes captain; when the last member goes, the squad is
  deleted (trigger on `squad_members`).
- **Rate limits.** 5 squads created a day, 60 captain changes an hour (`app_config`).

## Consequences

- Squad size is not limited; league and battle scores (ST-66/67) use a squad's best 10 so a
  big squad does not win by size.
- Premium lapsing does not remove anyone from a squad.
- The English starting list is short on purpose; admins extend it.

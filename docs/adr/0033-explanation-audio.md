# ADR-0033: Explanation audio

- Status: Accepted
- Date: 2026-12-14
- Story: ST-22 (and the base for ST-23 speed, ST-24 offline, AD-06 voice generation)

## Context

A student on a bus wants the explanation read aloud in their exam medium, with the part being
read highlighted. The explanation itself is protected content: it reaches the phone only after
the attempt is recorded (`submit_answer`). The audio says the same things, so it needs the same
protection. AD-06 makes the audio ahead of time; nothing is generated live.

## Decision

- **One file per explanation part**, as AD-06 describes: the theory (with its key formula),
  each step, and each wrong option. Playing them one after another gives the highlight for
  free: the part playing is the part highlighted. No word timings are needed.
- **`public.explanation_audio`** lists them per question version: play order, part, step or
  option number, Storage path and length. Like `question_keys` it is written once by staff or
  the pipeline and never edited (a changed explanation is a new version). Students have no
  policy on it at all.
- **`get_explanation_audio(item)`** returns the parts, in order, only for the caller's own item
  and only after it was answered (`not_answered` otherwise, the same reply for another
  student's item). Rate limited (`audio_requests_per_hour`, default 300). Free and Premium
  alike: the audio belongs to the explanation, which every answered question already shows, and
  the free plan's monthly limits already cap how many explanations a free student opens.
- **Files live in the private bucket `explanation-audio`.** The only policy lets an
  authenticated user read an object when `private.can_hear_audio(path)` is true: staff, or a
  student who answered that question version. The app asks Storage for signed links (1 hour);
  Storage refuses to sign for anyone else. Uploads are service role only (the pipeline).
  Recordings are in the question's medium, because each question version has one medium.
- **Fetched on the first ▶**, not when the explanation opens, so students who only read cost
  nothing. An empty list shows "Audio for this explanation is on its way" with ▶ disabled.
- **Player.** `expo-audio` (approved 2026-12-13), imported only in
  `features/practice/audio-player.ts`. One player plays the parts in turn. It stops and is freed
  when the explanation closes and pauses when the app goes to the background. The config plugin
  removes the microphone permission and the background playback service, so the app declares
  no new permissions in Play.
- **Sample audio** for local, CI and staging: three 2-second tones (one per kind of part) in
  `supabase/seeds/audio/`, rows from `seeds/sample_questions_audio.sql`, uploaded by the E2E job
  and the staging release. Production gets neither (no `--include-seed`), like the sample
  questions (pre-production checklist item 9).

## Consequences

- AD-06 must write one row per part with the file's real length and upload the file to
  `explanation-audio/<version id>/…`. A part without its file makes the whole explanation fail
  to load (the app does not play half an explanation).
- The E2E job now starts Supabase Storage (`storage-api`) so the flow plays real files.

## Amendment, 2026-12-13 (ST-23 speed)

- "Speed" on the Listen card cycles 1x, 1.25x and 1.5x, with natural pitch. It applies at once
  to what is playing (no restart), to every next part, and to a play started later.
- The choice is kept on the phone (`fizzix.audioSpeed`), not on the server: it is a listening
  preference, not account data. An unknown stored value means 1x.
- The highlight needs nothing new: parts still change when the player ends one, so it stays in
  step at any speed. The length shown is the listening time at the chosen speed.
- Client only: no migration, no new API.

## Amendment, 2026-12-18 (ST-24 offline)

- "Offline" on the Listen card saves the audio of the current set's **answered** questions.
  Unanswered questions have no audio to give (the rule above), so after answering more the
  student taps "Offline" again to add them. Each item still goes through
  `get_explanation_audio` and Storage's signed links: saving gives no new access.
- Files are downloaded with `expo-file-system` (approved 2026-12-13), only in
  `features/practice/offline-audio.ts`, into the app's private document folder
  (`explanation-audio/`), one file per recording (a file shared by several questions is
  downloaded once). A small list in AsyncStorage (`fizzix.offlineAudio`) maps each saved item
  to its parts. Before going online, playback looks there first; a missing file means the item
  is fetched online again.
- Log out (and being signed out from another phone) deletes the folder and the list, so the
  next person on the phone does not get them.
- Storage used and "delete all" in Settings are ST-50; it reads the same folder.
- Client only: no migration, no new API.

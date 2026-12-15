# Handoff

Last updated 2026-12-15. The class is on 2026-12-16, evening Malaysia time (about 11:00 UTC).

## State

- **The live session is on.** `DB_URL` points at the Realtime Database of Firebase project `perf-session-a7e783`
  (region `asia-southeast1`, Michael's Google account, free plan). The rules in `database.rules.json` are deployed.
- On the page: the join flow (welcome and name, pick one of 12 Malaysian avatars, "You're in"), Join / Leave on
  the colored blocks and in the Spotlights list, names and avatars from the database, the admin link (people,
  add and remove names, lock, clear), the shared timer, and (added 2026-12-15, afternoon) End to finish the timer
  early and a message to everyone in the timer bar, and line descriptions under each line of the map
  (Chorus 1, ...), edited by the admin in place and shown live on every phone. The `notes` rule is deployed.
- Checked on 2026-12-15 on the deployed page with headless Chromium, three browsers at once (two dancers and the
  admin with the real code): join and leave, admin add and remove, lock, timer start, +1 min, stop and
  "Time's up", a phone going offline, clear everything. The database was left empty afterwards.
- Admin link: https://michaeltangelo.github.io/performance/admin (not a secret, by choice; see `AGENTS.md`).
- The devbox is signed in to Firebase (`firebase login:list`) until the after-class issue is done.

## Audio player (not live)

Built on branch `wip/audio-player` (not on `main`), switched off until `AUDIO.url` is set. See "Audio" in `AGENTS.md`.
Next steps: Michael's MP3; the beat map (`eights`, seconds of every 8-count start); hosting the file (Firebase Hosting
of this project; the server must answer Range requests); a check on a real phone (iPhone play-in-tap, lock-screen
controls, slow-down pitch, offline reopen).

## Before the class

- Michael tries it on his own phone: the admin link, joining a block, a one-minute timer, then "Clear everything"
  so the class starts empty.
- The Casting tab's `Dancers` column still holds test names. The page ignores it now; clear it whenever.

## After the class

GitHub issue #1, "After the class: make the database read-only and sign out of Firebase": set `/live/.write` to
`false`, deploy the rules, `firebase logout` on the devbox.

## Not verified

- A real iPhone or Android phone. Headless Chromium (and WebKit against the emulator) only, at 320, 390 and
  1280 px.
- Vibration at "Time's up" on a real phone (iPhones do not vibrate from web pages at all).
- A room full of phones on studio wifi or mobile data. The free plan allows 100 phones connected at once.

## How the database was made (for next time)

`firebase projects:create` made the Cloud project but could not add Firebase until Michael accepted the Firebase
terms once in the console. `firebase database:instances:create` only makes extra instances, which the free plan
refuses; the default one came from the call `firebase init database` makes
(`createInstance(project, "<project>-default-rtdb", "asia-southeast1", DEFAULT_DATABASE)` in firebase-tools'
`lib/management/database.js`).

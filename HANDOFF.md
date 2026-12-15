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

- While the music plays the open card follows the playing row (closing it stops that until a block tap or the next Play); rules in `AGENTS.md` "Audio", tested in `test/audio.mjs` ("While the music plays...").
- The beat map (`AUDIO.eights`) is in the page already, made from the song file on 2026-12-15. Michael has not yet
  confirmed by ear that loops start on count 1.
- The song file is not in this repo and must never be committed (the repo is public). It is on the devbox at
  `~/media-share/files/blow-top.mp3` (192 kbps MP3 from the YouTube link in the header), served to the tailnet only at
  `https://devbox.swordtail-degree.ts.net:8445/files/blow-top.html` (download and slowed-down playback for Michael).
- A copy of the branch's page with the song switched on is at
  `https://devbox.swordtail-degree.ts.net:8445/files/performance-test.html` (tailnet only, real database), for
  Michael to try on his phone. Rebuild it after changing the branch: copy `index.html` there with
  `url: "blow-top.mp3"`.
- Open decision (Michael's): dancers can only use the player if the file is reachable from the public page, which
  publishes it. On 2026-12-15 he said the file is for this class only and not to be published, so nothing has been
  hosted publicly. If he wants the player live: Firebase Hosting of this project (CORS header, long cache), set
  `AUDIO.url`, merge to `main`.
- The Sheet's Start / End times are up to 2 s off the beat map in places (for example Chorus 4 starts at 1:56, the
  Sheet says 1:54). Offered to correct them; not done.
- Not verified: a real phone (iPhone play-in-tap, lock-screen controls, slow-down pitch, offline reopen).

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

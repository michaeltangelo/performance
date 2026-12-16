# Handoff

Last updated 2026-12-16. The class is on 2026-12-16, evening Malaysia time (about 11:00 UTC).

## State

- **The live session is on.** `DB_URL` points at the Realtime Database of Firebase project `perf-session-a7e783`
  (region `asia-southeast1`, Michael's Google account, free plan). The rules in `database.rules.json` are deployed.
- On the page: the join flow (welcome and name, pick one of 12 Malaysian avatars, "You're in"), Join / Leave on
  the colored blocks and in the Spotlights list, names and avatars from the database, the admin link (people,
  add and remove names, lock, clear), the shared timer, and (added 2026-12-15, afternoon) End to finish the timer
  early and a message to everyone in the timer bar, and line descriptions under each line of the map
  (Chorus 1, ...), edited by the admin in place and shown live on every phone. The `notes` rule is deployed.
- Added 2026-12-15, evening: the admin can replace a block's music note (in its card) with a choreo note, and a
  Preview pill shows the admin the dancers' page. Checked with the emulator (dancer and admin phones), not on the
  deployed page.
- Added 2026-12-16: the admin can turn an All Skate block into a new Spotlight or Solo Jazz group in class; groups are
  renumbered in song order and dancers stay with their block (see "Added groups" in `AGENTS.md`). The `modes` rule is
  deployed. Checked with the emulator in Chromium and WebKit, not on the deployed page or a real phone.
- Added 2026-12-16: group notes, plain text in a block's card that the group's own dancers (and the admin) edit and
  everyone reads (see "Group notes" in `AGENTS.md`). The `gnotes` rule is deployed. Checked with the emulator in
  Chromium and WebKit, not on the deployed page or a real phone.
- Checked on 2026-12-15 on the deployed page with headless Chromium, three browsers at once (two dancers and the
  admin with the real code): join and leave, admin add and remove, lock, timer start, +1 min, stop and
  "Time's up", a phone going offline, clear everything. The database was left empty afterwards.
- Admin link: https://michaeltangelo.github.io/performance/admin (not a secret, by choice; see `AGENTS.md`).
- The devbox is signed in to Firebase (`firebase login:list`) until the after-class issue is done.

## Audio player (live since 2026-12-15)

On the page: the player bar, the playhead on the map, Play / Loop / Lead-in / Speed in a block's card, and the open
card following the music. See "Audio" in `AGENTS.md`.

- Added 2026-12-16: a loop can be grown or shrunk on the map (a bracket over the loop, a `‹ | ›` handle above each
  end: tap an arrow or drag), so a half-phrase block can loop with the blocks around it. Checked with
  `test/audio.mjs` (Chromium and WebKit, 320 / 390 / 1280 px), not on a real phone; the drag is checked with a mouse only.

- The song is public at `https://perf-session-a7e783.web.app/blow-top.mp3` (Firebase Hosting; `firebase.json` serves
  the gitignored `media/` folder, so deploy from a checkout that has the MP3 there). Michael asked on 2026-12-15 for
  it to be available to dancers and taken down after the class: that step is in GitHub issue #1.
- The song file must never be committed (the repo is public). The devbox copy is `~/media-share/files/blow-top.mp3`,
  with a tailnet-only download and slow-down page for Michael at
  `https://devbox.swordtail-degree.ts.net:8445/files/blow-top.html`.
- The beat map (`AUDIO.eights`) was made from that file. Michael tried the player with it on his phone on 2026-12-15
  and said it looks good.
- The Sheet's Start / End times, the Casting tab's Time column and one music note were corrected from the beat map
  on 2026-12-15. Each time is the second a player's clock shows when the section starts.
- Not verified: Android, lock-screen controls, playing with no signal on a real phone, a room full of phones
  fetching the song (Firebase Hosting's free plan allows 360 MB a day; the file is 4 MB and each phone keeps a copy).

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

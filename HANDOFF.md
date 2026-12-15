# Handoff

Last updated 2026-12-15. The class is on 2026-12-16, evening Malaysia time (about 11:00 UTC).

## State

- The live-session features are built and in `index.html`: a friendly join flow (welcome and name, pick one of 12
  avatars, "You're in") on open, Join / Leave on the colored blocks and
  in the Spotlights list, names from the database, the admin link (people, add and remove names, lock, clear),
  and the shared timer. Avatars are stored at `people/<id>/avatar` (rules allow a string of at most 20 characters)
  and shown beside names. `test/live.mjs` passes in Chromium and WebKit against the emulator.
- **They are switched off on the live page**: `DB_URL` is empty because the database does not exist yet.
  Creating it needs Michael to sign in to Firebase once on the devbox (`firebase login --no-localhost`; nobody is
  signed in). Until then the page shows the Sheet's names as before; the only visible change is that "Edit sheet"
  shows for the admin link only.
- Michael has the admin link. The code is not in the repo (`AGENTS.md` says how to replace it).

## Next: switch it on (after the sign-in)

1. `firebase projects:create perf-session-<random> --display-name "Performance session"`. If Google asks for
   terms to be accepted first, Michael does that at https://console.firebase.google.com.
2. Create the default Realtime Database in `asia-southeast1`. `firebase database:instances:create` makes an
   extra instance, which the free plan refuses; the default one comes from `firebase init database` or from the
   same REST call it makes (`POST .../locations/asia-southeast1/instances?databaseId=<project>-default-rtdb` with
   `{"type":"DEFAULT_DATABASE"}`).
3. Add `.firebaserc`, then `firebase deploy --only database` (the rules now include `avatar`; deploy them or avatar writes are rejected).
4. Set `DB_URL` to `https://<project>-default-rtdb.asia-southeast1.firebasedatabase.app`, push, wait for Pages,
   and check the deployed page with two browser contexts plus the admin link.
5. Update this file and `AGENTS.md` with the project id.

## After the class

GitHub issue "After the class: make the database read-only and sign out of Firebase": set `/live/.write` to
`false`, deploy the rules, `firebase logout` on the devbox.

## Not verified

- A real iPhone or Android phone. Headless Chromium and WebKit only, at 320, 390 and 1280 px.
- Vibration at "Time's up" on a real phone (iPhones do not vibrate from web pages at all).
- The real database: everything so far ran against the local emulator.

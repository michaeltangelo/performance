# performance

One static page, `index.html`, published with GitHub Pages at https://michaeltangelo.github.io/performance/
(titled "Malaysia Performance Session w/ Michael & Natasha"; the repo was called `jam-circle` until 2026-12-15, and
the old Pages URL no longer works).
It reads the song map from the "Jam Circle Song Maps" Google Sheet live in the browser (gviz CSV endpoint, by tab
gid), so song-map edits happen in the Sheet, not here. The Sheet is shared "anyone with the link can edit"; its id
is in `index.html`, so anyone who reads the page source can edit the Sheet. Michael chose this on 2026-12-15
(public page, live from the Sheet).
Who dances where, who is online, the lock and the class timer live in a Firebase Realtime Database that the page
reads and writes directly (see "Live session"). Current state and next steps: `HANDOFF.md`.

- The page is dark only and built for phones: dancers open it in class to see the choreo structure. Keep visible
  text short; longer text (music notes, casting notes) sits behind a tap. The Sheet's long intro lines are not
  shown (Michael removed the Notes section on 2026-12-15); only the BPM is read from them.
- The song map is drawn from the Section column: the text before " · " is the line (Intro, Chorus 1, ...), the
  text after it up to the first comma or bracket is the phrase (A1, Bridge, ...), and rows sharing a phrase are
  drawn as halves of one block. Block width is the Counts column, so a 32-bar chorus fills the line.
- A group with names shows them instead of "Spotlight 3", in its block and in the Spotlights list. A block that is
  too narrow falls back to first names, then (5 or more people) "Ana, Ben +4", then initials, then "S3"
  (`labels()` and `fit()`). The viewer's own blocks have a white line under them; their name is underlined.
- The page title is in the header HTML, and so are the Spotify and YouTube buttons (inline SVG logos). The song
  title and artist come from cell A1 of the song tab.
- Tab ids and the group colors are constants at the top of the script. If a tab is deleted or recreated in
  the Sheet, its gid changes: read the new ids with the Google Sheets connector and update `TABS`.
- Colors use the same hues as the Sheet's Mode column and Casting tab fills (red, orange, yellow, green, teal,
  blue, purple, magenta, tan), brightened for the dark page. All Skate is the unlabelled gray block.
- The last loaded copy of the Sheet and of the names is kept in the browser (`localStorage`) and shown first, so
  the page still opens with no signal.

## Live session

- `DB_URL` at the top of the script is the database: Firebase project `perf-session-a7e783`, region
  `asia-southeast1`, on Michael's Google account, free plan (100 phones connected at once). Empty means every
  live feature is hidden and names come from the Casting tab's `Dancers` column, as they did before 2026-12-15.
  With a database, that column is ignored.
- The Firebase SDK is loaded with a dynamic `import()` from gstatic (version pinned in `SDK`). If it is blocked or
  the database is unreachable, the page stays a read-only map and the footer says "Names offline".
- Everything is under `/live`: `people/<id>` (`name`, `avatar`, and `conns/<key>: true` for each open page, removed by the
  database when the phone drops off), `claims/<group>/<person id>` (time joined, which is the display order),
  `timer` (`end` in database time and `len`, both ms), `msg` (`text`, at most 140 characters, and `at`, database
  time), `notes/<line id>` (a line's description, at most 280 characters), `gnotes/<group id>` (a group's shared notes),
  `modes/<row key>` (an added group) and `locked`.
- Line descriptions: one short line of text under each line of the song map (Intro, Chorus 1, ...), stored in the
  database under `notes/<slug of the line name>` (so "Chorus 1" is `chorus-1`), not in the Sheet, so an edit
  shows on every phone at once. Admins tap it ("Add a description" when empty) to edit in place; Enter or Save
  stores it, saving it empty removes it. "Clear everything" leaves descriptions alone. With live off there are none.
- Block notes: a block's card shows the Sheet's Music notes, or the admin's choreo note in its place, stored as
  `notes/row-<section>` (the Section with every run of non-letters as "-", so "Chorus 1 · A2" is `row-chorus-1-a2`;
  same `notes` rule, no deploy needed). The admin taps the note in an open card to edit it (it starts with the
  current text); saving it empty, or unchanged from the Sheet, brings the Sheet's note back. Renaming a Section in the
  Sheet orphans its note. With live off the Sheet's note shows.
- Added groups: in an All Skate block's card the admin has "New Spotlight" / "New Solo Jazz" (one button per kind found
  in the Sheet's group names, the name without its number). It stores `modes/<row key>` = the kind (same row key as block
  notes). The page then numbers every group of that kind again in song order (a new group between Spotlight 2 and 3 is
  Spotlight 3; the old 3 to 7 show as 4 to 8). Only kinds with an added group are renumbered. Claims stay keyed by the
  group's id, not its shown name: a Sheet group keeps `slug()` of its Sheet name ("spotlight-3" even while shown as
  Spotlight 4), an added group uses its row key, so dancers stay with their block (`gid()`, `build()`). A group keeps its
  color when renumbered; added groups take one from `EXTRA`. An added group's card has "Back to All Skate" (two taps),
  which removes it and its names. The Sheet is never changed; "Clear everything" leaves added groups alone; renaming the
  Section in the Sheet or making that row a group there drops the override. Michael asked for this on 2026-12-16 (an
  open/close-per-group panel built first was a misunderstanding and was removed).
- Group notes: plain text shared by a group, in the card of each of its blocks under "Group notes", stored as
  `gnotes/<group id>` (the same id as its claims, so the notes stay with a renumbered group; at most 1000 characters,
  line breaks kept). Everyone reads them; the group's own dancers and the admin edit them (tap, then Save; Enter is a
  new line). The page enforces who edits, not the database. Saving it empty removes it. "Clear everything" and "Back to
  All Skate" remove group notes with the names. Michael asked for this on 2026-12-16. With live off there are none.
- Preview: the admin row's Preview pill turns the admin tools off on that phone (`admin = boss && !peek`) so the page
  is exactly what a dancer sees, locks included; only "Back to admin" stays in the row. Not remembered on reload.
- Timer bar (sticky at the top): the admin has +1 min and End, which sets the end to now so every phone shows
  "Time's up" and buzzes; once it is up the button is Clear. The admin's message (Timer dropdown, "Message to
  everyone") shows in the same bar, under the countdown or on its own, until the admin removes it with its ×. A
  phone that is open when a message arrives flashes it and buzzes; one that loads later just shows it.
- A person is their name: the id is `slug()` of what they typed, so the same name on two phones is one person.
  Group ids are `slug()` of the Sheet's group name ("Spotlight 3" is `spotlight-3`).
- Join flow (`#join` dialog, `ask()` and friends): opens on a first visit with live on. Step 1 is the welcome (a row of
  hopping avatars) with the name field; step 2 is the avatar grid; step 3 is "You're in,
  Ana!" and closes itself. A name already in `/live/people` gets "Welcome back" with its avatar preselected; tapping
  "Surprise me" with nothing picked stores a random one. A name in `localStorage` skips the flow; tapping your name or
  avatar in the header reopens steps 1 and 2. "Just looking" stores an empty name so it is not asked again.
- Avatars: the 12 Malaysian-themed ones (durian, rambutan, teh tarik, hornbill, ...) in the `AVATARS` array (id, name, color, inline SVG; the ids are what the database stores in
  `people/<id>/avatar`, at most 20 characters). `face()` draws one, or a gray initial circle for a person with none
  (names the admin added). They show beside names in the header chip, the group chips, the Spotlights list and the
  admin people list, never in the colored song-map blocks (too small). With live off there are no avatars.
- The database is public and has no sign-in (`docs/decisions/0001-public-realtime-database.md`). `database.rules.json`
  only checks shapes and lengths under `/live` and denies everything else. The lock and the admin tools are
  enforced by the page, not by the database.
- Admin link: https://michaeltangelo.github.io/performance/admin. `admin/index.html` sends the phone to the page with
  `#admin=admin`; the page checks the code against `ADMIN_HASH` (SHA-256 of "admin"), remembers it in `localStorage`
  and strips it from the address. It is not a secret: Michael chose an easy link over a hidden one on 2026-12-15
  (one-off session). To make it secret again, pick a random code, put its hash in `ADMIN_HASH` and delete `admin/`.
- Deploy rule changes with `firebase deploy --only database` (project in `.firebaserc`). That needs the devbox
  signed in to Firebase: `firebase login:list` shows whether it is, `firebase login --no-localhost` starts a sign-in.

## Audio

- The song is a file the page plays: `AUDIO = { url, eights }` at the top of the script. `url` empty (today) hides every
  audio control: no bar, no playhead, no card row, no request. The file is planned to live on Firebase Hosting of the
  same project, not in this repo.
- `eights` is the beat map: seconds where each 8-count starts in the file (counts 1, 9, 17, ...) plus the end of the last
  one. With it, and a count on every Sheet row, a row that starts after `c` counts starts at `eights` at index `c / 8`
  (linear between neighbours); it ends where the next row starts. Otherwise a row uses the Sheet's `Start` / `End`. A
  row with no usable time gets no controls (`audioTimes()`).
- The beat map belongs to one file: a different upload or edit of the song needs a new one. It was made with librosa's
  beat tracker (613 beats, about 215 BPM) and checked against the form (32-bar AABA choruses); every eighth beat from
  the first is an entry, moved 0.04 s early so count 1 is not clipped. The song file itself is never committed here
  (public repo); `HANDOFF.md` says where it is.
- A stretch is what a block plays and loops: the tapped row plus the rows right before and after with the same Mode,
  except All Skate (so tapping any "Solo Jazz 2" row loops all three). Lead-in is one 8-count earlier: the previous
  index of `eights`, or `8 * 60 / BPM` s (2.2 s if unknown), clamped at 0.
- The loop is any run of rows (`A.loop = { a, b }`), so a half-phrase block can loop with the blocks around it. Loop in a
  card arms that block's stretch. It is edited on the map, with no text (Michael, 2026-12-16: "design by visuals"; the
  design came from a Gemini Neon / GPT Sol debate): a white bracket over the looped blocks on each line it covers,
  closed only at its two ends, and a handle (a white `‹ | ›` pill, 2 x 44 px) above each end. An arrow moves that end
  one block; dragging the pill slides it, snapping to block edges, across lines, scrolling near the screen's edges.
  A loop keeps one block at least and never takes in a row with no time. While a loop is on, every line gets 34 px of
  room above its blocks for the handles (`body.looping`; the open card is kept still on screen when it appears or goes),
  blocks outside the loop are dimmed, and the scrub line shows the loop's span. The handles sit above the blocks,
  never on them or below (the open card is there), and are pushed apart when both ends are close, with a faint line
  back to their cut. A card whose row is in the loop plays and loops the loop; any other card its own stretch, and
  its Loop replaces the loop. Moving an end past the playhead sends it to the loop's start. Handle taps never play,
  never move the open card, and hold the card's following for 1.5 s (`A.hold`); a drag is previewed in `A.drag` and
  committed on release. `paintLoop()` draws all of it.
- Bar at the bottom (play, section and time, speed chip 100-50% in 5% steps, loop badge, draggable scrub line) and, in an open
  card, one row: Play, Loop, Lead-in, Speed stepper. The card row is built once and changed in place, so a tapped
  button is never replaced. The bar stops its clicks at the bar (a tap on it must not close the open card). The playhead
  is a class (`now`) and `--p` on the block, moved from one `requestAnimationFrame` loop that runs only while playing.
- The bar's Play, pressed while paused with a card open, starts that card's row from its own start (lead-in if on), not from
  where the music stopped; with no card open it resumes. The lock screen's play always resumes.
- A tap on a block while the music is paused never starts it: people tap blocks in class just to join a group and their
  phone must stay silent. While it plays, a tap that opens a card plays from that row's own start
  (Play and Loop in the card take the whole stretch). Moving the playhead out of a
  looped stretch (scrub, another block) turns the loop off.
- While the music plays, the open card is the section that plays (`follow()`, called from `frame()` and the `play` event;
  reason: dancers studied one card while the music moved on, and its Play then restarted that section). (1) Following
  starts at every Play (bar, card, lock screen) and at a block tap while playing (which jumps there). (2) The row under the
  playhead becomes the open one (`cell`, `hi` as a tap sets them), also when none was open. (3) A stretch started with
  lead-in spends one 8-count in the row before it: the card stays on the stretch's first row (`A.str`, set by every seek
  to a stretch and each loop wrap). (4) Closing the card (tap its block, tap outside) stops following until a block is tapped
  or Play is pressed after a pause; `follow()` sees "was open, now none" so the document-level listener is untouched.
  (5) Paused: nothing follows. (6) Not while a focused input or textarea sits in `.drop.open` or `.d-edit`. (7) A card
  that moves to another line scrolls it into view (`nearest`, smooth, after the 0.22 s open) only if the line that had the
  card (or, with none open, the new line) was on screen; `.line` has a `scroll-margin` for the timer bar and the player.
- The file is fetched in the background into the Cache API (`performance-audio`) and played from a blob; if that fails,
  or Play is pressed first, it streams from `url`. A blob that will not play (an error, or nothing loaded 2.5 s after Play) falls back to streaming too (`stream()`). While the song
  plays the page holds a screen wake lock: a phone that locks stops the page, and the loop with it. `play()` is called straight inside the tap handler (iPhones).
- Tests only, on 127.0.0.1: `window.__audio = { url, eights }` (set before the page script) replaces `AUDIO`.
- Test: `node test/serve.mjs 8931` (a static server that answers Range requests, which python's `http.server` does
  not, so a streamed song cannot seek there) then `node test/audio.mjs` (needs no database; writes
  `shots/click.wav`, a click track, and `shots/a-*.png`; `BROWSER=webkit` works too).

## Testing

- Song map only: serve the folder on 127.0.0.1 and screenshot it at 390 px wide with a headless Chromium; the
  page needs network access to Google to show data.
- Live features: run the database emulator and the end-to-end test. On 127.0.0.1 only, `?emu=9000` makes the page
  talk to the emulator on that port (the admin link there is `#admin=emu`), and `?emu=off` switches live off.
  Without either, a local page talks to the real database, like the deployed one: use `?emu=off` when you only
  want the map.

  ```
  firebase emulators:start --only database --project demo-performance   # needs Java
  python3 -m http.server 8931 --bind 127.0.0.1
  node test/live.mjs                    # BROWSER=webkit for the nearest thing to an iPhone
  ```

  The test drives several phones at once (two dancers, an admin, a phone with a wrong clock) and writes
  screenshots to `shots/` (gitignored). Look at them: the design matters as much as the plumbing.

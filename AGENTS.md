# performance

One static page, `index.html`, published with GitHub Pages at https://michaeltangelo.github.io/performance/
(titled "Malaysia Performance Session w/ Michael & Natasha"; the repo was called `jam-circle` until 2026-12-15, and
the old Pages URL no longer works).
It reads the "Jam Circle Song Maps" Google Sheet live in the browser (gviz CSV endpoint, by tab gid), so
casting and song-map edits happen in the Sheet, not here. The Sheet is shared "anyone with the link can edit";
its id is in `index.html`, so anyone who reads the page source can edit the Sheet. Michael chose this on
2026-12-15 (public page, live from the Sheet).

- The page is dark only and built for phones: dancers open it in class to see the choreo structure. Keep visible
  text short; longer text (music notes, casting notes) sits behind a tap. The Sheet's long intro lines are not
  shown (Michael removed the Notes section on 2026-12-15); only the BPM is read from them.
- The song map is drawn from the Section column: the text before " · " is the line (Intro, Chorus 1, ...), the
  text after it up to the first comma or bracket is the phrase (A1, Bridge, ...), and rows sharing a phrase are
  drawn as halves of one block. Block width is the Counts column, so a 32-bar chorus fills the line.
- Names come from the Casting tab's Dancers column (split on commas, "&", "and" or new lines). A group with names
  shows them instead of "Spotlight 3", in its block and in the Spotlights list; a block that is too narrow falls
  back to first names, then initials, then "S3" (`labels()` and `fit()`).
- The page title is in the header HTML, and so are the Spotify and YouTube buttons (inline SVG logos). The song
  title and artist come from cell A1 of the song tab.
- Tab ids and the group colors are constants at the top of the script. If a tab is deleted or recreated in
  the Sheet, its gid changes: read the new ids with the Google Sheets connector and update `TABS`.
- Colors use the same hues as the Sheet's Mode column and Casting tab fills (red, orange, yellow, green, teal,
  blue, purple, magenta, tan), brightened for the dark page. All Skate is the unlabelled gray block.
- The last loaded copy is kept in the browser (`localStorage`) and shown first, so the page still opens with no signal.
- Test: serve the folder on 127.0.0.1 and screenshot it at 390 px wide with a headless Chromium; the page needs
  network access to Google to show data.

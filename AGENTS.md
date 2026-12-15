# jam-circle

One static page, `index.html`, published with GitHub Pages at https://michaeltangelo.github.io/jam-circle/.
It reads the "Jam Circle Song Maps" Google Sheet live in the browser (gviz CSV endpoint, by tab gid), so
casting and song-map edits happen in the Sheet, not here. The Sheet is shared "anyone with the link can edit";
its id is in `index.html`, so anyone who reads the page source can edit the Sheet. Michael chose this on
2026-12-15 (public page, live from the Sheet).

- Tab ids and the group colors are constants at the top of the script. If a tab is deleted or recreated in
  the Sheet, its gid changes: read the new ids with the Google Sheets connector and update `TABS`.
- Colors match the Sheet's conditional formatting on the Mode column and the Casting tab fills.
- Test: serve the folder on 127.0.0.1 and screenshot it with a headless Chromium; the page needs network
  access to Google to show data.

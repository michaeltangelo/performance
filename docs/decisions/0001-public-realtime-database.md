# 0001: A public Realtime Database for names, claims and the timer

Date: 2026-12-15

## Why

Michael wanted dancers to type a name when they open the page, tap a block to claim it, and see each other's
names without anyone touching the Sheet; plus an admin view and a shared countdown for breakout time. A static
page cannot write to a Google Sheet without each person signing in to Google, so the names needed somewhere else
to live.

## Decision

A Firebase Realtime Database on Michael's Google account, free plan (no billing attached), region
`asia-southeast1` because the class is in Malaysia. The page reads and writes it straight from the browser.

It has no sign-in. Anyone who has the page link, or reads the page source, can read and write everything under
`/live`: names, who claimed what, the timer and the lock. Michael was told on 2026-12-15 that this "makes the
database reachable by anyone on the internet" and approved it ("throwaway, doesn't have to be secure"; the link
goes to class participants right before the class).

What limits it:

- `database.rules.json` allows only `/live`, with fixed shapes and short strings. Everything else is denied.
- Only first names that people type themselves are stored. Nothing else personal.
- The admin link and the lock are checked by the page, not by the database. They keep honest dancers from
  editing by accident; they do not stop someone who writes to the database directly.
- The free plan caps the database at 100 phones connected at once and 1 GB stored.

## Rejected

A script attached to the Sheet: every tap would take a second or more, presence and the timer would only refresh
every several seconds, and it needed more setup clicks from Michael.

## Afterwards

When the class is over, set `/live/.write` to `false` in `database.rules.json` and deploy it, so the names stay
visible but nothing can be changed, and run `firebase logout` on the devbox. Tracked as a GitHub issue in this repo.

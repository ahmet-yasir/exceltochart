# PDF export fonts

The whole-dashboard PDF export (Phase 7, `DashboardPdfButton.tsx`) embeds
a Turkish-capable TTF into the jsPDF VFS so that ş / ğ / ı / İ / ç / Ö / Ü
render correctly instead of as `□`.

jsPDF's built-in `helvetica` is a PDF Type 1 font with no Turkish glyphs.
The npm font ecosystem has migrated entirely to WOFF / WOFF2 and jsPDF
can't consume those, so the TTFs ship as **committed binary assets** in
this folder rather than as an npm dependency.

## Committed files

| File                          | Used as                  |
|-------------------------------|--------------------------|
| `Roboto-Regular.ttf`          | `Roboto` family, normal  |
| `Roboto_Condensed-Bold.ttf`   | `Roboto` family, bold    |

Both files cover Latin Extended-A (the Turkish characters live in that
block) and the standard Latin set, so the same pair works for both
locales (tr / en). The bold face is the Condensed variant — slightly
tighter glyph spacing than the standard Bold, but still inside the
Roboto family and visually consistent enough on the cover-page
heading + chart-page titles.

If you need to refresh them, download the latest Roboto static ZIP from
https://fonts.google.com/specimen/Roboto and replace these files with
the equivalents from the `static/` folder.

## Why these files are in git

The brief mandates zero runtime network calls (CLAUDE.md). Same-origin
fetches of bundled assets technically count, so the cleanest answer is
to inline the binaries as committed assets; Vite's `?url` import then
resolves to a hashed asset path that's served from the same static
bundle as the rest of the app.

# 0017: Copy citation and Copy alt text (E4)

- **Status:** accepted, 2026-12-12. Implements E4 (PLAN.md §15, issue #8).
- **Plan reference:** §15 E4, §8.2 (export actions), `docs/qa.md` (the waiting PowerPoint alt-text row).

## What shipped

Two entries in the editor's ⋯ menu:

- **Copy alt text** — copies the existing generated alt string
  (`News headline from {Outlet}: “{Headline}” ({date})`, highlight markers stripped) via the
  same `altText(cardContent(...))` the preview's `role="img"` label uses, so what you paste
  into Slides/PowerPoint alt text matches what screen readers announce here.
- **Copy citation…** — opens a small dialog listing the six formats; choosing one copies and
  closes, with a toast (`Copied APA 7 citation`). Formatting is pure (`core/citation.ts`)
  from the card's effective fields: plain (marker-stripped) headline, outlet, authors,
  published date, citation URL, and today's access date (BibTeX `urldate` only).

## Format decisions (the simplifications, stated)

- **APA 7**: authors inverted with initials (two joined with `&`, three or more → first author
  - `et al.`); title in sentence case (first word + after-colon capitalised; words carrying
    their own capitals — acronyms/proper names — kept). No author → title moves to the author
    position with `(year)` after it. No date → `(n.d.)`.
- **MLA 9 / Chicago**: first author inverted in full, second natural (`Roe, Jane, and John
  Smith`), three or more → first + `et al.`. MLA date is `6 Nov. 2026`; Chicago is
  author-date bibliography order. No date → the date segment is omitted.
- **Plain / Markdown**: `Authors (Year). Title. Outlet. URL`, Markdown links the title.
- **BibTeX**: `@online{key, …}` with `organization` for the outlet, bare month macros
  (`month = nov`), `urldate` = access date. Key = first author's surname + year + first
  significant title word (`roe2026council`); text fields escape `& % $ # _ { }`, the URL is
  left raw.
- All formats omit missing pieces (no author/site/date/URL) instead of printing placeholders.

## Verification

Unit tests pin every format on a full record plus no-author, two/three authors, no-date,
no-outlet/no-URL and BibTeX-escaping cases (`tests/unit/citation.test.ts`). E2E (Chromium
clipboard read-back, the suite's existing pattern) copies alt text and APA/BibTeX citations
from the real editor and reads the clipboard. Firefox/WebKit get the dialog/menu coverage via
skipping read-back, as with image copy.

## Not verified

- Clipboard behaviour in real Safari/Firefox (same manual-check status as image Copy;
  `docs/qa.md`).
- Civil-service-grade style compliance: the APA sentence-casing and ≥3-author `et al.` rules
  are deliberate simplifications (documented above), not a full CSL implementation.

# 0013: QR code on the card (E2) — local generation, white plate, scan-checked exports

- **Status:** accepted, 2026-12-11. Implements E2 (PLAN.md §15, issue #6).
- **Plan reference:** §15 E2 (uqr, SVG, white rounded plate with quiet zone, off by default).

## No external service

QR generation is local computation: the `uqr` library (added as a web dependency) encodes the
article's citation URL in the browser. Nothing is sent anywhere — no API, no image service —
which keeps the endpoint list of §1.4 unchanged. Error-correction level **M** (~15% recovery),
matrix border 0.

## Rendering

- `web/src/render/qr.ts` turns uqr's module matrix into one inline `<svg>` with a single `<path>`
  built from horizontal runs (built with the `svg()` helper; never markup strings, so the
  no-`innerHTML` rule and CSP are untouched). `shape-rendering: crispEdges` keeps modules sharp
  in exports. Empty, non-http(s) or >2048-char URLs render nothing.
- The SVG sits in the meta line's end cluster (`URL` text + plate) on a **white rounded plate**
  whose padding is the quiet zone, in card.css at `10u` of code — modules stay ≥3 px at the
  smallest logical width on any theme, including Image. The plate is `aria-hidden`: assistive
  tech already gets the URL as text.
- The toggle is the existing `style.show.qr` (off by default), exposed as a **QR code** switch
  in the Content panel section; it round-trips through URL state, last-used style and presets
  via the M10 sanitiser like every other `show` flag.
- Fitting: the taller meta row reduces the text column's room, so the existing fit pass shrinks
  the headline or hides the deck on fixed sizes rather than overflowing.

## Verification

`tests/e2e/qr.spec.ts` exports the card at 1× and 2× and decodes both PNGs back to the exact
article URL with jsQR (a test-only dev dependency, run on a blank page because the app CSP
correctly refuses injected scripts; jsQR is never shipped). Passing in Chromium, Firefox and
WebKit is strong evidence, but not a camera: a physical phone scan in a bright room remains a
manual check (owner), and a very long URL (>~700 chars) produces a dense code that will be
harder to scan at 1× — the 2× export is the reliable one there.

Bundle impact: initial JS 66.6 → 71.6 KB gzipped (uqr is statically imported by the sync
renderer), still inside the 120 KB budget enforced by `check:bundle`.

# 0012: Polish and the v1.0 criteria (M11) — evidence per PLAN.md §1.4

- **Status:** accepted, 2026-12-11. Implements M11 (PLAN.md §15, issue #4), closing v1.0.
- **Plan reference:** §1.4 (success criteria), §9.6 (keyboard/a11y), §14 (QA).

## §1.4, criterion by criterion

| Criterion                                                                        | Evidence                                                                                                                                                                                                                                                                                              | Status                                                      |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| ≥90% correct title/site/image/date and ≥80% usable logo on the live smoke corpus | Not re-measured against the deployed proxy in the M11 session (owner deferred live runs in M8/M9 and live-tested the results instead, reporting them working). `npm run smoke` and the weekly `smoke.yml` remain the instrument; `registry:check --local` verified all 35 registry logos/feeds in M8. | **Not re-verified by measurement** — the one open §1.4 item |
| Copy works in desktop Chrome, Safari, Firefox                                    | `export.spec.ts` runs in all three engines (Chromium reads the clipboard back; Firefox/WebKit assert success-or-fallback-dialog). Real-Safari clipboard remains a manual row in `docs/qa.md`; the owner live-tested each deployment through M10.                                                      | Automated ✔, manual rows open                               |
| Initial JS ≤120 KB gzipped                                                       | **66.6 KB** after M11 (below). Guarded by `npm run check:bundle` (`scripts/check-bundle.ts`), wired into CI after the build step.                                                                                                                                                                     | ✔                                                           |
| Lighthouse Performance & Accessibility ≥95 (landing)                             | Local run 2026-12-11 against the built preview (headless Chrome shell): **Performance 98, Accessibility 100**, no failed binary audits. Lab data on localhost, not field data.                                                                                                                        | ✔ (lab)                                                     |
| Only documented endpoints (proxy, HN API, archive.org), optional ones switchable | Unchanged since M9: proxy + `hacker-news.firebaseio.com` + `archive.org`, all in `web/csp.ts` and the README privacy table; Wayback/feed-discovery/Google-favicon are Settings toggles. M10 added no endpoints (history and presets are local-only).                                                  | ✔                                                           |

## The bundle fix

The capture library (`@zumer/snapdom`, ~99 KB gzipped) was statically imported by
`export/capture.ts`, so Vite preloaded it on the landing page even though nothing captures
there. It is now loaded with a dynamic `import()` on first capture — the landing page ships
66.6 KB, and the editor pays for snapdom only when an export (or the M10 history thumbnail)
first needs it. This amends ADR 0001's loading, not its library choice.

## Accessibility fixes from the axe audits

`tests/e2e/accessibility.spec.ts` (axe via `@axe-core/playwright`) audits the landing page,
the editor with all panel sections open, the blocked empty state, and the Settings, help and
manual dialogs — zero violations in Chromium, Firefox and WebKit. The audit found and fixed:

- `--text-subtle` failed contrast (3.5:1) → raised to `#8f8f9a` (≥4.5:1 on the app background).
- The landing view had no `<main>` landmark → the landing root is now `<main>`.
- The editor had no `<h1>` (the visible one lives on the hidden landing view) → a visually
  hidden `<h1>` in the topbar `<header>`.

## Copy and empty states

Apostrophes in user-facing prose are unified to the curly form already used in the Settings
dialog and notices (error messages, blocked-state banner, bookmarklet dialog, presets errors).
Empty states were re-checked against §9.5: blocked (banner + three actions), partial (banner +
Add image), no-image (status note), proxy-down (inline message), no recents (section hidden),
no presets (hint text). British spellings (Centre, Greyscale) were already consistent.

## i18n

`tests/e2e/i18n.spec.ts` runs four fixtures through the full pipeline (mocked proxy → editor):
Arabic and Hebrew (RTL direction on the card, exact headline text), Japanese (CJK headline),
and the Italian ISO-8859-1 page (charset decoding, `Città…` intact). The dev gallery already
rendered the RTL fixtures; this covers extraction and direction in the real editor.

## Not verified

- The live smoke percentages (first row) — needs a deployed-proxy run the owner has so far
  chosen to substitute with live testing.
- Real Safari clipboard and VoiceOver behaviour (`docs/qa.md` rows remain, honestly unticked).
- Lighthouse beyond the local lab run (no PageSpeed Insights field run).

# 0010: Feed and Wayback fallbacks (M9) — orchestration, merging, settings

- **Status:** accepted, 2026-12-11. Implements M9 (PLAN.md §15, issue #2).
- **Plan reference:** §5.8 (fallbacks), §9.5 (partial-state copy), §10 (settings storage).

## Orchestration

- Fallbacks run when the direct page is **blocked, has no structured title, or scores below 0.6**
  quality — the same conditions that make the model `partial`/`blocked` in `buildModel`.
- Outlets the registry marks `fetch: "blocked"` start fallbacks **in parallel** with the direct
  fetch, using registry feeds and Wayback (the only sources known before the page arrives). If
  that produces nothing, a second pass tries feeds the page itself declares, then homepage
  discovery. A discarded parallel outcome is harmless: the fallback promise never rejects.
- Every fallback request carries the 6 s timeout from §5.8. Feed and Wayback extractions merge
  with the direct one by concatenating candidates and re-ranking each field (agreement bonus
  included, Wayback scores already scaled ×0.9). Provenance lists only sources that contributed
  a title; the card is `partial` with a note naming the sources ("Economy Weekly blocks
  automated reading. We used its RSS feed."). When nothing is found, the M6 blocked state stands.
- Feed matching (`core/feeds.ts`) compares scheme-, www-, query-, fragment- and
  trailing-slash-insensitively against item `link`/`guid` URLs, then falls back to a GUID token
  (UUID or long dash/hex run) appearing in the article URL — the FT pattern from §5.8. RSS 2.0,
  Atom and RDF items are parsed by local name; description HTML is stripped.
- Wayback: the availability API is called directly from the browser (it sends CORS headers;
  `archive.org` joined `connect-src` in `web/csp.ts`), the `id_` snapshot is read through the
  proxy and extracted at 0.9× scores. The snapshot timestamp rides on `model.extras.wayback` so
  a failed image can retry through the `im_` form (§5.8).

## Settings land early, minimally

The privacy toggles are in M9's scope but their storage (`ncm.v1.settings`) belongs to M10's
persistence work. So `state/persist.ts` lands now with settings only — defaults per §17
(Archive on, homepage discovery on, Google favicon off) — and a Settings dialog (landing-page
link and editor gear). M10 extends the same module with style, presets and history rather than
replacing it. The toggles feed `PipelineOptions` (`wayback`, `feedDiscovery`, `googleFavicon`)
in `ui/app.ts`.

## Not verified

The M9 acceptance line — live Economist, NYT and FT URLs producing partial cards from the
deployed proxy with no bookmarklet — was not run against the deployed proxy in this session.
Coverage here is fixture/unit tests (RSS, Atom, RDF and GUID matching; registry-feed rescue;
homepage discovery on/off; Wayback rescue and its toggle; healthy-page precedence) plus one
Playwright flow with a mocked proxy. The registry gaps from ADR 0009 carry over: the Washington
Post has no entry, and Reuters is not flagged `blocked` and has no registry feed.

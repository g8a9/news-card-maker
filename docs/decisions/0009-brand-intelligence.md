# 0009: Brand intelligence (M8) — how the pieces fit together

- **Status:** accepted, 2026-12-11. Implements M8 (PLAN.md §15, issue #1).
- **Plan reference:** §6 (brand), §3.2 step 7 (enrichment), §5.5 (image rewrites).

## What landed

- **Header logos** (`core/extract/dom.ts`, §6.2): scope is the first
  `header`/`[role=banner]`/`#header`/`.header`/`.masthead`/`.site-header`/`nav`, else the first
  ~150 body elements. Signals are scored (logo-ish attributes, homepage link, site-name label,
  early position, negative attribute patterns), declared heights under 16 px are rejected, and
  the no-header fallback skips `article`/`main` subtrees — page chrome only, so a hero photo on a
  headerless page is never a logo candidate (a fixture caught that). Score is `0.8 × signal`.
- **Inline SVG serialisation** (§6.2): `<use>` targets inlined into a `<defs>`, scripts,
  `foreignObject`, `on*` handlers, external references and `@import` styles stripped, explicit
  width/height set from the viewBox, 100 KB cap. The candidate travels as a `data:` URL plus
  `svgMarkup`, and the loader bypasses the proxy for `data:` URLs. Serialisation degrades to
  "no candidate" when `XMLSerializer` is unavailable (Node tooling sets the global from jsdom in
  `scripts/smoke.ts`/`inspect.ts`; browsers always have it) rather than failing extraction.
- **Logo analysis** (§6.3): `analyseLogo` in `brand/logo.ts` draws at most 256 px and reports alpha
  coverage, an opaque-background colour (corners alike within RGB distance 12, roughly ΔE < 5),
  top-3 k-means colours, monochrome share, mean foreground luminance, bucket entropy and the
  significant-cluster count. Photo-like candidates (more than 6 significant clusters and entropy
  above 5.5) are rejected; the size/shape rules from M2 stay. Validation is sequential — at most
  four attempts, stopping once a wordmark and an icon have passed (previously the top four were
  loaded in parallel). A tainted canvas still means "valid, colours unknown".
- **Manifest enrichment** (§6.5): the pipeline fetches the manifest through the proxy during the
  enrichment step, before logo validation, so its largest `purpose: any` icon ≥192 px competes as
  a 0.6 logo candidate and `theme_color` (0.8) / `background_color` (0.5) re-rank against the
  page colour candidates (kept on the model as `brand.colors`). Neutral manifest colours become
  paper hints. Failures are silent; a 6 s timeout applies.
- **Brand colour fallbacks** (§6.5): when no page/manifest colour survives, the loaded logo's
  dominant non-neutral colour (0.6), then the featured image's most vibrant cluster (0.3), fills
  `brand.color`, and the image palette merges into `brand.palette` (accent swatches).
- **Image palette and theme** (§6.6): `brand/palette.ts` clusters samples with a deterministic
  farthest-point k-means (shared by logo analysis and the 64×64 image thumbnail). The Image
  theme derives its background from the darkest muted cluster (L clamped 0.18–0.28, chroma ≤
  0.06), ink `#F7F7F8`, and the most vibrant cluster raised to 4.5 contrast; with no palette it
  falls back to the Dark tokens exactly as before.
- **Google favicon candidate** (§6.2): exists in the extractor behind `googleFavicon` (pipeline
  option, default off). The user-facing privacy toggle arrives with the settings persistence in
  M10; until then no UI can enable it.
- **`imageRewrites`**: the mechanism existed from M2; BBC now uses it
  (`/ace/branded_news/` → `/ace/standard/`, PLAN.md §5.5).

## Registry (35 outlets)

The v1.0 seed adds 24 outlets to the MVP ten plus Reddit. Entries were harvested on 2026-12-11 by
fetching each homepage through a local proxy and running the real extractor, then verified with
`npm run registry:check -- --local` (every logo and feed loads). Notes:

- **The Washington Post is omitted**: its server resets connections from the probed network
  (the same behaviour recorded in Appendix A), so no logo URL could be verified. Add it when one
  can be checked.
- **Reuters** is not flagged `fetch: "blocked"` (it is not in the §6.1 blocked six and no feed
  URL could be verified); its homepage answered 401 from the probed network.
- MIT Technology Review's manifest glyph returns 404 upstream; the registry uses the multi-size
  favicon its homepage actually declares. AP's advertised RSS answered 401, so AP has no feed.
- WSJ and Le Monde join Economist/FT/NYT as `fetch: "blocked"`, each with a verified feed.

## Not verified

The M8 acceptance line "at least 80% of the smoke corpus has a usable logo" was not re-measured
with a live smoke run in this session (no deployed-proxy smoke); logo quality on article pages is
covered by fixtures, the harvested homepage candidates above, and `registry:check --local`. Real
Safari stays unverified as before (docs/qa.md).

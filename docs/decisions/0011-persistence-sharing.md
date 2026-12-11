# 0011: Persistence and sharing (M10) — URL state, styles, presets, history

- **Status:** accepted, 2026-12-11. Implements M10 (PLAN.md §15, issue #3); extends ADR 0010's
  early settings slice. Plan reference: §10.
- **Storage keys (all local, all try/catch-wrapped):** `ncm.v1.settings` (M9),
  `ncm.v1.style` (last-used), `ncm.v1.presets`, plus IndexedDB database `ncm`, store `history`.

## URL state (`#s=`)

- The payload is base64url(UTF-8 JSON): `{ v: 1, …styleDiff, t?: textOverrides }`, where the diff
  holds whole top-level style sub-objects that differ from the factory defaults (`autoShown` is
  transient and never shared). Written with `history.replaceState`, debounced 400 ms alongside
  `?url=`, and only for link cards — a pasted/bookmarklet/manual card cannot be reloaded from an
  address, so its style is remembered locally instead.
- **Exact restore:** a shared style is applied verbatim on that load, bypassing the per-outlet
  defaults in `styleForNewCard` (a shared card must not drift). Text overrides (headline,
  subtitle, kicker, outlet name, authors) are re-applied over the freshly extracted fields.
  The chosen image/logo are _not_ shared: they are re-derived on reload, which may pick
  differently if the page changed (recorded gap vs "exact").
- **Untrusted input:** decoding sanitises every field (`state/share.ts`) and re-pads the base64
  before `atob` (Safari/WebKit reject unpadded input that Chromium/Firefox forgive): enum whitelists,
  numeric clamps, colour/frame-value patterns, unknown keys ignored, wrong `v` rejected. The
  same sanitiser guards the stored style, presets and imported files. Overrides are dropped —
  never truncated — when a field exceeds 1000 chars or the set exceeds 1 KB (§10), so a shared
  card never silently changes words.
- **Copy link** builds the URL from current state synchronously, so it is complete even inside
  the 400 ms debounce.

## Last-used style and presets

- `ncm.v1.style` saves (sanitised) on the same debounce as the URL sync, for every editing
  session, and seeds the store on boot when no `#s=` is present.
- Presets live in a **Presets** panel section (below Export): save the current style under a
  name (same name replaces), apply, delete, export all as `{ v: 1, presets: [...] }` JSON and
  import such a file (merge, same-name replaces; a single-preset file is also accepted). At
  most 50 presets; names trimmed to 60 chars. Applying a preset sets the style exactly.

## History (IndexedDB)

- One entry per finished **link** card: `{ url, title, siteName, date, style, overrides,
  thumbnail (400 px PNG capture), createdAt }`, newest first, capped at 30 with same-URL
  refresh (`state/history.ts`; list logic is pure and unit-tested, the wrapper is covered by
  Playwright). Fetched HTML is never stored. At the IndexedDB boundary the thumbnail is stored
  as ArrayBuffer + MIME type and converted back to Blob on read: Safari/WebKit refuse Blob
  values in IndexedDB (`UnknownError`, reproduced in Playwright's WebKit), which would silently
  lose the whole entry's thumbnail.
- The entry is written when loading finishes, then **kept in step with later edits**: style and
  text changes update it (debounced 1.2 s, flushed on New and on tab-hide). Thumbnails also
  arrive in stages (the entry must not wait on snapdom, which is slow on Safari/WebKit): a
  canvas-resized featured image lands first, then a whole-card capture replaces it if it
  finishes within 6 s while the card is still on stage. Reopening a recent applies its style and overrides through the
  same shared-state path as a link, and refreshes its position.
- Landing-page recents render thumbnails, title and outlet/date, with **Clear history**. The
  landing refreshes when a load finishes or an entry updates after it is already visible
  (`ncm-history-changed`).

## Not verified

- Real Safari (clipboard behaviour unchanged; thumbnail capture uses the same snapdom path as
  export). Live reload against a page whose image/logo candidates changed since sharing — the
  re-derivation gap above. History thumbnails for manual/paste/bookmarklet cards: deliberately
  not recorded (no reloadable URL).

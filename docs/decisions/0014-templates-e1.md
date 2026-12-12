# 0014: Hero, Browser and Strip templates (E1)

- **Status:** accepted, 2026-12-11. Implements E1 (PLAN.md §15, issue #5; specs in §7.2).
- **Plan reference:** §7.2 (template specs), §7.4 (fitting).

All six `TemplateId`s now render. The three new templates reuse the shared parts (masthead,
kicker, headline, deck, meta, media, QR plate) and the `--u` sizing, themes and fitting.

## Hero

- Full-bleed image (the whole card in fixed sizes; a 62%-of-width image block in auto), white
  text bottom-start, logo top-start. The scrim is the specified bottom gradient
  (`transparent → rgba(0,0,0,.82)` over the bottom 65% — a `linear-gradient` background, not a
  mask/filter, so it exports reliably), plus a slim top gradient: the specified white logo is
  illegible over bright skies without it.
- The logo is forced mono-white via the existing `recolorLogo` (new `assets.logoWhiteSrc`),
  except opaque-backed logos, which keep their original treatment rather than becoming a
  white slab. Monogram tiles keep the accent background; the site name goes white.
- **No-image fallback:** a solid dark field (`#141416`) replaces the image so the white text
  works on every theme. This deviates from a strict reading of the spec (which assumes an
  image); the alternative — theme-ink text on a light card — would not be a Hero at all.
- **Fitting in auto height:** a Hero card's height comes from the image block, not the text,
  so `fitCard` treats auto Hero like a fixed card (searching down from the auto headline size,
  dropping deck/kicker/authors as usual). Without this, long headlines clipped at the card top.

## Browser

- The Classic arrangement verbatim inside a window wrapper, topped by chrome: three 1.1u
  traffic-light dots and an address pill (lock icon, favicon-or-letter tile, clean URL in mono).
  §7.2's "3u bar" is read as the pill height (3.2u) within a ~6u chrome strip.
- In fixed sizes the image block gives up the chrome's height, so the text column keeps exactly
  the room it has in Classic (the gallery's long/German fixtures overflow at 16:9 otherwise).

## Strip

- One citation row: 8u outlet tile (logo contained, or monogram letter), `site · date` over the
  headline (2.6u, clamped to two lines, still scaled by the headline-size slider via `--hu`),
  and the optional 16u×9u thumbnail. ~15u tall in auto height.
- Kicker, subtitle, authors, the printed URL and the QR plate are **not** rendered in Strip —
  it is a footer citation, and the meta line's job is done by `site · date`. The QR toggle
  therefore has no effect in this template (documented deviation; a footer QR would not scan
  at footer sizes anyway).

## Gallery and snapshots

- The dev gallery matrix grows to 6 templates × 5 themes × 9 sizes (+ edge fixtures, ~600
  cards). Mounting now runs through a 6-worker pool in `dev/gallery.ts`: sequential mounting
  timed out Firefox/WebKit (each card awaits image/logo preparation).
- Visual baselines: 30 new Chromium/darwin PNGs (hero/browser/strip × 5 themes × auto/16:9);
  existing baselines unchanged. Other platforms skip until baselines are generated there
  (the pre-existing policy in `visual.spec.ts`).

## Not verified

- Eyeball review of the new looks beyond the snapshot/galleries (owner's live test).
- Hero over very bright photography: the top scrim helps, but a near-white sky behind a white
  wordmark can still be low-contrast; the mono-white logo is the spec's choice.

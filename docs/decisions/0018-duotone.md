# 0018: Duotone image filter (E5) — brand ramp baked on canvas

- **Status:** accepted, 2026-12-12. Implements E5 (PLAN.md §15, issue #9).
- **Plan reference:** §8.4 (image effects baked, never CSS filters), §15 E5.

## What shipped

The Style panel's **Image filter** gains **Duotone**. The featured image is baked on a canvas
(like Greyscale/Dim, cached per source + colours) by mapping each pixel's Rec.709 luminance
onto a two-colour ramp derived from the card's resolved accent (user swatch or brand colour,
via the theme tokens):

- **shadow** = accent darkened to 45% (`#052962` → `#02122c`)
- **highlight** = accent whitened 88% toward white (`#052962` → `#e1e5ec`)

Pure helpers (`duotoneColorsFor`, `duotonePixel` in `brand/imagefx.ts`) carry the unit tests;
`bakeDuotone` is the canvas consumer. Because the ramp comes from the theme's accent, picking
an accent swatch re-tints the duotone, and every theme (including Image/Mono interactions:
an explicit Duotone wins over Mono's implicit greyscale) works unchanged. No CSS filter is
involved, so exports match the preview exactly (AGENTS.md card rules).

## Verification

Unit: ramp derivation and pixel interpolation (black→shadow, white→highlight, luminance
weights, blue-dominant ordering for a blue brand). E2E: selecting Duotone swaps the stage
image to the baked JPEG data URL in Chromium, Firefox and WebKit. The gallery/visual matrices
use filter `none` and are unaffected.

## Not verified

- Aesthetic judgement per brand colour (owner's eyeball on the live build): very light brands
  produce a pale duotone whose shadows stay light; the 45% darkening bounds that, it does not
  eliminate it.

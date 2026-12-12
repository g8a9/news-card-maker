# 0015: The `--u` unit is anchored to the design width, not the card width

- **Status:** accepted, 2026-12-11 (owner request). Amends PLAN.md §7.1.
- **Plan reference:** §7.1 (`--u`), §7.3 (sizes), §10 (`CardStyle.size`).

## Problem

`--u` was `width / 100`, so every dimension in the card scaled with the chosen width.
Changing the width (the Auto-mode slider, 600–2000) was a pure zoom: fonts, padding and
image blocks all grew/shrank in proportion, the aspect ratio never changed, and text never
rewrapped. That is not what a width control is expected to do.

## Decision

`--u` is anchored to the 1200 design width: **12px at every card width**. Width now behaves
like a responsive canvas:

- Narrower card → same font sizes, fewer characters per line, taller card (auto height),
  headline re-balances over more lines.
- Wider card → same fonts, more per line, shorter card.
- The fixed presets at 1080 wide (1:1, 4:5, 9:16) get the 1200 metrics (+11% relative to
  before); the fitter absorbs the difference in fixed sizes.

## Trade-offs

- Very large custom sizes (e.g. 4000×3000) no longer scale the typography up proportionally:
  the layout stays at design scale and the headline fit caps at the template maximum, so such
  cards have more whitespace. The export scale (1–4×) still controls output resolution, and
  every shipped preset (1080–1200 wide) is unaffected in feel.
- Visual baselines are unchanged (auto and 16:9 are both 1200 wide, where anchored and
  proportional units coincide); the dev gallery re-verifies the 1080 presets.

## Verification

Unit: `--u` is 12px at widths 600, 1080 and 1200. E2E: dragging the Width slider to 600
keeps `--u` at 12px while the headline's layout height grows (more lines). Gallery overflow
matrix re-run clean in all three engines.

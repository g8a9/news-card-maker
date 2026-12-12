# 0016: Headline highlighting (E3) — `==text==` marker highlights

- **Status:** accepted, 2026-12-12. Implements E3 (PLAN.md §15, issue #7).
- **Plan reference:** §15 E3, AGENTS.md rule 4 (safe rendering).

## Behaviour

- Typing `==text==` in the headline field renders that phrase as a marker highlight on the
  card, in every template that shows the headline (including Strip). The markers stay in the
  field value — and therefore in URL state, presets and history — so they travel with the card.
- Parsing (`render/highlight.ts`) is pure text splitting: first `==` opens, next `==` closes;
  empty pairs and unmatched `==` stay literal. Segments become text nodes or `<mark>` elements
  via `h()` — the headline is never parsed as markup.
- Styling is a solid accent block with the theme's `--accent-ink` (guaranteed contrast against
  the accent by the theme builder), small radius and padding, `box-decoration-break: clone` so
  multi-line highlights wrap cleanly. Solid (not translucent) keeps contrast on every theme —
  including Brand, where the accent is contrast-adjusted against the card background — and
  exports identically everywhere. It is a background, not a blend/filter, per the card rules.
- Alt text uses the plain headline (`plainHeadline`), so screen readers and pasted alt text
  never read the `==` markers.
- Fitting needs no special case: marks are inline in the headline, so the fitter measures the
  highlighted layout (padding can add a little width; the binary search absorbs it).

## The Highlight button

Next to the headline field (always visible, unlike the conditional reset/alternatives extras):
wraps the selected text in `==…==`; with no selection it wraps the word at the caret; clicking
again on the still-selected, already-wrapped text unwraps it. Selection is moved inside the
markers after wrapping so a second click toggles off.

## Not verified

- Print/projector legibility of the accent block is theme-dependent by design (accent varies);
  the screenshot baselines cover the standard fixture in all themes through the gallery, and
  `docs/qa.md` remains the place for a real-laptop eyeball check.

// Hero: full-bleed image, white text over a bottom scrim, mono-white logo top-start (§7.2).
// Without an image the card falls back to a solid dark field so the white text stays readable
// on every theme (see ADR 0014). A slim top scrim (in card.css) keeps the white logo legible
// over bright skies; the bottom gradient is the specified one (transparent → rgba(0,0,0,.82)
// over the bottom 65%).
import { h } from '../h.ts';
import type { Template } from './types.ts';

export const hero: Template = {
  id: 'hero',
  headline: { autoU: 4.6, minU: 2.6, maxU: 5.6 },
  build({ card, parts, size, hasImage }) {
    // Auto height follows a generous image block; fixed sizes let the image fill the card
    // (CSS), so the variable only matters in auto mode.
    const mediaHeight = size.height === null ? size.width * 0.62 : size.height;
    card.style.setProperty('--media-h', `${mediaHeight}px`);
    card.append(
      hasImage && parts.media
        ? parts.media
        : h('div', { class: 'nc-hero-empty', 'aria-hidden': 'true' }),
      h('div', { class: 'nc-hero-scrim', 'aria-hidden': 'true' }),
      ...(parts.masthead ? [h('div', { class: 'nc-hero-top' }, parts.masthead)] : []),
      h(
        'div',
        { class: 'nc-body nc-hero-body' },
        h('div', { class: 'nc-text' }, parts.kicker, parts.headline, parts.deck),
        parts.meta,
      ),
    );
  },
};

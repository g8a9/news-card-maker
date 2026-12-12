// Strip: a compact citation row for slide footers (§7.2) — outlet icon (8u), site · date over a
// two-line headline, optional 16u×9u thumbnail at the end. Kicker, subtitle, authors and the QR
// plate are not part of the strip; the row stays within 14–18u tall in auto height.
import { monogramLetter } from '../../brand/logo.ts';
import { effective } from '../../core/types.ts';
import { h, isSafeUrl } from '../h.ts';
import type { Template } from './types.ts';

function hostFallback(citeUrl: string): string {
  try {
    return new URL(citeUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export const strip: Template = {
  id: 'strip',
  headline: { autoU: 2.6, minU: 2, maxU: 2.6 },
  build({ card, parts, article, style, content, assets, hasImage }) {
    const name = content.siteName ?? hostFallback(article.citeUrl);
    const logo = effective(article.fields.logo);
    const iconSrc = assets.logoSrc ?? logo?.objectUrl ?? null;
    const icon = !style.show.logo
      ? null
      : iconSrc && isSafeUrl(iconSrc)
        ? h('img', { class: 'nc-strip-icon-img', src: iconSrc, alt: '', decoding: 'sync' })
        : h(
            'span',
            { class: 'nc-strip-icon-letter', 'aria-hidden': 'true' },
            monogramLetter(name || 'N'),
          );
    const tile = style.show.logo
      ? h('div', { class: 'nc-strip-icon', 'aria-hidden': 'true' }, icon)
      : null;

    const metaBits = [content.siteName, content.date].filter((x): x is string => !!x);
    const textCol = h(
      'div',
      { class: 'nc-strip-text' },
      metaBits.length > 0 ? h('p', { class: 'nc-strip-meta' }, metaBits.join(' · ')) : null,
      parts.headline,
    );
    card.append(
      h('div', { class: 'nc-strip' }, tile, textCol, hasImage && parts.media ? parts.media : null),
    );
  },
};

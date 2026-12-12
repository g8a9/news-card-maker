// Browser: window chrome (traffic-light dots + address pill with lock, favicon and clean URL)
// wrapped around the Classic content (§7.2). The Classic arrangement is reused verbatim inside
// the window, so fitting and themes behave exactly as in Classic.
import { monogramLetter } from '../../brand/logo.ts';
import { effective } from '../../core/types.ts';
import { displayUrl } from '../../core/url.ts';
import { h, isSafeUrl, svg } from '../h.ts';
import { classic } from './classic.ts';
import type { Template, TemplateContext } from './types.ts';

function lockIcon(): SVGElement {
  return svg(
    'svg',
    {
      class: 'nc-chrome-lock',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    svg('rect', { x: 5, y: 11, width: 14, height: 9, rx: 2 }),
    svg('path', { d: 'M8 11V8a4 4 0 0 1 8 0v3' }),
  );
}

function chrome(ctx: TemplateContext): HTMLElement {
  const { article, assets, content, style } = ctx;
  const logo = effective(article.fields.logo);
  const faviconSrc = assets.logoSrc ?? logo?.objectUrl ?? null;
  const favicon =
    style.show.logo && faviconSrc && isSafeUrl(faviconSrc)
      ? h('img', { class: 'nc-chrome-fav', src: faviconSrc, alt: '', decoding: 'sync' })
      : style.show.logo && content.siteName
        ? h(
            'span',
            { class: 'nc-chrome-fav-tile', 'aria-hidden': 'true' },
            monogramLetter(content.siteName),
          )
        : null;
  const address = article.citeUrl ? displayUrl(article.citeUrl, 'clean') : (content.siteName ?? '');
  return h(
    'div',
    { class: 'nc-chrome', 'aria-hidden': 'true' },
    h(
      'span',
      { class: 'nc-chrome-dots' },
      h('span', { class: 'nc-chrome-dot nc-dot-r' }),
      h('span', { class: 'nc-chrome-dot nc-dot-y' }),
      h('span', { class: 'nc-chrome-dot nc-dot-g' }),
    ),
    h(
      'span',
      { class: 'nc-chrome-pill' },
      lockIcon(),
      favicon,
      h('span', { class: 'nc-chrome-url' }, address),
    ),
  );
}

export const browser: Template = {
  id: 'browser',
  headline: { autoU: 4.4, minU: 2.8, maxU: 5.2 },
  build(ctx) {
    const windowEl = h('div', { class: 'nc-browser-window' });
    classic.build({ ...ctx, card: windowEl });
    // The chrome bar (~6u) comes out of the image block in fixed sizes, so the text keeps the
    // same room it would have in plain Classic (the gallery's long/german fixtures overflow
    // at 16:9 otherwise).
    if (ctx.size.height !== null) {
      const mediaH = Number.parseFloat(windowEl.style.getPropertyValue('--media-h'));
      if (Number.isFinite(mediaH)) {
        const chromePx = 6 * 12; // chrome is ~6u tall; u is anchored at 12px (ADR 0015)
        windowEl.style.setProperty('--media-h', `${Math.max(96, mediaH - chromePx)}px`);
      }
    }
    windowEl.prepend(chrome(ctx));
    ctx.card.append(windowEl);
  },
};

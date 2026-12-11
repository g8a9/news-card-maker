// Header logo extraction and SVG serialisation (PLAN.md §6.2, M8).
import { describe, expect, it } from 'vitest';
import { collectHeaderLogos, serialiseSvg } from '../../src/core/extract/dom.ts';
import { extract } from '../../src/core/extract/index.ts';
import { NOW, parseHtml } from './helpers.ts';

const PAGE = 'https://www.example.com/news/story';
const run = (html: string) => extract(parseHtml(html), { pageUrl: PAGE, inputUrl: PAGE, now: NOW });
const page = (body: string, head = '') =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Story · Example News</title>${head}</head><body>${body}</body></html>`;

describe('collectHeaderLogos (§6.2)', () => {
  it('finds a header <img> logo linked to the homepage', () => {
    const doc = parseHtml(
      page(
        '<header><a href="/"><img class="site-logo" alt="Example News" src="/assets/masthead.svg" width="240" height="72"></a></header>',
      ),
    );
    const logos = collectHeaderLogos(doc, PAGE, 'Example News');
    expect(logos).toHaveLength(1);
    expect(logos[0]?.url).toBe('https://www.example.com/assets/masthead.svg');
    expect(logos[0]?.kind).toBe('wordmark');
    expect(logos[0]?.signal).toBe(1);
  });

  it('rejects header distractors with negative signals', () => {
    const doc = parseHtml(
      page(
        '<header><a href="https://facebook.com/example"><img class="social-icon" src="/icons/fb.png" width="32" height="32"></a>' +
          '<img class="site-logo" src="/assets/masthead.svg" width="240" height="72"></header>',
      ),
    );
    const logos = collectHeaderLogos(doc, PAGE);
    expect(logos.map((l) => l.url)).toEqual(['https://www.example.com/assets/masthead.svg']);
  });

  it('rejects logos declared under 16 px tall', () => {
    const doc = parseHtml(
      page('<header><img class="logo" src="/assets/tiny.svg" width="48" height="12"></header>'),
    );
    expect(collectHeaderLogos(doc, PAGE)).toEqual([]);
  });

  it('does not mistake an article photo for a logo in the no-header fallback', () => {
    const e = run(
      page(
        '<article><img src="/media/bridge.jpg" width="1200" height="800" alt="Bridge"></article>',
      ),
    );
    expect(e.logos.map((l) => l.value.url)).not.toContain(
      'https://www.example.com/media/bridge.jpg',
    );
  });

  it('still finds header bits a bookmarklet placed at the top of its synthetic body', () => {
    const doc = parseHtml(
      page('<img class="header-logo" src="/assets/masthead.svg" width="240" height="72">'),
    );
    expect(collectHeaderLogos(doc, PAGE).map((l) => l.url)).toEqual([
      'https://www.example.com/assets/masthead.svg',
    ]);
  });
});

describe('serialiseSvg (§6.2)', () => {
  const svgBody =
    '<svg width="0" height="0" style="display:none"><symbol id="word"><text>Example</text></symbol></svg>' +
    '<header><a href="/"><svg class="brand-logo" viewBox="0 0 200 60" onclick="evil()">' +
    '<use href="#word"></use><script>alert(1)</script></svg></a></header>';

  it('inlines <use> targets, sets dimensions from the viewBox and strips active content', () => {
    const doc = parseHtml(page(svgBody));
    const el = doc.querySelector('header svg');
    expect(el).not.toBeNull();
    const out = serialiseSvg(el as Element, doc);
    expect(out?.width).toBe(200);
    expect(out?.height).toBe(60);
    expect(out?.markup).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(out?.markup).toContain('width="200"');
    expect(out?.markup).toContain('<text>Example</text>');
    expect(out?.markup).not.toContain('<script');
    expect(out?.markup).not.toContain('onclick');
  });

  it('becomes a data-URL candidate in extract(), ranked above a JSON-LD logo', () => {
    const ld =
      '<script type="application/ld+json">' +
      JSON.stringify({
        '@type': 'NewsArticle',
        headline: 'A story',
        publisher: {
          '@type': 'Organization',
          name: 'Example News',
          logo: {
            '@type': 'ImageObject',
            url: 'https://www.example.com/ld-logo.png',
            width: 600,
            height: 200,
          },
        },
      }) +
      '</script>';
    const e = run(page(svgBody, ld));
    const header = e.logos.find((l) => l.note === 'header');
    expect(header?.source).toBe('html');
    expect(header?.score).toBe(0.8);
    expect(header?.value.svgMarkup).toContain('<svg');
    expect(header?.value.url.startsWith('data:image/svg+xml')).toBe(true);
    expect(e.logos[0]).toBe(header);
  });

  it('rejects an SVG with no viewBox and no dimensions', () => {
    const doc = parseHtml(
      page('<header><svg class="logo"><rect width="10" height="10"/></svg></header>'),
    );
    const el = doc.querySelector('header svg') as Element;
    expect(serialiseSvg(el, doc)).toBeNull();
    expect(collectHeaderLogos(doc, PAGE)).toEqual([]);
  });
});

describe('google favicon fallback (§6.2)', () => {
  it('is absent by default and present at 0.25 when opted in', () => {
    const html = page('<p>Story text</p>');
    const off = run(html);
    expect(off.logos.some((l) => l.note === 'google-favicon')).toBe(false);

    const on = extract(parseHtml(html), {
      pageUrl: PAGE,
      inputUrl: PAGE,
      now: NOW,
      googleFavicon: true,
    });
    const favicon = on.logos.find((l) => l.note === 'google-favicon');
    expect(favicon?.score).toBe(0.25);
    expect(favicon?.value.url).toContain('google.com/s2/favicons?domain=www.example.com');
  });
});

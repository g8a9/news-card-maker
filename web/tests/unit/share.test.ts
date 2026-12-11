// URL share state (PLAN.md §10, M10): encode/decode round-trips and hostile-input sanitising.
import { describe, expect, it } from 'vitest';
import type { ArticleModel } from '../../src/core/types.ts';
import { defaultStyle } from '../../src/render/style.ts';
import {
  decodeShare,
  encodeShare,
  extractOverrides,
  sanitiseStyle,
  shareFromHash,
} from '../../src/state/share.ts';

const modifiedStyle = () => {
  const s = defaultStyle();
  s.theme = 'dark';
  s.template = 'split';
  s.size = { preset: '16:9', width: 1200, height: 675 };
  s.accent = '#B3402A';
  s.headlineScale = 1.15;
  s.show.kicker = true;
  s.show.qr = false;
  s.frame.enabled = true;
  s.export.format = 'jpeg';
  return s;
};

describe('encodeShare / decodeShare', () => {
  it('round-trips a modified style exactly', () => {
    const style = modifiedStyle();
    const decoded = decodeShare(encodeShare(style));
    expect(decoded?.style).toEqual(style);
    expect(decoded?.overrides).toEqual({});
  });

  it('round-trips the default style', () => {
    expect(decodeShare(encodeShare(defaultStyle()))?.style).toEqual(defaultStyle());
  });

  it('round-trips text overrides, including non-ASCII', () => {
    const decoded = decodeShare(
      encodeShare(modifiedStyle(), {
        title: 'Il tram arriva — finalmente! 🚃',
        description: 'Una decisione storica.',
        authors: ['Ada Bianchi', 'Luca Verdi'],
      }),
    );
    expect(decoded?.overrides).toEqual({
      title: 'Il tram arriva — finalmente! 🚃',
      description: 'Una decisione storica.',
      authors: ['Ada Bianchi', 'Luca Verdi'],
    });
  });

  it('drops overrides over 1 KB but keeps the style', () => {
    const decoded = decodeShare(encodeShare(modifiedStyle(), { title: 'x'.repeat(2000) }));
    expect(decoded?.style.theme).toBe('dark');
    expect(decoded?.overrides).toEqual({});
  });

  it('returns null for garbage, wrong versions and empty input', () => {
    expect(decodeShare('')).toBeNull();
    expect(decodeShare('!!!not-base64!!!')).toBeNull();
    expect(decodeShare('aGVsbG8')).toBeNull(); // "hello", valid base64, not JSON
    const v2 = btoa(JSON.stringify({ v: 2, theme: 'dark' }))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '');
    expect(decodeShare(v2)).toBeNull();
  });

  it('shareFromHash picks the #s= payload out of a hash', () => {
    expect(shareFromHash('#s=abc-DEF_123')).toBe('abc-DEF_123');
    expect(shareFromHash('#bm=xyz')).toBeNull();
    expect(shareFromHash('')).toBeNull();
    expect(shareFromHash('#s=')).toBeNull();
  });
});

describe('sanitiseStyle', () => {
  it('falls back per field for hostile values and clamps ranges', () => {
    const clean = sanitiseStyle({
      theme: 'evil',
      template: 42,
      size: { preset: 'huge', width: '1200', height: -5 },
      accent: 'red; background: url(https://x.test)',
      headlineScale: 99,
      radius: -3,
      imageZoom: 100,
      imageFocus: { x: 7, y: 'mid' },
      fonts: { headline: 'comic-sans', body: 'auto' },
      show: { image: 'yes', siteName: 'sometimes' },
      frame: { enabled: true, background: { kind: 'solid', value: '#fff;behavior:url(x)' } },
      export: { format: 'gif', scale: 7, quality: 12 },
      locale: 'en; DROP TABLE',
      extraKey: 'ignored',
    });
    const d = defaultStyle();
    expect(clean.theme).toBe(d.theme);
    expect(clean.template).toBe(d.template);
    expect(clean.size.preset).toBe(d.size.preset);
    expect(clean.size.width).toBe(d.size.width);
    expect(clean.size.height).toBeGreaterThanOrEqual(320);
    expect(clean.accent).toBeNull();
    expect(clean.headlineScale).toBe(1.25);
    expect(clean.radius).toBe(0);
    expect(clean.imageZoom).toBe(2.5);
    expect(clean.imageFocus).toEqual({ x: 1, y: 0.5 });
    expect(clean.fonts).toEqual(d.fonts);
    expect(clean.show.image).toBe(d.show.image);
    expect(clean.show.siteName).toBe(d.show.siteName);
    expect(clean.frame.background.value).toBe(d.frame.background.value);
    // format and scale fall back; quality is a number, so it clamps to its range instead.
    expect(clean.export).toEqual({ format: 'png', scale: 2, quality: 1 });
    expect(clean.locale).toBe(d.locale);
    expect((clean as unknown as Record<string, unknown>).extraKey).toBeUndefined();
    expect(clean.autoShown).toBeUndefined();
  });

  it('keeps valid values and merge-falls-back to the given base', () => {
    const base = modifiedStyle();
    const clean = sanitiseStyle({ theme: 'paper' }, base);
    expect(clean.theme).toBe('paper');
    expect(clean.template).toBe(base.template);
    expect(clean.accent).toBe(base.accent);
  });
});

describe('extractOverrides', () => {
  it('collects only the edited text fields', () => {
    const article = {
      fields: {
        title: { value: 'Original', override: 'Edited headline' },
        description: { value: 'Deck' },
        kicker: { value: null, override: '' },
        siteName: { value: 'Example', override: 'Example, edited' },
        authors: { value: ['A'], override: ['A', 'B'] },
      },
    } as unknown as ArticleModel;
    expect(extractOverrides(article)).toEqual({
      title: 'Edited headline',
      siteName: 'Example, edited',
      authors: ['A', 'B'],
    });
    expect(extractOverrides(null)).toEqual({});
  });
});

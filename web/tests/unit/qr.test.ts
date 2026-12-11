// QR code (PLAN.md §15 E2): local generation with uqr, on the meta line when enabled.
// Decodability of the exported PNG is proven in tests/e2e/qr.spec.ts (jsQR reads it back).
import { describe, expect, it } from 'vitest';
import { renderCard } from '../../src/render/card.ts';
import { qrSvg } from '../../src/render/qr.ts';
import { defaultStyle } from '../../src/render/style.ts';
import { makeModel } from './card-helpers.ts';

const URL1 = 'https://www.thecourier.test/transport/2026/nov/06/council-approves-harbour-tram-line';
const NOW = new Date(Date.UTC(2026, 10, 7, 12));

describe('qrSvg', () => {
  it('builds a square SVG with a single path of modules', () => {
    const el = qrSvg(URL1);
    expect(el).not.toBeNull();
    const viewBox = el?.outerHTML.match(/viewBox="([^"]+)"/)?.[1] ?? '';
    const [, , w, h] = viewBox.split(' ').map(Number);
    expect(w).toBeGreaterThan(0);
    expect(w).toBe(h);
    const path = el?.querySelector('path');
    expect(path?.getAttribute('d') ?? '').toContain('M0 0h');
    expect(path?.getAttribute('fill')).toBe('#000000');
  });

  it('is deterministic', () => {
    const a = qrSvg(URL1)?.querySelector('path')?.getAttribute('d');
    const b = qrSvg(URL1)?.querySelector('path')?.getAttribute('d');
    expect(a).toBe(b);
    expect(a).toBeTruthy();
  });

  it('refuses empty, non-http(s) and oversized targets', () => {
    expect(qrSvg('')).toBeNull();
    expect(qrSvg('   ')).toBeNull();
    expect(qrSvg('ftp://example.com/x')).toBeNull();
    expect(qrSvg('javascript:alert(1)')).toBeNull();
    expect(qrSvg(`https://example.com/${'a'.repeat(3000)}`)).toBeNull();
  });
});

describe('QR on the card', () => {
  it('renders the plate in the meta line when show.qr is on', () => {
    const style = defaultStyle();
    style.show.qr = true;
    const { card } = renderCard({ article: makeModel(), style, hostLocale: 'en', now: NOW });
    const plate = card.querySelector('.nc-qr');
    expect(plate).not.toBeNull();
    expect(plate?.querySelector('svg.nc-qr-svg')).not.toBeNull();
    expect(plate?.parentElement?.classList.contains('nc-meta-end')).toBe(true);
  });

  it('renders no plate by default, and none without a URL', () => {
    const off = renderCard({
      article: makeModel(),
      style: defaultStyle(),
      hostLocale: 'en',
      now: NOW,
    });
    expect(off.card.querySelector('.nc-qr')).toBeNull();

    const style = defaultStyle();
    style.show.qr = true;
    const model = makeModel({ citeUrl: '' });
    const manual = renderCard({ article: model, style, hostLocale: 'en', now: NOW });
    expect(manual.card.querySelector('.nc-qr')).toBeNull();
  });
});

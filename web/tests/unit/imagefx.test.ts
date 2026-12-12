// Duotone ramp math (E5). The canvas baking itself is covered end to end in app.spec.ts
// (jsdom has no canvas 2D here, so the pure colour functions carry the unit tests).
import { describe, expect, it } from 'vitest';
import { duotoneColorsFor, duotonePixel } from '../../src/brand/imagefx.ts';

describe('duotoneColorsFor', () => {
  it('darkens the accent for shadows and whitens it for highlights', () => {
    expect(duotoneColorsFor('#052962')).toEqual({ shadow: '#02122c', highlight: '#e1e5ec' });
  });

  it('falls back to a slate ramp for unparseable colours', () => {
    const { shadow, highlight } = duotoneColorsFor('not-a-colour');
    expect(shadow).toMatch(/^#[0-9a-f]{6}$/);
    expect(highlight).toMatch(/^#[0-9a-f]{6}$/);
    expect(highlight).not.toBe(shadow);
  });
});

describe('duotonePixel', () => {
  const shadow: [number, number, number] = [2, 18, 44];
  const highlight: [number, number, number] = [225, 229, 236];

  it('maps black to the shadow and white to the highlight', () => {
    expect(duotonePixel(0, 0, 0, shadow, highlight)).toEqual(shadow);
    expect(duotonePixel(255, 255, 255, shadow, highlight)).toEqual(highlight);
  });

  it('interpolates by Rec.709 luminance (green carries most weight)', () => {
    const mid = duotonePixel(128, 128, 128, shadow, highlight);
    expect(mid[0]).toBe(Math.round(2 + (225 - 2) * (128 / 255)));
    const green = duotonePixel(0, 128, 0, shadow, highlight);
    const red = duotonePixel(128, 0, 0, shadow, highlight);
    expect((green[0] as number) - (shadow[0] as number)).toBeGreaterThan(
      (red[0] as number) - (shadow[0] as number),
    );
  });

  it('keeps every pixel on the shadow→highlight line (blue-dominant for a blue brand)', () => {
    const [r, g, b] = duotonePixel(200, 150, 100, shadow, highlight);
    expect(b).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(r);
  });
});

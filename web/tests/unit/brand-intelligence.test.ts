// Logo analysis and colour clustering (PLAN.md §6.3, §6.5, M8).
import { describe, expect, it } from 'vitest';
import { analysePixels, logoLooksLikePhoto } from '../../src/brand/logo.ts';
import { clusterColors, type Rgb, vibrantColor } from '../../src/brand/palette.ts';

const solid = (
  w: number,
  h: number,
  px: (x: number, y: number) => [number, number, number, number],
) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b, a] = px(x, y);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return data;
};

describe('clusterColors', () => {
  it('finds one cluster in a solid colour', () => {
    const clusters = clusterColors(
      Array.from({ length: 50 }, () => [200, 30, 30] as Rgb),
      5,
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toEqual({ color: '#C81E1E', share: 1 });
  });

  it('splits two colours by share, most frequent first', () => {
    const samples: Rgb[] = [
      ...Array.from({ length: 75 }, () => [10, 10, 200] as Rgb),
      ...Array.from({ length: 25 }, () => [240, 200, 20] as Rgb),
    ];
    const clusters = clusterColors(samples, 4);
    expect(clusters.map((c) => c.color)).toEqual(['#0A0AC8', '#F0C814']);
    expect(clusters[0]?.share).toBeCloseTo(0.75);
  });

  it('is deterministic', () => {
    const samples: Rgb[] = Array.from({ length: 40 }, (_, i) => [i * 6, 100, 255 - i * 6] as Rgb);
    expect(clusterColors(samples, 4)).toEqual(clusterColors(samples, 4));
    expect(clusterColors([], 4)).toEqual([]);
  });

  it('picks the most chromatic cluster as vibrant', () => {
    const clusters = clusterColors(
      [
        ...Array.from({ length: 60 }, () => [128, 128, 128] as Rgb),
        ...Array.from({ length: 40 }, () => [230, 68, 21] as Rgb),
      ],
      3,
    );
    expect(vibrantColor(clusters)).toBe('#E64415');
    expect(vibrantColor([])).toBeNull();
  });
});

describe('analysePixels (§6.3)', () => {
  it('reads a monochrome wordmark on an opaque ground', () => {
    // White ground, black bar in the middle rows.
    const data = solid(20, 10, (_x, y) =>
      y >= 4 && y <= 5 ? [0, 0, 0, 255] : [255, 255, 255, 255],
    );
    const a = analysePixels(data, 20, 10);
    expect(a.bgColor).toBe('#FFFFFF');
    expect(a.isMonochrome).toBe(true);
    expect(a.colors).toEqual(['#000000']);
    expect(a.clusters).toBe(1);
    expect(a.aspect).toBe(2);
    expect(a.fgLuminance).toBeGreaterThan(0.7); // mostly the white ground
  });

  it('reports alpha coverage for a transparent-ground logo', () => {
    const data = solid(10, 10, (x) => (x < 5 ? [200, 30, 30, 255] : [0, 0, 0, 0]));
    const a = analysePixels(data, 10, 10);
    expect(a.alphaCoverage).toBeCloseTo(0.5);
    expect(a.bgColor).toBeUndefined();
    expect(a.colors).toEqual(['#C81E1E']);
  });

  it('flags a photo-like raster and not a flat logo', () => {
    // Deterministic pseudo-random pixels: high entropy, many significant clusters.
    let seed = 42;
    const next = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 256);
    };
    const photo = solid(48, 48, () => [next(), next(), next(), 255]);
    const a = analysePixels(photo, 48, 48);
    expect(a.entropy).toBeGreaterThan(5.5);
    expect((a.clusters ?? 0) > 6).toBe(true);
    expect(logoLooksLikePhoto(a)).toBe(true);

    const logoData = solid(48, 16, (x) =>
      x % 3 === 0 ? [10, 10, 200, 255] : [255, 255, 255, 255],
    );
    expect(logoLooksLikePhoto(analysePixels(logoData, 48, 16))).toBe(false);
  });
});

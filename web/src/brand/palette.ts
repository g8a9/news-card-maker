// Colour clustering for brand intelligence (PLAN.md §6.3, §6.5, §6.6): a small deterministic
// k-means over RGB samples, shared by logo analysis and the featured-image palette. Pure functions
// take pixel samples; the canvas samplers are thin browser wrappers that fail soft to [].
import { converter, modeOklch, modeRgb, useMode } from 'culori/fn';

useMode(modeRgb);
useMode(modeOklch);
const toOklch = converter('oklch');

export interface ColorCluster {
  color: string;
  /** Fraction of the samples in this cluster (0–1). */
  share: number;
}

export type Rgb = readonly [number, number, number];

export const rgbToHex = ([r, g, b]: Rgb): string =>
  `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()}`;

const dist2 = (a: Rgb, b: Rgb): number =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Deterministic k-means: farthest-point initialisation from the first sample, fixed iteration
 * count, ties broken by sample order. Returns clusters sorted by share, most frequent first.
 */
export function clusterColors(samples: readonly Rgb[], k = 6): ColorCluster[] {
  if (samples.length === 0 || k <= 0) return [];
  const centres: Rgb[] = [samples[0] as Rgb];
  while (centres.length < Math.min(k, samples.length)) {
    let best: Rgb | null = null;
    let bestDist = -1;
    for (const sample of samples) {
      let min = Infinity;
      for (const centre of centres) min = Math.min(min, dist2(sample, centre));
      if (min > bestDist) {
        bestDist = min;
        best = sample;
      }
    }
    if (!best || bestDist === 0) break;
    centres.push(best);
  }

  const assign = new Array<number>(samples.length).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    let moved = false;
    const sums = centres.map(() => [0, 0, 0]);
    const counts = centres.map(() => 0);
    samples.forEach((sample, i) => {
      let nearest = 0;
      let nearestDist = Infinity;
      centres.forEach((centre, c) => {
        const d = dist2(sample, centre);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = c;
        }
      });
      if (assign[i] !== nearest) {
        assign[i] = nearest;
        moved = true;
      }
      const sum = sums[nearest] as number[];
      counts[nearest] = (counts[nearest] as number) + 1;
      sum[0] += sample[0];
      sum[1] += sample[1];
      sum[2] += sample[2];
    });
    centres.forEach((_, c) => {
      const count = counts[c] as number;
      if (count === 0) return;
      const sum = sums[c] as number[];
      centres[c] = [sum[0] / count, sum[1] / count, sum[2] / count] as Rgb;
    });
    if (!moved) break;
  }

  const counts = centres.map(() => 0);
  for (const a of assign) counts[a] = (counts[a] as number) + 1;
  return centres
    .map((centre, c) => ({
      color: rgbToHex(centre),
      share: (counts[c] as number) / samples.length,
    }))
    .filter((cluster) => cluster.share > 0)
    .sort((a, b) => b.share - a.share);
}

/** The most chromatic cluster colour (OKLCH chroma), or null for an empty palette. */
export function vibrantColor(clusters: readonly ColorCluster[]): string | null {
  let best: string | null = null;
  let bestChroma = -1;
  for (const cluster of clusters) {
    const c = toOklch(cluster.color)?.c ?? 0;
    if (c > bestChroma) {
      bestChroma = c;
      best = cluster.color;
    }
  }
  return best;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Clusters of an image drawn into a 64×64 thumbnail (§6.6, Image theme). [] when unavailable. */
export async function imageClusters(src: string): Promise<ColorCluster[]> {
  try {
    const img = await loadImage(src);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, 64, 64);
    const { data } = ctx.getImageData(0, 0, 64, 64);
    const samples: Rgb[] = [];
    for (let i = 0; i < data.length; i += 4) {
      if ((data[i + 3] as number) > 128) {
        samples.push([data[i] as number, data[i + 1] as number, data[i + 2] as number]);
      }
    }
    return clusterColors(samples, 5);
  } catch {
    return []; // tainted canvas or undecodable image: no palette, callers fall back
  }
}

/** The palette as plain hex colours, most frequent first (for the accent swatches, §9.4). */
export async function imagePalette(src: string): Promise<string[]> {
  return (await imageClusters(src)).map((cluster) => cluster.color);
}

// Image effects are baked on a canvas, never applied with CSS filters, which export unreliably
// (PLAN.md §8.4, §7.6). Results are data URLs cached by source and effect.

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

const MAX_WIDTH = 2400;
const cache = new Map<string, Promise<string>>();

function canvasFor(img: HTMLImageElement): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const scale = Math.min(1, MAX_WIDTH / (img.naturalWidth || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D canvas available');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

export type BakedFilter = 'grayscale' | 'dim';

// ---- Duotone (E5): luminance mapped onto a brand shadow → highlight ramp --------------------

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1] as string, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: Rgb): string {
  const part = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

export interface DuotoneColors {
  shadow: string;
  highlight: string;
}

/** The duotone ramp for an accent colour: deeply darkened for shadows, whitened for highlights. */
export function duotoneColorsFor(accentHex: string): DuotoneColors {
  const rgb = hexToRgb(accentHex) ?? [31, 41, 55];
  const shadow: Rgb = rgb.map((v) => v * 0.45) as Rgb;
  const highlight: Rgb = rgb.map((v) => v + (255 - v) * 0.88) as Rgb;
  return { shadow: rgbToHex(shadow), highlight: rgbToHex(highlight) };
}

/** One pixel of the ramp: luminance interpolated between the shadow and highlight colours. */
export function duotonePixel(r: number, g: number, b: number, shadow: Rgb, highlight: Rgb): Rgb {
  const t = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return shadow.map((s, i) => Math.round(s + ((highlight[i] as number) - s) * t)) as Rgb;
}

/** Bakes the duotone ramp into the image (cached per source + colours, like bakeImage). */
export function bakeDuotone(src: string, colors: DuotoneColors): Promise<string> {
  const key = `${src}|duotone|${colors.shadow}|${colors.highlight}`;
  let cached = cache.get(key);
  if (!cached) {
    cached = (async () => {
      const shadow = hexToRgb(colors.shadow) ?? [10, 10, 20];
      const highlight = hexToRgb(colors.highlight) ?? [240, 240, 245];
      const { canvas, ctx } = canvasFor(await loadImage(src));
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = frame.data;
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b] = duotonePixel(
          d[i] as number,
          d[i + 1] as number,
          d[i + 2] as number,
          shadow,
          highlight,
        );
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
      }
      ctx.putImageData(frame, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.92);
    })();
    cache.set(key, cached);
  }
  return cached;
}

export function bakeImage(src: string, filter: BakedFilter): Promise<string> {
  const key = `${src}|${filter}`;
  let cached = cache.get(key);
  if (!cached) {
    cached = (async () => {
      const { canvas, ctx } = canvasFor(await loadImage(src));
      if (filter === 'grayscale') {
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = frame.data;
        for (let i = 0; i < d.length; i += 4) {
          const y =
            0.2126 * (d[i] as number) +
            0.7152 * (d[i + 1] as number) +
            0.0722 * (d[i + 2] as number);
          d[i] = d[i + 1] = d[i + 2] = y;
        }
        ctx.putImageData(frame, 0, 0);
      } else {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      return canvas.toDataURL('image/jpeg', 0.92);
    })();
    cache.set(key, cached);
  }
  return cached;
}

/**
 * The Frame's "Blur" background (PLAN.md §7.6): the featured image, soft and dimmed. Instead of a
 * CSS or canvas blur filter, the image is shrunk to a handful of pixels and smoothly scaled back up,
 * which looks like a blur everywhere and needs no filter support.
 */
export function blurredBackdrop(src: string): Promise<string> {
  const key = `${src}|blur`;
  let cached = cache.get(key);
  if (!cached) {
    cached = (async () => {
      const img = await loadImage(src);
      const aspect = (img.naturalHeight || 1) / (img.naturalWidth || 1);
      const small = document.createElement('canvas');
      small.width = 32;
      small.height = Math.max(2, Math.round(32 * aspect));
      const sctx = small.getContext('2d');
      const out = document.createElement('canvas');
      out.width = 640;
      out.height = Math.max(2, Math.round(640 * aspect));
      const octx = out.getContext('2d');
      if (!sctx || !octx) throw new Error('No 2D canvas available');
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(img, 0, 0, small.width, small.height);
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      // Scale 1.2× around the centre so the soft edges never show, then dim.
      const w = out.width * 1.2;
      const h = out.height * 1.2;
      octx.drawImage(small, (out.width - w) / 2, (out.height - h) / 2, w, h);
      octx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      octx.fillRect(0, 0, out.width, out.height);
      return out.toDataURL('image/jpeg', 0.85);
    })();
    cache.set(key, cached);
  }
  return cached;
}

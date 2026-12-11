// Shareable URL state (PLAN.md §10): `#s=<base64url(JSON)>` carries the style fields that differ
// from the defaults plus short text overrides. The payload is untrusted input (anyone can craft a
// link), so everything coming back in is sanitised field by field against the defaults.
import type { ArticleModel } from '../core/types.ts';
import { type CardStyle, CUSTOM_LIMITS, defaultStyle } from '../render/style.ts';

export interface ShareOverrides {
  title?: string;
  description?: string;
  kicker?: string;
  siteName?: string;
  authors?: string[];
}

export interface ShareState {
  style: CardStyle;
  overrides: ShareOverrides;
}

/** Overrides ride along only while the whole set stays under 1 KB (§10). */
export const MAX_OVERRIDE_BYTES = 1024;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const clampNum = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

const pickEnum = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const TEMPLATE_IDS = ['classic', 'split', 'headline', 'hero', 'browser', 'strip'] as const;
const THEME_IDS = ['light', 'dark', 'brand', 'paper', 'image', 'mono'] as const;
const SIZE_PRESETS = [
  'auto',
  '16:9',
  '4:3',
  '3:2',
  '1.91:1',
  '2:1',
  '1:1',
  '4:5',
  '9:16',
  'custom',
] as const;
const FONT_IDS = [
  'newsreader',
  'source-serif',
  'inter',
  'inter-tight',
  'jetbrains-mono',
  'system',
] as const;
const COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
/** Frame background values end up in CSS: id or colour text only, never declarations. */
const FRAME_VALUE_RE = /^[#a-zA-Z0-9(),.\s%-]{1,64}$/;

/**
 * A safe CardStyle from untrusted data: every field is checked against its allowed values and
 * ranges, missing or invalid fields fall back to `base`. `autoShown` is transient UI state and
 * is never carried through.
 */
export function sanitiseStyle(input: unknown, base: CardStyle = defaultStyle()): CardStyle {
  const src = isRecord(input) ? input : {};
  const size = isRecord(src.size) ? src.size : {};
  const fonts = isRecord(src.fonts) ? src.fonts : {};
  const show = isRecord(src.show) ? src.show : {};
  const frame = isRecord(src.frame) ? src.frame : {};
  const frameBg = isRecord(frame.background) ? frame.background : {};
  const exp = isRecord(src.export) ? src.export : {};
  const focus = isRecord(src.imageFocus) ? src.imageFocus : {};

  const bool = (o: Record<string, unknown>, key: string, fallback: boolean): boolean =>
    typeof o[key] === 'boolean' ? (o[key] as boolean) : fallback;

  const accent =
    src.accent === null
      ? null
      : typeof src.accent === 'string' && COLOR_RE.test(src.accent)
        ? src.accent
        : base.accent;

  const frameValue =
    typeof frameBg.value === 'string' && FRAME_VALUE_RE.test(frameBg.value)
      ? frameBg.value
      : base.frame.background.value;

  const scale = exp.scale;
  const locale =
    typeof src.locale === 'string' && /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(src.locale)
      ? src.locale
      : base.locale;

  return {
    v: 1,
    template: pickEnum(src.template, TEMPLATE_IDS, base.template),
    size: {
      preset: pickEnum(size.preset, SIZE_PRESETS, base.size.preset),
      width: clampNum(size.width, base.size.width, CUSTOM_LIMITS.min, CUSTOM_LIMITS.max),
      height:
        size.height === null || size.height === undefined
          ? size.height === null
            ? null
            : base.size.height
          : clampNum(
              size.height,
              base.size.height ?? base.size.width,
              CUSTOM_LIMITS.min,
              CUSTOM_LIMITS.max,
            ),
    },
    theme: pickEnum(src.theme, THEME_IDS, base.theme),
    accent,
    fonts: {
      headline:
        fonts.headline === 'auto'
          ? 'auto'
          : pickEnum(
              fonts.headline,
              FONT_IDS,
              base.fonts.headline === 'auto' ? 'auto' : base.fonts.headline,
            ),
      body: pickEnum(fonts.body, FONT_IDS, base.fonts.body),
    },
    headlineScale: clampNum(src.headlineScale, base.headlineScale, 0.8, 1.25),
    align: pickEnum(src.align, ['start', 'center'] as const, base.align),
    density: pickEnum(src.density, ['compact', 'regular', 'airy'] as const, base.density),
    radius: clampNum(src.radius, base.radius, 0, 4),
    border: pickEnum(src.border, ['none', 'hairline'] as const, base.border),
    logoStyle: pickEnum(src.logoStyle, ['auto', 'original', 'mono'] as const, base.logoStyle),
    imageFilter: pickEnum(
      src.imageFilter,
      ['none', 'grayscale', 'dim', 'duotone'] as const,
      base.imageFilter,
    ),
    imageFocus: {
      x: clampNum(focus.x, base.imageFocus.x, 0, 1),
      y: clampNum(focus.y, base.imageFocus.y, 0, 1),
    },
    imageZoom: clampNum(src.imageZoom, base.imageZoom, 1, 2.5),
    imagePosition: pickEnum(
      src.imagePosition,
      ['top', 'start', 'end'] as const,
      base.imagePosition,
    ),
    show: {
      image: bool(show, 'image', base.show.image),
      logo: bool(show, 'logo', base.show.logo),
      siteName:
        show.siteName === 'auto' || typeof show.siteName === 'boolean'
          ? (show.siteName as 'auto' | boolean)
          : base.show.siteName,
      kicker: bool(show, 'kicker', base.show.kicker),
      description: bool(show, 'description', base.show.description),
      authors: bool(show, 'authors', base.show.authors),
      date: bool(show, 'date', base.show.date),
      updated: bool(show, 'updated', base.show.updated),
      accessed: bool(show, 'accessed', base.show.accessed),
      url: bool(show, 'url', base.show.url),
      qr: bool(show, 'qr', base.show.qr),
    },
    urlStyle: pickEnum(src.urlStyle, ['clean', 'full', 'domain'] as const, base.urlStyle),
    dateFormat: pickEnum(
      src.dateFormat,
      ['long', 'medium', 'short', 'iso'] as const,
      base.dateFormat,
    ),
    locale,
    frame: {
      enabled: bool(frame, 'enabled', base.frame.enabled),
      background: {
        kind: pickEnum(
          frameBg.kind,
          ['transparent', 'solid', 'gradient', 'brand', 'blur'] as const,
          base.frame.background.kind,
        ),
        value: frameValue,
      },
      padding: clampNum(frame.padding, base.frame.padding, 0, 20),
      shadow: pickEnum(
        frame.shadow,
        ['none', 'soft', 'medium', 'strong'] as const,
        base.frame.shadow,
      ),
    },
    export: {
      format: pickEnum(exp.format, ['png', 'jpeg', 'webp'] as const, base.export.format),
      scale: (scale === 1 || scale === 2 || scale === 3 || scale === 4
        ? scale
        : base.export.scale) as 1 | 2 | 3 | 4,
      quality: clampNum(exp.quality, base.export.quality, 0.5, 1),
    },
  };
}

const TEXT_FIELDS = ['title', 'description', 'kicker', 'siteName'] as const;

/** The user's text edits on a model, in shareable form (string fields and authors only). */
export function extractOverrides(article: ArticleModel | null): ShareOverrides {
  if (!article) return {};
  const out: ShareOverrides = {};
  for (const name of TEXT_FIELDS) {
    const o = article.fields[name].override;
    if (typeof o === 'string' && o !== '') out[name] = o;
  }
  const authors = article.fields.authors.override;
  if (Array.isArray(authors) && authors.length > 0 && authors.every((a) => typeof a === 'string'))
    out.authors = [...authors];
  return out;
}

function sanitiseOverrides(input: unknown): ShareOverrides {
  if (!isRecord(input)) return {};
  const out: ShareOverrides = {};
  for (const name of TEXT_FIELDS) {
    const v = input[name];
    // Overlong fields are dropped, never truncated: a shared card must not silently change words.
    if (typeof v === 'string' && v !== '' && v.length <= 1000) out[name] = v;
  }
  if (Array.isArray(input.authors)) {
    const authors = input.authors
      .filter((a): a is string => typeof a === 'string' && a.length <= 200)
      .slice(0, 10);
    if (authors.length > 0) out.authors = authors;
  }
  return out;
}

// ---- base64url of UTF-8 JSON ---------------------------------------------------------------

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(text: string): string {
  const bytes = encoder.encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    // Re-pad before atob: Chromium/Firefox forgive missing padding, Safari/WebKit do not.
    const base64 = encoded.replaceAll('-', '+').replaceAll('_', '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return decoder.decode(bytes);
  } catch {
    return null;
  }
}

/** The style fields that differ from the factory defaults (whole sub-objects included as-is). */
function styleDiff(style: CardStyle): Record<string, unknown> {
  const defaults = defaultStyle();
  const diff: Record<string, unknown> = {};
  for (const key of Object.keys(defaults) as Array<keyof CardStyle>) {
    if (key === 'v' || key === 'autoShown') continue;
    if (JSON.stringify(style[key]) !== JSON.stringify(defaults[key])) diff[key] = style[key];
  }
  return diff;
}

/**
 * Encodes style + overrides as the `#s=` payload. Overrides are dropped when they would exceed
 * 1 KB (PLAN.md §10) — the style always fits.
 */
export function encodeShare(style: CardStyle, overrides: ShareOverrides = {}): string {
  const payload: Record<string, unknown> = { v: 1, ...styleDiff(style) };
  const clean = sanitiseOverrides(overrides);
  if (
    Object.keys(clean).length > 0 &&
    encoder.encode(JSON.stringify(clean)).length <= MAX_OVERRIDE_BYTES
  )
    payload.t = clean;
  return toBase64Url(JSON.stringify(payload));
}

/** Decodes a `#s=` payload. Returns null for anything malformed or from another version. */
export function decodeShare(encoded: string): ShareState | null {
  const text = fromBase64Url(encoded);
  if (!text) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.v !== 1) return null;
  const { v: _v, t, ...styleInput } = parsed;
  return {
    style: sanitiseStyle(styleInput, defaultStyle()),
    overrides: sanitiseOverrides(t),
  };
}

/** The `#s=` payload in a location hash, or null when there is none. */
export function shareFromHash(hash: string): string | null {
  if (!hash.startsWith('#s=')) return null;
  const payload = hash.slice(3).split('&')[0] ?? '';
  return payload === '' ? null : payload;
}

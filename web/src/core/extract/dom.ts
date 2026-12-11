// HTML-level sources (PLAN.md §5.3, "HTML"): <title>, h1, <time>, microdata, article images,
// and the header logo candidates of §6.2.
import { cleanText } from '../text.ts';
import { resolveUrl } from '../url.ts';

export interface TimeInfo {
  value: string;
  /** Inside the article header or main content rather than a sidebar or footer. */
  inArticle: boolean;
}

export interface ArticleImage {
  url: string;
  width?: number;
  height?: number;
  alt?: string;
}

export interface HtmlInfo {
  lang?: string;
  dir?: string;
  title?: string;
  /** h1 texts, those inside article / main / [role=main] first. */
  h1: string[];
  times: TimeInfo[];
  microdata: { headline?: string; datePublished?: string; authors: string[] };
  articleImages: ArticleImage[];
}

const MAIN_SELECTOR = 'article, main, [role="main"]';

const textOf = (el: Element): string => cleanText(el.textContent ?? '');

/** Largest candidate of a srcset, as [url, width]. */
function bestFromSrcset(srcset: string | null): { url: string; width: number } | null {
  if (!srcset) return null;
  let best: { url: string; width: number } | null = null;
  for (const part of srcset.split(/,\s+(?=\S)/)) {
    const [url, descriptor] = part.trim().split(/\s+/);
    if (!url) continue;
    const width = descriptor?.endsWith('w')
      ? Number.parseInt(descriptor, 10)
      : descriptor?.endsWith('x')
        ? Number.parseFloat(descriptor) * 1000
        : 0;
    if (!best || width > best.width) best = { url, width };
  }
  return best;
}

const NOT_CONTENT =
  /avatar|logo|icon|sprite|author|profile|badge|banner-ad|\bad\b|promo|social|share/i;

function articleImages(doc: Document, base: string): ArticleImage[] {
  const scope =
    doc.querySelector('article') ?? doc.querySelector('main, [role="main"]') ?? doc.body;
  if (!scope) return [];
  const out: ArticleImage[] = [];
  for (const img of scope.querySelectorAll('img')) {
    const hint = `${img.getAttribute('class') ?? ''} ${img.getAttribute('alt') ?? ''} ${img.getAttribute('src') ?? ''}`;
    if (NOT_CONTENT.test(hint)) continue;
    const declaredWidth = Number.parseInt(img.getAttribute('width') ?? '', 10);
    const declaredHeight = Number.parseInt(img.getAttribute('height') ?? '', 10);
    if (declaredWidth > 0 && declaredWidth < 200) continue;
    const fromSet = bestFromSrcset(img.getAttribute('srcset') ?? img.getAttribute('data-srcset'));
    const raw = fromSet?.url ?? img.getAttribute('data-src') ?? img.getAttribute('src');
    const url = resolveUrl(raw, base);
    if (!url) continue;
    out.push({
      url,
      width: Number.isFinite(declaredWidth) && declaredWidth > 0 ? declaredWidth : undefined,
      height: Number.isFinite(declaredHeight) && declaredHeight > 0 ? declaredHeight : undefined,
      alt: cleanText(img.getAttribute('alt') ?? '') || undefined,
    });
    if (out.length >= 3) break;
  }
  return out;
}

export function collectHtml(doc: Document, base: string): HtmlInfo {
  const root = doc.documentElement;
  const h1s = [...doc.querySelectorAll('h1')]
    .map((el) => ({ text: textOf(el), main: !!el.closest(MAIN_SELECTOR) }))
    .filter((h) => h.text);
  h1s.sort((a, b) => Number(b.main) - Number(a.main));

  const times: TimeInfo[] = [];
  for (const el of doc.querySelectorAll('time[datetime]')) {
    const value = el.getAttribute('datetime')?.trim();
    if (value) times.push({ value, inArticle: !!el.closest(`${MAIN_SELECTOR}, header`) });
    if (times.length >= 5) break;
  }
  times.sort((a, b) => Number(b.inArticle) - Number(a.inArticle));

  const headlineEl = doc.querySelector('[itemprop="headline"]:not(meta)');
  const dateEl = doc.querySelector('[itemprop="datePublished"]:not(meta)');
  const authors = [...doc.querySelectorAll('[itemprop="author"] [itemprop="name"]')]
    .map(textOf)
    .filter(Boolean);

  return {
    lang: root?.getAttribute('lang')?.trim() || undefined,
    dir: root?.getAttribute('dir')?.trim().toLowerCase() || undefined,
    title: doc.querySelector('title') ? textOf(doc.querySelector('title') as Element) : undefined,
    h1: h1s.slice(0, 3).map((h) => h.text),
    times,
    microdata: {
      headline: headlineEl ? textOf(headlineEl) : undefined,
      datePublished: dateEl
        ? (dateEl.getAttribute('content') ?? dateEl.getAttribute('datetime') ?? textOf(dateEl))
        : undefined,
      authors,
    },
    articleImages: articleImages(doc, base),
  };
}

// ---- Header logo candidates (PLAN.md §6.2) ----------------------------------------------------

export interface HeaderLogoCandidate {
  /** Resolved http(s) URL, or a `data:image/svg+xml` URL for a serialised inline SVG. */
  url: string;
  svgMarkup?: string;
  width?: number;
  height?: number;
  kind: 'wordmark' | 'icon';
  /** Confidence multiplier (0.4–1) applied to the 0.8 base score by the caller. */
  signal: number;
}

const LOGO_POSITIVE = /logo|brand|masthead|wordmark/i;
const LOGO_NEGATIVE =
  /footer|partner|sponsor|promo|coupon|social|facebook|twitter|whatsapp|newsletter|app-?store|google-?play|avatar|author|search|menu/i;
const HEADER_SCOPE = 'header, [role="banner"], #header, .header, .masthead, .site-header, nav';
const SVG_MAX_BYTES = 100_000;

/** Serialises an inline `<svg>` into a standalone, inert string (§6.2): internal `<use>`
 *  targets are inlined, scripts and event handlers stripped, explicit dimensions set. */
export function serialiseSvg(
  el: Element,
  doc: Document,
): { markup: string; width: number; height: number } | null {
  const clone = el.cloneNode(true) as Element;
  for (const bad of clone.querySelectorAll('script, foreignObject')) bad.remove();
  for (const style of clone.querySelectorAll('style')) {
    if (/@import|url\(\s*['"]?\s*(https?:|\/\/)/i.test(style.textContent ?? '')) style.remove();
  }
  const stripAttrs = (node: Element) => {
    for (const attr of [...node.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) node.removeAttribute(attr.name);
      else if (
        (name === 'href' || name === 'xlink:href') &&
        /^(https?:)?\/\//i.test(attr.value.trim())
      ) {
        node.removeAttribute(attr.name);
      }
    }
  };
  stripAttrs(clone);
  for (const node of clone.querySelectorAll('*')) stripAttrs(node);

  // Inline `<use href="#id">` targets so the SVG works on its own (as an <img> it cannot
  // reference the surrounding document).
  const defs = doc.createElementNS('http://www.w3.org/2000/svg', 'defs');
  let inlined = false;
  for (const use of clone.querySelectorAll('use')) {
    const ref = use.getAttribute('href') ?? use.getAttribute('xlink:href') ?? '';
    if (!ref.startsWith('#')) continue;
    const target = doc.getElementById(ref.slice(1));
    if (target && target !== el) {
      defs.appendChild(target.cloneNode(true));
      inlined = true;
    }
  }
  if (inlined) clone.insertBefore(defs, clone.firstChild);

  if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const box = (clone.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const hasBox = box.length === 4 && (box[2] as number) > 0 && (box[3] as number) > 0;
  const width = Number.parseFloat(clone.getAttribute('width') ?? '');
  const height = Number.parseFloat(clone.getAttribute('height') ?? '');
  let w = width;
  let h = height;
  if (hasBox) {
    w = w > 0 ? w : (box[2] as number);
    h = h > 0 ? h : (box[3] as number);
    if (!(width > 0)) clone.setAttribute('width', String(w));
    if (!(height > 0)) clone.setAttribute('height', String(h));
  } else if (!(w > 0 && h > 0)) {
    return null; // Firefox reports 0 natural size for SVGs without dimensions
  }
  // Browsers always have XMLSerializer; Node tooling (smoke/inspect) may not. Degrade to
  // "no candidate" rather than failing the whole extraction.
  const Serializer =
    doc.defaultView?.XMLSerializer ??
    (globalThis as { XMLSerializer?: typeof XMLSerializer }).XMLSerializer;
  if (!Serializer) return null;
  const markup = new Serializer().serializeToString(clone);
  if (markup.length > SVG_MAX_BYTES) return null;
  return { markup, width: w, height: h };
}

const attrTextOf = (el: Element): string => {
  const anchor = el.closest('a');
  const parts: string[] = [];
  for (const node of [el, anchor]) {
    if (!node) continue;
    for (const name of ['class', 'id', 'alt', 'aria-label', 'title', 'src', 'role']) {
      const v = node.getAttribute(name);
      if (v) parts.push(v);
    }
    for (const attr of node.attributes) {
      if (attr.name.startsWith('data-')) parts.push(attr.value);
    }
  }
  return parts.join(' ');
};

const declaredSize = (el: Element): { width?: number; height?: number } => {
  const width = Number.parseInt(el.getAttribute('width') ?? '', 10);
  const height = Number.parseInt(el.getAttribute('height') ?? '', 10);
  return {
    width: width > 0 ? width : undefined,
    height: height > 0 ? height : undefined,
  };
};

/**
 * Logo candidates from the page header (§6.2): the first header/banner/nav in DOM order,
 * else the first ~150 body elements (which is also where a bookmarklet puts its header bits).
 */
export function collectHeaderLogos(
  doc: Document,
  base: string,
  siteName?: string,
): HeaderLogoCandidate[] {
  const scope = doc.querySelector(HEADER_SCOPE);
  const root: Element | null = scope ?? doc.body;
  if (!root) return [];
  const fallback = !scope;
  const early = fallback ? new Set<Element>([...root.querySelectorAll('*')].slice(0, 150)) : null;

  const out: HeaderLogoCandidate[] = [];
  let ordinal = 0;
  for (const el of root.querySelectorAll('img, picture, svg')) {
    if (early && !early.has(el)) continue;
    // In the no-header fallback, article content is not page chrome: a hero photo is not a logo.
    if (fallback && el.closest('article, main, [role="main"]')) continue;
    const mine = ordinal++;
    let url: string | undefined;
    let svgMarkup: string | undefined;
    let width: number | undefined;
    let height: number | undefined;

    const tag = el.tagName.toLowerCase(); // SVG elements keep their lower-case tag name
    if (tag === 'svg') {
      const serialised = serialiseSvg(el, doc);
      if (!serialised) continue;
      svgMarkup = serialised.markup;
      url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialised.markup)}`;
      ({ width, height } = serialised);
    } else if (tag === 'picture') {
      const source = el.querySelector('source[srcset]');
      const fromSet = bestFromSrcset(source?.getAttribute('srcset') ?? null);
      const img = el.querySelector('img');
      url =
        resolveUrl(
          fromSet?.url ?? img?.getAttribute('data-src') ?? img?.getAttribute('src'),
          base,
          {
            allowDataImage: true,
          },
        ) ?? undefined;
      ({ width, height } = declaredSize(img ?? el));
    } else {
      const fromSet = bestFromSrcset(el.getAttribute('srcset') ?? el.getAttribute('data-srcset'));
      url =
        resolveUrl(fromSet?.url ?? el.getAttribute('data-src') ?? el.getAttribute('src'), base, {
          allowDataImage: true,
        }) ?? undefined;
      ({ width, height } = declaredSize(el));
    }
    if (!url) continue;
    if (height !== undefined && height < 16) continue;

    let signal = 0.45;
    const attrs = attrTextOf(el);
    if (LOGO_POSITIVE.test(attrs)) signal += 0.35;
    const anchor = el.closest('a');
    const href = anchor?.getAttribute('href');
    if (anchor && href) {
      const resolved = resolveUrl(href, base);
      let isHome = href === '/';
      try {
        isHome = isHome || (resolved !== null && new URL(resolved).pathname === '/');
      } catch {
        // keep the literal check
      }
      if (isHome) signal += 0.25;
    }
    const label = (
      el.getAttribute('alt') ??
      el.getAttribute('aria-label') ??
      el.getAttribute('title') ??
      ''
    ).trim();
    if (siteName && label && label.toLowerCase() === siteName.toLowerCase()) signal += 0.2;
    if (mine < 2) signal += 0.1;
    if (LOGO_NEGATIVE.test(attrs)) signal -= 0.45;
    if (signal < 0.4) continue;

    const kind =
      width !== undefined && height !== undefined && width / height >= 1.8 ? 'wordmark' : 'icon';
    out.push({ url, svgMarkup, width, height, kind, signal: Math.min(signal, 1) });
    if (out.length >= 6) break;
  }
  return out;
}

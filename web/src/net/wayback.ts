// Internet Archive fallback (PLAN.md §5.8): look up the closest snapshot through the
// availability API (called directly — it sends CORS headers), then read the original bytes
// (`id_` form) through the proxy and run the same extractor at 0.9× its normal scores.
import { decodeBytes } from '../core/charset.ts';
import { extract } from '../core/extract/index.ts';
import type { Outlet } from '../core/registry.ts';
import type { Extraction } from '../core/types.ts';
import { type FetchOptions, fetchText } from './proxy.ts';

export interface WaybackSnapshot {
  timestamp: string;
  /** The snapshot URL (the `id_` form is derived from the timestamp and article URL). */
  url: string;
}

export interface WaybackOptions extends FetchOptions {
  parseHtml?: (html: string) => Document;
}

const AVAILABILITY = 'https://archive.org/wayback/available?url=';

/** The closest snapshot of a URL, or null when the Archive has none (or cannot be asked). */
export async function findWaybackSnapshot(
  articleUrl: string,
  options: FetchOptions = {},
): Promise<WaybackSnapshot | null> {
  try {
    const fetchImpl = options.fetchImpl ?? fetch;
    const timeout = AbortSignal.timeout?.(6_000);
    const signal =
      timeout && options.signal && AbortSignal.any
        ? AbortSignal.any([options.signal, timeout])
        : (options.signal ?? timeout);
    const res = await fetchImpl(`${AVAILABILITY}${encodeURIComponent(articleUrl)}`, { signal });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      archived_snapshots?: { closest?: { timestamp?: string; url?: string; available?: boolean } };
    };
    const closest = body.archived_snapshots?.closest;
    if (!closest?.available || !closest.timestamp || !closest.url) return null;
    return { timestamp: closest.timestamp, url: closest.url };
  } catch {
    return null;
  }
}

/** The `id_` snapshot URL for an article: original bytes, no Archive toolbar. */
export const waybackIdUrl = (snapshot: WaybackSnapshot, articleUrl: string): string =>
  `https://web.archive.org/web/${snapshot.timestamp}id_/${articleUrl}`;

/** The `im_` image URL used when a snapshot image will not load directly (§6.3 retry). */
export const waybackImageUrl = (timestamp: string, imageUrl: string): string =>
  `https://web.archive.org/web/${timestamp}im_/${imageUrl}`;

/** Scales every candidate score in an extraction (Wayback runs at 0.9×, §5.8). */
export function scaleScores(extraction: Extraction, factor: number): Extraction {
  const scaled = <T extends { score: number }>(list: Array<T>): Array<T> =>
    list.map((c) => ({ ...c, score: Math.round(c.score * factor * 1000) / 1000 }));
  return {
    ...extraction,
    title: scaled(extraction.title),
    description: scaled(extraction.description),
    kicker: scaled(extraction.kicker),
    siteName: scaled(extraction.siteName),
    authors: scaled(extraction.authors),
    published: scaled(extraction.published),
    modified: scaled(extraction.modified),
    images: scaled(extraction.images),
    logos: scaled(extraction.logos),
    colors: scaled(extraction.colors),
    canonical: scaled(extraction.canonical),
  };
}

/** Reads one snapshot through the proxy and extracts it. Null on any failure. */
export async function fetchWaybackExtraction(
  proxy: string,
  snapshot: WaybackSnapshot,
  articleUrl: string,
  outlet: Outlet | null,
  options: WaybackOptions = {},
): Promise<Extraction | null> {
  try {
    const text = await fetchText(proxy, waybackIdUrl(snapshot, articleUrl), {
      ...options,
      timeoutMs: 6_000,
    });
    if (text.upstreamStatus !== 200) return null;
    const decoded = decodeBytes(text.bytes, text.upstreamContentType);
    const parse =
      options.parseHtml ?? ((html: string) => new DOMParser().parseFromString(html, 'text/html'));
    const doc = parse(decoded.text);
    return scaleScores(extract(doc, { pageUrl: articleUrl, inputUrl: articleUrl, outlet }), 0.9);
  } catch {
    return null;
  }
}

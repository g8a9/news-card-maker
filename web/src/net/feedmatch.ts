// Feed matching against the proxy (PLAN.md §5.8): try each candidate feed, parse it, and turn a
// matched item into extraction candidates at feed scores (title/description/date/images 0.7).
import { decodeBytes } from '../core/charset.ts';
import { parseDate } from '../core/dates.ts';
import { collectLinks } from '../core/extract/links.ts';
import { type FeedItem, matchFeedItem, parseFeed } from '../core/feeds.ts';
import type { Outlet } from '../core/registry.ts';
import { isInstitutionalAuthor, isJunkSection } from '../core/text.ts';
import type { Extraction } from '../core/types.ts';
import { resolveUrl } from '../core/url.ts';
import { type FetchOptions, fetchText } from './proxy.ts';

export interface FeedMatchOptions extends FetchOptions {
  parseXml?: (xml: string) => Document;
}

const defaultParseXml = (xml: string): Document =>
  new DOMParser().parseFromString(xml, 'application/xml');

/** Turns one matched feed item into extraction candidates (§5.5 feed scores). */
export function feedItemToExtraction(
  item: FeedItem,
  outlet: Outlet | null,
  articleUrl: string,
  feedUrl: string,
): Extraction {
  const empty: Extraction = {
    pageUrl: articleUrl,
    title: [],
    description: [],
    kicker: [],
    siteName: [],
    authors: [],
    published: [],
    modified: [],
    images: [],
    logos: [],
    colors: [],
    canonical: [],
    links: { feeds: [] },
    flags: {},
    warnings: [],
  };
  empty.title = [{ value: item.title, source: 'feed', score: 0.7, note: 'rss' }];
  if (item.description && item.description !== item.title) {
    empty.description = [{ value: item.description.slice(0, 400), source: 'feed', score: 0.7 }];
  }
  const section = item.categories.find((c) => !isJunkSection(c));
  if (section) empty.kicker = [{ value: section, source: 'feed', score: 0.5 }];
  const authors = item.authors.filter(
    (a) => !isInstitutionalAuthor(a, outlet ? [outlet.name] : []),
  );
  if (authors.length > 0) empty.authors = [{ value: authors, source: 'feed', score: 0.7 }];
  if (item.publishedRaw) {
    const date = parseDate(item.publishedRaw);
    if (date) empty.published = [{ value: date, source: 'feed', score: 0.7 }];
  }
  const imageUrl = resolveUrl(item.imageUrl, feedUrl);
  if (imageUrl) {
    empty.images = [
      {
        value: { url: imageUrl, alt: item.imageAlt },
        source: 'feed',
        score: 0.7,
        note: 'feed-image',
      },
    ];
  }
  if (outlet) empty.siteName = [{ value: outlet.name, source: 'registry', score: 1 }];
  if (item.link) empty.canonical = [{ value: item.link, source: 'feed', score: 0.6 }];
  return empty;
}

/** Tries feeds in order; returns the extraction for the first matched item, if any. */
export async function findFeedMatch(
  proxy: string,
  feedUrls: readonly string[],
  articleUrl: string,
  outlet: Outlet | null,
  options: FeedMatchOptions = {},
): Promise<Extraction | null> {
  for (const feedUrl of [...new Set(feedUrls)].slice(0, 6)) {
    try {
      const text = await fetchText(proxy, feedUrl, { ...options, timeoutMs: 6_000 });
      if (text.upstreamStatus !== 200) continue;
      const decoded = decodeBytes(text.bytes, text.upstreamContentType);
      const doc = (options.parseXml ?? defaultParseXml)(decoded.text);
      const item = matchFeedItem(parseFeed(doc), articleUrl);
      if (item) return feedItemToExtraction(item, outlet, articleUrl, text.finalUrl);
    } catch {
      // A feed that fails to load or parse just drops out of the list.
    }
  }
  return null;
}

/** Homepage feed autodiscovery (§5.8): the outlet homepage's `rel=alternate` feeds, at most 3. */
export async function discoverHomepageFeeds(
  proxy: string,
  articleUrl: string,
  options: FeedMatchOptions = {},
): Promise<string[]> {
  try {
    const home = `${new URL(articleUrl).origin}/`;
    const text = await fetchText(proxy, home, { ...options, timeoutMs: 6_000 });
    if (text.upstreamStatus !== 200) return [];
    const decoded = decodeBytes(text.bytes, text.upstreamContentType);
    const doc = new DOMParser().parseFromString(decoded.text, 'text/html');
    return collectLinks(doc, text.finalUrl).feeds.slice(0, 3);
  } catch {
    return [];
  }
}

// Feed parsing and article matching (PLAN.md §5.8). Pure: takes a parsed XML document (RSS 2.0,
// Atom or RDF) and returns normalised items; matching is scheme/www/query-insensitive, with a
// GUID-token fallback for feeds whose GUIDs are embedded in article URLs (FT).
import { cleanText, stripTags } from './text.ts';

export interface FeedItem {
  title: string;
  description?: string;
  link?: string;
  guid?: string;
  /** Raw date string from pubDate/published/updated/dc:date; parsed by the caller. */
  publishedRaw?: string;
  authors: string[];
  categories: string[];
  imageUrl?: string;
  imageAlt?: string;
}

const byLocal = (el: Element, name: string): Element[] =>
  [...el.children].filter((c) => c.localName === name);

const textOf = (el: Element): string => cleanText(el.textContent ?? '');

const firstText = (el: Element, names: string[]): string | undefined => {
  for (const name of names) {
    const found = byLocal(el, name)[0];
    const text = found ? textOf(found) : '';
    if (text) return text;
  }
  return undefined;
};

function itemImage(item: Element): { url?: string; alt?: string } {
  for (const name of ['content', 'thumbnail']) {
    const media = byLocal(item, name).find((m) => m.localName === name);
    const url = media?.getAttribute('url');
    if (url) return { url, alt: media?.getAttribute('alt') ?? undefined };
  }
  const enclosure = byLocal(item, 'enclosure')[0];
  const enclosed = enclosure?.getAttribute('url');
  if (enclosed && /image/i.test(enclosure?.getAttribute('type') ?? 'image')) {
    return { url: enclosed };
  }
  return {};
}

function parseEntry(entry: Element): FeedItem | null {
  const title = firstText(entry, ['title']) ?? '';
  if (!title) return null;

  // RSS: <link> text. Atom: <link rel="alternate" href> (or the first link with an href).
  let link = firstText(entry, ['link']);
  if (!link) {
    const links = byLocal(entry, 'link');
    const alternate =
      links.find((l) => (l.getAttribute('rel') ?? 'alternate') === 'alternate') ?? links[0];
    link = alternate?.getAttribute('href') ?? undefined;
  }

  const descriptionRaw = firstText(entry, ['summary', 'description', 'content']) ?? undefined;
  // Stripping tags can leave a space before punctuation ("…vote ."); pull it back.
  const description = descriptionRaw
    ? cleanText(stripTags(descriptionRaw)).replace(/\s+([.,!?;:])/g, '$1')
    : undefined;

  const authors = [
    ...byLocal(entry, 'creator').map(textOf),
    ...byLocal(entry, 'author').map((a) => textOf(a) || textOf(byLocal(a, 'name')[0] ?? a)),
  ].filter(Boolean);

  const categories = byLocal(entry, 'category').map((c) =>
    cleanText(c.getAttribute('term') ?? textOf(c)),
  );

  const image = itemImage(entry);
  return {
    title,
    description: description || undefined,
    link,
    guid: firstText(entry, ['guid', 'id']),
    publishedRaw: firstText(entry, ['pubDate', 'published', 'updated', 'date']),
    authors: [...new Set(authors)],
    categories: categories.filter(Boolean),
    imageUrl: image.url,
    imageAlt: image.alt,
  };
}

/** Every item/entry in the feed, in document order. */
export function parseFeed(doc: Document): FeedItem[] {
  const items: FeedItem[] = [];
  for (const el of doc.querySelectorAll('*')) {
    if (el.localName !== 'item' && el.localName !== 'entry') continue;
    const parsed = parseEntry(el);
    if (parsed) items.push(parsed);
  }
  return items;
}

/** Comparison key: scheme-, www-, query-, fragment- and trailing-slash-insensitive (§5.8). */
export function articleUrlKey(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    return `${host}${path}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

/** The distinctive token of a GUID: a UUID, or the longest dash/hex run inside it. */
function guidToken(guid: string): string | null {
  const uuid = /[0-9a-f]{8}-[0-9a-f-]{27,}/i.exec(guid)?.[0];
  if (uuid) return uuid.toLowerCase();
  const runs = guid.match(/[a-z0-9][a-z0-9-]{15,}/gi) ?? [];
  const longest = runs.sort((a, b) => b.length - a.length)[0];
  return longest && longest.length >= 16 ? longest.toLowerCase() : null;
}

/** Finds the feed item for an article URL: normalised URL match first, then GUID token (§5.8). */
export function matchFeedItem(items: readonly FeedItem[], articleUrl: string): FeedItem | null {
  const key = articleUrlKey(articleUrl);
  const byUrl = items.find((item) => {
    const candidates = [item.link, item.guid].filter(
      (v): v is string => !!v && /^https?:\/\//i.test(v),
    );
    return candidates.some((c) => articleUrlKey(c) === key);
  });
  if (byUrl) return byUrl;

  const haystack = articleUrl.toLowerCase();
  return (
    items.find((item) => {
      const token = item.guid ? guidToken(item.guid) : null;
      return token !== null && haystack.includes(token);
    }) ?? null
  );
}

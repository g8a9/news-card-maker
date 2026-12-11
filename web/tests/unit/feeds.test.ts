// Feed parsing and matching (PLAN.md §5.8, M9): RSS 2.0, Atom and RDF, URL + GUID matching.
import { describe, expect, it } from 'vitest';
import { articleUrlKey, matchFeedItem, parseFeed } from '../../src/core/feeds.ts';

const parseXml = (xml: string): Document => new DOMParser().parseFromString(xml, 'application/xml');

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Economy Weekly</title>
    <item>
      <title>Markets rally as rates hold steady</title>
      <link>https://www.economy-weekly.test/news/markets-rally?utm_source=rss</link>
      <description>&lt;p&gt;Stocks &lt;em&gt;rose&lt;/em&gt; for a third day.&lt;/p&gt;</description>
      <pubDate>Thu, 06 Nov 2026 08:30:00 +0000</pubDate>
      <dc:creator>Dana Whitfield</dc:creator>
      <category>Markets</category>
      <guid isPermaLink="false">https://www.economy-weekly.test/news/markets-rally</guid>
      <media:content url="https://cdn.economy-weekly.test/markets.jpg" type="image/jpeg" width="1200" height="800"/>
    </item>
    <item>
      <title>Another story entirely</title>
      <link>https://www.economy-weekly.test/news/other</link>
    </item>
  </channel>
</rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <title>Example Blog</title>
  <entry>
    <title>Notes on the harbour tram</title>
    <link rel="alternate" href="https://blog.example.test/post/42"/>
    <summary>All about the tram &lt;b&gt;vote&lt;/b&gt;.</summary>
    <published>2026-11-05T09:00:00Z</published>
    <author><name>Jo Bloggs</name></author>
    <category term="Transport"/>
    <media:thumbnail url="https://blog.example.test/tram.png"/>
    <id>https://blog.example.test/post/42</id>
  </entry>
</feed>`;

const RDF = `<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <item rdf:about="https://www.example.com/a">
    <title>RDF story</title>
    <link>https://www.example.com/a</link>
    <dc:date>2026-11-04</dc:date>
  </item>
</rdf:RDF>`;

describe('parseFeed', () => {
  it('parses RSS items with description HTML stripped and media images', () => {
    const items = parseFeed(parseXml(RSS));
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: 'Markets rally as rates hold steady',
      description: 'Stocks rose for a third day.',
      publishedRaw: 'Thu, 06 Nov 2026 08:30:00 +0000',
      authors: ['Dana Whitfield'],
      categories: ['Markets'],
      imageUrl: 'https://cdn.economy-weekly.test/markets.jpg',
    });
  });

  it('parses Atom entries', () => {
    const items = parseFeed(parseXml(ATOM));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'Notes on the harbour tram',
      link: 'https://blog.example.test/post/42',
      description: 'All about the tram vote.',
      publishedRaw: '2026-11-05T09:00:00Z',
      authors: ['Jo Bloggs'],
      categories: ['Transport'],
      imageUrl: 'https://blog.example.test/tram.png',
    });
  });

  it('parses RDF items', () => {
    const items = parseFeed(parseXml(RDF));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: 'RDF story', publishedRaw: '2026-11-04' });
  });

  it('skips items without a title', () => {
    const items = parseFeed(
      parseXml(
        '<rss version="2.0"><channel><item><link>https://x.test/a</link></item></channel></rss>',
      ),
    );
    expect(items).toEqual([]);
  });
});

describe('matchFeedItem (§5.8)', () => {
  const items = parseFeed(parseXml(RSS));

  it('matches ignoring scheme, www, query, fragment and trailing slash', () => {
    const hit = matchFeedItem(
      items,
      'http://economy-weekly.test/news/markets-rally/?at_medium=RSS#ref=rss',
    );
    expect(hit?.title).toBe('Markets rally as rates hold steady');
  });

  it('matches an FT-style UUID GUID embedded in the article URL', () => {
    const ft = parseFeed(
      parseXml(
        '<rss version="2.0"><channel><item><title>FT story</title>' +
          '<link>https://www.ft.com/content/other</link>' +
          '<guid>urn:uuid:12345678-1234-4234-8234-123456789abc</guid></item></channel></rss>',
      ),
    );
    const hit = matchFeedItem(
      ft,
      'https://www.ft.com/content/12345678-1234-4234-8234-123456789abc?syn-abc',
    );
    expect(hit?.title).toBe('FT story');
  });

  it('prefers a URL match over an earlier GUID-only match, and returns null when nothing fits', () => {
    const mixed = [
      {
        title: 'GUID only',
        guid: '12345678-1234-4234-8234-123456789abc',
        authors: [],
        categories: [],
      },
      {
        title: 'URL match',
        link: 'https://www.example.com/story',
        authors: [],
        categories: [],
      },
    ];
    const url = 'https://www.example.com/story/12345678-1234-4234-8234-123456789abc';
    // The URL key differs (extra path segment), so matching is by GUID here; a true URL match wins:
    expect(matchFeedItem(mixed, 'https://example.com/story')?.title).toBe('URL match');
    expect(matchFeedItem(mixed, url)?.title).toBe('GUID only');
    expect(matchFeedItem(mixed, 'https://example.com/nope')).toBeNull();
  });

  it('normalises URL keys', () => {
    expect(articleUrlKey('https://www.Example.com/News/Story/?a=1#x')).toBe(
      'example.com/News/Story',
    );
  });
});

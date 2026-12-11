import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Outlet } from '../../src/core/registry.ts';
import type { ArticleModel } from '../../src/core/types.ts';
import {
  REDDIT_PAGE_NOTE,
  REDDIT_PARTIAL_NOTE,
  REDDIT_SHARE_MESSAGE,
  REDDIT_SHORT_MESSAGE,
  redditOembedUrl,
} from '../../src/net/adapters/reddit.ts';
import {
  loadLinkedImage,
  PipelineError,
  type PipelineEvent,
  type PipelineOptions,
  resolveArticle,
  resolveFromHtml,
} from '../../src/net/pipeline.ts';
import { OUTLETS } from '../../src/state/defaults.ts';
import { CANONICAL, OEMBED_REPLY, TITLE } from '../fixtures/reddit.ts';
import { NOW, readFixture } from './helpers.ts';

const PROXY = 'http://proxy.test';

interface TextReply {
  status?: number;
  bytes: Uint8Array | string;
  type?: string;
  finalUrl?: string;
}

interface Rig {
  text: (target: string) => TextReply | { error: string; status: number } | undefined;
  image?: (target: string) => { w: number; h: number; type?: string } | 'fail';
  hn?: (id: string) => unknown;
}

/** A fake fetch standing in for the proxy, the HN API and the network between them. */
function rig(config: Rig) {
  const calls: string[] = [];
  const fetchImpl = (async (input: string) => {
    const url = String(input);
    calls.push(url);
    const hn = /^https:\/\/hacker-news\.firebaseio\.com\/v0\/item\/(\d+)\.json$/.exec(url);
    if (hn) return new Response(JSON.stringify(config.hn?.(hn[1] as string) ?? null));
    const m = /^http:\/\/proxy\.test\/api\/(text|image)\?url=(.*)$/.exec(url);
    if (!m) throw new Error(`unexpected request ${url}`);
    const target = decodeURIComponent(m[2] as string);
    if (m[1] === 'text') {
      const reply = config.text(target);
      if (!reply) return errorResponse(502, 'UPSTREAM_UNREACHABLE');
      if ('error' in reply) return errorResponse(reply.status, reply.error);
      const bytes =
        typeof reply.bytes === 'string' ? new TextEncoder().encode(reply.bytes) : reply.bytes;
      return new Response(bytes as BodyInit, {
        headers: {
          'X-Upstream-Status': String(reply.status ?? 200),
          'X-Upstream-Content-Type': reply.type ?? 'text/html; charset=utf-8',
          'X-Final-Url': reply.finalUrl ?? target,
          'X-Redirect-Count': '0',
          'X-Truncated': '0',
        },
      });
    }
    const img = config.image?.(target) ?? 'fail';
    if (img === 'fail') return errorResponse(502, 'UPSTREAM_HTTP_ERROR');
    return new Response(new TextEncoder().encode(`${img.w}x${img.h}`), {
      headers: { 'Content-Type': img.type ?? 'image/jpeg' },
    });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const errorResponse = (status: number, code: string) =>
  new Response(JSON.stringify({ error: { code, message: code } }), { status });

/** The "decoder": image bytes are the text "WxH", so tests control every image's size. */
const decode = async (blob: Blob) => {
  const [w, h] = (await blob.text()).split('x').map(Number);
  return { width: w as number, height: h as number };
};

const fixtureReply = (file: string): TextReply => {
  const { bytes, meta } = readFixture(file);
  return {
    bytes,
    status: meta.status,
    type: meta.contentType ?? 'text/html; charset=utf-8',
    finalUrl: meta.pageUrl,
  };
};

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = () => `blob:test/${++n}`;
  URL.revokeObjectURL = () => {};
});
afterEach(() => vi.restoreAllMocks());

const options = (
  r: { fetchImpl: typeof fetch },
  extra: Partial<PipelineOptions> = {},
): PipelineOptions => ({
  proxyUrl: PROXY,
  fetchImpl: r.fetchImpl,
  decode,
  now: NOW,
  retryDelayMs: 1,
  ...extra,
});

const COURIER =
  'https://www.thecourier.test/transport/2026/nov/06/council-approves-harbour-tram-line';

describe('resolveArticle: the direct path', () => {
  it('extracts, then loads images and logos, emitting progressive events', async () => {
    const r = rig({
      text: () => fixtureReply('courier-like-overlay.html'),
      image: (target) => (target.includes('wordmark') ? { w: 380, h: 120 } : { w: 1200, h: 630 }),
    });
    const events: PipelineEvent[] = [];
    const model = await resolveArticle(
      `${COURIER}?CMP=share_btn_url`,
      options(r, { onEvent: (e) => events.push(e) }),
    );

    expect(events[0]?.stage).toBe('content');
    expect(events[0]?.model.fields.title.value).toBe(
      'Council approves harbour tram line after late vote',
    );
    expect(events[0]?.model.fields.image.value).toBeNull(); // text first, images later
    expect(events.at(-1)?.stage).toBe('done');
    expect(new Set(events.map((e) => e.stage))).toEqual(
      new Set(['content', 'image', 'logo', 'done']),
    );

    expect(model.status).toBe('ok');
    expect(model.provenance).toEqual(['proxy']);
    expect(model.citeUrl).toBe(COURIER);
    expect(model.fields.siteName.value).toBe('The Courier');
    expect(model.fields.image.value?.width).toBe(1200);
    expect(model.fields.image.options.length).toBeGreaterThanOrEqual(2);
    expect(model.fields.logo.value?.ref.kind).toBe('wordmark');
    expect(model.fields.logo.value?.analysis?.aspect).toBeCloseTo(3.17, 1);
  });

  it('asks the proxy for the page the user pasted, not a cleaned-up one', async () => {
    const r = rig({ text: () => fixtureReply('courier-like-overlay.html') });
    await resolveArticle(`  ${COURIER}?CMP=share_btn_url `, options(r, { enrich: false }));
    expect(decodeURIComponent(r.calls[0] ?? '')).toContain(`${COURIER}?CMP=share_btn_url`);
  });

  it('decodes ISO-8859-1 pages', async () => {
    const r = rig({ text: () => fixtureReply('corriera-like-latin1.html') });
    const model = await resolveArticle(
      'https://www.corriera.test/cronache/26_novembre_06/citta-ponte-chiuso-1234.shtml',
      options(r, { enrich: false }),
    );
    expect(model.fields.title.value).toBe('Città, il ponte resta chiuso fino a marzo');
    expect(model.fields.siteName.value).toBe('Corriera della Città');
  });

  it('uses the registry: outlet name, brand colour and a title suffix', async () => {
    const outlet: Outlet = {
      id: 'courier',
      name: 'The Courier Group',
      domains: ['thecourier.test'],
      colors: { brand: '#112233' },
    };
    const r = rig({ text: () => fixtureReply('courier-like-overlay.html') });
    const model = await resolveArticle(COURIER, options(r, { outlets: [outlet], enrich: false }));
    expect(model.fields.siteName.value).toBe('The Courier Group');
    expect(model.brand).toMatchObject({ outletId: 'courier', color: '#112233' });
  });

  it('survives images and logos that fail to load', async () => {
    const r = rig({ text: () => fixtureReply('courier-like-overlay.html'), image: () => 'fail' });
    const model = await resolveArticle(COURIER, options(r));
    expect(model.status).toBe('ok');
    expect(model.fields.image.value).toBeNull();
    expect(model.fields.logo.value).toBeNull();
    expect(model.fields.title.value).toBeTruthy();
  });

  it('rejects logos that are too small or the wrong shape', async () => {
    const r = rig({
      text: () => fixtureReply('diario-like-legal-entity.html'),
      image: (t) =>
        t.includes('newsletter')
          ? { w: 379, h: 975 }
          : t.includes('favicon')
            ? { w: 16, h: 16 }
            : { w: 1200, h: 800 },
    });
    const model = await resolveArticle(
      'https://elperiodico.test/espana/20261106/aprobado-plan-vivienda-1.html',
      options(r),
    );
    expect(model.fields.logo.value).toBeNull(); // portrait newsletter image and a 16 px favicon
    expect(model.fields.image.value?.width).toBe(1200);
  });

  it('does not enrich blocked pages', async () => {
    const r = rig({ text: () => fixtureReply('cloudflare-challenge.html') });
    const events: PipelineEvent[] = [];
    const model = await resolveArticle(
      'https://www.economy-weekly.test/leaders/2026/11/05/the-case-for-patience',
      options(r, { onEvent: (e) => events.push(e) }),
    );
    expect(model.status).toBe('blocked');
    expect(model.blockReason).toBeTruthy();
    expect(events.map((e) => e.stage)).toEqual(['content', 'done']);
    expect(r.calls.some((c) => c.includes('/api/image'))).toBe(false);
  });

  it('retries once after a transient proxy failure', async () => {
    let attempt = 0;
    const r = rig({
      text: (target) => {
        // The title-only page is low quality, so M9 also tries feed discovery on the homepage;
        // only the article fetches count as attempts here.
        if (target !== 'https://blog.example.test/post/1')
          return fixtureReply('minimal-title-only.html');
        return ++attempt === 1
          ? { error: 'UPSTREAM_TIMEOUT', status: 504 }
          : fixtureReply('minimal-title-only.html');
      },
    });
    const model = await resolveArticle(
      'https://blog.example.test/post/1',
      options(r, { enrich: false }),
    );
    expect(attempt).toBe(2);
    expect(model.fields.title.value).toBe('My weekend notes');
    expect(model.status).toBe('partial');
  });
});

describe('resolveArticle: errors', () => {
  const failWith = async (input: string, r: ReturnType<typeof rig>) => {
    try {
      await resolveArticle(input, options(r, { enrich: false }));
    } catch (e) {
      return e as PipelineError;
    }
    throw new Error('expected failure');
  };

  it('rejects input that is not a link', async () => {
    const e = await failWith('hello there', rig({ text: () => undefined }));
    expect(e).toBeInstanceOf(PipelineError);
    expect(e.code).toBe('INVALID_INPUT');
    expect(e.message).toBe('Paste a full link, starting with https://');
  });

  it('maps a rate limit', async () => {
    const e = await failWith(
      'https://e.com/a',
      rig({ text: () => ({ error: 'RATE_LIMITED', status: 429 }) }),
    );
    expect(e.code).toBe('RATE_LIMITED');
  });

  it('maps an unreachable proxy', async () => {
    const down = {
      fetchImpl: (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch,
    };
    const e = await failWith('https://e.com/a', down as ReturnType<typeof rig>);
    expect(e.code).toBe('PROXY_UNAVAILABLE');
  });

  it('maps an origin that the proxy refuses to PROXY_UNAVAILABLE', async () => {
    const e = await failWith(
      'https://e.com/a',
      rig({ text: () => ({ error: 'ORIGIN_NOT_ALLOWED', status: 403 }) }),
    );
    expect(e.code).toBe('PROXY_UNAVAILABLE');
  });

  it('maps other proxy failures to FETCH_FAILED', async () => {
    const e = await failWith(
      'https://e.com/a',
      rig({ text: () => ({ error: 'NOT_TEXT', status: 415 }) }),
    );
    expect(e.code).toBe('FETCH_FAILED');
  });
});

describe('Hacker News adapter through the pipeline', () => {
  const item = {
    id: 4242,
    type: 'story',
    by: 'dhouston',
    time: 1_794_000_000,
    title: 'Show HN: A tiny static site generator',
    url: 'https://www.example.test/ssg',
    score: 412,
    descendants: 113,
  };

  it('builds a card from the API without touching the HN page', async () => {
    const r = rig({
      text: () => undefined,
      hn: () => item,
      image: () => ({ w: 40, h: 40, type: 'image/svg+xml' }),
    });
    const model = await resolveArticle('https://news.ycombinator.com/item?id=4242', options(r));
    expect(model.provenance).toEqual(['adapter']);
    expect(model.fields.title.value).toBe('A tiny static site generator');
    expect(model.fields.kicker.value).toBe('Show HN');
    expect(model.fields.siteName.value).toBe('Hacker News');
    expect(model.brand.color).toBe('#FF6600');
    expect(model.citeUrl).toBe('https://news.ycombinator.com/item?id=4242');
    expect(model.extras?.hn).toEqual({
      points: 412,
      comments: 113,
      by: 'dhouston',
      linkUrl: 'https://www.example.test/ssg',
    });
    expect(model.fields.logo.value?.ref.url).toBe('https://news.ycombinator.com/y18.svg');
    expect(r.calls.some((c) => c.includes('/api/text'))).toBe(false);
  });

  it('refuses comments with a pointer to the story', async () => {
    const r = rig({ text: () => undefined, hn: () => ({ id: 9, type: 'comment', parent: 4242 }) });
    const e = await resolveArticle(
      'https://news.ycombinator.com/item?id=9',
      options(r, { enrich: false }),
    ).catch((x) => x);
    expect(e).toMatchObject({
      code: 'HN_COMMENT',
      link: 'https://news.ycombinator.com/item?id=4242',
    });
  });

  it('reports a missing item', async () => {
    const r = rig({ text: () => undefined, hn: () => null });
    const e = await resolveArticle(
      'https://news.ycombinator.com/item?id=1',
      options(r, { enrich: false }),
    ).catch((x) => x);
    expect(e).toMatchObject({ code: 'HN_UNAVAILABLE' });
  });

  it('can borrow the linked article image', async () => {
    const r = rig({
      text: (t) =>
        t.startsWith('https://www.example.test/')
          ? fixtureReplyFor('placeholder-images.html', t)
          : undefined,
      hn: () => item,
      image: () => ({ w: 1600, h: 900 }),
    });
    const model = await resolveArticle(
      'https://news.ycombinator.com/item?id=4242',
      options(r, { enrich: false }),
    );
    const image = await loadLinkedImage(model, options(r));
    expect(image?.width).toBe(1600);
    expect(image?.ref.url).toContain('sites/default/files');
  });
});

const fixtureReplyFor = (file: string, finalUrl: string): TextReply => ({
  ...fixtureReply(file),
  finalUrl,
});

describe('Reddit adapter through the pipeline', () => {
  const OEMBED = redditOembedUrl(CANONICAL);
  const SHARE = 'https://www.reddit.com/r/CardMakers/s/AbC123xyz';
  const reply = (change: Partial<TextReply> = {}): TextReply => ({
    bytes: JSON.stringify(OEMBED_REPLY),
    type: 'application/json',
    ...change,
  });
  /** The pages the proxy was asked to read, in order. */
  const asked = (calls: string[]) =>
    calls
      .filter((c) => c.includes('/api/text'))
      .map((c) => decodeURIComponent(c.split('?url=')[1] as string));
  const embedOnly = () => rig({ text: (t) => (t === OEMBED ? reply() : undefined) });

  it("shows Reddit's bot-check page as blocked, not as a card", async () => {
    const page = 'https://www.reddit.com/r/CardMakers/';
    const r = rig({
      text: (t) => (t === page ? fixtureReply('reddit-challenge.html') : undefined),
    });
    const model = await resolveArticle(page, options(r, { outlets: OUTLETS }));
    expect(model.status).toBe('blocked');
    expect(model.blockKind).toBe('challenge');
  });

  it('builds a card from the embed endpoint without fetching the post page', async () => {
    const r = embedOnly();
    const model = await resolveArticle(`${CANONICAL}?utm_source=share`, options(r));
    expect(model.provenance).toEqual(['adapter']);
    expect(model.status).toBe('partial');
    expect(model.partialNote).toBe(REDDIT_PARTIAL_NOTE);
    expect(model.fields.title.value).toBe(TITLE);
    expect(model.fields.kicker.value).toBe('r/CardMakers');
    expect(model.fields.authors.value).toEqual(['u/slide_smith']);
    expect(model.fields.siteName.value).toBe('Reddit');
    expect(model.brand.color).toBe('#FF4500');
    expect(model.citeUrl).toBe(CANONICAL);
    expect(model.extras?.reddit).toBeUndefined();
    expect(asked(r.calls)).toEqual([OEMBED]);
  });

  it('shows the post for a comment link and records that', async () => {
    const r = embedOnly();
    const model = await resolveArticle(`${CANONICAL}k9x8y7z/`, options(r));
    expect(model.extras?.reddit).toEqual({ fromComment: true });
    expect(asked(r.calls)).toEqual([OEMBED]);
  });

  it.each([
    ['a missing post', { status: 404, bytes: '{}' }],
    ['a bot-check page', { bytes: '<!doctype html><title>Reddit</title>', type: 'text/html' }],
  ])('explains %s', async (_name, change) => {
    const r = rig({ text: () => reply(change) });
    await expect(resolveArticle(CANONICAL, options(r))).rejects.toMatchObject({
      code: 'REDDIT_UNAVAILABLE',
    });
  });

  it('reports a rate limit from Reddit as one', async () => {
    const r = rig({ text: () => reply({ status: 429, bytes: '' }) });
    await expect(resolveArticle(CANONICAL, options(r))).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
  });

  it.each(['https://redd.it/1q2w3e4', 'https://www.reddit.com/comments/1q2w3e4/'])(
    'asks for the full address of %s without asking Reddit',
    async (link) => {
      const r = rig({ text: () => reply() });
      await expect(resolveArticle(link, options(r))).rejects.toMatchObject({
        code: 'REDDIT_SHORT_LINK',
        message: REDDIT_SHORT_MESSAGE,
      });
      expect(r.calls).toEqual([]);
    },
  );

  it('says that a card read from a Reddit page needs checking, and only for Reddit', async () => {
    const r = rig({ text: () => undefined });
    const quiet = options(r, { outlets: OUTLETS, enrich: false });
    const page =
      '<!doctype html><html><head><meta property="og:title" content="A post about slides">' +
      '<meta property="og:description" content="Some preview text, long enough to count.">' +
      '</head><body></body></html>';
    const reddit = await resolveFromHtml(page, CANONICAL, 'paste', quiet);
    expect(reddit.status).toBe('partial');
    expect(reddit.partialNote).toBe(REDDIT_PAGE_NOTE);
    const other = await resolveFromHtml(page, 'https://www.example.test/story', 'paste', quiet);
    expect(other.partialNote).toBeUndefined();
  });

  it('follows a share link once to find the post', async () => {
    const r = rig({
      text: (t) => {
        if (t === SHARE) return { bytes: '<html></html>', finalUrl: CANONICAL };
        return t === OEMBED ? reply() : undefined;
      },
    });
    const model = await resolveArticle(SHARE, options(r));
    expect(model.citeUrl).toBe(CANONICAL);
    expect(asked(r.calls)).toEqual([SHARE, OEMBED]);
  });

  it.each([
    ['stays where it is', () => ({ bytes: '<html></html>' })],
    ['cannot be reached', () => undefined],
  ])('asks for the full address when a share link %s', async (_name, text) => {
    const r = rig({ text });
    await expect(resolveArticle(SHARE, options(r))).rejects.toMatchObject({
      code: 'REDDIT_SHARE_LINK',
      message: REDDIT_SHARE_MESSAGE,
    });
  });

  it.each([
    ['Reddit', { bytes: '', status: 429 }],
    ['the proxy', { error: 'RATE_LIMITED', status: 429 }],
  ])('keeps a rate limit from %s on a share link', async (_name, answer) => {
    const r = rig({ text: () => answer });
    await expect(resolveArticle(SHARE, options(r))).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
  });
});

describe('resolveFromHtml (bookmarklet and pasted source)', () => {
  it('builds a model from supplied HTML and records the provenance', async () => {
    const r = rig({ text: () => undefined, image: () => ({ w: 1200, h: 630 }) });
    const html = new TextDecoder().decode(readFixture('courier-like-overlay.html').bytes);
    const model = await resolveFromHtml(html, COURIER, 'paste', options(r));
    expect(model.provenance).toEqual(['paste']);
    expect(model.fields.title.value).toBe('Council approves harbour tram line after late vote');
    expect(model.fields.image.value).not.toBeNull();
    expect(r.calls.every((c) => c.includes('/api/image'))).toBe(true); // the page itself is never fetched
  });

  it('flags a pasted challenge page as blocked', async () => {
    const html = new TextDecoder().decode(readFixture('cloudflare-challenge.html').bytes);
    const model = await resolveFromHtml(
      html,
      'https://www.economy-weekly.test/x',
      'paste',
      options(rig({ text: () => undefined })),
    );
    expect(model.status).toBe('blocked');
  });
});

describe('feed and Wayback fallbacks (M9, §5.8)', () => {
  const ARTICLE = 'https://www.economy-weekly.test/news/markets-rally';
  const FEED = 'https://www.economy-weekly.test/rss.xml';
  const CHALLENGE =
    '<!doctype html><html><head><title>Just a moment...</title></head>' +
    '<body><div class="cf-chl">Checking your browser</div></body></html>';
  const RSS =
    '<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Economy Weekly</title>' +
    `<item><title>Markets rally as rates hold steady</title><link>${ARTICLE}</link>` +
    '<description>Stocks rose for a third day.</description>' +
    '<pubDate>Thu, 06 Nov 2026 08:30:00 +0000</pubDate><dc:creator>Dana Whitfield</dc:creator>' +
    '<media:content url="https://cdn.economy-weekly.test/markets.jpg"/></item></channel></rss>';
  const blockedOutlet: Outlet = {
    id: 'economy-weekly',
    name: 'Economy Weekly',
    domains: ['economy-weekly.test'],
    feeds: [FEED],
    fetch: 'blocked',
  };

  it('rescues a blocked page from the registry RSS feed', async () => {
    const r = rig({
      text: (target) => {
        if (target === ARTICLE) return { bytes: CHALLENGE, status: 403 };
        if (target === FEED) return { bytes: RSS, type: 'application/rss+xml; charset=utf-8' };
        return undefined;
      },
      image: () => ({ w: 1200, h: 800 }),
    });
    const model = await resolveArticle(ARTICLE, { ...options(r), outlets: [blockedOutlet] });
    expect(model.status).toBe('partial');
    expect(model.provenance).toEqual(['feed']);
    expect(model.fields.title.value).toBe('Markets rally as rates hold steady');
    expect(model.fields.description.value).toBe('Stocks rose for a third day.');
    expect(model.fields.published.value).toMatchObject({ y: 2026, m: 11, d: 6 });
    expect(model.partialNote).toBe(
      'Economy Weekly blocks automated reading. We used its RSS feed.',
    );
    expect(model.fields.image.value?.ref.url).toBe('https://cdn.economy-weekly.test/markets.jpg');
  });

  it('discovers the feed from the homepage when the registry has none', async () => {
    const home = 'https://www.economy-weekly.test/';
    const homeHtml =
      '<!doctype html><html><head><link rel="alternate" type="application/rss+xml" ' +
      'href="/rss.xml"></head><body>Home</body></html>';
    const r = rig({
      text: (target) => {
        if (target === ARTICLE) return { bytes: CHALLENGE, status: 403 };
        if (target === home) return { bytes: homeHtml };
        if (target === FEED) return { bytes: RSS, type: 'application/rss+xml' };
        return undefined;
      },
      image: () => ({ w: 1200, h: 800 }),
    });
    const model = await resolveArticle(ARTICLE, options(r));
    expect(model.status).toBe('partial');
    expect(model.provenance).toContain('feed');
    expect(model.fields.title.value).toBe('Markets rally as rates hold steady');
    expect(r.calls.some((c) => decodeURIComponent(c.split('?url=')[1] ?? '') === home)).toBe(true);
  });

  it('does not discover feeds when the setting is off', async () => {
    const home = 'https://www.economy-weekly.test/';
    const homeHtml =
      '<!doctype html><html><head><link rel="alternate" type="application/rss+xml" ' +
      'href="/rss.xml"></head><body>Home</body></html>';
    const r = rig({
      text: (target) => {
        if (target === ARTICLE) return { bytes: CHALLENGE, status: 403 };
        if (target === home) return { bytes: homeHtml };
        if (target === FEED) return { bytes: RSS, type: 'application/rss+xml' };
        return undefined;
      },
      image: () => ({ w: 1200, h: 800 }),
    });
    const model = await resolveArticle(ARTICLE, options(r, { feedDiscovery: false }));
    expect(model.status).toBe('blocked');
    expect(r.calls.some((c) => decodeURIComponent(c.split('?url=')[1] ?? '') === home)).toBe(false);
  });

  const healthyHtml =
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta property="og:title" content="The real page headline for this story">' +
    '<meta property="og:description" content="From the page itself.">' +
    '<meta property="og:image" content="https://cdn.economy-weekly.test/page.jpg">' +
    '<meta property="article:published_time" content="2026-11-06T08:30:00Z">' +
    '<meta property="og:site_name" content="Economy Weekly"></head><body><h1>The real page headline for this story</h1></body></html>';

  function waybackRig() {
    const calls: string[] = [];
    let availabilityAsked = false;
    const fetchImpl = (async (input: string) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://archive.org/wayback/available')) {
        availabilityAsked = true;
        return new Response(
          JSON.stringify({
            archived_snapshots: {
              closest: {
                available: true,
                timestamp: '20261101T120000Z',
                url: 'https://web.archive.org/web/20261101T120000Z/https://www.economy-weekly.test/news/markets-rally',
              },
            },
          }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      }
      const m = /^http:\/\/proxy\.test\/api\/(text|image)\?url=(.*)$/.exec(url);
      if (!m) throw new Error(`unexpected request ${url}`);
      const target = decodeURIComponent(m[2] as string);
      if (m[1] === 'text' && target === ARTICLE) {
        return new Response(CHALLENGE, {
          headers: {
            'X-Upstream-Status': '403',
            'X-Upstream-Content-Type': 'text/html',
            'X-Final-Url': target,
          },
        });
      }
      if (m[1] === 'text' && target.includes('web.archive.org')) {
        return new Response(healthyHtml, {
          headers: {
            'X-Upstream-Status': '200',
            'X-Upstream-Content-Type': 'text/html; charset=utf-8',
            'X-Final-Url': ARTICLE,
          },
        });
      }
      if (m[1] === 'image')
        return new Response('1200x630', { headers: { 'Content-Type': 'image/jpeg' } });
      return new Response(JSON.stringify({ error: { code: 'UPSTREAM_UNREACHABLE' } }), {
        status: 502,
      });
    }) as unknown as typeof fetch;
    return { fetchImpl, calls, asked: () => availabilityAsked };
  }

  it('rescues a blocked page from an Internet Archive snapshot', async () => {
    const r = waybackRig();
    const model = await resolveArticle(ARTICLE, {
      proxyUrl: PROXY,
      fetchImpl: r.fetchImpl,
      decode,
      now: NOW,
      retryDelayMs: 1,
    });
    expect(r.asked()).toBe(true);
    expect(model.status).toBe('partial');
    expect(model.provenance).toEqual(['wayback']);
    expect(model.fields.title.value).toBe('The real page headline for this story');
    expect(model.partialNote).toContain('Internet Archive');
    expect(model.extras?.wayback?.timestamp).toBe('20261101T120000Z');
  });

  it('does not ask the Archive when the setting is off', async () => {
    const r = waybackRig();
    const model = await resolveArticle(ARTICLE, {
      proxyUrl: PROXY,
      fetchImpl: r.fetchImpl,
      decode,
      now: NOW,
      retryDelayMs: 1,
      wayback: false,
    });
    expect(r.asked()).toBe(false);
    expect(model.status).toBe('blocked');
  });

  it('keeps a healthy direct page even for a registry-blocked outlet', async () => {
    const r = rig({
      text: (target) => {
        if (target === ARTICLE) return { bytes: healthyHtml };
        if (target === FEED) return { bytes: RSS, type: 'application/rss+xml' };
        return undefined;
      },
      image: () => ({ w: 1200, h: 630 }),
    });
    const model = await resolveArticle(ARTICLE, { ...options(r), outlets: [blockedOutlet] });
    expect(model.status).toBe('ok');
    expect(model.provenance).toEqual(['proxy']);
    expect(model.fields.title.value).toBe('The real page headline for this story');
  });
});

describe('brand enrichment (M8)', () => {
  const STORY = 'https://www.example.com/news/story';
  const storyPage = (head: string, body = '') =>
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Story</title>` +
    `<meta property="og:title" content="A very good story headline here">` +
    `<meta name="theme-color" content="#000000">${head}</head><body>${body}</body></html>`;

  it('merges the web-app manifest: theme colour wins over a neutral meta, icon becomes a logo', async () => {
    const manifest = JSON.stringify({
      theme_color: '#E50B4F',
      background_color: '#111111',
      icons: [{ src: '/icons/icon-512.png', sizes: '512x512', purpose: 'any' }],
    });
    const r = rig({
      text: (target) => {
        if (target === STORY)
          return { bytes: storyPage('<link rel="manifest" href="/manifest.webmanifest">') };
        if (target === 'https://www.example.com/manifest.webmanifest')
          return { bytes: manifest, type: 'application/manifest+json' };
        return undefined;
      },
      image: () => ({ w: 512, h: 512 }),
    });
    const model = await resolveArticle(STORY, options(r));
    expect(model.brand.color).toBe('#E50B4F');
    expect(model.brand.colors?.[0]).toMatchObject({ value: '#E50B4F', source: 'manifest' });
    const iconCandidate = model.logoCandidates.find(
      (c) => c.value.url === 'https://www.example.com/icons/icon-512.png',
    );
    expect(iconCandidate?.source).toBe('manifest');
    expect(model.fields.logo.value?.ref.url).toBe('https://www.example.com/icons/icon-512.png');
  });

  it('validates logos in order and stops once a wordmark and an icon have passed', async () => {
    const outlet: Outlet = {
      id: 'example',
      name: 'Example News',
      domains: ['example.com'],
      logo: {
        wordmark: { url: 'https://www.example.com/wordmark.svg' },
        icon: { url: 'https://www.example.com/icon.png' },
      },
    };
    const r = rig({
      text: (target) => (target === STORY ? { bytes: storyPage('') } : undefined),
      image: (target) =>
        target.includes('wordmark')
          ? { w: 600, h: 180 }
          : target.includes('icon')
            ? { w: 256, h: 256 }
            : { w: 64, h: 64 },
    });
    const model = await resolveArticle(STORY, { ...options(r), outlets: [outlet] });
    const targets = r.calls
      .filter((c) => c.includes('/api/image'))
      .map((c) => decodeURIComponent(c.split('?url=')[1] as string));
    expect(targets).toEqual([
      'https://www.example.com/wordmark.svg',
      'https://www.example.com/icon.png',
    ]);
    expect(model.fields.logo.options.map((o) => o.value.ref.kind)).toEqual(['wordmark', 'icon']);
  });

  it('loads a serialised header SVG logo without the proxy', async () => {
    const html = storyPage(
      '',
      '<header><a href="/"><svg class="brand-logo" viewBox="0 0 200 60"><rect width="200" height="60"/></svg></a></header>',
    );
    const fetchImpl = (async (input: string) => {
      const url = String(input);
      if (url.startsWith('data:')) return new Response('<svg xmlns="http://www.w3.org/2000/svg"/>');
      if (url.startsWith(`${PROXY}/api/image`)) return new Response('200x60');
      throw new Error(`unexpected request ${url}`);
    }) as unknown as typeof fetch;
    const model = await resolveFromHtml(html, STORY, 'paste', {
      proxyUrl: PROXY,
      fetchImpl,
      decode: async () => ({ width: 200, height: 60 }),
      now: NOW,
      retryDelayMs: 1,
    });
    expect(model.fields.logo.value?.ref.url.startsWith('data:image/svg+xml')).toBe(true);
    expect(model.fields.logo.options[0]?.source).toBe('html');
  });
});

describe('type surface', () => {
  it('keeps ArticleModel assignable for UI code', () => {
    const check = (m: ArticleModel) => m.fields.title.options.length;
    expect(typeof check).toBe('function');
  });
});

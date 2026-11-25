import { describe, expect, it } from 'vitest';
import {
  matchReddit,
  oembedToExtraction,
  parseOembed,
  REDDIT_LOGO,
  redditCanonical,
  redditOembedUrl,
} from '../../src/net/adapters/reddit.ts';
import { AUTHOR, CANONICAL, OEMBED_REPLY, POST_ID, SLUG, SUB, TITLE } from '../fixtures/reddit.ts';

describe('matchReddit', () => {
  const post = { id: POST_ID, subreddit: SUB, slug: SLUG };
  it.each([
    [CANONICAL, post],
    [`${CANONICAL}?utm_source=share&utm_medium=web3x#comments`, post],
    [
      'https://old.reddit.com/r/cardmakers/comments/1q2w3e4/',
      { id: POST_ID, subreddit: 'cardmakers' },
    ],
    ['https://np.reddit.com/r/CardMakers/comments/1q2w3e4', { id: POST_ID, subreddit: SUB }],
    ['https://reddit.com/comments/1q2w3e4', { id: POST_ID }],
    ['https://redd.it/1q2w3e4', { id: POST_ID }],
    [
      'https://www.reddit.com/user/slide_smith/comments/1q2w3e4/a_post/',
      { id: POST_ID, user: AUTHOR, slug: 'a_post' },
    ],
    ['https://www.reddit.com/u/slide_smith/comments/1q2w3e4/', { id: POST_ID, user: AUTHOR }],
    [`${CANONICAL}k9x8y7z/`, { ...post, commentId: 'k9x8y7z' }],
    [
      'https://www.reddit.com/r/CardMakers/comments/1q2w3e4/comment/k9x8y7z/',
      { id: POST_ID, subreddit: SUB, commentId: 'k9x8y7z' },
    ],
  ])('%s is a post', (url, expected) => {
    expect(matchReddit(url)).toEqual({ kind: 'post', post: expected });
  });

  it('recognises share links', () => {
    const share = 'https://www.reddit.com/r/CardMakers/s/AbC123xyz';
    expect(matchReddit(share)).toEqual({ kind: 'share', url: share });
  });

  it.each([
    'https://www.reddit.com/r/CardMakers/',
    'https://www.reddit.com/user/slide_smith/',
    'https://i.redd.it/abc123.jpg',
    'https://preview.redd.it/abc123.png?width=640',
    'https://www.reddit.com.evil.test/r/CardMakers/comments/1q2w3e4/',
    'https://notreddit.com/r/CardMakers/comments/1q2w3e4/',
    'https://news.ycombinator.com/item?id=1',
  ])('%s is not handled', (url) => {
    expect(matchReddit(url)).toBeNull();
  });
});

describe('redditCanonical', () => {
  it('builds the address printed on the card and sent to oEmbed', () => {
    expect(redditCanonical({ id: POST_ID, subreddit: SUB, slug: SLUG, commentId: 'k9x8y7z' })).toBe(
      CANONICAL,
    );
    expect(redditCanonical({ id: POST_ID, subreddit: SUB })).toBe(
      'https://www.reddit.com/r/CardMakers/comments/1q2w3e4/',
    );
    expect(redditCanonical({ id: POST_ID, user: AUTHOR, slug: 'a_post' })).toBe(
      'https://www.reddit.com/user/slide_smith/comments/1q2w3e4/a_post/',
    );
    expect(redditCanonical({ id: POST_ID })).toBe('https://www.reddit.com/comments/1q2w3e4/');
  });
  it('asks oEmbed about the canonical post', () => {
    expect(redditOembedUrl(CANONICAL)).toBe(
      `https://www.reddit.com/oembed?url=${encodeURIComponent(CANONICAL)}`,
    );
  });
});

describe('parseOembed', () => {
  it('accepts a reply with a title', () => {
    expect(parseOembed(JSON.stringify(OEMBED_REPLY))?.title).toBe(TITLE);
  });
  it.each(['<!doctype html><title>Reddit</title>', '{}', '{"title":"  "}', 'not json'])(
    'rejects %s',
    (text) => {
      expect(parseOembed(text)).toBeNull();
    },
  );
});

describe('oembedToExtraction', () => {
  const e = oembedToExtraction(OEMBED_REPLY, { id: POST_ID, subreddit: 'cardmakers' });
  it('maps the reply onto the usual fields', () => {
    expect(e.title[0]).toMatchObject({ value: TITLE, source: 'adapter', score: 1 });
    expect(e.kicker[0]?.value).toBe('r/CardMakers'); // Reddit's spelling, not the typed one
    expect(e.authors[0]?.value).toEqual(['u/slide_smith']);
    expect(e.siteName[0]?.value).toBe('Reddit');
    expect(e.logos[0]?.value).toMatchObject({ url: REDDIT_LOGO, kind: 'icon' });
    expect(e.colors[0]?.value).toBe('#FF4500');
    expect(e.canonical[0]?.value).toBe(CANONICAL); // from the reply's first link
    expect(e.pageUrl).toBe(CANONICAL);
    expect([e.description, e.published, e.images]).toEqual([[], [], []]);
  });
  it('drops a deleted author', () => {
    expect(
      oembedToExtraction({ ...OEMBED_REPLY, author_name: '[deleted]' }, { id: POST_ID }).authors,
    ).toEqual([]);
  });
  it('uses u/name as the kicker for posts on a profile', () => {
    expect(
      oembedToExtraction({ title: TITLE }, { id: POST_ID, user: AUTHOR }).kicker[0]?.value,
    ).toBe('u/slide_smith');
  });
  it('leaves the kicker empty when no subreddit is known', () => {
    expect(oembedToExtraction({ title: TITLE }, { id: POST_ID }).kicker).toEqual([]);
  });
});

describe('the address on the card', () => {
  /** The address built from a reply whose link to the post is `link`. */
  const address = (link: string, post: Parameters<typeof redditCanonical>[0]) =>
    oembedToExtraction({ ...OEMBED_REPLY, html: OEMBED_REPLY.html.replace(CANONICAL, link) }, post)
      .canonical[0]?.value;

  it("leaves out the query string of the reply's link", () => {
    const link = `${CANONICAL}?ref=share&amp;ref_source=embed`;
    expect(address(link, { id: POST_ID, subreddit: SUB })).toBe(CANONICAL);
  });

  it('ignores a link to another post', () => {
    const link = 'https://www.reddit.com/r/Other/comments/zzz999/other_post/';
    expect(address(link, { id: POST_ID, subreddit: SUB })).toBe(
      `https://www.reddit.com/r/CardMakers/comments/1q2w3e4/`,
    );
  });

  it('keeps the slug of the pasted link', () => {
    expect(address(CANONICAL, { id: POST_ID, subreddit: 'cardmakers', slug: 'typed' })).toBe(
      'https://www.reddit.com/r/CardMakers/comments/1q2w3e4/typed/',
    );
  });
});

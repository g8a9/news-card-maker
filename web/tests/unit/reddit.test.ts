import { describe, expect, it } from 'vitest';
import { matchReddit, redditCanonical, redditOembedUrl } from '../../src/net/adapters/reddit.ts';
import { AUTHOR, CANONICAL, POST_ID, SLUG, SUB } from '../fixtures/reddit.ts';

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

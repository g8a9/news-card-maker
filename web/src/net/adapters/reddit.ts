// Reddit adapter. Reddit post pages answer apps with a bot check, so a pasted link is read from
// Reddit's public embed endpoint (oEmbed) instead, through the proxy: see
// docs/superpowers/specs/2026-11-25-reddit-posts-design.md.
import type { Candidate, Extraction } from '../../core/types.ts';

export const REDDIT_BRAND = '#FF4500';
export const REDDIT_LOGO = 'https://www.redditstatic.com/shreddit/assets/favicon/192x192.png';
export const REDDIT_PARTIAL_NOTE =
  "Reddit only shares the title from a link. For the post's text and date, open the post and use the bookmarklet.";
export const REDDIT_SHARE_MESSAGE =
  "Reddit share links can't be opened from here. Open it in your browser and paste the full address, or use the bookmarklet on the post.";
export const REDDIT_COMMENT_NOTICE = 'This link points to a comment. The card shows its post.';

export interface RedditPost {
  id: string;
  subreddit?: string;
  /** Set for posts on a user's profile instead of in a subreddit. */
  user?: string;
  slug?: string;
  /** Set when the link points at a comment on the post. */
  commentId?: string;
}

export type RedditMatch = { kind: 'post'; post: RedditPost } | { kind: 'share'; url: string };

const HOST = /^(?:(?:www|old|new|np|m|sh)\.)?reddit\.com$/;
const ID = /^[a-z0-9]+$/i;
const NAME = /^[a-z0-9_-]+$/i;

const isName = (value: string | undefined): value is string => !!value && NAME.test(value);

/** What follows `/comments/`: the post id, then an optional slug and comment. */
function postFrom(
  segments: string[],
  where: Pick<RedditPost, 'subreddit' | 'user'>,
): RedditMatch | null {
  const [id, second, third] = segments;
  if (!id || !ID.test(id)) return null;
  const post: RedditPost = { id, ...where };
  if (second === 'comment' && third) {
    post.commentId = third;
  } else {
    if (second) post.slug = second;
    if (third) post.commentId = third;
  }
  return { kind: 'post', post };
}

/** A Reddit post (or a share link to one) when `url` is one, else null. */
export function matchReddit(url: string): RedditMatch | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (host === 'redd.it') {
    const [id] = parts;
    return parts.length === 1 && id && ID.test(id) ? { kind: 'post', post: { id } } : null;
  }
  if (!HOST.test(host)) return null;

  const [a, b, c] = parts;
  if (a === 'r' && isName(b) && c === 's' && parts.length === 4) return { kind: 'share', url };
  if (a === 'r' && isName(b) && c === 'comments') return postFrom(parts.slice(3), { subreddit: b });
  if ((a === 'user' || a === 'u') && isName(b) && c === 'comments') {
    return postFrom(parts.slice(3), { user: b });
  }
  if (a === 'comments') return postFrom(parts.slice(1), {});
  return null;
}

/** The post's address without comment, query or fragment: printed on the card, sent to oEmbed. */
export function redditCanonical(post: RedditPost): string {
  const where = post.user ? `user/${post.user}/` : post.subreddit ? `r/${post.subreddit}/` : '';
  const slug = post.slug ? `${post.slug}/` : '';
  return `https://www.reddit.com/${where}comments/${post.id}/${slug}`;
}

export const redditOembedUrl = (canonical: string): string =>
  `https://www.reddit.com/oembed?url=${encodeURIComponent(canonical)}`;

/** The part of Reddit's embed reply the card uses. */
export interface RedditOembed {
  title: string;
  author_name?: string;
  html?: string;
}

/** The reply, or null when it isn't JSON with a title (an HTML bot check, for example). */
export function parseOembed(text: string): RedditOembed | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const { title, author_name, html } = (data ?? {}) as Record<string, unknown>;
  if (typeof title !== 'string' || !title.trim()) return null;
  return {
    title,
    author_name: typeof author_name === 'string' ? author_name : undefined,
    html: typeof html === 'string' ? html : undefined,
  };
}

// The reply's `html` is only read with these patterns; it is never turned into elements.
const SUBREDDIT_LINK = /href="https:\/\/www\.reddit\.com\/r\/([A-Za-z0-9_]+)\/"/;
const POST_LINK = /href="(https:\/\/www\.reddit\.com\/(?:[^"]*\/)?comments\/[^"]*)"/;

const candidate = <T>(value: T): Candidate<T>[] => [{ value, source: 'adapter', score: 1 }];

/** Maps the reply to the same Extraction shape the generic extractor produces. */
export function oembedToExtraction(reply: RedditOembed, post: RedditPost): Extraction {
  const html = reply.html ?? '';
  const canonical = POST_LINK.exec(html)?.[1] ?? redditCanonical(post);
  // Reddit's own spelling of the subreddit, else the one in the pasted address.
  const subreddit = SUBREDDIT_LINK.exec(html)?.[1] ?? post.subreddit;
  const kicker = post.user ? `u/${post.user}` : subreddit && `r/${subreddit}`;
  const author = reply.author_name?.trim();
  return {
    pageUrl: canonical,
    dir: 'ltr',
    title: candidate(reply.title.trim()),
    description: [],
    kicker: kicker ? candidate(kicker) : [],
    siteName: candidate('Reddit'),
    authors: author && author !== '[deleted]' ? candidate([`u/${author}`]) : [],
    published: [],
    modified: [],
    images: [],
    logos: candidate({ url: REDDIT_LOGO, kind: 'icon' as const }),
    colors: candidate(REDDIT_BRAND),
    canonical: candidate(canonical),
    links: { feeds: [] },
    flags: {},
    warnings: [],
  };
}

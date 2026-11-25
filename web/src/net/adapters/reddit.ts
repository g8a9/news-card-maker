// Reddit adapter. Reddit post pages answer apps with a bot check, so a pasted link is read from
// Reddit's public embed endpoint (oEmbed) instead, through the proxy: see
// docs/superpowers/specs/2026-11-25-reddit-posts-design.md.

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

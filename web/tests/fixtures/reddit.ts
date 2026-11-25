// Synthetic Reddit data shared by the unit and end-to-end tests (no real post, user or subreddit).

export const SUB = 'CardMakers';
export const POST_ID = '1q2w3e4';
export const SLUG = 'were_rebuilding_our_slide_tool';
export const CANONICAL = `https://www.reddit.com/r/${SUB}/comments/${POST_ID}/${SLUG}/`;
export const TITLE = "We're rebuilding our slide tool";
export const AUTHOR = 'slide_smith';

/** What `https://www.reddit.com/oembed` answers for the post above: same keys as the real reply. */
export const OEMBED_REPLY = {
  author_name: AUTHOR,
  html: `<blockquote class="reddit-embed-bq" style="height:500px" >\n<a href="${CANONICAL}">We&#39;re rebuilding our slide tool</a><br> by\n<a href="https://www.reddit.com/user/${AUTHOR}/">u/${AUTHOR}</a> in\n<a href="https://www.reddit.com/r/${SUB}/">${SUB}</a>\n</blockquote>\n<script async src="https://embed.reddit.com/widgets.js" charset="UTF-8"></script>`,
  provider_name: 'reddit',
  provider_url: 'https://www.reddit.com',
  title: TITLE,
  type: 'rich',
  height: 500,
};

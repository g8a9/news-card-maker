# Reddit Posts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pasted Reddit post link makes a card from Reddit's embed endpoint: title, subreddit, author and the Reddit logo. The bookmarklet, pasted source or a dropped file on the post completes the card with Reddit's trimmed preview text and the date.

**Architecture:**

- **Adapter:** `web/src/net/adapters/reddit.ts` matches Reddit addresses, asks `https://www.reddit.com/oembed` through the existing proxy (`/api/text`) and maps the reply onto the usual `Extraction`, like `web/src/net/adapters/hn.ts` does.
- **Pipeline:** sends Reddit links to the adapter before the generic fetch, and marks those cards partial with a Reddit-specific banner.
- **Page refinement:** a pure step (`reddit-page.ts`) tidies Reddit pages that arrive through the bookmarklet or pasted source.
- **Bot-check detection:** `core/blocked.ts` learns Reddit's bot-check marker.
- **Unchanged:** the proxy and the CSP.

**Tech Stack:** TypeScript (strict, erasable syntax only, relative `.ts` imports), Vite, Vitest with jsdom, Playwright (Chromium, Firefox, WebKit), Biome.

**Spec:** `docs/superpowers/specs/2026-11-25-reddit-posts-design.md`. Read it first; this plan argues from it.

## Global Constraints

- **PLAN.md §12 applies in full.**
  - Never fetch a Reddit post page or Reddit's JSON API for a post link.
  - One oEmbed request per pasted link.
  - The only other Reddit page request is one fetch of a share link, to read where it redirects.
- **Post text:** the subtitle is only Reddit's own preview text (`og:description`, `twitter:description` or `meta[name=description]`). Never read or store anything from the page's body.
- **Safe parsing and rendering:** read the oEmbed `html` string with strict regular expressions only; never insert it into any document. Card strings go in through `textContent` (`h()`).
- **No proxy or CSP changes:** `proxy/` and `web/csp.ts` stay untouched, and `tests/e2e/csp.spec.ts` must pass.
- **Brand:** colour `#FF4500`. Logo: `https://www.redditstatic.com/shreddit/assets/favicon/192x192.png`, referenced by URL and never committed as a file.
- **Exact copy:**
  - Partial banner: `Reddit only shares the title from a link. For the post's text and date, open the post and use the bookmarklet.`
  - oEmbed failure: `Reddit didn't share this post. It may be removed, private or age-restricted. Open it and use the bookmarklet, or paste the page source.`
  - Share link failure: `Reddit share links can't be opened from here. Open it in your browser and paste the full address, or use the bookmarklet on the post.`
  - Comment notice: `This link points to a comment. The card shows its post.`
- **Fixtures are synthetic** (subreddit `CardMakers`, user `slide_smith`, post `1q2w3e4`). The owner's real saved page lives only in `web/tests/fixtures/live/` (gitignored) and is never committed.
- **Conventions (AGENTS.md):** no default exports, DOM through `h()`, and Biome formatting (`npm run format`).
- **Definition of done:** `npm run lint`, `npm run check:html`, `npm run typecheck`, `npm test`, `npm run build` and `npm run e2e` are all green.
- **Commits:** one commit per task on a feature branch (`reddit-posts`). The branch lands on `main` as a single commit, because AGENTS.md asks for one commit per milestone.
- **Version:** `0.2.0` in `package.json`, `web/package.json` and `proxy/package.json`.

## Review Focus

1. **Tracking parameters and fragments** (`?utm_source=share&utm_medium=web3x`, `#comments`): the same card, with the clean canonical address printed on it. Tests: Task 1 matching table, and the first Task 3 pipeline test.
2. **A subreddit typed in lower case** (`r/cardmakers`): the card shows Reddit's own spelling from oEmbed (`r/CardMakers`). Test: Task 2.
3. **Look-alike hosts and non-post Reddit pages** (`reddit.com.evil.test`, `notreddit.com`, `i.redd.it/x.jpg`, `reddit.com/r/CardMakers/`): the adapter ignores them. Non-post Reddit pages end in the blocked state, never in a card headlined "Reddit". Tests: Task 1 matching table, and Task 4.
4. **oEmbed answers 200 but with nothing usable** (an HTML bot-check page instead of JSON, or JSON without a title): the oEmbed failure message. An author of `[deleted]` gives a card without a byline. Tests: Tasks 2 and 3.
5. **Reddit rate-limits the proxy** (upstream 429 on oEmbed): the normal "Too many requests right now" message, not the oEmbed failure message. Test: Task 3.

---

## File Structure

| File                                                                                                                                                        | Responsibility                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `web/src/net/adapters/reddit.ts` (new)                                                                                                                      | Address matching, canonical address, oEmbed URL, reply parsing and mapping, Reddit constants and copy                            |
| `web/src/net/adapters/reddit-page.ts` (new)                                                                                                                 | Pure refinement of a Reddit post page from the bookmarklet, pasted source or a dropped file                                      |
| `web/src/net/pipeline.ts`                                                                                                                                   | Routes Reddit links, resolves share links, fetches oEmbed, adds the new error codes, applies the refinement in `resolveFromHtml` |
| `web/src/core/types.ts`                                                                                                                                     | `ArticleModel.partialNote` and `extras.reddit`                                                                                   |
| `web/src/core/model.ts`                                                                                                                                     | `BuildOptions.partialNote` makes a card partial and carries the text                                                             |
| `web/src/core/blocked.ts`                                                                                                                                   | The `name="js_challenge"` body marker                                                                                            |
| `web/src/brand/outlets.json`                                                                                                                                | The Reddit entry                                                                                                                 |
| `web/src/ui/editor.ts`, `web/src/ui/app.ts`                                                                                                                 | Banner text, error messages, the comment notice                                                                                  |
| `web/src/bookmarklet/collector.ts`                                                                                                                          | Only if Task 6 finds the date or title outside what it copies                                                                    |
| `web/tests/fixtures/reddit.ts` (new)                                                                                                                        | Synthetic Reddit constants shared by the unit and e2e tests                                                                      |
| `web/tests/fixtures/pages/reddit-challenge.html`, `reddit-like-post.html` (new)                                                                             | Synthetic pages, each with its `.expected.json`                                                                                  |
| `web/tests/unit/reddit.test.ts`, `reddit-page.test.ts` (new); `pipeline.test.ts`, `model.test.ts`, `registry-seed.test.ts`, `blocked.test.ts`               | Unit tests                                                                                                                       |
| `web/tests/e2e/reddit.spec.ts` (new)                                                                                                                        | End-to-end tests on three engines                                                                                                |
| `README.md`, `PLAN.md`, `CHANGELOG.md`, `docs/qa.md`, `docs/decisions/0008-reddit-posts.md` (new), `scripts/smoke-urls.txt`, the three `package.json` files | Docs and release (Task 7)                                                                                                        |

---

### Task 1: Recognising Reddit addresses

**Files:**

- Create: `web/tests/fixtures/reddit.ts`
- Create: `web/src/net/adapters/reddit.ts`
- Test: `web/tests/unit/reddit.test.ts`

**Interfaces:**

- Produces (in `reddit.ts`):
  - `interface RedditPost { id: string; subreddit?: string; user?: string; slug?: string; commentId?: string }`
  - `type RedditMatch = { kind: 'post'; post: RedditPost } | { kind: 'share'; url: string }`
  - `matchReddit(url: string): RedditMatch | null`
  - `redditCanonical(post: RedditPost): string`
  - `redditOembedUrl(canonical: string): string`
- Produces (in `web/tests/fixtures/reddit.ts`): `SUB = 'CardMakers'`, `POST_ID = '1q2w3e4'`, `SLUG = 'were_rebuilding_our_slide_tool'`, `CANONICAL = 'https://www.reddit.com/r/CardMakers/comments/1q2w3e4/were_rebuilding_our_slide_tool/'`, `TITLE = "We're rebuilding our slide tool"`, `AUTHOR = 'slide_smith'`, and `OEMBED_REPLY`. The reply has the same keys as the spec's example: `author_name: AUTHOR`, `title: TITLE`, `provider_name: 'reddit'`, `provider_url: 'https://www.reddit.com'`, `type: 'rich'`, `height: 500`. Its `html` is the spec's blockquote with these values, and with the title written as `We&#39;re rebuilding our slide tool`.

- [ ] **Step 1: Write the failing tests** in `web/tests/unit/reddit.test.ts`

```ts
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
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -w web -- tests/unit/reddit.test.ts`
Expected: FAIL, because `src/net/adapters/reddit.ts` doesn't exist yet.

- [ ] **Step 3: Implement `matchReddit`, `redditCanonical` and `redditOembedUrl`** in `web/src/net/adapters/reddit.ts`.
  - **Hosts:** `reddit.com` with an optional `www.`, `old.`, `new.`, `np.`, `m.` or `sh.` prefix (case-insensitive), plus `redd.it` exactly.
  - **Parsing:** use `new URL()`, ignore the query and the fragment, and match the path segments.
  - **Canonical:** never includes `commentId`, and always ends in `/`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -w web -- tests/unit/reddit.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/net/adapters/reddit.ts web/tests/unit/reddit.test.ts web/tests/fixtures/reddit.ts
git commit -m "feat(reddit): recognise Reddit post, comment, short and share links"
```

---

### Task 2: From an oEmbed reply to an Extraction, and the registry entry

**Files:**

- Modify: `web/src/net/adapters/reddit.ts`
- Modify: `web/src/brand/outlets.json`
- Test: `web/tests/unit/reddit.test.ts`, `web/tests/unit/registry-seed.test.ts`

**Interfaces:**

- Consumes: `RedditPost` and `redditCanonical` from Task 1.
- Produces (in `reddit.ts`):
  - `interface RedditOembed { title: string; author_name?: string; html?: string }`
  - `parseOembed(text: string): RedditOembed | null`. Returns `null` when the text isn't JSON or `title` isn't a non-blank string.
  - `oembedToExtraction(reply: RedditOembed, post: RedditPost): Extraction`
  - Constants `REDDIT_BRAND`, `REDDIT_LOGO`, `REDDIT_PARTIAL_NOTE`, `REDDIT_SHARE_MESSAGE` and `REDDIT_COMMENT_NOTICE`, holding the exact values in Global Constraints.

- [ ] **Step 1: Write the failing tests**

```ts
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
```

In `registry-seed.test.ts`:

- Add `['www.reddit.com', 'reddit']`, `['old.reddit.com', 'reddit']` and `['redd.it', 'reddit']` to the "matches the hosts people paste" table.
- Add this test:

```ts
it('gives Reddit the adapter's logo and colour, and no style defaults', () => {
  const reddit = OUTLETS.find((o) => o.id === 'reddit');
  expect(reddit?.colors?.brand).toBe(REDDIT_BRAND);
  expect(reddit?.logo?.icon?.url).toBe(REDDIT_LOGO);
  expect(reddit?.defaults).toBeUndefined();
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -w web -- tests/unit/reddit.test.ts tests/unit/registry-seed.test.ts`
Expected: FAIL, because `parseOembed` and `oembedToExtraction` aren't exported yet and there's no `reddit` outlet.

- [ ] **Step 3: Implement**
  - **Mapping:** follow `hnToExtraction` in `hn.ts`. Every candidate uses source `adapter` and score `1`. `lang`/`dir` are `undefined`/`'ltr'`, `links` is `{ feeds: [] }`, `flags` is `{}` and `warnings` is `[]`.
  - **Subreddit:** read it from `html` with `/href="https:\/\/www\.reddit\.com\/r\/([A-Za-z0-9_]+)\/"/`.
  - **Canonical address:** the first `/comments/` link in `html`, else `redditCanonical(post)`.
  - **Registry:** add the spec's §3 entry verbatim to `outlets.json`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -w web -- tests/unit/reddit.test.ts tests/unit/registry-seed.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/net/adapters/reddit.ts web/src/brand/outlets.json web/tests/unit/reddit.test.ts web/tests/unit/registry-seed.test.ts
git commit -m "feat(reddit): map oEmbed replies and add Reddit to the registry"
```

---

### Task 3: The link route in the pipeline

**Files:**

- Modify: `web/src/core/types.ts`, `web/src/core/model.ts`, `web/src/net/pipeline.ts`
- Test: `web/tests/unit/model.test.ts`, `web/tests/unit/pipeline.test.ts`

**Interfaces:**

- Consumes: everything Tasks 1 and 2 produce.
- Produces:
  - `ArticleModel.partialNote?: string` (text shown in place of the generic partial-card message)
  - `ArticleModel.extras.reddit?: { fromComment: boolean }`
  - `BuildOptions.partialNote?: string`. When it is set and the card would be `ok`, the card becomes `partial` and carries the text.
  - `PipelineErrorCode` gains `'REDDIT_UNAVAILABLE' | 'REDDIT_SHARE_LINK'`. The message of a `REDDIT_SHARE_LINK` error is `REDDIT_SHARE_MESSAGE`.

- [ ] **Step 1: Write the failing tests**

In `model.test.ts`, test that `buildModel(extraction, { ...base, partialNote: 'note' })` gives `status: 'partial'` and `partialNote: 'note'`. A blocked verdict still gives `status: 'blocked'`.

In `pipeline.test.ts`, add a `describe('Reddit adapter through the pipeline')`. It uses `rig({ text })`, where `text(target)` returns `{ bytes: JSON.stringify(OEMBED_REPLY), type: 'application/json' }` for `redditOembedUrl(CANONICAL)`. The tests:

- **Card from the embed endpoint:** resolve `${CANONICAL}?utm_source=share`. Expect:
  - `provenance` `['adapter']`, `status` `'partial'`, `partialNote` `REDDIT_PARTIAL_NOTE`
  - title `TITLE`, kicker `r/CardMakers`, authors `['u/slide_smith']`, siteName `Reddit`
  - `brand.color` `#FF4500`, `citeUrl` `CANONICAL`
  - the only `/api/text` call is for `redditOembedUrl(CANONICAL)`, so the post page itself is never fetched
- **Comment link:** resolving `${CANONICAL}k9x8y7z/` gives `extras.reddit` `{ fromComment: true }`, and oEmbed is still asked about `CANONICAL`.
- **Unusable oEmbed replies:** upstream status 404, or a 200 HTML body, rejects with code `REDDIT_UNAVAILABLE`.
- **Rate limits:** upstream status 429 rejects with code `RATE_LIMITED`.
- **Share link that resolves:** `text('https://www.reddit.com/r/CardMakers/s/AbC123xyz')` returns `{ bytes: '<html></html>', finalUrl: CANONICAL }`. The result is the card for `CANONICAL`.
- **Share link that doesn't resolve:** the same share link, with `finalUrl` left as the share link itself, rejects with code `REDDIT_SHARE_LINK` and message `REDDIT_SHARE_MESSAGE`.

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -w web -- tests/unit/model.test.ts tests/unit/pipeline.test.ts`
Expected: FAIL. The new tests fail and the existing ones still pass.

- [ ] **Step 3: Implement**
  - **Routing:** in `resolveArticle`, right after the Hacker News check, `const reddit = matchReddit(url); if (reddit) return resolveReddit(reddit, url, outlet, options);`.
  - **`resolveReddit(match: RedditMatch, inputUrl: string, outlet: Outlet | null, options: PipelineOptions): Promise<ArticleModel>`:**
    - for a share link, one `withRetry(fetchText(...))` of the share URL, then `matchReddit(text.finalUrl)`
    - then one `withRetry(fetchText(...))` of `redditOembedUrl(redditCanonical(post))`, decoded with `TextDecoder`
    - upstream 429 → `RATE_LIMITED`; any other non-200 status, or `parseOembed` returning `null` → `REDDIT_UNAVAILABLE`
    - `buildModel(oembedToExtraction(reply, post), { inputUrl, finalUrl: <its pageUrl>, provenance: ['adapter'], outlet, partialNote: REDDIT_PARTIAL_NOTE, extras: post.commentId ? { reddit: { fromComment: true } } : undefined })`
    - then `finish()`
  - **Proxy errors** map through `fromProxyError` as today. For share links, any failure other than `RATE_LIMITED` or `PROXY_UNAVAILABLE` becomes `REDDIT_SHARE_LINK`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -w web -- tests/unit/model.test.ts tests/unit/pipeline.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/core/types.ts web/src/core/model.ts web/src/net/pipeline.ts web/tests/unit/model.test.ts web/tests/unit/pipeline.test.ts
git commit -m "feat(reddit): build Reddit cards from oEmbed through the proxy"
```

---

### Task 4: Recognising Reddit's bot-check page

**Files:**

- Modify: `web/src/core/blocked.ts` (`BODY_MARKERS`)
- Create: `web/tests/fixtures/pages/reddit-challenge.html` and `.expected.json`
- Test: `web/tests/unit/blocked.test.ts`, `web/tests/unit/pipeline.test.ts`, `web/tests/unit/fixtures.test.ts` (automatic)

**Interfaces:** none new.

- [ ] **Step 1: Write the fixture and the failing tests**
  - **Fixture:** copy the structure of the real bot-check page into `reddit-challenge.html`:
    - header `<!-- fixture {"pageUrl": "https://www.reddit.com/r/CardMakers/", "inputUrl": "https://www.reddit.com/r/CardMakers/", "status": 200, "contentType": "text/html"} -->`
    - `<title>Reddit</title>`
    - the favicon `<link>`
    - a `<form hidden method="GET" action="/r/CardMakers/">` with the inputs `solution`, `js_challenge` (value `1`), `jsc_token` (value `0000`) and `jsc_orig_r`
    - an empty `<script>`
  - **`blocked.test.ts`:** `extractFixture('reddit-challenge.html').verdict` matches `{ blocked: true, kind: 'challenge' }`.
  - **`pipeline.test.ts`:** `resolveArticle('https://www.reddit.com/r/CardMakers/')`, with the proxy serving `fixtureReply('reddit-challenge.html')`, gives `status: 'blocked'` and `blockKind: 'challenge'`.

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -w web -- tests/unit/blocked.test.ts tests/unit/pipeline.test.ts`
Expected: FAIL. Today the verdict is `no-metadata`, not blocked.

- [ ] **Step 3: Implement:** add `'name="js_challenge"'` to `BODY_MARKERS`.

- [ ] **Step 4: Write the snapshot, review it, and run everything**

Run: `UPDATE_FIXTURES=1 npm test -w web -- tests/unit/fixtures.test.ts`, then `git diff web/tests/fixtures/pages/`.
Expected: only the new `reddit-challenge.expected.json` appears, with `"verdict": { "blocked": true, "kind": "challenge", ... }`.

Then run `npm test -w web`.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/core/blocked.ts web/tests/fixtures/pages/reddit-challenge.* web/tests/unit/blocked.test.ts web/tests/unit/pipeline.test.ts
git commit -m "fix(blocked): recognise Reddit's bot-check page"
```

---

### Task 5: Banner, messages and the comment notice, end to end

**Files:**

- Modify: `web/src/ui/editor.ts` (in `renderBanner`, the non-blocked message)
- Modify: `web/src/ui/app.ts` (`MESSAGES`, the failure mapping, `noticesFor`)
- Create: `web/tests/e2e/reddit.spec.ts`

**Interfaces:**

- Consumes: `partialNote`, `extras.reddit`, `REDDIT_COMMENT_NOTICE` and the `REDDIT_*` error codes from Task 3.

- [ ] **Step 1: Write the failing e2e tests** in `reddit.spec.ts`. Each one uses `mockProxy(page, { pages: { [oembed]: { body: JSON.stringify(OEMBED_REPLY), type: 'application/json' } } })` from `./helpers.ts`, where `oembed = \`https://www.reddit.com/oembed?url=${encodeURIComponent(CANONICAL)}\``. Then it fills `getByLabel('News article link')` and presses Enter.
  - **"a Reddit link gets a quick card from Reddit's embed endpoint":**
    - `.stage-scaler .nc-headline` has text `TITLE`
    - `.stage-scaler .nc-kicker` has text `r/CardMakers`
    - `.stage-scaler .nc-authors` contains text `u/slide_smith`
    - `.stage-scaler .nc-site` has text `Reddit`
    - `.banner-text` has text equal to the partial banner copy
    - `mock.textRequests` equals `[CANONICAL's oEmbed target]`
  - **"a comment link shows its post and says so":** for `${CANONICAL}k9x8y7z/`, `getByText('This link points to a comment. The card shows its post.')` is visible.
  - **"an unavailable Reddit post explains what to do":** the oEmbed target answers `{ status: 404, body: '{}', type: 'application/json' }`. `getByText` with the oEmbed failure copy is visible.

- [ ] **Step 2: Run them and see them fail**

Run: `npm run e2e -w web -- tests/e2e/reddit.spec.ts`
Expected: FAIL. The banner shows the generic partial message, and the 404 shows the generic error.

- [ ] **Step 3: Implement**
  - **`editor.ts`:** the non-blocked message becomes `a.partialNote ?? 'Only some details were found. Check the headline and add an image if needed.'`.
  - **`app.ts`:**
    - add `reddit` to `MESSAGES` with the oEmbed failure copy
    - map `REDDIT_UNAVAILABLE` to it, and `REDDIT_SHARE_LINK` to `failure.message`, as `HN_COMMENT` already does
    - in `noticesFor`, push `REDDIT_COMMENT_NOTICE` when `model.extras?.reddit?.fromComment`

- [ ] **Step 4: Run the e2e tests, then the full unit suite**

Run: `npm run e2e -w web -- tests/e2e/reddit.spec.ts tests/e2e/csp.spec.ts && npm test -w web`
Expected: PASS on Chromium, Firefox and WebKit.

- [ ] **Step 5: Commit**

```bash
git add web/src/ui/editor.ts web/src/ui/app.ts web/tests/e2e/reddit.spec.ts
git commit -m "feat(reddit): Reddit banner, messages and comment notice"
```

---

### Task 6: The page route (bookmarklet, pasted source, dropped file)

**Needs the owner's saved page (spec, open item 1).**

**Files:**

- Create: `web/src/net/adapters/reddit-page.ts`
- Create: `web/tests/fixtures/pages/reddit-like-post.html` and `.expected.json`
- Modify: `web/src/net/pipeline.ts` (`resolveFromHtml`)
- Possibly modify: `web/src/bookmarklet/collector.ts`
- Test: `web/tests/unit/reddit-page.test.ts`, `web/tests/unit/bookmarklet-collector.test.ts`, `web/tests/e2e/reddit.spec.ts`

**Interfaces:**

- Consumes: `matchReddit` and `RedditPost` (Task 1), and `REDDIT_BRAND`/`REDDIT_LOGO` (Task 2).
- Produces: `refineRedditPage(e: Extraction, doc: Document, post: RedditPost): Extraction`. It is pure and returns a new `Extraction`.

- [ ] **Step 1: Check that the saved page exists**

Run: `test -f web/tests/fixtures/live/reddit-post.html && echo present`
Expected: `present`. If the file is missing, stop and ask the owner to open the example post in their browser and use Save Page As → "Webpage, HTML Only", saving it as `web/tests/fixtures/live/reddit-post.html`.

- [ ] **Step 2: List what the page offers, without reading its body.** Write a throwaway script outside the repo that loads the file with `jsdom` and prints:
  - `<title>`
  - every `og:*`, `twitter:*` and `description` meta tag
  - each JSON-LD block's `@type`, `headline` and `datePublished`
  - the text of every `<h1>`
  - every `time[datetime]` value
  - the attribute names and values of the post element (for example `shreddit-post`), without its children

Record what holds the title (and how Reddit decorates it), the preview text, the date and any link-post target. That record goes into the ADR in Task 7.

- [ ] **Step 3: Write the synthetic fixture.** `reddit-like-post.html` uses the same tags and attributes, in the same order, with the Task 1 constants and a made-up 300-character preview text. Its header has `pageUrl` and `inputUrl` set to `CANONICAL`.

- [ ] **Step 4: Write the failing tests**

In `reddit-page.test.ts`, refine `extractFixture('reddit-like-post.html', OUTLETS.find((o) => o.id === 'reddit'))`, with `OUTLETS` from `src/state/defaults.ts`. Expect:

- title `TITLE`, with no Reddit decoration
- `description[0].value` equal to the fixture's preview text, at most 400 characters
- `published[0].value` matching the fixture's date (`y`, `m`, `d`, `hh`, `mi`, `offsetMin`)
- kicker `r/CardMakers`, authors `['u/slide_smith']`, siteName `Reddit`, `images` equal to `[]`
- nothing in the result containing the fixture's body-only sentence, a marker sentence placed only in the page body

If Step 2 found where a link post keeps its target address, add one more case. Use a copy of the fixture with the preview text removed and a target of `https://www.example.test/story`. The expected `description[0].value` is `example.test`, the target's host without `www.`, as `hnToExtraction` does.

If Step 2 showed the date or title only in something the collector doesn't copy, add a test to `bookmarklet-collector.test.ts`: the payload for the fixture contains that element's attributes but not its children's text.

Add an e2e test to `reddit.spec.ts`, "pasted Reddit page source gives the full card". Click `Paste page source`, fill `Page address` with `CANONICAL` and `Page source` with the fixture, then click `Create card`. Expect `.nc-headline` `TITLE`, a non-empty subtitle that begins with the fixture's preview text, and `.nc-meta-start` containing the fixture's date as the card formats it.

- [ ] **Step 5: Run the tests and see them fail**

Run: `npm test -w web -- tests/unit/reddit-page.test.ts`
Expected: FAIL, because `reddit-page.ts` doesn't exist yet.

- [ ] **Step 6: Implement**
  - **`refineRedditPage`:** returns the extraction with:
    - title, description and published replaced by candidates from the sources Step 2 found, with source `adapter`
    - for a link post with no preview text, the description is the target's host, when Step 2 found where the target is kept
    - kicker and authors as in Task 2
    - `images: []`
  - **Pipeline:** in `resolveFromHtml`, `const m = matchReddit(pageUrl); const refined = m?.kind === 'post' ? refineRedditPage(extraction, doc, m.post) : extraction;`. Pass `refined` to both `assessPage` and `buildModel`.
  - **Collector (only if needed):** copy that element with `el.cloneNode(false).outerHTML`, so its attributes come along but none of its contents.

- [ ] **Step 7: Snapshot, then run everything**

Run: `UPDATE_FIXTURES=1 npm test -w web -- tests/unit/fixtures.test.ts`, review `git diff web/tests/fixtures/pages/`, then `npm test -w web && npm run e2e -w web -- tests/e2e/reddit.spec.ts tests/e2e/fallbacks.spec.ts`.
Expected: only the new snapshot appears in the diff, and everything passes.

- [ ] **Step 8: Commit.** The saved page in `fixtures/live/` must not appear in `git status`.

```bash
git add web/src/net/adapters/reddit-page.ts web/src/net/pipeline.ts web/tests/fixtures/pages/reddit-like-post.* web/tests/unit/reddit-page.test.ts web/tests/e2e/reddit.spec.ts
git add web/src/bookmarklet/collector.ts web/tests/unit/bookmarklet-collector.test.ts  # only if changed
git commit -m "feat(reddit): full Reddit cards from the bookmarklet and pasted source"
```

---

### Task 7: Docs, release and the live checklist

**Files:**

- Modify: `README.md`, `PLAN.md`, `CHANGELOG.md`, `docs/qa.md`, `scripts/smoke-urls.txt`, `package.json`, `web/package.json`, `proxy/package.json`
- Create: `docs/decisions/0008-reddit-posts.md`

- [ ] **Step 1: README**
  - **Usage:** under "When a site will not let the app read it", add a Reddit paragraph: a pasted link gives the title, subreddit and author; the bookmarklet on the post adds its text and date.
  - **Third-party table:** add two rows:
    - `**Reddit** (www.reddit.com/oembed)` | `Only when the link is a Reddit post` | `The post's address, through the proxy (Reddit's public embed endpoint). For a share link, the proxy also opens that link once to find the post.`
    - `**Reddit's image server** (www.redditstatic.com)` | `When the card is for a Reddit post` | `The logo address, through the proxy.`

- [ ] **Step 2: PLAN.md**
  - **§5.8:** add a "Reddit adapter (`net/adapters/reddit.ts`, v0.2)" entry that points to the spec.
  - **§15:** add a "v0.2 — Reddit posts" line, ticked, that links the spec, this plan and ADR 0008.

- [ ] **Step 3: ADR 0008** (`docs/decisions/0008-reddit-posts.md`, in the format of 0006). It records six things:
  - oEmbed through the proxy, because it sends no CORS headers
  - Reddit's preview text as "the trimmed body" under rule 3
  - no automatic picture
  - the `js_challenge` marker
  - share links resolved once, and comment links giving their post's card
  - what Step 2 of Task 6 found on the real page

- [ ] **Step 4: Release bookkeeping**
  - **CHANGELOG:** rename `## Unreleased` to `## 0.1.0 — 2026-11-11`, and add `## 0.2.0` above it with one Reddit line.
  - **Version:** set `0.2.0` in the three `package.json` files.
  - **Smoke:** add `https://www.reddit.com/r/ItalyInformatica/comments/1y50cxm/occupysaas_they_laid_us_off_were_rebuilding_their/` to `scripts/smoke-urls.txt`.
  - **`docs/qa.md`:** add three unticked rows to "Live sites":
    - the example Reddit link on https://cards.gattanasio.cc gives the headline, `r/…`, `u/…`, the logo and the Reddit banner
    - the bookmarklet on that post adds the text and the date, in Chrome and in Safari
    - a Reddit share link opens the right post, or shows the share-link message

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run check:html && npm run typecheck && npm test && npm run build && npm run e2e && npm run registry:check`
Expected: all green, including `csp.spec.ts`, and `registry:check` reporting no problems for `reddit`.

Then start a local proxy with `npm run dev -w proxy` in another terminal and run `npm run registry:check -- --local`.
Expected: an `ok   reddit icon logo image/png …` line.

- [ ] **Step 6: Commit, then hand over.** Hand over with `superpowers:finishing-a-development-branch`, which lands the branch on `main` as one commit. Tell the owner that the `docs/qa.md` rows and open item 2 (testing a real share link) need them after deploying.

```bash
git add README.md PLAN.md CHANGELOG.md docs/qa.md docs/decisions/0008-reddit-posts.md scripts/smoke-urls.txt package.json web/package.json proxy/package.json
git commit -m "docs(reddit): v0.2 docs, decision record and release"
```

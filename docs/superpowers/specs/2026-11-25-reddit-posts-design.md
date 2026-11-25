# Reddit posts: design

- **Status:** approved by the owner, 2026-11-25
- **Scope of v0.2:** link cards only (the owner's decision, 2026-11-25). The page route (§5) comes later. ADR 0008 lists this and where the build departed from the design, including `redd.it` links (§1).
- **Release:** v0.2
- **Size:** a small project, about one of the smaller Phase 1 milestones
- **Related:** PLAN.md §5.8 (adapters), §11 (bookmarklet), §12 (hard rules); ADR 0007 (Reddit moved out of E10, issue #14)

## Why

The owner makes slide decks that cite online discussions as well as news. A Reddit post should become the same clean, citable card a news link does, instead of a screenshot with the address and date typed by hand.

Today the example link, https://www.reddit.com/r/ItalyInformatica/comments/1y50cxm/occupysaas_they_laid_us_off_were_rebuilding_their/, gives a junk card headlined "Reddit". Reddit answers the app with a bot-check page, and the app doesn't recognise that page as blocked.

## What the card shows (agreed with the owner)

It looks like every other card: same templates, themes, sizes and export.

| Slot                      | Content                                                                                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headline                  | The post title                                                                                                                                                                                                        |
| Subtitle                  | The post's text, trimmed: Reddit's own preview of the post (the text a link preview shows), cut like any other subtitle. For a post that only shares a link, the linked site's name instead, as on Hacker News cards. |
| Outlet                    | "Reddit", Reddit's logo, Reddit orange `#FF4500` as the brand colour                                                                                                                                                  |
| Kicker (the section slot) | `r/<subreddit>`                                                                                                                                                                                                       |
| Byline                    | `u/<author>`                                                                                                                                                                                                          |
| Date                      | When available                                                                                                                                                                                                        |
| Address on the card       | The canonical post address, without tracking parameters                                                                                                                                                               |

Not shown: upvote and comment counts, flair, and any automatic picture. Reddit's preview image for a text post is just the title printed on an image. The owner can still drop a picture in by hand.

```
┌───────────────────────────────────────────────┐
│ ◉ Reddit · r/ItalyInformatica                 │
│                                               │
│ OccupySaaS — They laid us off. We're          │
│ rebuilding their SaaS.                        │
│                                               │
│ The first lines of the post, trimmed like     │
│ any other subtitle…                           │
│                                               │
│ u/teorm · ‹date›                              │
│ reddit.com/r/ItalyInformatica/comments/1y50…  │
└───────────────────────────────────────────────┘
```

Where each part comes from is the key limitation:

- **A pasted link** gives the headline, outlet, subreddit, author and address. The card has no subtitle and no date, and shows the partial-card banner saying why. The owner can type a date by hand, as on any card.
- **The bookmarklet** (or pasted page source, or a dropped `.html` file) on the post adds the subtitle and the date. That works because the owner's own browser reads the page.

## Goals

1. Pasting any Reddit post link gives a card right away, with the headline, outlet, subreddit, author and address.
2. The bookmarklet, pasted source or a dropped file on a Reddit post gives the full card, including the trimmed text and the date.
3. A Reddit link never again turns into a card headlined "Reddit".
4. Nothing changes for other outlets.

## Non-goals

- Upvote and comment counts, flair, awards, images, galleries and videos.
- Cards for comments. A comment link gives the card of its post.
- Subreddit front pages, user profiles, search and wiki pages. They aren't posts.
- Reddit's official Data API (approach C below).

## Anti-goals (a failure even if it works)

- **Getting past Reddit's bot check in any way.** That includes a browser-like User-Agent, a headless browser, solving or replaying the challenge, and sending cookies (PLAN.md §12 rule 2).
- **Refused routes:** fetching Reddit post pages or the JSON API from the proxy for post links. Both refuse the app; don't retry them or work around them.
- **More than the preview text:** showing or storing anything of the post beyond Reddit's own preview text (rule 3).
- **Reddit logic in the proxy:** adding a key, a secret or Reddit-specific code there. The proxy stays a plain fetcher.
- **Bundled logo:** committing Reddit's logo file (rule 8). Reference the publisher-hosted URL.

## What we know (probed 2026-11-25)

All probes used the app's honest User-Agent. "Via proxy" means the deployed proxy at https://api.gattanasio.cc with the site's origin.

| Source                                                                          | Result (home connection and via proxy alike)                                                                                                              | Usable?                                                                |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| The post page on www.reddit.com                                                 | HTTP 200, but it is an 8 KB JavaScript bot-check page: `<title>Reddit</title>` and a hidden form with `name="js_challenge"` and `name="jsc_token"` inputs | No. It must be recognised as blocked.                                  |
| `/comments/<id>.json`, `/api/info.json?id=t3_<id>`                              | 403                                                                                                                                                       | No                                                                     |
| old.reddit.com                                                                  | Redirects to a login page                                                                                                                                 | No                                                                     |
| The post's `.rss` feed                                                          | 404 "Not Found" Atom feed, then 429 after a few requests                                                                                                  | No                                                                     |
| `https://www.reddit.com/oembed?url=<post URL>`                                  | 200 JSON. No CORS headers, so it can only be called through the proxy.                                                                                    | **Yes**, through `/api/text`, which already accepts `application/json` |
| `https://www.redditstatic.com/shreddit/assets/favicon/192x192.png` (also 64×64) | 200 `image/png` through `/api/image`                                                                                                                      | Yes, as the logo                                                       |
| Reddit's Data API (OAuth keys)                                                  | Needs Reddit's manual approval since November 2025. Third-party sites report that new requests closed on 31 October 2026 (unconfirmed).                   | Not for this release                                                   |
| The post page in a real browser                                                 | Not checked: the built-in browser refuses reddit.com                                                                                                      | Unknown. See open item 1.                                              |

The oEmbed reply for the example post, with its keys and shape exactly as returned:

```json
{
  "author_name": "teorm",
  "html": "<blockquote class=\"reddit-embed-bq\" style=\"height:500px\" >\n<a href=\"https://www.reddit.com/r/ItalyInformatica/comments/1y50cxm/occupysaas_they_laid_us_off_were_rebuilding_their/\">OccupySaaS — They laid us off. We&#39;re rebuilding their SaaS.</a><br> by\n<a href=\"https://www.reddit.com/user/teorm/\">u/teorm</a> in\n<a href=\"https://www.reddit.com/r/ItalyInformatica/\">ItalyInformatica</a>\n</blockquote>\n<script async src=\"https://embed.reddit.com/widgets.js\" charset=\"UTF-8\"></script>",
  "provider_name": "reddit",
  "provider_url": "https://www.reddit.com",
  "title": "OccupySaaS — They laid us off. We're rebuilding their SaaS.",
  "type": "rich",
  "height": 500
}
```

There is no date, score, picture or post text in it. `title` is plain text, while the `html` uses HTML entities.

## Constraints

- **PLAN.md §12 applies in full.** In particular:
  - One oEmbed request per pasted link, and only when the user asks (rule 1).
  - The oEmbed `html` may be parsed only with an inert `DOMParser` that is never attached to the page, or read with a strict pattern. Strings reach the card through `textContent` only (rule 4).
- **CSP is unchanged.** The oEmbed call goes to the proxy's origin, which `connect-src` already allows, and the logo comes through `/api/image`. `csp.spec.ts` must still pass.
- **The proxy is unchanged.** Its caching (PLAN.md §4.4) applies to oEmbed replies like any other.
- **Privacy:**
  - The README's third-party table gains two rows: Reddit's embed endpoint (asked through the proxy when a Reddit link is pasted) and redditstatic.com (the logo, through the proxy).
  - The bookmarklet route never contacts Reddit from the app.
- **Fixtures are synthetic** (AGENTS.md). A real saved Reddit page may live only in `web/tests/fixtures/live/`, which git ignores. It is there to model the synthetic fixture on and is never committed.
- **Reddit's embed terms** weren't found in full. The card uses only the title, author and subreddit, with a link back, which is what link previews do. If the terms turn out to forbid that, drop the link route and keep the bookmarklet route (approach B).

## Approaches considered

1. **A: a pasted link gives a quick card, and the bookmarklet completes it.** Chosen by the owner.
   - It works like the Hacker News adapter (`web/src/net/adapters/hn.ts`) and follows the same "partial card first, then the bookmarklet" pattern blocked news sites already use.
   - It is instant and needs no key.
   - The cost is two routes to build and test.
2. **B: bookmarklet only.** A pasted Reddit link shows the existing "couldn't read this page" screen.
   - It is smaller.
   - But the main action, pasting a link, never gives a card on its own.
3. **C: Reddit's official API with an app key.** It would give the full card from the link alone.
   - Keys now need Reddit's approval, and new requests are reportedly closed.
   - The key would have to live in the proxy, which would then be more than a plain fetcher.
   - It is dropped unless the owner already has approved access.

Ruled out without being sketched:

- **Browser disguises or headless browsers:** rule 2.
- **Reddit's feeds:** they gave 404 and then 429.
- **old.reddit.com:** it requires a login.
- **Third-party Reddit mirrors:** unreliable, and they raise terms issues.

## Design

### 1. Recognising Reddit links (`web/src/net/adapters/reddit.ts`)

**Hosts:** `reddit.com` and its subdomains `www`, `old`, `new`, `np`, `m` and `sh`, plus `redd.it`. Image hosts such as `i.redd.it` and `preview.redd.it` are not post links. Look-alike hosts such as `reddit.com.example.test` or `notreddit.com` must not match.

| Input                                                                                         | Treated as                                                                                                                                               |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/r/<sub>/comments/<id>` with an optional slug and anything after it                          | That post                                                                                                                                                |
| `/comments/<id>…` (no subreddit)                                                              | That post; the subreddit comes from the oEmbed reply                                                                                                     |
| `/user/<name>/comments/<id>…` or `/u/<name>/comments/<id>…`                                   | That post; the kicker is `u/<name>`                                                                                                                      |
| `/r/<sub>/comments/<id>/<slug>/<commentId>…` or `/r/<sub>/comments/<id>/comment/<commentId>…` | Its post, with a stage notice (the line that also says "Read from the page you were viewing"): "This link points to a comment. The card shows its post." |
| `https://redd.it/<id>`                                                                        | `https://www.reddit.com/comments/<id>/`                                                                                                                  |
| `/r/<sub>/s/<code>` (share links from Reddit's apps)                                          | See below                                                                                                                                                |
| Anything else on a Reddit host                                                                | Not taken by the adapter. It goes down the normal route and ends as blocked (§4).                                                                        |

**Canonical address:** `https://www.reddit.com/r/<sub>/comments/<id>/<slug>/`, with no query string and no fragment. The slug comes from the input when it has one, otherwise from the oEmbed reply's first link. The address printed on the card is this canonical one. oEmbed is always asked about the post's canonical address, never about a comment.

**Share links:** resolve them once through the proxy. `/api/text` follows redirects and reports `X-Final-Url`.

- If the final address is a post address, continue with it.
- Otherwise, stop with: "Reddit share links can't be opened from here. Open it in your browser and paste the full address, or use the bookmarklet on the post."
- This is untested: the builder needs a real share link (open item 2).

### 2. The link route (oEmbed)

**The request:** one call, `GET <proxy>/api/text?url=<encoded https://www.reddit.com/oembed?url=<encoded canonical address>>`. It uses the same client timeout and retry as other fetches (12 s abort, one retry on 502/504).

**Mapping onto the usual `Extraction`**, so the card is built like any other:

| Field                              | Value                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`                            | `title`, trimmed                                                                                                                                                         |
| `authors`                          | `["u/" + author_name]`, unless the name is empty or `[deleted]`                                                                                                          |
| `kicker`                           | `r/<sub>`, spelled as in the subreddit link in `html` (Reddit's own capitalisation; people often type `r/italyinformatica`); otherwise from the address; otherwise empty |
| `siteName`, logo, brand colour     | From the registry entry (§3)                                                                                                                                             |
| `description`, `published`, images | Empty                                                                                                                                                                    |
| `canonical`                        | The canonical address (§1)                                                                                                                                               |
| Provenance                         | `adapter`                                                                                                                                                                |

**Status:** the card is **partial**. The banner shows "Reddit only shares the title from a link. For the post's text and date, open the post and use the bookmarklet." in place of the generic partial message, with the usual buttons. How the adapter supplies this text is the builder's call; the editor's banner is in `web/src/ui/editor.ts`.

**Errors:**

- Proxy and network failures map as they do today (`PROXY_UNAVAILABLE`, `RATE_LIMITED`).
- If oEmbed itself fails (its HTTP status is not 200, or the body isn't JSON with a title), the app shows: "Reddit didn't share this post. It may be removed, private or age-restricted. Open it and use the bookmarklet, or paste the page source." This mirrors the Hacker News error codes, for example a new `REDDIT_UNAVAILABLE`.

**Style defaults:** none. The registry entry has no `defaults`, so a Reddit card starts from the normal default style like other outlets. Hacker News differs here.

### 3. Registry entry (`web/src/brand/outlets.json`)

```json
{
  "id": "reddit",
  "name": "Reddit",
  "domains": ["reddit.com", "redd.it"],
  "colors": { "brand": "#FF4500", "paper": null },
  "logo": {
    "icon": {
      "url": "https://www.redditstatic.com/shreddit/assets/favicon/192x192.png",
      "onDark": "original",
      "onLight": "original"
    }
  },
  "fonts": { "headline": "sans" },
  "feeds": [],
  "fetch": "ok",
  "verified": "2026-11-25"
}
```

`fetch` stays `"ok"`, because `registry:check` requires feeds for `"blocked"` outlets and Reddit has no usable feed. The adapter never fetches the page anyway. `npm run registry:check -- --local` must pass, which loads the logo through the proxy.

### 4. Recognising Reddit's bot-check page (`web/src/core/blocked.ts`)

Add `name="js_challenge"` to `BODY_MARKERS`, so the page counts as a `challenge`. The existing guard applies the marker only when the page has no structured title, as for the other markers.

The effect: any Reddit address the adapter doesn't take, such as a subreddit page or a share link that couldn't be resolved, shows the blocked state with its three actions instead of a junk card.

Add the synthetic fixture `reddit-challenge.html` and its `.expected.json`.

### 5. The page route (bookmarklet, pasted source, dropped file)

`resolveFromHtml` runs the generic extractor with the Reddit outlet as today. A Reddit refinement step then runs when the outlet is Reddit and the address is a post. It is a pure function over the document and the extraction. It sets:

- **Headline:** the post title, without the decorations Reddit adds around it on its own pages (to be read off the real page).
- **Subtitle:** Reddit's preview text from `og:description`, `twitter:description` or `meta[name=description]`, cut by the usual subtitle rules (`truncate` to 400 characters, then the card's own fitting). Never take anything from the page's body. For a post that only shares a link, use the linked site's name if the page exposes the link's address. The link route never knows it, because oEmbed doesn't say.
- **Date:** from the page's own data for the post, which is likely one of JSON-LD `datePublished`, the post's `<time datetime>` or a creation-time attribute on the post element. If none is found, no date.
- **Kicker, byline, outlet and canonical address:** as in §1 and §2.
- **Images:** drop every image candidate on Reddit cards.

**Collector:** the bookmarklet collector (`web/src/bookmarklet/collector.ts`) copies `<title>`, every `<meta>`, some `<link>`s, JSON-LD, header logos, `<h1>`s and `<time datetime>` elements today. If the title or the date only lives somewhere it doesn't copy, such as an attribute on the post element, copy only that element's attributes and never its contents. That keeps to §11 and rule 3.

All of this depends on what the real page holds, which nobody has seen yet (open item 1).

### 6. Messages and docs

- **UI messages:** the new error and notice texts above go next to the Hacker News ones in `web/src/ui/app.ts`.
- **README:**
  - supported links: Reddit posts, with the title from a link, and the text and date through the bookmarklet
  - the two third-party rows
  - one line in the privacy section
- **PLAN.md:** add Reddit to the adapters in §5.8, and add a v0.2 note in §15 that points to this design.
- **New ADR (`docs/decisions/0008-…`):** records four decisions:
  - oEmbed is the link source
  - Reddit's preview text is how "the trimmed body" fits rule 3
  - Reddit cards get no automatic picture
  - Reddit's bot-check marker
- **CHANGELOG:** a v0.2 line, and the version goes to 0.2.0.
- **`docs/qa.md`:** rows for the example link on https://cards.gattanasio.cc, and for the bookmarklet on a real post in Chrome and in Safari.
- **`scripts/smoke-urls.txt`:** add the example post, so the weekly Smoke run notices if oEmbed stops working.

## Testing

- **Unit (Vitest):**
  - address matching for every form in §1, including look-alike hosts and non-post Reddit pages
  - building the canonical address
  - the oEmbed mapping, on synthetic replies: a normal one, a `[deleted]` author, a missing title, entities in `html`, no subreddit in the address
  - the page-route refinement
  - recognising the bot-check page
- **Fixtures:**
  - `web/tests/fixtures/pages/reddit-like-post.html` and its `.expected.json`, modelled on the structure of the real page (open item 1) with made-up text
  - `reddit-challenge.html` and its `.expected.json`
- **End-to-end (Chromium, Firefox, WebKit):**
  - **Pasted link:** `mockProxy` (`web/tests/e2e/helpers.ts`) serves a synthetic oEmbed reply. Expect the headline, `r/…`, `u/…`, the Reddit logo and the Reddit banner text.
  - **oEmbed failure:** an oEmbed 404 shows the error message.
  - **Pasted page source:** the synthetic Reddit page gives the subtitle and the date.
  - **CSP:** `csp.spec.ts` still passes.
- **Live (manual, recorded in `docs/qa.md`):**
  - the example link on the deployed site
  - the bookmarklet on that post in Chrome and in Safari

## Left to the builder

- **Code shape:** module layout and names, and how the adapter gives the partial banner its own text.
- **Clean-up rules:** the exact title and preview-text clean-up, once the real page has been seen.
- **Share links:** whether to try oEmbed directly on a share link before resolving its redirect.
- **Logo:** which publisher-hosted Reddit logo to use. The 192 px PNG above is checked and fine.
- **Commits:** how the work splits into commits. The repo's rule is one commit per milestone (AGENTS.md).

## Order of work

§1–§4 and their tests need nothing from the owner, so they come first: address matching, the link route, the registry entry and recognising the bot-check page. §5 waits for open item 1. Share-link resolution waits for open item 2, and until then a share link gets the message in §1.

## Open items that need the owner

1. **A saved copy of the example post**, saved from the owner's browser with Save Page As → "Webpage, HTML Only" into `web/tests/fixtures/live/reddit-post.html`. Git ignores that folder; the copy stays on this machine and is never committed. It shows what Reddit's page hands the bookmarklet: title format, preview text, date and images. It is needed before the page-route work starts.
2. **One Reddit share link** (`reddit.com/r/…/s/…`, from the Share button in Reddit's app), to test resolving share links.

## Risks

- **Reddit changes or closes oEmbed.** The link route then fails with the error message, which points to the bookmarklet. The weekly Smoke run catches it.
- **Reddit's embed terms forbid this use.** Drop the link route and keep the rest (approach B).
- **Reddit changes its page markup.** The page-route refinement falls back to the generic extractor. The fixture is a snapshot and goes stale.
- **Reddit rate-limits the proxy's addresses.** oEmbed answers 429, and the app shows its normal "too many requests" message.

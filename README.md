# News Card Maker

[![CI](https://github.com/g8a9/news-card-maker/actions/workflows/ci.yml/badge.svg)](https://github.com/g8a9/news-card-maker/actions/workflows/ci.yml)

**Paste a news link. Get a clean, citable card for your slides.**

Think [carbon.now.sh](https://carbon.now.sh), but for headlines: News Card Maker reads an article
the way a link preview does — headline, subtitle, picture, outlet logo and brand colour, date,
author, the address to cite — lays it out as a polished card, and copies it to your clipboard as a
PNG. Then it gets out of your way.

**Try it live:** [cards.gattanasio.cc](https://cards.gattanasio.cc) · **Source:** this repo ·
**Licence:** MIT

![Five cards from one made-up article: Classic, Split in dark, Headline on paper, Hero over the picture, and Browser with window chrome](docs/screenshots/cards.png)

_Five templates, one invented article. Nothing in this repository is a real publisher's page,
picture or logo — every screenshot and fixture is synthetic._

## Quick start

1. **Paste an article link** on the start page and press **Enter** (or paste anywhere on the page).
2. **Tweak it** — click any text on the card to jump to its field, drag the picture to move its
   focus, drop in your own image, swap templates/themes/sizes in the panel.
3. **Copy image** and paste straight into Google Slides, PowerPoint or Keynote — or **Download**
   as PNG, JPEG or WebP at 1×–4×.

No account, no tracking, nothing to install. `?url=<link>` in the address also loads a card
directly, which makes it easy to wire into other tools.

![The editor: card preview on the left, settings panel on the right, action bar below](docs/screenshots/editor.png)

## Features

### Six templates, designed for slides

| Template     | Looks like                                                              | Best for                        |
| ------------ | ----------------------------------------------------------------------- | ------------------------------- |
| **Classic**  | Picture on top, masthead, headline, subtitle, meta line                 | The everyday default            |
| **Split**    | Text beside a full-height picture                                       | 16:9 slides, landscape          |
| **Headline** | No picture — just a big headline and an accent bar                      | Minimal decks, title slides     |
| **Hero**     | Full-bleed picture, white text over a scrim, mono-white logo            | 1:1 posts, 4:5 and 9:16 stories |
| **Browser**  | Classic inside window chrome with an address pill                       | Showing “this is a real page”   |
| **Strip**    | One compact citation row: outlet tile, site · date, headline, thumbnail | Slide footers, 14–18u tall      |

- **Six themes** — Light, Dark, Brand (the outlet's own colour), Paper, Image (derived from your
  photo's palette) and Mono — all with contrast-checked text, plus a custom accent colour.
- **Every size that matters**: auto-height, 16:9, 4:3, 3:2, 1.91:1 (Open Graph), 2:1, 1:1, 4:5,
  9:16 and custom — and in auto height the **Width slider reflows the text** (narrower card →
  same font, more lines) instead of just zooming.
- **Text fitting that behaves**: headlines shrink to fit fixed sizes, subtitles clamp, and if
  something still doesn't fit the card tells you what it hid (“Subtitle hidden to fit”) instead
  of silently overflowing.
- **A carbon-style frame** (optional padding, solid/gradient/brand/blurred-image backgrounds,
  shadows) — off by default, so copies keep transparent rounded corners.
- **Image filters baked for export**: Greyscale, Dim and a brand-colour **Duotone** that
  re-tints with your accent swatch — all pre-baked on canvas, never CSS filters.
- **Type that respects the article**: Newsreader/Source Serif/Inter Tight/Inter/JetBrains Mono/
  System, with CJK, Arabic and Hebrew fallback stacks, right-to-left mirroring, and per-article
  date locales. **Highlight** a phrase in the headline with `==markers==` (or the Highlight
  button) to render it as a marker highlight in the accent colour.
- **QR code toggle**: a scannable QR plate at the end of the meta line encoding the full article
  URL — generated locally in your browser (no QR service), on white with a quiet zone so it
  scans on any theme. Great for “open the source” moments in a room.

### Made to be cited

- **Copy citation…** — Plain, Markdown, APA 7, MLA 9, Chicago and BibTeX, built from the card's
  headline, outlet, authors, date and link (with graceful gaps when a piece is missing).
- **Copy alt text** — `News headline from {Outlet}: “{Headline}” ({date})`, the same string the
  preview announces to screen readers, ready for slide-tool alt text fields.
- **Copy link** — the address bar carries the card's style and text edits in `#s=…` next to
  `?url=…`, so a copied link (or a reload) restores the exact card on any machine.
- **Presets** — save named styles (“Lecture deck”), apply them in one click, and export/import
  them as JSON to keep a deck consistent across computers.
- **Recent cards** — the start page shows your last 30 link cards with thumbnails (stored only
  in your browser's IndexedDB, clearable anytime). Your last-used style is remembered too.

### Works even when a site says no

Some outlets (The Economist, the New York Times, the Financial Times…) show bots a challenge
instead of the page. The app never tries to get past that. Instead, in order:

1. **Feed & Archive rescue (automatic).** For outlets known to block readers — and whenever a
   page comes back unreadable — the card is rebuilt from the outlet's **RSS/Atom feed** (registry
   feed, page-declared feed, or homepage discovery) and from **Internet Archive snapshots**,
   merged into one partial card with an honest banner: _“Economist blocks automated reading. We
   used its RSS feed.”_ You can switch either fallback off in **Settings**.
2. **Bookmarklet.** Drag it to your bookmarks bar; on any page you can open (paywalls included,
   since your own browser does the reading) it hands the card straight to the app. Only preview
   metadata travels back, inside the page address — no server ever sees it, and the article text
   is never included.
3. **Paste page source** (or drop a saved `.html` file anywhere) — the address is found in the
   source itself.
4. **Start from scratch** — type the fields, or pick from the 35-outlet built-in registry to get
   a verified logo and brand colours instantly.

Special cases handled: **Hacker News** items (points/comments meta included) and **Reddit posts**
(title, subreddit, author and logo via Reddit's public embed endpoint, with a “check this card”
notice — Reddit serves bots a wall instead of the post, so text/date aren't included; comment
links card the parent post, and `redd.it` short links explain themselves).

### How the reading works

Extraction runs **entirely in your browser**, as a pure function shared by the link, bookmarklet
and paste paths. It layers JSON-LD, Open Graph, Twitter, Parse.ly, Sailthru, microdata and
headings; validates logos (rejecting photos and junk with clear backgrounds, keeping real
wordmarks), reads the outlet's web-app manifest for brand colours, re-ranks candidates by
agreement, and always shows you the alternatives — every field has a “found on the page” value
underneath your edit, and reset brings it back. Only headline-level metadata is ever fetched:
**the article body is never fetched, stored or shown.**

| Shortcut                    | Does                      |
| --------------------------- | ------------------------- |
| `/` or `Ctrl/⌘ L`           | Focus the link field      |
| `Enter`                     | Create the card           |
| `Ctrl/⌘ V` (no field focus) | Paste a link or an image  |
| `Ctrl/⌘ C` (no text picked) | Copy the card as an image |
| `Ctrl/⌘ S`                  | Download the card         |
| `?`                         | Show the shortcuts        |

## Privacy and third parties

No analytics, no tracking, no cookies. Your settings, last-used style and presets live in
`localStorage`, and recent cards (last 30, thumbnails included) in IndexedDB — **all of it on
this device only**, deletable anytime (Clear history on the start page; delete presets in the
panel). Fonts are bundled with the app, not loaded from a font service. Here is everything that
is contacted, and why:

| Who                                                            | When                                                           | What they see                                                                                                                                                                                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The app's host** (GitHub Pages)                              | Loading the app                                                | Your IP address and the usual request metadata, as for any website. Nothing about your cards.                                                                                                                                     |
| **The fetch proxy** (a Cloudflare Worker you or the owner run) | When you ask for a link, and for the images and logos it names | The address you asked for and the image addresses, and your IP address. It sends no cookies and keeps no URLs in its logs. It briefly caches fetched pages and images at Cloudflare's edge, shared by everyone, and nothing else. |
| **The publisher's own server**                                 | When you ask for its link                                      | One request for that page, then its declared images and logos, from the proxy with an honest `User-Agent` that names this tool.                                                                                                   |
| **Hacker News** (`hacker-news.firebaseio.com`)                 | Only when the link is a Hacker News item                       | The item number, straight from your browser (the site's own public API).                                                                                                                                                          |
| **Wikimedia Commons**                                          | When a built-in outlet's logo is hosted there                  | The logo address, through the proxy.                                                                                                                                                                                              |
| **Reddit** (`www.reddit.com/oembed`)                           | Only when the link is a Reddit post                            | The post's address, through the proxy (Reddit's public embed endpoint). For a share link, the proxy also opens that link once to find the post.                                                                                   |
| **Reddit's image server** (`www.redditstatic.com`)             | When the card is for a Reddit post                             | The logo address, through the proxy.                                                                                                                                                                                              |
| **Internet Archive** (`archive.org`)                           | Only when a page blocks reading and the fallback is on         | The article address, straight from your browser, to ask whether a snapshot exists. The snapshot itself is then read through the fetch proxy.                                                                                      |
| **Google** (`www.google.com/s2/favicons`)                      | Never by default; only if you switch it on under Settings      | The site's host name, through the proxy, when no logo was found.                                                                                                                                                                  |

The bookmarklet, pasted source and manual mode never contact the publisher at all. When a page
blocks reading, the fallbacks may also ask the proxy for the outlet's RSS feed, its homepage (to
find that feed) and an Archive snapshot. **Settings** (bottom of the landing page, or the sliders
icon in the editor) switch the Archive fallback, homepage feed discovery and the Google favicon
fallback off and on; they are stored in this browser only.

## Fair use, trademarks and manners

Logos identify the source of a citation; they belong to their publishers, and this project is not
affiliated with any of them. The app references publisher-hosted logo addresses instead of
bundling logo files. Headlines and the other metadata shown are what publishers expose in their
pages for link previews. The tool fetches only when you ask, one page plus the assets it declares,
never crawls, never impersonates a crawler or a browser, never sends a `Referer`, and never tries
to get around a paywall or bot protection (see “Hard rules” in [AGENTS.md](AGENTS.md)).

## Tech stack

A deliberately small, dependency-light stack — a static site, one tiny Worker, and everything
else running in your browser. No UI framework, no backend of our own beyond the fetch proxy.

```
browser ──► web/ (static site: Vite + TypeScript, no framework)
              │  extraction, rendering and export all run here, in the tab
              ▼
           proxy/ (Cloudflare Worker) ──► the publisher's page and images
```

### Frontend (`web/`)

| Piece               | Choice                                                                                                                                                                     | Why                                                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language / build    | **TypeScript** (strict, erasable syntax only) + **Vite 8**                                                                                                                 | Node can run `core/`, `net/` and `brand/` directly from scripts; no build-step magic                                                               |
| UI                  | **Vanilla TypeScript**, no framework — a ~40-line store, schema-generated panel controls, DOM built with a typed `h()` helper                                              | Small, auditable, and exactly what the owner asked for; extracted strings only ever enter via `textContent` (`check:html` enforces no `innerHTML`) |
| Card rendering      | DOM + CSS templates sized in a `--u` unit anchored to the 1200px design width (ADR 0015), themes with guaranteed contrast (`culori` colour science)                        | The preview _is_ the export; native text wrapping/balancing, RTL and CJK come free                                                                 |
| PNG export          | **[@zumer/snapdom](https://www.npmjs.com/package/@zumer/snapdom) 3.7**, behind `export/capture.ts`                                                                         | Won the M5 spike on Firefox fidelity/speed; loaded **lazily** on first capture (it's ~99 KB) so the landing page stays lean                        |
| QR codes            | **uqr 0.1** — local encoding, rendered as one inline SVG path                                                                                                              | No QR service, no network, crisp at any export scale                                                                                               |
| Fonts               | Self-hosted `@fontsource-variable/*` (Newsreader, Source Serif 4, Inter, Inter Tight, JetBrains Mono)                                                                      | Same-origin fonts embed reliably in exports; nothing is requested from Google Fonts                                                                |
| State & persistence | Tiny pub/sub store; `localStorage` for settings/style/presets; **IndexedDB** for recent-card history (thumbnails stored as ArrayBuffer — Safari/WebKit refuse Blobs there) | Works offline-ish and survives reloads; everything degrades silently if storage is unavailable                                                     |
| Security            | CSP as a `<meta>` tag (GitHub Pages can't set headers), generated by `web/csp.ts` and injected at build time; URL attributes restricted to http(s)/blob/data-image         | One allowlist for every endpoint the app may touch, verified by a dedicated e2e suite                                                              |

### Proxy (`proxy/`)

A single **Cloudflare Worker** (Wrangler 4, no dependencies beyond web-standard APIs) that only
fetches — it never parses. Browsers can't read cross-origin pages, so one honest hop through a
server you control is the whole backend. Hardening: origin allowlist, every redirect hop
re-checked against private/loopback/reserved targets, six-redirect cap with a per-request cookie
jar, byte caps (3 MB text / 15 MB images), magic-byte sniffing, rate limits, **no cookies or
`Referer` forwarded, no URLs in logs**. Full contract below; because it's dependency-free
web-standard code, it ports to other edge runtimes with little glue.

### Tooling & quality gates

| Tool               | Role                                                                                                                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Biome 2**        | Lint + format (single quotes, semicolons, 100 cols), plus `check:html` (no `innerHTML`-style APIs in `web/src`)                                                                                |
| **Vitest 5**       | 700+ unit tests: web in jsdom, proxy in the Workers runtime (`@cloudflare/vitest-plugin`)                                                                                                      |
| **Playwright**     | 270+ e2e tests on **Chromium, Firefox and WebKit** — incl. axe accessibility audits (`@axe-core/playwright`), exported-PNG visual baselines, and QR scan-back verification (`jsqr`, test-only) |
| **Lighthouse**     | Performance 98 / Accessibility 100 on the landing page (local lab run, `docs/qa.md`)                                                                                                           |
| **Bundle budget**  | Initial JS **≤120 KB gzipped** enforced in CI by `npm run check:bundle` (currently ~74 KB; snapdom is lazy)                                                                                    |
| **GitHub Actions** | `CI` on every push (lint → typecheck → tests → build → bundle → e2e), `Deploy` to GitHub Pages (+ proxy when it changes), weekly live `Smoke` workflow                                         |

### Project layout

- `web/src/core` — pure extraction & ranking (JSON-LD, Open Graph, Twitter, Parse.ly, Sailthru,
  microdata, headings), dates/URLs, blocked-page detection, feed parsing/matching, citations.
  No network, no globals besides a passed-in `Document`.
- `web/src/net` — proxy client, the resolve pipeline (direct → feeds/Wayback fallbacks →
  enrichment), Hacker News and Reddit adapters, image/logo loading.
- `web/src/brand` — the 35-outlet registry (`outlets.json`, logos/colours/defaults referenced by
  URL, never bundled), logo analysis/treatments, colour themes with contrast guarantees, palettes.
- `web/src/render` — the six templates from shared parts, fitting, fonts, the QR plate.
  `web/src/export` — clipboard/download/share actions and the snapdom capture adapter.
  `web/src/ui` + `web/src/state` — editor, panel, dialogs, store, persistence, share-state codec.
- `web/src/bookmarklet` — the collector that runs on the publisher's page, its receiver, and the
  esbuild step that bundles it (`generated.ts`, gitignored).
- `web/dev/gallery.html` — every template × theme × size on synthetic fixtures (~600 cards),
  the target of the gallery, visual and overflow tests.
- `proxy/` — the Worker. `scripts/` — smoke runs, registry checks, inspection, screenshots.
  `docs/decisions/` — ADRs recording every deviation from [PLAN.md](PLAN.md).

Tests live next to their workspace (`web/tests/{unit,e2e,fixtures}`, `proxy/test`). Fixtures are
hand-made synthetic pages; real pages, pictures and logos are never committed.

## Development

You need Node 24 or newer (`.nvmrc` pins the version CI uses).

```bash
npm install
npm run dev          # proxy (wrangler dev) on :8787 and the web app (Vite) on :5173
```

`wrangler dev` works locally without a Cloudflare account.

| Command                             | What it does                                                               |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `npm run lint` / `npm run format`   | Biome check / check with fixes                                             |
| `npm run check:html`                | Fails if `innerHTML`-style APIs appear in `web/src`                        |
| `npm run check:bundle`              | Fails if initial JS exceeds 120 KB gzipped (run `npm run build` first)     |
| `npm run typecheck`                 | `tsc --noEmit` for web, proxy and scripts                                  |
| `npm test`                          | Vitest: web unit tests (jsdom) and proxy tests (in the Workers runtime)    |
| `npm run build`                     | Production build of the web app (`web/dist`)                               |
| `npm run e2e`                       | Playwright on Chromium, Firefox and WebKit, against a built and served app |
| `npm run smoke -- --local`          | Live run against real outlets through a local proxy (not a merge gate)     |
| `npm run registry:check -- --local` | Checks the outlet registry, and that every logo and feed URL loads         |
| `npm run inspect -- <url>`          | Prints what extraction finds on one page, through a local proxy            |
| `npm run screenshots`               | Regenerates the pictures in this README from synthetic data                |

[PLAN.md](PLAN.md) is the full design; planned work is tracked as
[GitHub issues](https://github.com/g8a9/news-card-maker/milestones) (milestones `v1.0` — shipped —
and `v1.1` — extras in progress). [AGENTS.md](AGENTS.md) is the working summary for people and
coding agents, [docs/decisions](docs/decisions) records where the build departed from the plan,
and [docs/qa.md](docs/qa.md) lists what still needs a human with a real browser.

## Deploying (steps for the owner)

The site is static and lives on GitHub Pages. The only server is the small fetch proxy, a Cloudflare
Worker, because browsers cannot read other sites' pages. Both deploy from GitHub Actions
([`deploy.yml`](.github/workflows/deploy.yml)). Everything below is one-time setup that needs your
accounts, so nothing here can be done for you:

1. **Create the repository** on GitHub and push this code to its `main` branch. The workflow builds the
   site with the repository's name as its path, so the site ends up at
   `https://<you>.github.io/<repository>/`.
2. **GitHub Pages:** Settings → Pages → **Source: GitHub Actions**.
3. **Cloudflare:** create a free account. Create an API token from the "Edit Cloudflare Workers" template
   and note your Account ID (Workers & Pages, right-hand column).
4. **GitHub secrets and variables:** Settings → Secrets and variables → Actions.
   - Secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
   - Variable: `PROXY_URL`, the address of the deployed Worker. You get it from the first run (next step).
5. **First run:** push (or run the **Deploy** workflow by hand). The proxy job deploys the Worker and
   prints its address (`https://news-card-proxy.<your-subdomain>.workers.dev`). The site job stops
   with a message because `PROXY_URL` is not set yet. Set it to that address and re-run the workflow.
   The proxy allows requests from `https://<you>.github.io` by default.
6. **Check it:** open the site, paste a link, copy a card. Then run **Smoke** once from the Actions tab
   for a report on a dozen real outlets.

Optional:

- **Custom domain.** Set the repository variables `BASE_PATH` to `/` and `ALLOWED_ORIGINS` to the
  site's origin (comma-separated for several). Serving the proxy on your own domain on Cloudflare also
  switches on edge caching, which Cloudflare only guarantees on custom domains.
- **One origin instead of two.** A single Worker with Static Assets can serve `web/dist` and `/api/*`
  together: one deploy and no cross-origin requests, at the cost of leaving GitHub Pages. Not built here.

The proxy deploys only when something under `proxy/` changed (or when you ask for it in the Run
workflow form). The `Smoke` workflow runs every Monday and uploads its report as an artifact.

## Self-hosting the proxy

`proxy/` is one Worker with no dependencies beyond web-standard APIs, so it can move to other edge
runtimes with little glue. Its contract (full detail in [PLAN.md §4](PLAN.md)):

| Endpoint                   | Does                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/text?url=<url>`  | Fetches HTML, XML or JSON (up to 3 MB; longer pages are cut and flagged `X-Truncated`) and returns the raw bytes, with `X-Upstream-Status`, `X-Upstream-Content-Type`, `X-Final-Url`, `X-Redirect-Count` and `X-Fetch-Ms`. It answers 200 even when the page's own status is 4xx or 5xx, because a challenge page's body is what the app has to recognise. |
| `GET /api/image?url=<url>` | Fetches an image (up to 15 MB), checks its type against its first bytes, and returns it. SVG is sent with a locked-down CSP.                                                                                                                                                                                                                               |
| `GET /health`              | `{ "ok": true, "version": "…" }`                                                                                                                                                                                                                                                                                                                           |

Errors are `{ "error": { "code", "message" } }`:

| HTTP      | Code                                                                | Meaning                                                                     |
| --------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 400       | `INVALID_URL`                                                       | Missing, malformed or non-http(s) target                                    |
| 403       | `FORBIDDEN_TARGET`, `ORIGIN_NOT_ALLOWED`                            | Private, loopback or reserved target; or the caller's origin is not allowed |
| 404 / 405 | `NOT_FOUND`, `METHOD_NOT_ALLOWED`                                   |                                                                             |
| 413       | `IMAGE_TOO_LARGE`                                                   | Image over the size cap                                                     |
| 415       | `NOT_TEXT`, `NOT_IMAGE`                                             | Content type or leading bytes not allowed                                   |
| 429       | `RATE_LIMITED`                                                      | Over 30 pages or 240 images per minute for one address                      |
| 500       | `INTERNAL_ERROR`                                                    | The proxy itself failed (nothing is logged about the request)               |
| 502       | `UPSTREAM_UNREACHABLE`, `UPSTREAM_HTTP_ERROR`, `TOO_MANY_REDIRECTS` | Connection failure, non-2xx image response, redirect loop                   |
| 504       | `UPSTREAM_TIMEOUT`                                                  | The publisher did not answer in 8 s (text) or 10 s (images)                 |

Configuration is in [`proxy/wrangler.jsonc`](proxy/wrangler.jsonc): `ALLOWED_ORIGINS`, `USER_AGENT`,
`MAX_TEXT_BYTES`, `MAX_IMAGE_BYTES` and the two rate-limit bindings. Hardening in short: an origin
allowlist; every redirect hop re-checked against private, loopback and reserved addresses; at most six
redirects with a per-request cookie jar that never outlives the request; byte caps; magic-byte sniffing;
no client cookies or `Referer` forwarded; and no URLs in logs.

## Status

**v1.0 shipped** (2026-12-11): the full Phase 1 + M8–M11 arc — brand intelligence, feed/Archive
fallbacks, shareable URL state, presets, history, accessibility/perf polish — and since then the
first extras: QR codes (E2), Hero/Browser/Strip templates (E1), headline highlighting (E3),
citations + alt text (E4) and the duotone filter (E5). Remaining roadmap (E6–E10: batch mode, PWA,
compare mode, browser extension, more adapters) lives in the
[v1.1 milestone](https://github.com/g8a9/news-card-maker/milestone/2).

Automated checks cover the proxy, extraction, rendering, export, fallbacks, i18n, QR scanning,
citations and the content security policy on Chromium, Firefox and WebKit; the extractor was
smoke-run against real outlets ([docs/smoke-2026-11-07.md](docs/smoke-2026-11-07.md), and weekly
via the Smoke workflow). Honestly not yet measured: the live smoke _percentages_ of §1.4 (the
owner live-tests deployments instead), and the manual rows in [docs/qa.md](docs/qa.md) — real
Safari clipboard, pasting into slide software, VoiceOver, physical QR scanning.

## Licence

MIT. Logos and headlines belong to their publishers.

// resolve(url): the orchestration of PLAN.md §3.2/§5.8 (direct path, the Hacker News and Reddit
// adapters, feed/Wayback fallbacks for blocked or poor pages since M9, and the user-driven
// paths). Progressive: the card gets its text first ("content"), then the manifest, images and
// logos enrich it (M8, §3.2 step 7), each step emitting an update ("image", "logo"), then "done".
import { imageClusters, vibrantColor } from '../brand/palette.ts';
import { assessPage, type Verdict } from '../core/blocked.ts';
import { decodeBytes } from '../core/charset.ts';
import { isNeutralColor, normalizeColor } from '../core/color.ts';
import { extract } from '../core/extract/index.ts';
import { rank } from '../core/extract/rank.ts';
import { type ManualInput, manualExtraction } from '../core/manual.ts';
import { buildModel } from '../core/model.ts';
import { findOutlet, findOutletById, type Outlet } from '../core/registry.ts';
import { fold } from '../core/text.ts';
import type {
  ArticleModel,
  Candidate,
  Extraction,
  LoadedImage,
  LoadedLogo,
  Provenance,
} from '../core/types.ts';
import { hostOf, normalizeInput } from '../core/url.ts';
import { fetchHnItem, HnError, hnToExtraction, matchHn } from './adapters/hn.ts';
import {
  isReddit,
  matchReddit,
  oembedToExtraction,
  parseOembed,
  REDDIT_PAGE_NOTE,
  REDDIT_PARTIAL_NOTE,
  REDDIT_SHARE_MESSAGE,
  REDDIT_SHORT_MESSAGE,
  type RedditMatch,
  type RedditPost,
  redditCanonical,
  redditOembedUrl,
} from './adapters/reddit.ts';
import { discoverHomepageFeeds, findFeedMatch } from './feedmatch.ts';
import { type ImageLoadOptions, loadImage, loadLogo } from './images.ts';
import { fetchManifest, type ManifestInfo } from './manifest.ts';
import { fetchText, ProxyRequestError, type TextResult, withRetry } from './proxy.ts';
import {
  fetchWaybackExtraction,
  findWaybackSnapshot,
  type WaybackSnapshot,
  waybackImageUrl,
} from './wayback.ts';

export type PipelineStage = 'content' | 'image' | 'logo' | 'done';

export interface PipelineEvent {
  stage: PipelineStage;
  model: ArticleModel;
}

export interface PipelineOptions {
  proxyUrl: string;
  outlets?: readonly Outlet[];
  fetchImpl?: typeof fetch;
  /** Extra headers for proxy requests (Origin and Accept-Language when running under Node). */
  headers?: Record<string, string>;
  signal?: AbortSignal;
  onEvent?: (event: PipelineEvent) => void;
  /** Parser for HTML; defaults to the browser's DOMParser. */
  parseHtml?: (html: string) => Document;
  /** Load and validate images and logos after the text is ready (default true). */
  enrich?: boolean;
  decode?: ImageLoadOptions['decode'];
  now?: number;
  /** Wait before the single retry after a transient proxy failure (default 1000 ms). */
  retryDelayMs?: number;
  /** Offer Google's favicon service as a last-resort logo (default false, §6.2 privacy). */
  googleFavicon?: boolean;
  /** Use the Internet Archive fallback for blocked pages (default true, §5.8 privacy). */
  wayback?: boolean;
  /** Discover feeds from the outlet homepage when needed (default true, §5.8 privacy). */
  feedDiscovery?: boolean;
  /** Parser for RSS/Atom/RDF; defaults to the browser's DOMParser. */
  parseXml?: (xml: string) => Document;
}

export type PipelineErrorCode =
  | 'INVALID_INPUT'
  | 'PROXY_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'FETCH_FAILED'
  | 'HN_COMMENT'
  | 'HN_UNAVAILABLE'
  | 'REDDIT_UNAVAILABLE'
  | 'REDDIT_SHARE_LINK'
  | 'REDDIT_SHORT_LINK';

export class PipelineError extends Error {
  readonly code: PipelineErrorCode;
  /** For HN comments: the story to open instead. */
  readonly link?: string;
  constructor(
    code: PipelineErrorCode,
    message: string,
    extra: { link?: string; cause?: unknown } = {},
  ) {
    super(message, { cause: extra.cause });
    this.name = 'PipelineError';
    this.code = code;
    this.link = extra.link;
  }
}

const defaultParse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

function fromProxyError(e: unknown): PipelineError {
  if (e instanceof PipelineError) return e;
  if (e instanceof ProxyRequestError) {
    if (e.code === 'RATE_LIMITED')
      return new PipelineError('RATE_LIMITED', e.message, { cause: e });
    if (e.code === 'NETWORK' || e.code === 'TIMEOUT' || e.code === 'ORIGIN_NOT_ALLOWED') {
      return new PipelineError('PROXY_UNAVAILABLE', e.message, { cause: e });
    }
    return new PipelineError('FETCH_FAILED', e.message, { cause: e });
  }
  throw e;
}

/** Fetch an article from a URL: normalise, adapter or proxy, extract, then enrich. */
export async function resolveArticle(
  input: string,
  options: PipelineOptions,
): Promise<ArticleModel> {
  const parsed = normalizeInput(input);
  if (!parsed.ok) {
    throw new PipelineError('INVALID_INPUT', 'Paste a full link, starting with https://');
  }
  const url = parsed.url;
  const outlet = findOutlet(options.outlets ?? [], hostOf(url));

  const hnId = matchHn(url);
  if (hnId) return resolveHackerNews(hnId, url, outlet, options);
  const reddit = matchReddit(url);
  if (reddit) return resolveReddit(reddit, url, outlet, options);

  // Outlets the registry marks blocked start their fallbacks (registry feeds + Wayback) in
  // parallel with the direct fetch (§5.8.1); the result is used only if the page disappoints.
  const early =
    outlet?.fetch === 'blocked' ? startFallbacks(url, outlet, options, outlet.feeds ?? []) : null;
  return fromFetched(await readText(url, options), url, outlet, options, early);
}

/** One page through the proxy, retried once after a transient failure. */
async function readText(url: string, options: PipelineOptions): Promise<TextResult> {
  try {
    return await withRetry(
      () =>
        fetchText(options.proxyUrl, url, {
          fetchImpl: options.fetchImpl,
          signal: options.signal,
          headers: options.headers,
        }),
      options.retryDelayMs ?? 1000,
      options.signal,
    );
  } catch (e) {
    throw fromProxyError(e);
  }
}

const redditBusy = () => new PipelineError('RATE_LIMITED', 'Reddit is rate limiting requests');

/** A share link redirects to its post: read it once to learn where it goes. */
async function followShareLink(url: string, options: PipelineOptions): Promise<RedditPost> {
  const unresolved = (cause?: unknown) =>
    new PipelineError('REDDIT_SHARE_LINK', REDDIT_SHARE_MESSAGE, { cause });
  let text: TextResult;
  try {
    text = await readText(url, options);
  } catch (e) {
    if (e instanceof PipelineError && e.code === 'FETCH_FAILED') throw unresolved(e);
    throw e;
  }
  const match = matchReddit(text.finalUrl);
  if (match?.kind === 'post') return match.post;
  throw text.upstreamStatus === 429 ? redditBusy() : unresolved();
}

/** A pasted post link: Reddit's embed endpoint gives the title, author and subreddit. */
async function resolveReddit(
  match: RedditMatch,
  inputUrl: string,
  outlet: Outlet | null,
  options: PipelineOptions,
): Promise<ArticleModel> {
  const post = match.kind === 'post' ? match.post : await followShareLink(match.url, options);
  // Reddit's embed endpoint refuses an address that names neither a community nor a profile.
  if (!post.subreddit && !post.user) {
    throw new PipelineError('REDDIT_SHORT_LINK', REDDIT_SHORT_MESSAGE);
  }
  const text = await readText(redditOembedUrl(redditCanonical(post)), options);
  if (text.upstreamStatus === 429) throw redditBusy();
  const reply =
    text.upstreamStatus === 200 ? parseOembed(new TextDecoder().decode(text.bytes)) : null;
  if (!reply) {
    throw new PipelineError(
      'REDDIT_UNAVAILABLE',
      `Reddit's embed endpoint answered ${text.upstreamStatus} without the post`,
    );
  }
  const extraction = oembedToExtraction(reply, post);
  const model = buildModel(extraction, {
    inputUrl,
    finalUrl: extraction.pageUrl,
    provenance: ['adapter'],
    outlet,
    partialNote: REDDIT_PARTIAL_NOTE,
    extras: post.commentId ? { reddit: { fromComment: true } } : undefined,
  });
  return finish(model, options);
}

/** Build a card from page source the user supplied (bookmarklet or paste). */
export async function resolveFromHtml(
  html: string,
  pageUrl: string,
  provenance: Extract<Provenance, 'bookmarklet' | 'paste'>,
  options: PipelineOptions,
): Promise<ArticleModel> {
  const outlet = findOutlet(options.outlets ?? [], hostOf(pageUrl));
  const doc = (options.parseHtml ?? defaultParse)(html);
  const extraction = extract(doc, {
    pageUrl,
    inputUrl: pageUrl,
    outlet,
    now: options.now,
    googleFavicon: options.googleFavicon,
  });
  const verdict = assessPage(
    {
      upstreamStatus: 200,
      upstreamContentType: 'text/html',
      finalUrl: pageUrl,
      inputUrl: pageUrl,
      title: doc.title,
      bodyText: html.slice(0, 200_000),
    },
    extraction,
  );
  const model = buildModel(extraction, {
    inputUrl: pageUrl,
    finalUrl: pageUrl,
    provenance: [provenance],
    outlet,
    verdict,
    // Reddit pages have no handling of their own yet, so the card says to check it.
    partialNote: isReddit(pageUrl) ? REDDIT_PAGE_NOTE : undefined,
  });
  return finish(model, options, extraction.links.manifest);
}

/** Build a card from fields typed by hand (manual mode). The outlet's logo and colour still load. */
export async function resolveManual(
  input: ManualInput,
  options: PipelineOptions,
): Promise<ArticleModel> {
  const outlets = options.outlets ?? [];
  let url = '';
  if (input.url?.trim()) {
    const parsed = normalizeInput(input.url);
    if (!parsed.ok) {
      throw new PipelineError('INVALID_INPUT', 'Paste a full link, starting with https://');
    }
    url = parsed.url;
  }
  const outlet =
    (input.outletId ? findOutletById(outlets, input.outletId) : null) ??
    (url ? findOutlet(outlets, hostOf(url)) : null);
  const extraction = manualExtraction({ ...input, url }, outlet, options.now);
  const model = buildModel(extraction, {
    inputUrl: url,
    finalUrl: url,
    provenance: ['manual'],
    outlet,
  });
  return finish(model, options);
}

interface FallbackOutcome {
  feed: Extraction | null;
  wayback: Extraction | null;
  snapshot: WaybackSnapshot | null;
}

const fallbackOptions = (options: PipelineOptions) => ({
  fetchImpl: options.fetchImpl,
  signal: options.signal,
  headers: options.headers,
});

/** Registry feeds + Wayback in parallel (§5.8). Never rejects: a discarded outcome is fine. */
function startFallbacks(
  articleUrl: string,
  outlet: Outlet | null,
  options: PipelineOptions,
  registryFeeds: readonly string[],
): Promise<FallbackOutcome> {
  const feed =
    registryFeeds.length > 0
      ? findFeedMatch(options.proxyUrl, registryFeeds, articleUrl, outlet, {
          ...fallbackOptions(options),
          parseXml: options.parseXml,
        })
      : Promise.resolve(null);
  const wayback = (async (): Promise<{
    extraction: Extraction | null;
    snapshot: WaybackSnapshot | null;
  }> => {
    if (options.wayback === false) return { extraction: null, snapshot: null };
    const snapshot = await findWaybackSnapshot(articleUrl, fallbackOptions(options));
    if (!snapshot) return { extraction: null, snapshot: null };
    const extraction = await fetchWaybackExtraction(
      options.proxyUrl,
      snapshot,
      articleUrl,
      outlet,
      {
        ...fallbackOptions(options),
        parseHtml: options.parseHtml,
      },
    );
    return { extraction, snapshot };
  })();
  return Promise.all([feed, wayback])
    .then(([feedExtraction, wb]) => ({
      feed: feedExtraction,
      wayback: wb.extraction,
      snapshot: wb.snapshot,
    }))
    .catch(() => ({ feed: null, wayback: null, snapshot: null }));
}

/** Combines candidate lists from several extractions and re-ranks each field (§5.8.3). */
function mergeExtractions(base: Extraction, extras: Extraction[]): Extraction {
  const all = [base, ...extras];
  const cat = <T>(get: (e: Extraction) => Candidate<T>[]): Candidate<T>[] => all.flatMap(get);
  const dateKey = (d: { y: number; m: number; d: number }) => `${d.y}-${d.m}-${d.d}`;
  return {
    ...base,
    title: rank(
      cat((e) => e.title),
      { key: fold },
    ),
    description: rank(
      cat((e) => e.description),
      { key: fold },
    ),
    kicker: rank(
      cat((e) => e.kicker),
      { key: fold },
    ),
    siteName: rank(
      cat((e) => e.siteName),
      { key: fold },
    ),
    authors: rank(
      cat((e) => e.authors),
      { key: (a) => a.join('|').toLowerCase() },
    ),
    published: rank(
      cat((e) => e.published),
      { key: dateKey },
    ),
    modified: rank(
      cat((e) => e.modified),
      { key: dateKey },
    ),
    images: rank(
      cat((e) => e.images),
      { key: (i) => i.url, limit: 8 },
    ),
    logos: rank(
      cat((e) => e.logos),
      { key: (l) => l.url, limit: 8 },
    ),
    colors: rank(
      cat((e) => e.colors),
      { key: (c) => c, limit: 8 },
    ),
    canonical: rank(
      cat((e) => e.canonical),
      { key: (u) => u },
    ),
    links: {
      manifest: all.map((e) => e.links.manifest).find((m) => m !== undefined),
      feeds: [...new Set(all.flatMap((e) => e.links.feeds))],
      oembed: base.links.oembed,
      amp: base.links.amp,
    },
    warnings: [...new Set(all.flatMap((e) => e.warnings))],
  };
}

function fallbackNote(
  outlet: Outlet | null,
  finalUrl: string,
  blocked: boolean,
  useFeed: boolean,
  useWayback: boolean,
): string {
  const sources = [
    useFeed ? 'its RSS feed' : null,
    useWayback ? 'the Internet Archive' : null,
  ].filter((s): s is string => s !== null);
  const joined = sources.length === 2 ? `${sources[0]} and ${sources[1]}` : (sources[0] ?? '');
  if (blocked) {
    const name = outlet?.name ?? hostOf(finalUrl);
    return `${name} blocks automated reading. We used ${joined}.`;
  }
  return `Some details came from ${joined}.`;
}

async function fromFetched(
  text: TextResult,
  inputUrl: string,
  outlet: Outlet | null,
  options: PipelineOptions,
  early: Promise<FallbackOutcome> | null,
): Promise<ArticleModel> {
  const decoded = decodeBytes(text.bytes, text.upstreamContentType);
  const doc = (options.parseHtml ?? defaultParse)(decoded.text);
  const extraction = extract(doc, {
    pageUrl: text.finalUrl,
    inputUrl,
    outlet,
    now: options.now,
    googleFavicon: options.googleFavicon,
  });
  const verdict: Verdict = assessPage(
    {
      upstreamStatus: text.upstreamStatus,
      upstreamContentType: text.upstreamContentType,
      finalUrl: text.finalUrl,
      inputUrl,
      title: doc.title,
      bodyText: decoded.text.slice(0, 400_000),
    },
    extraction,
  );
  if (text.truncated) extraction.warnings.push('page-truncated');

  const needsFallbacks = verdict.blocked || !verdict.hasStructuredTitle || verdict.quality < 0.6;
  if (needsFallbacks) {
    const outcome = early
      ? await early
      : await startFallbacks(text.finalUrl, outlet, options, outlet?.feeds ?? []);
    let { feed, wayback: waybackExtraction, snapshot } = outcome;

    // Second pass: feeds the page itself declares, then homepage discovery (§5.8.2a).
    if (!feed && extraction.links.feeds.length > 0) {
      feed = await findFeedMatch(options.proxyUrl, extraction.links.feeds, text.finalUrl, outlet, {
        ...fallbackOptions(options),
        parseXml: options.parseXml,
      });
    }
    if (!feed && options.feedDiscovery !== false && !options.signal?.aborted) {
      const discovered = await discoverHomepageFeeds(
        options.proxyUrl,
        text.finalUrl,
        fallbackOptions(options),
      );
      if (discovered.length > 0) {
        feed = await findFeedMatch(options.proxyUrl, discovered, text.finalUrl, outlet, {
          ...fallbackOptions(options),
          parseXml: options.parseXml,
        });
      }
    }

    const useFeed = !!feed?.title.length;
    const useWayback = !!waybackExtraction?.title.length;
    if (useFeed || useWayback) {
      const extras = [
        ...(useFeed && feed ? [feed] : []),
        ...(useWayback && waybackExtraction ? [waybackExtraction] : []),
      ];
      const merged = mergeExtractions(extraction, extras);
      const provenance: ArticleModel['provenance'] = [];
      if (extraction.title.length) provenance.push('proxy');
      if (useFeed) provenance.push('feed');
      if (useWayback) provenance.push('wayback');
      if (provenance.length > 0) {
        const model = buildModel(merged, {
          inputUrl,
          finalUrl: text.finalUrl,
          provenance,
          outlet,
          partialNote: fallbackNote(outlet, text.finalUrl, verdict.blocked, useFeed, useWayback),
          extras: snapshot ? { wayback: { timestamp: snapshot.timestamp } } : undefined,
        });
        return finish(model, options, merged.links.manifest);
      }
    }
  }

  const model = buildModel(extraction, {
    inputUrl,
    finalUrl: text.finalUrl,
    provenance: ['proxy'],
    outlet,
    verdict,
  });
  return finish(model, options, extraction.links.manifest);
}

async function resolveHackerNews(
  id: string,
  url: string,
  outlet: Outlet | null,
  options: PipelineOptions,
): Promise<ArticleModel> {
  let extraction: Extraction;
  let linkUrl: string | undefined;
  let item: Awaited<ReturnType<typeof fetchHnItem>>;
  try {
    item = await fetchHnItem(id, options.fetchImpl, options.signal);
    extraction = hnToExtraction(item, url);
    linkUrl = item.url;
  } catch (e) {
    if (e instanceof HnError) {
      throw new PipelineError(e.code === 'comment' ? 'HN_COMMENT' : 'HN_UNAVAILABLE', e.message, {
        link: e.parentUrl,
        cause: e,
      });
    }
    throw e;
  }
  const model = buildModel(extraction, {
    inputUrl: url,
    finalUrl: url,
    provenance: ['adapter'],
    outlet,
    extras: {
      hn: { points: item.score ?? 0, comments: item.descendants ?? 0, by: item.by ?? '', linkUrl },
    },
  });
  return finish(model, options);
}

/** Emit "content", then enrich (unless disabled): the manifest merges brand colours and a logo
 *  candidate (§6.5), images and logos load and validate, and the featured image's palette lands
 *  on the model for the Image theme and accent swatches. Then "done". */
async function finish(
  model: ArticleModel,
  options: PipelineOptions,
  manifestUrl?: string,
): Promise<ArticleModel> {
  const emit = (stage: PipelineStage, m: ArticleModel) => options.onEvent?.({ stage, model: m });
  emit('content', model);
  if (options.enrich === false || model.status === 'blocked') {
    emit('done', model);
    return model;
  }

  let current = model;
  const loadOptions: ImageLoadOptions = {
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    headers: options.headers,
    decode: options.decode,
  };

  const images = enrichImages(
    current.imageCandidates,
    options.proxyUrl,
    loadOptions,
    (field) => {
      current = { ...current, fields: { ...current.fields, image: field } };
      emit('image', current);
    },
    current.extras?.wayback?.timestamp,
  );

  // The manifest runs first so its logo candidate competes in validation (§6.2, §6.5).
  const manifest = (async () => {
    if (!manifestUrl) return;
    const info = await fetchManifest(options.proxyUrl, manifestUrl, loadOptions);
    if (!info) return;
    current = mergeManifest(current, info);
    emit('logo', current);
  })();

  const logos = (async () => {
    await manifest;
    await enrichLogos(current.logoCandidates, options.proxyUrl, loadOptions, (field) => {
      current = { ...current, fields: { ...current.fields, logo: field } };
      emit('logo', current);
    });
    // Last brand-colour resort before the image palette: the loaded logo's dominant colour (§6.5).
    const logo = current.fields.logo.value;
    const dominant = logo?.analysis?.colors?.find((c) => !isNeutralColor(c));
    if (!current.brand.color && dominant && normalizeColor(dominant)) {
      current = {
        ...current,
        brand: {
          ...current.brand,
          color: dominant,
          palette: [...new Set([dominant, ...current.brand.palette])],
          colors: [
            ...rank(
              [
                ...(current.brand.colors ?? []),
                { value: dominant, source: 'heuristic' as const, score: 0.6, note: 'logo' },
              ],
              { key: (c) => c, limit: 8 },
            ),
          ],
        },
      };
      emit('logo', current);
    }
  })();

  await Promise.all([images, logos]);

  // The featured image's palette (§6.6): feeds the Image theme and the accent swatches, and is
  // the weakest brand-colour candidate (0.3) when nothing else produced a colour.
  const chosen = current.fields.image.value;
  if (chosen && !chosen.palette) {
    const clusters = await imageClusters(chosen.objectUrl);
    if (clusters.length > 0) {
      const palette = clusters.map((c) => c.color);
      const vibrant = vibrantColor(clusters);
      const withPalette: LoadedImage = { ...chosen, palette };
      const brand = {
        ...current.brand,
        palette: [...new Set([...current.brand.palette, ...palette])],
        color: current.brand.color ?? (vibrant && !isNeutralColor(vibrant) ? vibrant : undefined),
      };
      current = {
        ...current,
        brand,
        fields: {
          ...current.fields,
          image: {
            value: withPalette,
            options: current.fields.image.options.map((o) =>
              o.value === chosen ? { ...o, value: withPalette } : o,
            ),
          },
        },
      };
    }
  }
  emit('done', current);
  return current;
}

/** Merges manifest data into the model (§6.5): theme_color at 0.8, background_color at 0.5 as a
 *  paper hint when neutral, and the largest `purpose: any` icon ≥192 px as a logo candidate. */
function mergeManifest(model: ArticleModel, info: ManifestInfo): ArticleModel {
  const colourCandidates: Candidate<string>[] = [...(model.brand.colors ?? [])];
  const theme = info.themeColor ? normalizeColor(info.themeColor) : null;
  const background = info.backgroundColor ? normalizeColor(info.backgroundColor) : null;
  if (theme)
    colourCandidates.push({ value: theme, source: 'manifest', score: 0.8, note: 'theme_color' });
  if (background)
    colourCandidates.push({
      value: background,
      source: 'manifest',
      score: 0.5,
      note: 'background_color',
    });
  const colors = rank(colourCandidates, { key: (c) => c, limit: 8 });
  const brand = {
    ...model.brand,
    colors,
    palette: colors.map((c) => c.value),
    color: colors.find((c) => !isNeutralColor(c.value))?.value ?? model.brand.color,
    paper: model.brand.paper ?? colors.find((c) => isNeutralColor(c.value))?.value ?? undefined,
  };

  const icon = info.icons
    .filter((i) => i.purpose.split(/\s+/).includes('any') && i.size >= 192)
    .sort((a, b) => b.size - a.size)[0];
  const logoCandidates = icon
    ? rank(
        [
          ...model.logoCandidates,
          {
            value: {
              url: icon.url,
              kind: 'icon' as const,
              width: icon.size,
              height: icon.size,
            },
            source: 'manifest' as const,
            score: 0.6,
            note: 'manifest-icon',
          },
        ],
        { key: (l) => l.url, limit: 8 },
      )
    : model.logoCandidates;

  return { ...model, brand, logoCandidates };
}

async function enrichImages(
  candidates: Candidate<{ url: string }>[],
  proxy: string,
  loadOptions: ImageLoadOptions,
  onField: (field: ArticleModel['fields']['image']) => void,
  waybackTimestamp?: string,
): Promise<void> {
  const loaded: Array<Candidate<LoadedImage>> = [];
  await Promise.all(
    candidates.slice(0, 3).map(async (candidate) => {
      let image: LoadedImage;
      try {
        image = await loadImage(proxy, candidate.value, loadOptions);
      } catch {
        // A snapshot wayback card retries a failed image through the Archive (§5.8).
        if (!waybackTimestamp) return;
        try {
          image = await loadImage(
            proxy,
            { ...candidate.value, url: waybackImageUrl(waybackTimestamp, candidate.value.url) },
            loadOptions,
          );
        } catch {
          return; // A broken or blocked image just drops out of the candidate list.
        }
      }
      loaded.push({
        value: image,
        source: candidate.source,
        score: candidate.score,
        note: candidate.note,
      });
      loaded.sort((a, b) => b.score - a.score);
      onField({ value: loaded[0]?.value ?? null, options: [...loaded] });
    }),
  );
}

/** Validates logo candidates in score order (§6.3): at most four attempts, stopping early
 *  once both a wordmark and an icon have passed. */
async function enrichLogos(
  candidates: Candidate<ArticleModel['logoCandidates'][number]['value']>[],
  proxy: string,
  loadOptions: ImageLoadOptions,
  onField: (field: ArticleModel['fields']['logo']) => void,
): Promise<void> {
  const loaded: Array<Candidate<LoadedLogo>> = [];
  const kinds = new Set<string>();
  let attempts = 0;
  for (const candidate of candidates) {
    if (attempts >= 4 || (kinds.has('wordmark') && kinds.has('icon'))) break;
    attempts++;
    try {
      const logo = await loadLogo(proxy, candidate.value, loadOptions);
      loaded.push({
        value: logo,
        source: candidate.source,
        score: candidate.score,
        note: candidate.note,
      });
      kinds.add(logo.ref.kind);
      onField({ value: loaded[0]?.value ?? null, options: [...loaded] });
    } catch {
      // Logos fail validation often; the next candidate or the monogram takes over.
    }
  }
}

/** Hacker News offers "Use linked article's image": run the generic pipeline on the story's URL. */
export async function loadLinkedImage(
  model: ArticleModel,
  options: PipelineOptions,
): Promise<LoadedImage | null> {
  const link = model.extras?.hn?.linkUrl;
  if (!link) return null;
  const linked = await resolveArticle(link, { ...options, enrich: false, onEvent: undefined });
  const best = linked.imageCandidates[0];
  if (!best) return null;
  return loadImage(options.proxyUrl, best.value, {
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    headers: options.headers,
    decode: options.decode,
  });
}

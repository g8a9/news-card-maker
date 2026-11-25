// The MVP outlet registry (PLAN.md §6.1, M6). `npm run registry:check` verifies the live URLs.
import { describe, expect, it } from 'vitest';
import { findOutlet } from '../../src/core/registry.ts';
import { REDDIT_BRAND, REDDIT_LOGO } from '../../src/net/adapters/reddit.ts';
import { defaultStyle } from '../../src/render/style.ts';
import { OUTLETS, styleForNewCard } from '../../src/state/defaults.ts';

const HEX = /^#[0-9a-fA-F]{6}$/;

describe('outlets.json', () => {
  it('has the ten outlets of the MVP seed', () => {
    expect(OUTLETS.length).toBeGreaterThanOrEqual(10);
  });

  it('uses unique ids and claims each domain once', () => {
    const ids = OUTLETS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const domains = OUTLETS.flatMap((o) => o.domains);
    expect(new Set(domains).size).toBe(domains.length);
  });

  it.each(OUTLETS.map((o) => [o.id, o] as const))('%s is well formed', (_id, o) => {
    expect(o.name.trim()).not.toBe('');
    expect(o.domains.length).toBeGreaterThan(0);
    for (const d of o.domains) expect(d).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/);
    for (const c of [o.colors?.brand, o.colors?.paper]) if (c) expect(c).toMatch(HEX);
    for (const logo of [o.logo?.wordmark, o.logo?.icon]) {
      if (!logo) continue;
      expect(logo.url).toMatch(/^https:\/\//);
      for (const treatment of [logo.onDark, logo.onLight]) {
        if (treatment) expect(['mono', 'original']).toContain(treatment);
      }
    }
    for (const feed of o.feeds ?? []) expect(feed).toMatch(/^https:\/\//);
    expect(['ok', 'blocked', undefined]).toContain(o.fetch);
    expect(o.verified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('references publisher or Wikimedia-hosted logos instead of bundling files', () => {
    for (const o of OUTLETS) {
      const url = o.logo?.wordmark?.url ?? o.logo?.icon?.url;
      expect(url, `${o.id} has a logo`).toBeTruthy();
    }
  });

  it('marks the outlets that block automated readers', () => {
    const blocked = OUTLETS.filter((o) => o.fetch === 'blocked').map((o) => o.id);
    expect(blocked).toEqual(expect.arrayContaining(['economist', 'nyt', 'ft']));
  });

  it('matches the hosts people paste', () => {
    for (const [host, id] of [
      ['www.economist.com', 'economist'],
      ['www.nytimes.com', 'nyt'],
      ['www.theguardian.com', 'guardian'],
      ['www.bbc.co.uk', 'bbc'],
      ['www.bbc.com', 'bbc'],
      ['www.ft.com', 'ft'],
      ['www.404media.co', '404-media'],
      ['news.ycombinator.com', 'hacker-news'],
      ['www.theverge.com', 'verge'],
      ['www.ilpost.it', 'il-post'],
      ['www.corriere.it', 'corriere'],
      ['www.reddit.com', 'reddit'],
      ['old.reddit.com', 'reddit'],
      ['redd.it', 'reddit'],
    ] as const) {
      expect(findOutlet(OUTLETS, host)?.id, host).toBe(id);
    }
  });

  it("gives Reddit the adapter's logo and colour, and no theme or layout of its own", () => {
    const reddit = OUTLETS.find((o) => o.id === 'reddit');
    expect(reddit).toBeDefined();
    expect(reddit?.colors?.brand).toBe(REDDIT_BRAND);
    expect(reddit?.logo?.icon?.url).toBe(REDDIT_LOGO);
    expect(reddit?.defaults).toEqual({ show: ['kicker', 'authors'] });
  });

  it('only sets style defaults the app knows', () => {
    for (const o of OUTLETS) {
      const style = styleForNewCard(defaultStyle(), o);
      if (o.defaults?.theme) expect(style.theme, o.id).toBe(o.defaults.theme);
      if (o.defaults?.template) expect(style.template, o.id).toBe(o.defaults.template);
      if (o.defaults?.headlineFont)
        expect(style.fonts.headline, o.id).toBe(o.defaults.headlineFont);
    }
  });
});

describe('the section and byline on Reddit cards', () => {
  const outlet = (id: string) => OUTLETS.find((o) => o.id === id);
  const reddit = outlet('reddit');
  const guardian = outlet('guardian');
  const visible = (style: ReturnType<typeof defaultStyle>) => [
    style.show.kicker,
    style.show.authors,
  ];

  it('are shown, with the usual theme, layout and font', () => {
    const style = styleForNewCard(defaultStyle(), reddit);
    expect(visible(style)).toEqual([true, true]);
    expect([style.theme, style.template, style.fonts.headline]).toEqual([
      defaultStyle().theme,
      defaultStyle().template,
      defaultStyle().fonts.headline,
    ]);
  });

  it('are hidden again on the next outlet, which looks as it always did', () => {
    const after = styleForNewCard(styleForNewCard(defaultStyle(), reddit), guardian);
    expect(visible(after)).toEqual([false, false]);
    expect(after).toEqual(styleForNewCard(defaultStyle(), guardian));
  });

  it('stay as the user set them', () => {
    const mine = defaultStyle();
    mine.show.kicker = true;
    const after = styleForNewCard(styleForNewCard(mine, reddit), guardian);
    expect(visible(after)).toEqual([true, false]);
  });

  it('come back on the next Reddit card', () => {
    const first = styleForNewCard(defaultStyle(), reddit);
    expect(visible(styleForNewCard(first, reddit))).toEqual([true, true]);
  });
});

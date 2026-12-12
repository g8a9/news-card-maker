// The three extras templates (PLAN.md §7.2, E1): Hero, Browser, Strip structure.
import { describe, expect, it } from 'vitest';
import { renderCard } from '../../src/render/card.ts';
import { type CardStyle, defaultStyle } from '../../src/render/style.ts';
import { makeModel } from './card-helpers.ts';

const NOW = new Date(Date.UTC(2026, 10, 7, 12));
const render = (
  template: CardStyle['template'],
  model = makeModel(),
  assets: Parameters<typeof renderCard>[0]['assets'] = {},
) => {
  const style = defaultStyle();
  style.template = template;
  style.show.kicker = true;
  style.show.authors = true;
  return renderCard({ article: model, style, hostLocale: 'en', now: NOW, assets });
};

describe('hero template', () => {
  it('layers the image, scrim, top masthead and bottom text', () => {
    const { card } = render('hero');
    expect(card.className).toContain('nc-t-hero');
    expect(card.querySelector('.nc-media')).not.toBeNull();
    expect(card.querySelector('.nc-hero-scrim')).not.toBeNull();
    expect(card.querySelector('.nc-hero-top .nc-masthead')).not.toBeNull();
    expect(card.querySelector('.nc-hero-body .nc-headline')).not.toBeNull();
    expect(card.querySelector('.nc-hero-body .nc-meta')).not.toBeNull();
  });

  it('uses the mono-white logo asset when prepared', () => {
    const { card } = render('hero', makeModel(), { logoWhiteSrc: 'blob:test/white-logo' });
    expect(card.querySelector('.nc-masthead img')?.getAttribute('src')).toBe(
      'blob:test/white-logo',
    );
  });

  it('falls back to a solid dark field without an image', () => {
    const { card } = render('hero', makeModel({ image: null }));
    expect(card.querySelector('.nc-hero-empty')).not.toBeNull();
    expect(card.querySelector('.nc-hero-scrim')).not.toBeNull();
  });
});

describe('browser template', () => {
  it('wraps the Classic arrangement in window chrome', () => {
    const { card } = render('browser');
    expect(card.className).toContain('nc-t-browser');
    const chrome = card.querySelector('.nc-chrome');
    expect(chrome).not.toBeNull();
    expect(chrome?.querySelectorAll('.nc-chrome-dot')).toHaveLength(3);
    expect(chrome?.querySelector('.nc-chrome-url')?.textContent).toContain('thecourier.test');
    expect(chrome?.querySelector('svg.nc-chrome-lock')).not.toBeNull();
    // Classic content inside the window: media + body with headline and meta.
    expect(card.querySelector('.nc-browser-window .nc-media')).not.toBeNull();
    expect(card.querySelector('.nc-browser-window .nc-headline')).not.toBeNull();
    expect(card.querySelector('.nc-browser-window .nc-meta')).not.toBeNull();
  });
});

describe('strip template', () => {
  it('renders icon, site · date, headline and thumbnail only', () => {
    const { card } = render('strip');
    expect(card.className).toContain('nc-t-strip');
    expect(card.querySelector('.nc-strip-icon')).not.toBeNull();
    expect(card.querySelector('.nc-strip-meta')?.textContent).toBe('The Courier · Nov 6, 2026');
    expect(card.querySelector('.nc-strip .nc-headline')?.textContent).toBe(
      'Council approves harbour tram line after late vote',
    );
    expect(card.querySelector('.nc-strip .nc-media')).not.toBeNull();
    // Citation row: no deck, kicker or full meta line.
    expect(card.querySelector('.nc-deck')).toBeNull();
    expect(card.querySelector('.nc-kicker')).toBeNull();
    expect(card.querySelector('.nc-meta')).toBeNull();
  });

  it('renders a letter tile when there is no logo image', () => {
    const { card } = render('strip', makeModel({ logo: null }));
    expect(card.querySelector('.nc-strip-icon-letter')?.textContent).toBe('C'); // "The" is skipped
    expect(card.querySelector('.nc-strip-icon-img')).toBeNull();
  });

  it('omits the thumbnail without an image', () => {
    const { card } = render('strip', makeModel({ image: null }));
    expect(card.querySelector('.nc-strip .nc-media')).toBeNull();
    expect(card.querySelector('.nc-strip .nc-headline')).not.toBeNull();
  });
});

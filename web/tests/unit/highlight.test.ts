// Headline highlighting (E3): ==text== parsing, rendering, and alt-text stripping.
import { describe, expect, it } from 'vitest';
import { renderCard } from '../../src/render/card.ts';
import { altText, cardContent } from '../../src/render/content.ts';
import { plainHeadline, splitHighlight } from '../../src/render/highlight.ts';
import { defaultStyle } from '../../src/render/style.ts';
import { makeModel } from './card-helpers.ts';

const NOW = new Date(Date.UTC(2026, 10, 7, 12));

describe('splitHighlight', () => {
  it('splits marked and plain segments', () => {
    expect(splitHighlight('Council approves ==harbour tram== line')).toEqual([
      { text: 'Council approves ', marked: false },
      { text: 'harbour tram', marked: true },
      { text: ' line', marked: false },
    ]);
    expect(splitHighlight('==First== and ==second==')).toEqual([
      { text: 'First', marked: true },
      { text: ' and ', marked: false },
      { text: 'second', marked: true },
    ]);
    expect(splitHighlight('no markers here')).toEqual([{ text: 'no markers here', marked: false }]);
  });

  it('keeps unmatched and empty markers literal', () => {
    expect(splitHighlight('a == b')).toEqual([{ text: 'a == b', marked: false }]);
    expect(plainHeadline('a ==== b')).toBe('a ==== b');
    expect(splitHighlight('==only open')).toEqual([{ text: '==only open', marked: false }]);
  });

  it('plainHeadline strips applied markers only', () => {
    expect(plainHeadline('==Big== news today')).toBe('Big news today');
  });
});

describe('highlighted headline rendering', () => {
  it('renders <mark> elements with the marked text and no == left', () => {
    const model = makeModel({ title: 'Council approves ==harbour tram== line after late vote' });
    const { card } = renderCard({
      article: model,
      style: defaultStyle(),
      hostLocale: 'en',
      now: NOW,
    });
    const marks = card.querySelectorAll('mark.nc-mark');
    expect(marks).toHaveLength(1);
    expect(marks[0]?.textContent).toBe('harbour tram');
    expect(card.querySelector('.nc-headline')?.textContent).not.toContain('==');
    expect(card.querySelector('.nc-headline')?.textContent).toBe(
      'Council approves harbour tram line after late vote',
    );
  });

  it('alt text uses the plain headline', () => {
    const model = makeModel({ title: '==Big== harbour news' });
    const content = cardContent(model, defaultStyle(), { hostLocale: 'en', now: NOW, width: 1200 });
    expect(altText(content)).toBe(
      'News headline from The Courier: “Big harbour news” (Nov 6, 2026)',
    );
  });
});

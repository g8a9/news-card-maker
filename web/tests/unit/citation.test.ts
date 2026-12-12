// Citations (E4): each format on a full record and on records with missing pieces.
import { describe, expect, it } from 'vitest';
import { type CitationInput, formatCitation } from '../../src/core/citation.ts';
import { day } from './card-helpers.ts';

const URL1 = 'https://www.thecourier.test/transport/2026/nov/06/council-approves-harbour-tram-line';
const base: CitationInput = {
  title: 'Council approves harbour tram line after late vote',
  siteName: 'The Courier',
  authors: ['Jane Roe'],
  published: day(2026, 11, 6),
  url: URL1,
  accessed: new Date(Date.UTC(2026, 11, 12)),
};

describe('formatCitation: full record', () => {
  it('plain', () => {
    expect(formatCitation('plain', base)).toBe(
      `Jane Roe (2026). Council approves harbour tram line after late vote. The Courier. ${URL1}`,
    );
  });

  it('markdown links the title', () => {
    expect(formatCitation('markdown', base)).toBe(
      `Jane Roe (2026). [Council approves harbour tram line after late vote](${URL1}). The Courier.`,
    );
  });

  it('APA 7', () => {
    expect(formatCitation('apa', base)).toBe(
      `Roe, J. (2026). Council approves harbour tram line after late vote. The Courier. ${URL1}`,
    );
  });

  it('MLA 9', () => {
    expect(formatCitation('mla', base)).toBe(
      `Roe, Jane. “Council approves harbour tram line after late vote.” The Courier, 6 Nov. 2026, ${URL1}.`,
    );
  });

  it('Chicago', () => {
    expect(formatCitation('chicago', base)).toBe(
      `Roe, Jane. 2026. “Council approves harbour tram line after late vote.” The Courier. ${URL1}.`,
    );
  });

  it('BibTeX @online with urldate', () => {
    expect(formatCitation('bibtex', base)).toBe(
      `@online{roe2026council,\n  author = {Jane Roe},\n  title = {Council approves harbour tram line after late vote},\n  organization = {The Courier},\n  year = {2026},\n  month = nov,\n  url = {${URL1}},\n  urldate = {2026-12-12}\n}`,
    );
  });
});

describe('formatCitation: author handling', () => {
  it('two authors: APA joins with &, MLA inverts only the first', () => {
    const two = { ...base, authors: ['Jane Roe', 'John Smith'] };
    expect(formatCitation('apa', two).startsWith('Roe, J., & Smith, J. (2026).')).toBe(true);
    expect(formatCitation('mla', two).startsWith('Roe, Jane, and John Smith. “')).toBe(true);
    expect(formatCitation('bibtex', two)).toContain('author = {Jane Roe and John Smith}');
  });

  it('three authors: et al. in APA and MLA', () => {
    const three = { ...base, authors: ['Jane Roe', 'John Smith', 'Ana Lee'] };
    expect(formatCitation('apa', three).startsWith('Roe, J., et al. (2026).')).toBe(true);
    expect(formatCitation('mla', three).startsWith('Roe, Jane, et al. “')).toBe(true);
    expect(formatCitation('plain', three).startsWith('Jane Roe, John Smith, Ana Lee (2026).')).toBe(
      true,
    );
  });

  it('no author: title-first forms', () => {
    const none = { ...base, authors: [] };
    expect(formatCitation('apa', none)).toBe(
      `Council approves harbour tram line after late vote. (2026). The Courier. ${URL1}`,
    );
    expect(formatCitation('mla', none)).toBe(
      `“Council approves harbour tram line after late vote.” The Courier, 6 Nov. 2026, ${URL1}.`,
    );
    expect(formatCitation('bibtex', none).startsWith('@online{web2026council,')).toBe(true);
    expect(formatCitation('bibtex', none)).not.toContain('author =');
  });
});

describe('formatCitation: missing date and other gaps', () => {
  it('APA falls back to (n.d.); BibTeX omits year/month/key year', () => {
    const undated = { ...base, published: null };
    expect(formatCitation('apa', undated)).toContain('(n.d.).');
    expect(formatCitation('bibtex', undated).startsWith('@online{roecouncil,')).toBe(true);
    expect(formatCitation('bibtex', undated)).not.toContain('year =');
    expect(formatCitation('mla', undated)).toBe(
      `Roe, Jane. “Council approves harbour tram line after late vote.” The Courier, ${URL1}.`,
    );
    expect(formatCitation('chicago', undated)).toBe(
      `Roe, Jane. “Council approves harbour tram line after late vote.” The Courier. ${URL1}.`,
    );
  });

  it('no outlet and no URL still produce clean strings', () => {
    const bare = { ...base, siteName: null, url: '' };
    expect(formatCitation('plain', bare)).toBe(
      'Jane Roe (2026). Council approves harbour tram line after late vote.',
    );
    expect(formatCitation('markdown', bare)).toBe(
      'Jane Roe (2026). Council approves harbour tram line after late vote.',
    );
    expect(formatCitation('bibtex', bare)).not.toContain('organization');
    expect(formatCitation('bibtex', bare)).not.toContain('url =');
  });

  it('BibTeX escapes special characters in text fields', () => {
    const spicy = { ...base, title: 'Fish & chips: 100%_great {story}' };
    const out = formatCitation('bibtex', spicy);
    expect(out).toContain('title = {Fish \\& chips: 100\\%\\_great \\{story\\}}');
  });

  it('APA sentence-cases the title but keeps names and acronyms', () => {
    const input = { ...base, title: 'NASA Awards Artemis Contract To SpaceX' };
    expect(formatCitation('apa', input)).toContain('NASA awards artemis contract to SpaceX.');
  });
});
